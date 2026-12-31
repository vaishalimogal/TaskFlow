using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.Common.Security;
using TaskFlow.Application.DTOs.Dashboard;
using TaskFlow.Application.Interfaces;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class DashboardService : IDashboardService
{
    private readonly TaskFlowDbContext _dbContext;
    private readonly ICurrentUserService _currentUserService;

    public DashboardService(TaskFlowDbContext dbContext, ICurrentUserService currentUserService)
    {
        _dbContext = dbContext;
        _currentUserService = currentUserService;
    }

    public async Task<DashboardSummaryDto> GetSummaryAsync(Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var now = DateTime.UtcNow;

        var projectsQuery = _dbContext.Projects.AsNoTracking();
        if (!IsAdmin())
        {
            projectsQuery = projectsQuery.Where(p => p.OwnerId == currentUserId || p.Members.Any(m => m.UserId == currentUserId));
        }

        var totalProjects = await projectsQuery.CountAsync(cancellationToken);

        var visibleProjectIds = projectsQuery.Select(p => p.Id);
        var tasksQuery = _dbContext.TaskItems.AsNoTracking().Where(t => visibleProjectIds.Contains(t.ProjectId));

        var counts = await tasksQuery
            .GroupBy(_ => 1)
            .Select(g => new
            {
                TotalTasks = g.Count(),
                TodoTasks = g.Count(t => t.Status == TaskItemStatus.Todo),
                InProgressTasks = g.Count(t => t.Status == TaskItemStatus.InProgress),
                InReviewTasks = g.Count(t => t.Status == TaskItemStatus.InReview),
                DoneTasks = g.Count(t => t.Status == TaskItemStatus.Done),
                OverdueTasks = g.Count(t => t.DueDate != null && t.DueDate < now && t.Status != TaskItemStatus.Done),
                MyAssignedTasks = g.Count(t => t.AssigneeId == currentUserId)
            })
            .FirstOrDefaultAsync(cancellationToken);

        var recentTasks = await tasksQuery
            .OrderByDescending(t => t.UpdatedAt)
            .ThenByDescending(t => t.CreatedAt)
            .Take(5)
            .Select(t => new DashboardRecentTaskDto(
                t.Id,
                t.ProjectId,
                t.Project.Name,
                t.Title,
                t.Status,
                t.Priority,
                t.DueDate,
                t.UpdatedAt))
            .ToListAsync(cancellationToken);

        return new DashboardSummaryDto(
            totalProjects,
            counts?.TotalTasks ?? 0,
            counts?.TodoTasks ?? 0,
            counts?.InProgressTasks ?? 0,
            counts?.InReviewTasks ?? 0,
            counts?.DoneTasks ?? 0,
            counts?.OverdueTasks ?? 0,
            counts?.MyAssignedTasks ?? 0,
            recentTasks);
    }

    private void EnsureCurrentUser(Guid currentUserId)
    {
        if (currentUserId == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }
    }

    private bool IsAdmin()
    {
        return _currentUserService.IsInRole(AppRoles.Admin);
    }
}
