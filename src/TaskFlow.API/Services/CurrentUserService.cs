using System.Security.Claims;
using TaskFlow.Application.Interfaces;

namespace TaskFlow.API.Services;

public sealed class CurrentUserService : ICurrentUserService
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUserService(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    public Guid? UserId
    {
        get
        {
            var value = Principal?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Principal?.FindFirstValue("sub");
            return Guid.TryParse(value, out var userId) ? userId : null;
        }
    }

    public string? Email
    {
        get
        {
            var value = Principal?.FindFirstValue(ClaimTypes.Email) ?? Principal?.FindFirstValue("email");
            return string.IsNullOrWhiteSpace(value) ? null : value;
        }
    }

    public bool IsAuthenticated => Principal?.Identity?.IsAuthenticated == true;

    public IReadOnlyCollection<string> Roles
    {
        get
        {
            var principal = Principal;
            if (principal is null)
            {
                return Array.Empty<string>();
            }

            return principal.FindAll(ClaimTypes.Role)
                .Select(x => x.Value)
                .Where(x => !string.IsNullOrWhiteSpace(x))
                .Distinct(StringComparer.Ordinal)
                .ToArray();
        }
    }

    public bool IsInRole(string role)
    {
        if (string.IsNullOrWhiteSpace(role))
        {
            return false;
        }

        return Principal?.IsInRole(role) == true;
    }

    private ClaimsPrincipal? Principal => _httpContextAccessor.HttpContext?.User;
}
