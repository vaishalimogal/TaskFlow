namespace TaskFlow.Application.Common.Security;

public static class AppPolicies
{
    public const string AdminOnly = "AdminOnly";
    public const string ProjectManagerOrAdmin = "ProjectManagerOrAdmin";
    public const string AuthenticatedUser = "AuthenticatedUser";
}
