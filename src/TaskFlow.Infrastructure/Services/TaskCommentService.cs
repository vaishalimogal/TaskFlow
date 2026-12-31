using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Comments;
using TaskFlow.Application.DTOs.Notifications;
using TaskFlow.Application.DTOs.Realtime;
using TaskFlow.Application.Interfaces;
using TaskFlow.Domain.Entities;
using TaskFlow.Domain.Enums;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class TaskCommentService : ITaskCommentService
{
    private readonly TaskFlowDbContext _dbContext;
    private readonly IProjectAuthorizationService _projectAuthorizationService;
    private readonly ITaskFlowRealtimeNotifier _realtimeNotifier;

    public TaskCommentService(
        TaskFlowDbContext dbContext,
        IProjectAuthorizationService projectAuthorizationService,
        ITaskFlowRealtimeNotifier realtimeNotifier)
    {
        _dbContext = dbContext;
        _projectAuthorizationService = projectAuthorizationService;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<IReadOnlyList<TaskCommentDto>> ListByTaskAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default)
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

        return await _dbContext.TaskComments
            .AsNoTracking()
            .Where(c => c.TaskId == taskId)
            .OrderBy(c => c.CreatedAt)
            .ThenBy(c => c.Id)
            .Select(c => new TaskCommentDto(
                c.Id,
                c.TaskId,
                c.AuthorId,
                c.Author.DisplayName,
                c.Body,
                c.CreatedAt))
            .ToListAsync(cancellationToken);
    }

    public async Task<TaskCommentDto> CreateAsync(Guid taskId, TaskCommentCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        ValidateCreateRequest(request);

        var task = await _dbContext.TaskItems
            .AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new { t.Id, t.ProjectId, t.Title, t.AssigneeId })
            .FirstOrDefaultAsync(cancellationToken);

        if (task is null)
        {
            throw new NotFoundAppException("Task not found.");
        }

        var canComment = await _projectAuthorizationService.CanCommentOnTaskAsync(taskId, currentUserId, cancellationToken);
        if (!canComment)
        {
            throw new ForbiddenAppException("You do not have permission to comment on this task.");
        }

        var projectOwnerId = await _dbContext.Projects
            .AsNoTracking()
            .Where(p => p.Id == task.ProjectId)
            .Select(p => p.OwnerId)
            .FirstOrDefaultAsync(cancellationToken);

        if (projectOwnerId == Guid.Empty)
        {
            throw new NotFoundAppException("Project not found.");
        }

        var now = DateTime.UtcNow;
        var comment = new TaskComment
        {
            Id = Guid.NewGuid(),
            TaskId = task.Id,
            AuthorId = currentUserId,
            Body = request.Body.Trim(),
            CreatedAt = now
        };

        _dbContext.TaskComments.Add(comment);
        _dbContext.TaskActivities.Add(new TaskActivity
        {
            Id = Guid.NewGuid(),
            TaskId = task.Id,
            ProjectId = task.ProjectId,
            ActorId = currentUserId,
            Type = ActivityType.CommentAdded,
            OldValue = null,
            NewValue = Truncate(comment.Body, 500),
            CreatedAt = now
        });

        var recipientIds = await ResolveCommentNotificationRecipientsAsync(task.AssigneeId, projectOwnerId, currentUserId, cancellationToken);
        var notifications = recipientIds
            .Select(recipientId => new Notification
            {
                Id = Guid.NewGuid(),
                UserId = recipientId,
                Type = NotificationType.TaskCommentAdded,
                Title = "New task comment",
                Message = $"A new comment was added to task \"{Truncate(task.Title, 120)}\".",
                RelatedProjectId = task.ProjectId,
                RelatedTaskId = task.Id,
                IsRead = false,
                CreatedAt = now
            })
            .ToList();

        if (notifications.Count > 0)
        {
            _dbContext.Notifications.AddRange(notifications);
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        await _realtimeNotifier.NotifyTaskCommentAddedAsync(new TaskCommentAddedRealtimeDto(
            comment.Id,
            task.Id,
            task.ProjectId,
            currentUserId,
            now), cancellationToken);

        foreach (var notification in notifications)
        {
            await _realtimeNotifier.NotifyNotificationReceivedAsync(new NotificationReceivedRealtimeDto(
                notification.Id,
                notification.UserId,
                notification.Title,
                notification.CreatedAt), cancellationToken);
        }

        var authorDisplayName = await _dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == currentUserId)
            .Select(u => u.DisplayName)
            .FirstOrDefaultAsync(cancellationToken) ?? string.Empty;

        return new TaskCommentDto(
            comment.Id,
            comment.TaskId,
            comment.AuthorId,
            authorDisplayName,
            comment.Body,
            comment.CreatedAt);
    }

    private async Task EnsureCanViewProjectAsync(Guid projectId, Guid currentUserId, CancellationToken cancellationToken)
    {
        var canView = await _projectAuthorizationService.CanViewProjectAsync(projectId, currentUserId, cancellationToken);
        if (!canView)
        {
            throw new ForbiddenAppException("You do not have access to this project.");
        }
    }

    private async Task<List<Guid>> ResolveCommentNotificationRecipientsAsync(Guid? assigneeId, Guid projectOwnerId, Guid actorId, CancellationToken cancellationToken)
    {
        var candidates = new HashSet<Guid>();
        if (assigneeId.HasValue && assigneeId.Value != actorId)
        {
            candidates.Add(assigneeId.Value);
        }

        if (projectOwnerId != actorId)
        {
            candidates.Add(projectOwnerId);
        }

        if (candidates.Count == 0)
        {
            return [];
        }

        return await _dbContext.Users
            .AsNoTracking()
            .Where(u => candidates.Contains(u.Id) && u.IsActive)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);
    }

    private static void ValidateCreateRequest(TaskCommentCreateRequest request)
    {
        var errors = new Dictionary<string, string[]>();

        if (string.IsNullOrWhiteSpace(request.Body))
        {
            errors["body"] = ["Comment body is required."];
        }
        else if (request.Body.Trim().Length > 2000)
        {
            errors["body"] = ["Comment body must be at most 2000 characters."];
        }

        if (errors.Count > 0)
        {
            throw new ValidationAppException(errors);
        }
    }

    private static void EnsureCurrentUser(Guid currentUserId)
    {
        if (currentUserId == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }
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
