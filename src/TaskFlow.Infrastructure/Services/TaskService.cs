using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Realtime;
using TaskFlow.Application.DTOs.Tasks;
using TaskFlow.Application.Interfaces;
using TaskFlow.Application.Validators;
using TaskFlow.Domain.Entities;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class TaskService : ITaskService
{
    private readonly TaskFlowDbContext _dbContext;
    private readonly IProjectAuthorizationService _projectAuthorizationService;
    private readonly ITaskFlowRealtimeNotifier _realtimeNotifier;

    public TaskService(TaskFlowDbContext dbContext, IProjectAuthorizationService projectAuthorizationService, ITaskFlowRealtimeNotifier realtimeNotifier)
    {
        _dbContext = dbContext;
        _projectAuthorizationService = projectAuthorizationService;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<IReadOnlyList<TaskListItemDto>> ListByProjectAsync(Guid projectId, TaskListQuery query, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        await EnsureProjectExistsAsync(projectId, cancellationToken);
        await EnsureCanViewProjectAsync(projectId, currentUserId, cancellationToken);

        var normalized = TaskRequestValidator.NormalizeListQuery(query);

        var tasks = _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.ProjectId == projectId);

        if (normalized.Status.HasValue)
        {
            tasks = tasks.Where(t => t.Status == normalized.Status.Value);
        }

        if (normalized.AssigneeId.HasValue)
        {
            tasks = tasks.Where(t => t.AssigneeId == normalized.AssigneeId.Value);
        }

        if (normalized.Priority.HasValue)
        {
            tasks = tasks.Where(t => t.Priority == normalized.Priority.Value);
        }

        if (normalized.DueDateFrom.HasValue)
        {
            tasks = tasks.Where(t => t.DueDate >= normalized.DueDateFrom.Value);
        }

        if (normalized.DueDateTo.HasValue)
        {
            tasks = tasks.Where(t => t.DueDate <= normalized.DueDateTo.Value);
        }

        if (!string.IsNullOrWhiteSpace(normalized.Search))
        {
            var search = normalized.Search;
            tasks = tasks.Where(t => t.Title.Contains(search) || (t.Description != null && t.Description.Contains(search)));
        }

        return await tasks
            .OrderBy(t => t.Status)
            .ThenBy(t => t.OrderIndex)
            .ThenBy(t => t.CreatedAt)
            .Select(t => new TaskListItemDto(
                t.Id,
                t.ProjectId,
                t.Title,
                t.Description,
                t.Status,
                t.Priority,
                t.AssigneeId,
                t.Assignee != null ? t.Assignee.DisplayName : null,
                t.CreatedById,
                t.CreatedBy.DisplayName,
                t.DueDate,
                t.OrderIndex,
                t.CreatedAt,
                t.UpdatedAt))
            .ToListAsync(cancellationToken);
    }

    public async Task<TaskDetailDto> GetByIdAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var taskInfo = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new { t.Id, t.ProjectId })
            .FirstOrDefaultAsync(cancellationToken);

        if (taskInfo is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        await EnsureCanViewProjectAsync(taskInfo.ProjectId, currentUserId, cancellationToken);

        return await GetTaskDetailAsync(taskId, cancellationToken);
    }

    public async Task<TaskDetailDto> CreateAsync(Guid projectId, TaskCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        TaskRequestValidator.ValidateCreate(request);
        await EnsureProjectExistsAsync(projectId, cancellationToken);
        await EnsureCanManageTasksAsync(projectId, currentUserId, cancellationToken);

        if (request.AssigneeId.HasValue)
        {
            await EnsureUserCanBeAssignedToProjectAsync(projectId, request.AssigneeId.Value, cancellationToken);
        }

        var now = DateTime.UtcNow;
        var maxOrderIndex = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.ProjectId == projectId && t.Status == TaskItemStatus.Todo)
            .Select(t => (int?)t.OrderIndex)
            .MaxAsync(cancellationToken);

        var task = new TaskItem
        {
            Id = Guid.NewGuid(),
            ProjectId = projectId,
            Title = request.Title.Trim(),
            Description = NormalizeDescription(request.Description),
            Status = TaskItemStatus.Todo,
            Priority = request.Priority,
            AssigneeId = request.AssigneeId,
            CreatedById = currentUserId,
            DueDate = request.DueDate,
            OrderIndex = (maxOrderIndex ?? -1) + 1,
            CreatedAt = now,
            UpdatedAt = now
        };

        _dbContext.TaskItems.Add(task);
        _dbContext.TaskActivities.Add(new TaskActivity
        {
            Id = Guid.NewGuid(),
            TaskId = task.Id,
            ProjectId = projectId,
            ActorId = currentUserId,
            Type = ActivityType.Created,
            OldValue = null,
            NewValue = task.Title,
            CreatedAt = now
        });

        var assignmentNotification = await CreateAssignmentNotificationIfNeededAsync(
            task.Id,
            projectId,
            task.Title,
            task.AssigneeId,
            currentUserId,
            now,
            cancellationToken);

        await SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTaskCreatedAsync(new TaskCreatedRealtimeDto(
            task.Id,
            task.ProjectId,
            task.Title,
            task.Status,
            task.Priority,
            task.AssigneeId,
            task.OrderIndex,
            task.CreatedAt), cancellationToken);

        await PublishNotificationIfNeededAsync(assignmentNotification, cancellationToken);

        return await GetTaskDetailAsync(task.Id, cancellationToken);
    }

    public async Task<TaskDetailDto> UpdateAsync(Guid taskId, TaskUpdateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        TaskRequestValidator.ValidateUpdate(request);

        var task = await _dbContext.TaskItems.FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);
        if (task is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        await EnsureCanManageTasksAsync(task.ProjectId, currentUserId, cancellationToken);

        var now = DateTime.UtcNow;
        var changes = new List<string>();

        var newTitle = request.Title.Trim();
        var newDescription = NormalizeDescription(request.Description);

        if (!string.Equals(task.Title, newTitle, StringComparison.Ordinal))
        {
            changes.Add($"title:{task.Title}->{newTitle}");
            task.Title = newTitle;
        }

        if (!string.Equals(task.Description, newDescription, StringComparison.Ordinal))
        {
            changes.Add("description");
            task.Description = newDescription;
        }

        if (task.Priority != request.Priority)
        {
            changes.Add($"priority:{task.Priority}->{request.Priority}");
            task.Priority = request.Priority;
        }

        if (task.DueDate != request.DueDate)
        {
            changes.Add($"dueDate:{FormatDate(task.DueDate)}->{FormatDate(request.DueDate)}");
            task.DueDate = request.DueDate;
        }

        if (changes.Count == 0)
        {
            return await GetTaskDetailAsync(task.Id, cancellationToken);
        }

        task.UpdatedAt = now;
        _dbContext.TaskActivities.Add(new TaskActivity
        {
            Id = Guid.NewGuid(),
            TaskId = task.Id,
            ProjectId = task.ProjectId,
            ActorId = currentUserId,
            Type = ActivityType.Updated,
            OldValue = null,
            NewValue = Truncate(string.Join("; ", changes), 500),
            CreatedAt = now
        });

        await SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTaskUpdatedAsync(new TaskUpdatedRealtimeDto(
            task.Id,
            task.ProjectId,
            task.Title,
            task.Status,
            task.Priority,
            task.AssigneeId,
            task.DueDate,
            task.UpdatedAt), cancellationToken);

        return await GetTaskDetailAsync(task.Id, cancellationToken);
    }

    public async Task<TaskDetailDto> MoveStatusAsync(Guid taskId, TaskStatusMoveRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        TaskRequestValidator.ValidateMoveStatus(request);

        var taskInfo = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new { t.Id, t.ProjectId })
            .FirstOrDefaultAsync(cancellationToken);

        if (taskInfo is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        var canUpdateStatus = await _projectAuthorizationService.CanUpdateTaskStatusAsync(taskId, currentUserId, cancellationToken);
        if (!canUpdateStatus)
        {
            throw new ForbiddenAppException("You do not have permission to update this task status.");
        }

        var now = DateTime.UtcNow;
        var targetIndex = request.TargetOrderIndex;
        var newStatus = request.NewStatus;

        TaskStatusChangedRealtimeDto? statusChangedEvent = null;
        var strategy = _dbContext.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

            var trackedTask = await _dbContext.TaskItems.FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);
            if (trackedTask is null)
            {
                throw new NotFoundAppException("Task not found.");
            }

            var oldStatus = trackedTask.Status;

            if (oldStatus == newStatus)
            {
                var columnTasks = await _dbContext.TaskItems
                    .Where(t => t.ProjectId == trackedTask.ProjectId && t.Status == oldStatus && t.Id != trackedTask.Id)
                    .OrderBy(t => t.OrderIndex)
                    .ThenBy(t => t.CreatedAt)
                    .ThenBy(t => t.Id)
                    .ToListAsync(cancellationToken);

                var clamped = Math.Clamp(targetIndex, 0, columnTasks.Count);
                columnTasks.Insert(clamped, trackedTask);
                ApplyOrder(columnTasks, now);
                trackedTask.UpdatedAt = now;
            }
            else
            {
                var sourceColumnTasks = await _dbContext.TaskItems
                    .Where(t => t.ProjectId == trackedTask.ProjectId && t.Status == oldStatus && t.Id != trackedTask.Id)
                    .OrderBy(t => t.OrderIndex)
                    .ThenBy(t => t.CreatedAt)
                    .ThenBy(t => t.Id)
                    .ToListAsync(cancellationToken);

                var destinationColumnTasks = await _dbContext.TaskItems
                    .Where(t => t.ProjectId == trackedTask.ProjectId && t.Status == newStatus && t.Id != trackedTask.Id)
                    .OrderBy(t => t.OrderIndex)
                    .ThenBy(t => t.CreatedAt)
                    .ThenBy(t => t.Id)
                    .ToListAsync(cancellationToken);

                var clamped = Math.Clamp(targetIndex, 0, destinationColumnTasks.Count);
                destinationColumnTasks.Insert(clamped, trackedTask);

                trackedTask.Status = newStatus;
                trackedTask.UpdatedAt = now;

                ApplyOrder(sourceColumnTasks, now);
                ApplyOrder(destinationColumnTasks, now);

                _dbContext.TaskActivities.Add(new TaskActivity
                {
                    Id = Guid.NewGuid(),
                    TaskId = trackedTask.Id,
                    ProjectId = trackedTask.ProjectId,
                    ActorId = currentUserId,
                    Type = ActivityType.StatusChanged,
                    OldValue = oldStatus.ToString(),
                    NewValue = newStatus.ToString(),
                    CreatedAt = now
                });
            }

            statusChangedEvent = new TaskStatusChangedRealtimeDto(
                trackedTask.Id,
                trackedTask.ProjectId,
                oldStatus,
                trackedTask.Status,
                trackedTask.OrderIndex,
                now);

            await SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        });

        if (statusChangedEvent is not null)
        {
            await _realtimeNotifier.NotifyTaskStatusChangedAsync(statusChangedEvent, cancellationToken);
        }

        return await GetTaskDetailAsync(taskId, cancellationToken);
    }

    public async Task<TaskDetailDto> MoveOrderAsync(Guid taskId, TaskOrderMoveRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        TaskRequestValidator.ValidateMoveOrder(request);

        var taskInfo = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new { t.Id, t.Status })
            .FirstOrDefaultAsync(cancellationToken);

        if (taskInfo is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        return await MoveStatusAsync(taskId, new TaskStatusMoveRequest(taskInfo.Status, request.TargetOrderIndex), currentUserId, cancellationToken);
    }

    public async Task<TaskDetailDto> AssignAsync(Guid taskId, TaskAssignRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        TaskRequestValidator.ValidateAssign(request);

        var task = await _dbContext.TaskItems.FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);
        if (task is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        await EnsureCanManageTasksAsync(task.ProjectId, currentUserId, cancellationToken);

        if (request.AssigneeId.HasValue)
        {
            await EnsureUserCanBeAssignedToProjectAsync(task.ProjectId, request.AssigneeId.Value, cancellationToken);
        }

        if (task.AssigneeId == request.AssigneeId)
        {
            return await GetTaskDetailAsync(task.Id, cancellationToken);
        }

        var oldAssigneeId = task.AssigneeId;
        task.AssigneeId = request.AssigneeId;
        task.UpdatedAt = DateTime.UtcNow;

        _dbContext.TaskActivities.Add(new TaskActivity
        {
            Id = Guid.NewGuid(),
            TaskId = task.Id,
            ProjectId = task.ProjectId,
            ActorId = currentUserId,
            Type = ActivityType.Assigned,
            OldValue = oldAssigneeId?.ToString(),
            NewValue = request.AssigneeId?.ToString(),
            CreatedAt = task.UpdatedAt
        });

        var assignmentNotification = await CreateAssignmentNotificationIfNeededAsync(
            task.Id,
            task.ProjectId,
            task.Title,
            task.AssigneeId,
            currentUserId,
            task.UpdatedAt,
            cancellationToken);

        await SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTaskAssignedAsync(new TaskAssignedRealtimeDto(
            task.Id,
            task.ProjectId,
            oldAssigneeId,
            task.AssigneeId,
            task.UpdatedAt), cancellationToken);

        await PublishNotificationIfNeededAsync(assignmentNotification, cancellationToken);

        return await GetTaskDetailAsync(task.Id, cancellationToken);
    }

    public async Task DeleteAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var taskInfo = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new { t.Id, t.ProjectId, t.Status })
            .FirstOrDefaultAsync(cancellationToken);

        if (taskInfo is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        await EnsureCanManageTasksAsync(taskInfo.ProjectId, currentUserId, cancellationToken);

        TaskDeletedRealtimeDto? deletedEvent = null;
        var strategy = _dbContext.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);

            var trackedTask = await _dbContext.TaskItems.FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);
            if (trackedTask is null)
            {
                throw new NotFoundAppException("Task not found.");
            }

            var projectId = trackedTask.ProjectId;
            var status = trackedTask.Status;
            var deletedTaskId = trackedTask.Id;

            var remaining = await _dbContext.TaskItems
                .Where(t => t.ProjectId == projectId && t.Status == status && t.Id != trackedTask.Id)
                .OrderBy(t => t.OrderIndex)
                .ThenBy(t => t.CreatedAt)
                .ThenBy(t => t.Id)
                .ToListAsync(cancellationToken);

            _dbContext.TaskItems.Remove(trackedTask);
            ApplyOrder(remaining, DateTime.UtcNow);

            deletedEvent = new TaskDeletedRealtimeDto(deletedTaskId, projectId, DateTime.UtcNow);

            await SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        });

        if (deletedEvent is not null)
        {
            await _realtimeNotifier.NotifyTaskDeletedAsync(deletedEvent, cancellationToken);
        }
    }

    private async Task<TaskDetailDto> GetTaskDetailAsync(Guid taskId, CancellationToken cancellationToken)
    {
        var task = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new TaskDetailDto(
                t.Id,
                t.ProjectId,
                t.Project.Name,
                t.Title,
                t.Description,
                t.Status,
                t.Priority,
                t.AssigneeId,
                t.Assignee != null ? t.Assignee.DisplayName : null,
                t.CreatedById,
                t.CreatedBy.DisplayName,
                t.DueDate,
                t.OrderIndex,
                t.CreatedAt,
                t.UpdatedAt))
            .FirstOrDefaultAsync(cancellationToken);

        if (task is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        return task;
    }

    private async Task<Notification?> CreateAssignmentNotificationIfNeededAsync(
        Guid taskId,
        Guid projectId,
        string taskTitle,
        Guid? assigneeId,
        Guid actorId,
        DateTime now,
        CancellationToken cancellationToken)
    {
        if (!assigneeId.HasValue || assigneeId.Value == actorId)
        {
            return null;
        }

        var assigneeIsActive = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == assigneeId.Value && u.IsActive, cancellationToken);

        if (!assigneeIsActive)
        {
            return null;
        }

        var notification = new Notification
        {
            Id = Guid.NewGuid(),
            UserId = assigneeId.Value,
            Type = NotificationType.TaskAssigned,
            Title = "Task assigned to you",
            Message = $"You were assigned to task \"{Truncate(taskTitle, 120)}\".",
            RelatedProjectId = projectId,
            RelatedTaskId = taskId,
            IsRead = false,
            CreatedAt = now
        };

        _dbContext.Notifications.Add(notification);
        return notification;
    }

    private async Task PublishNotificationIfNeededAsync(Notification? notification, CancellationToken cancellationToken)
    {
        if (notification is null)
        {
            return;
        }

        await _realtimeNotifier.NotifyNotificationReceivedAsync(new NotificationReceivedRealtimeDto(
            notification.Id,
            notification.UserId,
            notification.Title,
            notification.CreatedAt), cancellationToken);
    }

    private static void ApplyOrder(List<TaskItem> tasks, DateTime now)
    {
        for (var i = 0; i < tasks.Count; i++)
        {
            if (tasks[i].OrderIndex != i)
            {
                tasks[i].OrderIndex = i;
                tasks[i].UpdatedAt = now;
            }
        }
    }

    private async Task EnsureProjectExistsAsync(Guid projectId, CancellationToken cancellationToken)
    {
        var exists = await _dbContext.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, cancellationToken);
        if (!exists)
        {
            throw new NotFoundAppException("Project not found.");
        }
    }

    private async Task EnsureCanViewProjectAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken)
    {
        var canView = await _projectAuthorizationService.CanViewProjectAsync(projectId, currentUserId, cancellationToken);
        if (!canView)
        {
            throw new ForbiddenAppException("You do not have access to this project.");
        }
    }

    private async Task EnsureCanManageTasksAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken)
    {
        var canManage = await _projectAuthorizationService.CanManageTasksAsync(projectId, currentUserId, cancellationToken);
        if (!canManage)
        {
            throw new ForbiddenAppException("You do not have permission to manage tasks in this project.");
        }
    }

    private async Task EnsureUserCanBeAssignedToProjectAsync(Guid projectId, Guid assigneeId, CancellationToken cancellationToken)
    {
        var assignee = await _dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == assigneeId)
            .Select(u => new { u.Id, u.IsActive })
            .FirstOrDefaultAsync(cancellationToken);

        if (assignee is null)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["assigneeId"] = ["Assignee not found."]
            });
        }

        if (!assignee.IsActive)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["assigneeId"] = ["Assignee is not active."]
            });
        }

        var isProjectMemberOrOwner = await _dbContext.Projects
            .AsNoTracking()
            .Where(p => p.Id == projectId)
            .AnyAsync(p => p.OwnerId == assigneeId || p.Members.Any(m => m.UserId == assigneeId), cancellationToken);

        if (!isProjectMemberOrOwner)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["assigneeId"] = ["Assignee must be a member of the project."]
            });
        }
    }

    private async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictAppException("The task was modified by another request. Refresh and try again.");
        }
    }

    private static void EnsureCurrentUser(Guid currentUserId)
    {
        if (currentUserId == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }
    }

    private static string? NormalizeDescription(string? description)
    {
        if (string.IsNullOrWhiteSpace(description))
        {
            return null;
        }

        return description.Trim();
    }

    private static string? FormatDate(DateTime? value)
    {
        return value?.ToString("O");
    }

    private static string Truncate(string value, int maxLength)
    {
        if (value.Length <= maxLength)
        {
            return value;
        }

        return value[..maxLength];
    }
}
