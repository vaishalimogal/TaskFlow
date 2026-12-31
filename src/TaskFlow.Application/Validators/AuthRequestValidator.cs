using System.Text.RegularExpressions;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Auth;

namespace TaskFlow.Application.Validators;

public static class AuthRequestValidator
{
    private static readonly Regex EmailRegex = new(@"^[^@\s]+@[^@\s]+\.[^@\s]+$", RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public static void ValidateRegister(RegisterRequest request)
    {
        var errors = new Dictionary<string, string[]>();

        if (string.IsNullOrWhiteSpace(request.Email))
            errors["email"] = ["Email is required."];
        else if (request.Email.Length > 256 || !EmailRegex.IsMatch(request.Email))
            errors["email"] = ["Email format is invalid."];

        if (string.IsNullOrWhiteSpace(request.Password))
            errors["password"] = ["Password is required."];
        else
        {
            var passwordErrors = ValidatePassword(request.Password);
            if (passwordErrors.Count > 0)
                errors["password"] = [.. passwordErrors];
        }

        if (string.IsNullOrWhiteSpace(request.DisplayName))
            errors["displayName"] = ["Display name is required."];
        else if (request.DisplayName.Trim().Length < 2 || request.DisplayName.Trim().Length > 100)
            errors["displayName"] = ["Display name must be between 2 and 100 characters."];

        if (errors.Count > 0)
            throw new ValidationAppException(errors);
    }

    public static void ValidateLogin(LoginRequest request)
    {
        var errors = new Dictionary<string, string[]>();

        if (string.IsNullOrWhiteSpace(request.Email))
            errors["email"] = ["Email is required."];
        else if (request.Email.Length > 256 || !EmailRegex.IsMatch(request.Email))
            errors["email"] = ["Email format is invalid."];

        if (string.IsNullOrWhiteSpace(request.Password))
            errors["password"] = ["Password is required."];

        if (errors.Count > 0)
            throw new ValidationAppException(errors);
    }

    public static void ValidateRefresh(RefreshTokenRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["refreshToken"] = ["Refresh token is required."]
            });
    }

    public static void ValidateLogout(LogoutRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["refreshToken"] = ["Refresh token is required."]
            });
    }

    private static List<string> ValidatePassword(string password)
    {
        var errors = new List<string>();
        if (password.Length < 8)
            errors.Add("Password must be at least 8 characters long.");
        if (password.Length > 128)
            errors.Add("Password must be at most 128 characters long.");
        if (!password.Any(char.IsUpper))
            errors.Add("Password must contain at least one uppercase letter.");
        if (!password.Any(char.IsLower))
            errors.Add("Password must contain at least one lowercase letter.");
        if (!password.Any(char.IsDigit))
            errors.Add("Password must contain at least one digit.");
        if (!password.Any(ch => !char.IsLetterOrDigit(ch)))
            errors.Add("Password must contain at least one non-alphanumeric character.");
        return errors;
    }
}
