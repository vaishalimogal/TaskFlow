using TaskFlow.Domain.Enums;

namespace TaskFlow.Application.DTOs.Realtime;

public sealed record TaskCreatedRealtimeDto(
    Guid TaskId,
    Guid ProjectId,
    string Title,
    TaskItemStatus Status,
    TaskPriority Priority,
    Guid? AssigneeId,
    int OrderIndex,
    DateTime OccurredAtUtc);

public sealed record TaskUpdatedRealtimeDto(
    Guid TaskId,
    Guid ProjectId,
    string Title,
    TaskItemStatus Status,
    TaskPriority Priority,
    Guid? AssigneeId,
    DateTime? DueDate,
    DateTime OccurredAtUtc);

public sealed record TaskStatusChangedRealtimeDto(
    Guid TaskId,
    Guid ProjectId,
    TaskItemStatus OldStatus,
    TaskItemStatus NewStatus,
    int OrderIndex,
    DateTime OccurredAtUtc);

public sealed record TaskAssignedRealtimeDto(
    Guid TaskId,
    Guid ProjectId,
    Guid? OldAssigneeId,
    Guid? NewAssigneeId,
    DateTime OccurredAtUtc);

public sealed record TaskDeletedRealtimeDto(
    Guid TaskId,
    Guid ProjectId,
    DateTime OccurredAtUtc);

public sealed record TaskCommentAddedRealtimeDto(
    Guid CommentId,
    Guid TaskId,
    Guid ProjectId,
    Guid AuthorId,
    DateTime OccurredAtUtc);

public sealed record NotificationReceivedRealtimeDto(
    Guid NotificationId,
    Guid UserId,
    string Title,
    DateTime OccurredAtUtc);
