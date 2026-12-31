using Microsoft.Extensions.Options;
using TaskFlow.Infrastructure.Auth;

namespace TaskFlow.UnitTests.Auth;

public sealed class RefreshTokenServiceTests
{
    private readonly RefreshTokenService _service = new(Options.Create(new JwtOptions
    {
        Key = "TaskFlow_Test_JWT_Key_At_Least_32_Chars_Long_12345",
        Issuer = "TaskFlow.Tests",
        Audience = "TaskFlow.Tests.Client",
        AccessTokenMinutes = 15,
        RefreshTokenDays = 14
    }));

    [Fact]
    public void GenerateToken_ReturnsUniqueBase64Tokens()
    {
        var token1 = _service.GenerateToken();
        var token2 = _service.GenerateToken();

        Assert.False(string.IsNullOrWhiteSpace(token1));
        Assert.False(string.IsNullOrWhiteSpace(token2));
        Assert.NotEqual(token1, token2);

        var bytes = Convert.FromBase64String(token1);
        Assert.Equal(64, bytes.Length);
    }

    [Fact]
    public void HashToken_IsDeterministicAndDistinct()
    {
        var token = "sample-refresh-token";

        var hash1 = _service.HashToken(token);
        var hash2 = _service.HashToken(token);
        var hash3 = _service.HashToken("different-token");

        Assert.Equal(hash1, hash2);
        Assert.NotEqual(hash1, hash3);
        Assert.Equal(64, hash1.Length);
        Assert.True(hash1.All(char.IsAsciiHexDigit));
    }

    [Fact]
    public void GetRefreshTokenLifetimeDays_ReturnsConfiguredValue()
    {
        Assert.Equal(14, _service.GetRefreshTokenLifetimeDays());
    }
}
