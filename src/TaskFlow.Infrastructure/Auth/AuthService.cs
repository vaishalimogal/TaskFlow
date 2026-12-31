using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Auth;
using TaskFlow.Application.Interfaces;
using TaskFlow.Application.Validators;
using TaskFlow.Domain.Entities;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Auth;

public sealed class AuthService : IAuthService
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly TaskFlowDbContext _dbContext;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IRefreshTokenService _refreshTokenService;

    public AuthService(
        UserManager<ApplicationUser> userManager,
        TaskFlowDbContext dbContext,
        IJwtTokenService jwtTokenService,
        IRefreshTokenService refreshTokenService)
    {
        _userManager = userManager;
        _dbContext = dbContext;
        _jwtTokenService = jwtTokenService;
        _refreshTokenService = refreshTokenService;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken = default)
    {
        AuthRequestValidator.ValidateRegister(request);

        var normalizedEmail = request.Email.Trim();
        var existingUser = await _userManager.FindByEmailAsync(normalizedEmail);
        if (existingUser is not null)
        {
            throw new ConflictAppException("A user with this email already exists.");
        }

        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = normalizedEmail,
            Email = normalizedEmail,
            DisplayName = request.DisplayName.Trim(),
            IsActive = true,
            CreatedAt = DateTime.UtcNow
        };

        var createResult = await _userManager.CreateAsync(user, request.Password);
        if (!createResult.Succeeded)
        {
            throw new ValidationAppException(MapIdentityErrors(createResult.Errors));
        }

        var defaultRole = UserRole.TeamMember.ToString();
        if (await _userManager.IsInRoleAsync(user, defaultRole) == false)
        {
            var roleResult = await _userManager.AddToRoleAsync(user, defaultRole);
            if (!roleResult.Succeeded)
            {
                throw new ValidationAppException(MapIdentityErrors(roleResult.Errors));
            }
        }

        return await IssueTokensAsync(user, cancellationToken);
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken cancellationToken = default)
    {
        AuthRequestValidator.ValidateLogin(request);

        var user = await _userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null)
        {
            throw new UnauthorizedAppException("Invalid email or password.");
        }

        if (!user.IsActive)
        {
            throw new UnauthorizedAppException("This account is inactive.");
        }

        if (await _userManager.IsLockedOutAsync(user))
        {
            throw new UnauthorizedAppException("Account is locked. Try again later.");
        }

        var passwordValid = await _userManager.CheckPasswordAsync(user, request.Password);
        if (!passwordValid)
        {
            await _userManager.AccessFailedAsync(user);
            throw new UnauthorizedAppException("Invalid email or password.");
        }

        await _userManager.ResetAccessFailedCountAsync(user);
        return await IssueTokensAsync(user, cancellationToken);
    }

    public async Task<AuthResponse> RefreshAsync(RefreshTokenRequest request, CancellationToken cancellationToken = default)
    {
        AuthRequestValidator.ValidateRefresh(request);

        var tokenHash = _refreshTokenService.HashToken(request.RefreshToken);
        var now = DateTime.UtcNow;

        var storedToken = await _dbContext.RefreshTokens
            .Include(x => x.User)
            .FirstOrDefaultAsync(x => x.TokenHash == tokenHash, cancellationToken);

        if (storedToken is null)
        {
            throw new UnauthorizedAppException("Invalid refresh token.");
        }

        if (storedToken.RevokedAt is not null || storedToken.ExpiresAt <= now)
        {
            throw new UnauthorizedAppException("Refresh token is expired or revoked.");
        }

        if (!storedToken.User.IsActive)
        {
            throw new UnauthorizedAppException("This account is inactive.");
        }

        var newRefreshToken = _refreshTokenService.GenerateToken();
        var newRefreshTokenHash = _refreshTokenService.HashToken(newRefreshToken);
        var newRefreshExpiry = now.AddDays(_refreshTokenService.GetRefreshTokenLifetimeDays());

        storedToken.RevokedAt = now;
        storedToken.ReplacedByTokenHash = newRefreshTokenHash;

        var replacement = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = storedToken.UserId,
            TokenHash = newRefreshTokenHash,
            CreatedAt = now,
            ExpiresAt = newRefreshExpiry
        };

        _dbContext.RefreshTokens.Add(replacement);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var roles = await _userManager.GetRolesAsync(storedToken.User);
        var accessToken = _jwtTokenService.CreateAccessToken(storedToken.User, roles);
        var userDto = new UserDto(storedToken.User.Id, storedToken.User.Email ?? string.Empty, storedToken.User.DisplayName, roles.ToList());

        return new AuthResponse(
            accessToken.Token,
            accessToken.ExpiresAt,
            newRefreshToken,
            newRefreshExpiry,
            userDto);
    }

    public async Task LogoutAsync(LogoutRequest request, Guid userId, CancellationToken cancellationToken = default)
    {
        AuthRequestValidator.ValidateLogout(request);

        var tokenHash = _refreshTokenService.HashToken(request.RefreshToken);
        var now = DateTime.UtcNow;

        var storedToken = await _dbContext.RefreshTokens
            .FirstOrDefaultAsync(x => x.TokenHash == tokenHash && x.UserId == userId, cancellationToken);

        if (storedToken is null)
        {
            return;
        }

        if (storedToken.RevokedAt is null)
        {
            storedToken.RevokedAt = now;
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<UserDto> GetCurrentUserAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _userManager.Users.FirstOrDefaultAsync(x => x.Id == userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            throw new UnauthorizedAppException("User not found or inactive.");
        }

        var roles = await _userManager.GetRolesAsync(user);
        return new UserDto(user.Id, user.Email ?? string.Empty, user.DisplayName, roles.ToList());
    }

    private async Task<AuthResponse> IssueTokensAsync(ApplicationUser user, CancellationToken cancellationToken)
    {
        var roles = await _userManager.GetRolesAsync(user);
        var accessToken = _jwtTokenService.CreateAccessToken(user, roles);

        var refreshToken = _refreshTokenService.GenerateToken();
        var refreshTokenHash = _refreshTokenService.HashToken(refreshToken);
        var now = DateTime.UtcNow;
        var refreshExpiresAt = now.AddDays(_refreshTokenService.GetRefreshTokenLifetimeDays());

        var refreshTokenEntity = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = refreshTokenHash,
            CreatedAt = now,
            ExpiresAt = refreshExpiresAt
        };

        _dbContext.RefreshTokens.Add(refreshTokenEntity);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var userDto = new UserDto(user.Id, user.Email ?? string.Empty, user.DisplayName, roles.ToList());
        return new AuthResponse(
            accessToken.Token,
            accessToken.ExpiresAt,
            refreshToken,
            refreshExpiresAt,
            userDto);
    }

    private static IDictionary<string, string[]> MapIdentityErrors(IEnumerable<IdentityError> errors)
    {
        var grouped = errors
            .GroupBy(e => MapIdentityErrorKey(e.Code))
            .ToDictionary(g => g.Key, g => g.Select(x => x.Description).ToArray());
        return grouped;
    }

    private static string MapIdentityErrorKey(string code)
    {
        if (code.Contains("Password", StringComparison.OrdinalIgnoreCase))
            return "password";
        if (code.Contains("Email", StringComparison.OrdinalIgnoreCase))
            return "email";
        if (code.Contains("UserName", StringComparison.OrdinalIgnoreCase))
            return "email";
        return "request";
    }
}
