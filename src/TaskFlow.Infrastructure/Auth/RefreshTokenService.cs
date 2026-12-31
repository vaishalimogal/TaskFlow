using System.Security.Cryptography;
using Microsoft.Extensions.Options;
using TaskFlow.Application.Interfaces;

namespace TaskFlow.Infrastructure.Auth;

public sealed class RefreshTokenService : IRefreshTokenService
{
    private readonly JwtOptions _options;

    public RefreshTokenService(IOptions<JwtOptions> options)
    {
        _options = options.Value;
    }

    public string GenerateToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(64);
        return Convert.ToBase64String(bytes);
    }

    public string HashToken(string token)
    {
        var bytes = SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(token));
        return Convert.ToHexString(bytes);
    }

    public int GetRefreshTokenLifetimeDays()
    {
        return _options.RefreshTokenDays;
    }
}
