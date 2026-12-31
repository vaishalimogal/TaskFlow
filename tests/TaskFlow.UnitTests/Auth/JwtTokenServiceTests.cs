using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.Extensions.Options;
using TaskFlow.Domain.Entities;
using TaskFlow.Infrastructure.Auth;

namespace TaskFlow.UnitTests.Auth;

public sealed class JwtTokenServiceTests
{
    private static JwtTokenService CreateService(JwtOptions? options = null)
    {
        var opts = options ?? new JwtOptions
        {
            Key = "TaskFlow_Test_JWT_Key_At_Least_32_Chars_Long_12345",
            Issuer = "TaskFlow.Tests",
            Audience = "TaskFlow.Tests.Client",
            AccessTokenMinutes = 15,
            RefreshTokenDays = 7
        };

        return new JwtTokenService(Options.Create(opts));
    }

    [Fact]
    public void CreateAccessToken_ReturnsTokenWithExpectedClaimsAndExpiry()
    {
        var service = CreateService();
        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            Email = "user@example.com",
            DisplayName = "Test User"
        };

        var before = DateTime.UtcNow;
        var result = service.CreateAccessToken(user, new[] { "Admin", "TeamMember", "Admin" });
        var after = DateTime.UtcNow;

        Assert.False(string.IsNullOrWhiteSpace(result.Token));
        Assert.False(string.IsNullOrWhiteSpace(result.JwtId));
        Assert.InRange(result.ExpiresAt, before.AddMinutes(15).AddSeconds(-5), after.AddMinutes(15).AddSeconds(5));

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(result.Token);

        Assert.Equal("TaskFlow.Tests", jwt.Issuer);
        Assert.Contains("TaskFlow.Tests.Client", jwt.Audiences);
        Assert.Equal(user.Id.ToString(), jwt.Claims.First(c => c.Type == JwtRegisteredClaimNames.Sub).Value);
        Assert.Equal(user.Id.ToString(), jwt.Claims.First(c => c.Type == ClaimTypes.NameIdentifier).Value);
        Assert.Equal("user@example.com", jwt.Claims.First(c => c.Type == JwtRegisteredClaimNames.Email).Value);
        Assert.Equal("user@example.com", jwt.Claims.First(c => c.Type == ClaimTypes.Email).Value);
        Assert.Equal("Test User", jwt.Claims.First(c => c.Type == ClaimTypes.Name).Value);
        Assert.Equal(result.JwtId, jwt.Claims.First(c => c.Type == JwtRegisteredClaimNames.Jti).Value);

        var roles = jwt.Claims.Where(c => c.Type == ClaimTypes.Role).Select(c => c.Value).ToList();
        Assert.Equal(2, roles.Count);
        Assert.Contains("Admin", roles);
        Assert.Contains("TeamMember", roles);
    }

    [Fact]
    public void CreateAccessToken_UsesConfiguredLifetime()
    {
        var service = CreateService(new JwtOptions
        {
            Key = "TaskFlow_Test_JWT_Key_At_Least_32_Chars_Long_12345",
            Issuer = "TaskFlow.Tests",
            Audience = "TaskFlow.Tests.Client",
            AccessTokenMinutes = 5,
            RefreshTokenDays = 7
        });

        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "u@example.com", DisplayName = "U" };
        var before = DateTime.UtcNow;
        var result = service.CreateAccessToken(user, Array.Empty<string>());

        Assert.InRange(result.ExpiresAt, before.AddMinutes(5).AddSeconds(-5), before.AddMinutes(5).AddSeconds(5));
    }
}
