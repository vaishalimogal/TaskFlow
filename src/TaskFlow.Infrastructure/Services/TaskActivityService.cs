using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Activity;
using TaskFlow.Application.Interfaces;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class TaskActivityService : ITaskActivityService
{
    private readonly TaskFlowDbContext _dbContext;
    private readonly IProjectAuthorizationService _projectAuthorizationService;

    public TaskActivityService(TaskFlowDbContext dbContext, IProjectAuthorizationService projectAuthorizationService)
    {
        _dbContext = dbContext;
        _projectAuthorizationService = projectAuthorizationService;
    }

    public async Task<IReadOnlyList<TaskActivityDto>> ListByTaskAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var task = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new { t.Id, t.ProjectId })
            .FirstOrDefaultAsync(cancellationToken);

        if (task is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        await EnsureCanViewProjectAsync(task.ProjectId, currentUserId, cancellationToken);

        return await _dbContext.TaskActivities
            .AsNoTracking()
            .Where(a => a.TaskId == taskId)
            .OrderByDescending(a => a.CreatedAt)
            .ThenByDescending(a => a.Id)
            .Take(200)
            .Select(a => new TaskActivityDto(
                a.Id,
                a.TaskId,
                a.ProjectId,
                a.ActorId,
                a.Actor.DisplayName,
                a.Type,
                a.OldValue,
                a.NewValue,
                a.CreatedAt))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<TaskActivityDto>> ListByProjectAsync(Guid projectId, TaskActivityListQuery query, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        var normalized = NormalizeQuery(query);

        var projectExists = await _dbContext.Projects
            .AsNoTracking()
            .AnyAsync(p => p.Id == projectId, cancellationToken);

        if (!projectExists)
        {
            throw new NotFoundAppException("Project not found.");
        }

        await EnsureCanViewProjectAsync(projectId, currentUserId, cancellationToken);

        return await _dbContext.TaskActivities
            .AsNoTracking()
            .Where(a => a.ProjectId == projectId)
            .OrderByDescending(a => a.CreatedAt)
            .ThenByDescending(a => a.Id)
            .Skip((normalized.Page - 1) * normalized.PageSize)
            .Take(normalized.PageSize)
            .Select(a => new TaskActivityDto(
                a.Id,
                a.TaskId,
                a.ProjectId,
                a.ActorId,
                a.Actor.DisplayName,
                a.Type,
                a.OldValue,
                a.NewValue,
                a.CreatedAt))
            .ToListAsync(cancellationToken);
    }

    private async Task EnsureCanViewProjectAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken)
    {
        var canView = await _projectAuthorizationService.CanViewProjectAsync(projectId, currentUserId, cancellationToken);
        if (!canView)
        {
            throw new ForbiddenAppException("You do not have access to this project.");
        }
    }

    private static TaskActivityListQuery NormalizeQuery(TaskActivityListQuery? query)
    {
        var q = query ?? new TaskActivityListQuery();
        var page = q.Page < 1 ? 1 : q.Page;
        var pageSize = q.PageSize < 1 ? 20 : q.PageSize;
        if (pageSize > 100)
        {
            pageSize = 100;
        }

        return new TaskActivityListQuery
        {
            Page = page,
            PageSize = pageSize
        };
    }

    private static void EnsureCurrentUser(Guid currentUserId)
    {
        if (currentUserId == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }
    }
}
