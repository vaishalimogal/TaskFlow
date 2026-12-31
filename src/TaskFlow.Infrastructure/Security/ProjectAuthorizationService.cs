using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Security;
using TaskFlow.Application.Interfaces;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Security;

public sealed class ProjectAuthorizationService : IProjectAuthorizationService
{
    private readonly TaskFlowDbContext _dbContext;

    public ProjectAuthorizationService(TaskFlowDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<bool> CanViewProjectAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await GetUserAccessInfoAsync(userId, cancellationToken);
        if (user is null || !user.Value.IsActive)
        {
            return false;
        }

        if (user.Value.IsAdmin)
        {
            return await ProjectExistsAsync(projectId, cancellationToken);
        }

        return await IsProjectOwnerOrMemberAsync(projectId, userId, cancellationToken);
    }

    public async Task<bool> CanManageProjectAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await GetUserAccessInfoAsync(userId, cancellationToken);
        if (user is null || !user.Value.IsActive)
        {
            return false;
        }

        if (user.Value.IsAdmin)
        {
            return await ProjectExistsAsync(projectId, cancellationToken);
        }

        if (!user.Value.IsProjectManager)
        {
            return false;
        }

        return await IsProjectOwnerOrMemberAsync(projectId, userId, cancellationToken);
    }

    public async Task<bool> CanManageTasksAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default)
    {
        return await CanManageProjectAsync(projectId, userId, cancellationToken);
    }

    public async Task<bool> CanUpdateTaskStatusAsync(Guid taskId, Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await GetUserAccessInfoAsync(userId, cancellationToken);
        if (user is null || !user.Value.IsActive)
        {
            return false;
        }

        var task = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(x => x.Id == taskId)
            .Select(x => new { x.ProjectId, x.AssigneeId })
            .FirstOrDefaultAsync(cancellationToken);

        if (task is null)
        {
            return false;
        }

        if (user.Value.IsAdmin)
        {
            return true;
        }

        if (user.Value.IsProjectManager && await IsProjectOwnerOrMemberAsync(task.ProjectId, userId, cancellationToken))
        {
            return true;
        }

        if (user.Value.IsTeamMember && task.AssigneeId == userId)
        {
            return await IsProjectOwnerOrMemberAsync(task.ProjectId, userId, cancellationToken);
        }

        return false;
    }

    public async Task<bool> CanCommentOnTaskAsync(Guid taskId, Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await GetUserAccessInfoAsync(userId, cancellationToken);
        if (user is null || !user.Value.IsActive)
        {
            return false;
        }

        var task = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(x => x.Id == taskId)
            .Select(x => new { x.ProjectId, x.AssigneeId })
            .FirstOrDefaultAsync(cancellationToken);

        if (task is null)
        {
            return false;
        }

        if (user.Value.IsAdmin)
        {
            return true;
        }

        if (user.Value.IsProjectManager && await IsProjectOwnerOrMemberAsync(task.ProjectId, userId, cancellationToken))
        {
            return true;
        }

        if (user.Value.IsTeamMember && task.AssigneeId == userId)
        {
            return await IsProjectOwnerOrMemberAsync(task.ProjectId, userId, cancellationToken);
        }

        return false;
    }

    private async Task<bool> ProjectExistsAsync(Guid projectId, CancellationToken cancellationToken)
    {
        return await _dbContext.Projects
            .AsNoTracking()
            .AnyAsync(x => x.Id == projectId, cancellationToken);
    }

    private async Task<bool> IsProjectOwnerOrMemberAsync(Guid projectId, Guid userId, CancellationToken cancellationToken)
    {
        return await _dbContext.Projects
            .AsNoTracking()
            .Where(x => x.Id == projectId)
            .AnyAsync(
                x => x.OwnerId == userId || x.Members.Any(m => m.UserId == userId),
                cancellationToken);
    }

    private async Task<UserAccessInfo?> GetUserAccessInfoAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (userId == Guid.Empty)
        {
            return null;
        }

        var user = await _dbContext.Users
            .AsNoTracking()
            .Where(x => x.Id == userId)
            .Select(x => new { x.Id, x.IsActive })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null)
        {
            return null;
        }

        var roles = await (
            from userRole in _dbContext.UserRoles
            join role in _dbContext.Roles on userRole.RoleId equals role.Id
            where userRole.UserId == userId
            select role.Name)
            .ToListAsync(cancellationToken);

        var isAdmin = roles.Contains(AppRoles.Admin, StringComparer.Ordinal);
        var isProjectManager = roles.Contains(AppRoles.ProjectManager, StringComparer.Ordinal);
        var isTeamMember = roles.Contains(AppRoles.TeamMember, StringComparer.Ordinal);

        return new UserAccessInfo(user.IsActive, isAdmin, isProjectManager, isTeamMember);
    }

    private readonly record struct UserAccessInfo(bool IsActive, bool IsAdmin, bool IsProjectManager, bool IsTeamMember);
}
