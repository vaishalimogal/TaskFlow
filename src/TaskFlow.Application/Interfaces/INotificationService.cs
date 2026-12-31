using TaskFlow.Application.DTOs.Notifications;

namespace TaskFlow.Application.Interfaces;

public interface INotificationService
{
    Task<IReadOnlyList<NotificationDto>> ListAsync(NotificationListQuery query, Guid currentUserId, CancellationToken cancellationToken = default);
    Task MarkReadAsync(Guid notificationId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<int> MarkAllReadAsync(Guid currentUserId, CancellationToken cancellationToken = default);
}
