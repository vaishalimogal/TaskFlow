using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.Common.Security;
using TaskFlow.Application.DTOs.Teams;
using TaskFlow.Application.Interfaces;
using TaskFlow.Application.Validators;
using TaskFlow.Domain.Entities;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class TeamService : ITeamService
{
    private readonly TaskFlowDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;

    public TeamService(TaskFlowDbContext dbContext, ICurrentUserService currentUserService)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
    }

    public async Task<IReadOnlyList<TeamListItemDto>> ListAsync(Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var query = _dbContext.Teams.AsNoTracking();

        if (!IsAdmin())
        {
            query = query.Where(t => t.Members.Any(m => m.UserId == currentUserId));
        }

        return await query
            .OrderBy(t => t.Name)
            .Select(t => new TeamListItemDto(
                t.Id,
                t.Name,
                t.Description,
                t.CreatedAt,
                t.Members.Count))
            .ToListAsync(cancellationToken);
    }

    public async Task<TeamDetailDto> GetByIdAsync(Guid teamId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var team = await _dbContext.Teams
            .AsNoTracking()
            .Where(t => t.Id == teamId)
            .Select(t => new
            {
                t.Id,
                t.Name,
                t.Description,
                t.CreatedById,
                t.CreatedAt,
                t.UpdatedAt,
                Members = t.Members
                    .OrderBy(m => m.User.DisplayName)
                    .Select(m => new TeamMemberDto(
                        m.UserId,
                        m.User.DisplayName,
                        m.User.Email ?? string.Empty,
                        m.JoinedAt))
                    .ToList()
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (team is null)
        {
            throw new NotFoundAppException("Team not found.");
        }

        if (!IsAdmin() && team.Members.All(m => m.UserId != currentUserId))
        {
            throw new ForbiddenAppException("You do not have access to this team.");
        }

        return new TeamDetailDto(
            team.Id,
            team.Name,
            team.Description,
            team.CreatedById,
            team.CreatedAt,
            team.UpdatedAt,
            team.Members);
    }

    public async Task<TeamDetailDto> CreateAsync(TeamCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        EnsureAdmin();

        TeamRequestValidator.ValidateCreate(request);

        var name = request.Name.Trim();
        var description = NormalizeDescription(request.Description);

        var nameExists = await _dbContext.Teams
            .AsNoTracking()
            .AnyAsync(t => t.Name == name, cancellationToken);
        if (nameExists)
        {
            throw new ConflictAppException("A team with this name already exists.");
        }

        var team = new Team
        {
            Id = Guid.NewGuid(),
            Name = name,
            Description = description,
            CreatedById = currentUserId,
            CreatedAt = DateTime.UtcNow
        };

        _dbContext.Teams.Add(team);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetByIdAsAdminAsync(team.Id, cancellationToken);
    }

    public async Task<TeamDetailDto> UpdateAsync(Guid teamId, TeamUpdateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        EnsureAdmin();
        TeamRequestValidator.ValidateUpdate(request);

        var team = await _dbContext.Teams.FirstOrDefaultAsync(t => t.Id == teamId, cancellationToken);
        if (team is null)
        {
            throw new NotFoundAppException("Team not found.");
        }

        var name = request.Name.Trim();
        var nameExists = await _dbContext.Teams
            .AsNoTracking()
            .AnyAsync(t => t.Id != teamId && t.Name == name, cancellationToken);
        if (nameExists)
        {
            throw new ConflictAppException("A team with this name already exists.");
        }

        team.Name = name;
        team.Description = NormalizeDescription(request.Description);
        team.UpdatedAt = DateTime.UtcNow;

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetByIdAsAdminAsync(team.Id, cancellationToken);
    }

    public async Task DeleteAsync(Guid teamId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        EnsureAdmin();

        var team = await _dbContext.Teams.FirstOrDefaultAsync(t => t.Id == teamId, cancellationToken);
        if (team is null)
        {
            throw new NotFoundAppException("Team not found.");
        }

        _dbContext.Teams.Remove(team);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<TeamDetailDto> AddMemberAsync(Guid teamId, TeamMemberAddRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        EnsureAdmin();
        TeamRequestValidator.ValidateAddMember(request);

        var teamExists = await _dbContext.Teams
            .AsNoTracking()
            .AnyAsync(t => t.Id == teamId, cancellationToken);
        if (!teamExists)
        {
            throw new NotFoundAppException("Team not found.");
        }

        var userExists = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == request.UserId, cancellationToken);
        if (!userExists)
        {
            throw new NotFoundAppException("User not found.");
        }

        var alreadyMember = await _dbContext.TeamMembers
            .AsNoTracking()
            .AnyAsync(m => m.TeamId == teamId && m.UserId == request.UserId, cancellationToken);
        if (alreadyMember)
        {
            throw new ConflictAppException("User is already a member of this team.");
        }

        _dbContext.TeamMembers.Add(new TeamMember
        {
            TeamId = teamId,
            UserId = request.UserId,
            JoinedAt = DateTime.UtcNow
        });

        await _dbContext.SaveChangesAsync(cancellationToken);

        return await GetByIdAsAdminAsync(teamId, cancellationToken);
    }

    public async Task RemoveMemberAsync(Guid teamId, Guid userId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        EnsureAdmin();

        if (userId == Guid.Empty)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["userId"] = ["UserId is required."]
            });
        }

        var member = await _dbContext.TeamMembers
            .FirstOrDefaultAsync(m => m.TeamId == teamId && m.UserId == userId, cancellationToken);
        if (member is null)
        {
            var teamExists = await _dbContext.Teams.AsNoTracking().AnyAsync(t => t.Id == teamId, cancellationToken);
            if (!teamExists)
            {
                throw new NotFoundAppException("Team not found.");
            }

            throw new NotFoundAppException("Team member not found.");
        }

        _dbContext.TeamMembers.Remove(member);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task<TeamDetailDto> GetByIdAsAdminAsync(Guid teamId, CancellationToken cancellationToken)
    {
        var team = await _dbContext.Teams
            .AsNoTracking()
            .Where(t => t.Id == teamId)
            .Select(t => new TeamDetailDto(
                t.Id,
                t.Name,
                t.Description,
                t.CreatedById,
                t.CreatedAt,
                t.UpdatedAt,
                t.Members
                    .OrderBy(m => m.User.DisplayName)
                    .Select(m => new TeamMemberDto(
                        m.UserId,
                        m.User.DisplayName,
                        m.User.Email ?? string.Empty,
                        m.JoinedAt))
                    .ToList()))
            .FirstOrDefaultAsync(cancellationToken);

        if (team is null)
        {
            throw new NotFoundAppException("Team not found.");
        }

        return team;
    }

    private void EnsureCurrentUser(Guid currentUserId)
    {
        if (currentUserId == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }
    }

    private void EnsureAdmin()
    {
        if (!IsAdmin())
        {
            throw new ForbiddenAppException("Only administrators can manage teams.");
        }
    }

    private bool IsAdmin()
    {
        return _currentUserService.IsInRole(AppRoles.Admin);
    }

    private static string? NormalizeDescription(string? description)
    {
        if (string.IsNullOrWhiteSpace(description))
        {
            return null;
        }

        return description.Trim();
    }
}
