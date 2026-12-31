using TaskFlow.Domain.Enums;

namespace TaskFlow.Application.DTOs.Notifications;

public sealed record NotificationDto(
    Guid Id,
    NotificationType Type,
    string Title,
    string Message,
    Guid? RelatedProjectId,
    Guid? RelatedTaskId,
    bool IsRead,
    DateTime CreatedAt);

public sealed record NotificationListQuery
{
    public bool? IsRead { get; init; }
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
}

public sealed record MarkNotificationsReadRequest(IReadOnlyList<Guid>? NotificationIds);
