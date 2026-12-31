using TaskFlow.Domain.Entities;

namespace TaskFlow.Application.Interfaces;

public sealed record AccessTokenResult(string Token, DateTime ExpiresAt, string JwtId);

public interface IJwtTokenService
{
    AccessTokenResult CreateAccessToken(ApplicationUser user, IEnumerable<string> roles);
}
