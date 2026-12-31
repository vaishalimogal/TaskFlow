using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Auth;
using TaskFlow.Application.Validators;

namespace TaskFlow.UnitTests.Auth;

public sealed class AuthRequestValidatorTests
{
    [Fact]
    public void ValidateRegister_ThrowsForInvalidInput()
    {
        var ex = Assert.Throws<ValidationAppException>(() =>
            AuthRequestValidator.ValidateRegister(new RegisterRequest("bad-email", "short", "")));

        Assert.Contains("email", ex.Errors.Keys);
        Assert.Contains("password", ex.Errors.Keys);
        Assert.Contains("displayName", ex.Errors.Keys);
    }

    [Fact]
    public void ValidateRegister_AcceptsValidInput()
    {
        AuthRequestValidator.ValidateRegister(new RegisterRequest("user@example.com", "Password1!", "Valid User"));
    }

    [Fact]
    public void ValidateLogin_ThrowsWhenMissingFields()
    {
        var ex = Assert.Throws<ValidationAppException>(() =>
            AuthRequestValidator.ValidateLogin(new LoginRequest("", "")));

        Assert.Contains("email", ex.Errors.Keys);
        Assert.Contains("password", ex.Errors.Keys);
    }

    [Fact]
    public void ValidateRefresh_ThrowsWhenTokenMissing()
    {
        var ex = Assert.Throws<ValidationAppException>(() =>
            AuthRequestValidator.ValidateRefresh(new RefreshTokenRequest(" ")));

        Assert.Contains("refreshToken", ex.Errors.Keys);
    }

    [Fact]
    public void ValidateLogout_ThrowsWhenTokenMissing()
    {
        var ex = Assert.Throws<ValidationAppException>(() =>
            AuthRequestValidator.ValidateLogout(new LogoutRequest("")));

        Assert.Contains("refreshToken", ex.Errors.Keys);
    }
}
