using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Notifications;
using TaskFlow.Application.Interfaces;
using TaskFlow.Infrastructure.Data;

namespace TaskFlow.Infrastructure.Services;

public sealed class NotificationService : INotificationService
{
    private readonly TaskFlowDbContext _dbContext;

    public NotificationService(TaskFlowDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<IReadOnlyList<NotificationDto>> ListAsync(NotificationListQuery query, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);
        var normalized = NormalizeQuery(query);

        var notifications = _dbContext.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == currentUserId);

        if (normalized.IsRead.HasValue)
        {
            notifications = notifications.Where(n => n.IsRead == normalized.IsRead.Value);
        }

        return await notifications
            .OrderByDescending(n => n.CreatedAt)
            .ThenByDescending(n => n.Id)
            .Skip((normalized.Page - 1) * normalized.PageSize)
            .Take(normalized.PageSize)
            .Select(n => new NotificationDto(
                n.Id,
                n.Type,
                n.Title,
                n.Message,
                n.RelatedProjectId,
                n.RelatedTaskId,
                n.IsRead,
                n.CreatedAt))
            .ToListAsync(cancellationToken);
    }

    public async Task MarkReadAsync(Guid notificationId, Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var notification = await _dbContext.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == currentUserId, cancellationToken);

        if (notification is null)
        {
            throw new NotFoundAppException("Notification not found.");
        }

        if (notification.IsRead)
        {
            return;
        }

        notification.IsRead = true;
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<int> MarkAllReadAsync(Guid currentUserId, CancellationToken cancellationToken = default)
    {
        EnsureCurrentUser(currentUserId);

        var unread = await _dbContext.Notifications
            .Where(n => n.UserId == currentUserId && !n.IsRead)
            .ToListAsync(cancellationToken);

        if (unread.Count == 0)
        {
            return 0;
        }

        foreach (var notification in unread)
        {
            notification.IsRead = true;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return unread.Count;
    }

    private static NotificationListQuery NormalizeQuery(NotificationListQuery? query)
    {
        var q = query ?? new NotificationListQuery();
        var page = q.Page < 1 ? 1 : q.Page;
        var pageSize = q.PageSize < 1 ? 20 : q.PageSize;
        if (pageSize > 100)
        {
            pageSize = 100;
        }

        return new NotificationListQuery
        {
            IsRead = q.IsRead,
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
