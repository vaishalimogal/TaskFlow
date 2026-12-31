using TaskFlow.Domain.Enums;

namespace TaskFlow.Application.DTOs.Tasks;

public sealed record TaskCreateRequest(
    string Title,
    string? Description,
    TaskPriority Priority,
    Guid? AssigneeId,
    DateTime? DueDate);

public sealed record TaskUpdateRequest(
    string Title,
    string? Description,
    TaskPriority Priority,
    DateTime? DueDate);

public sealed record TaskStatusMoveRequest(
    TaskItemStatus NewStatus,
    int TargetOrderIndex);

public sealed record TaskOrderMoveRequest(int TargetOrderIndex);

public sealed record TaskAssignRequest(Guid? AssigneeId);

public sealed record TaskListQuery
{
    public TaskItemStatus? Status { get; init; }
    public Guid? AssigneeId { get; init; }
    public TaskPriority? Priority { get; init; }
    public DateTime? DueDateFrom { get; init; }
    public DateTime? DueDateTo { get; init; }
    public string? Search { get; init; }
}

public sealed record TaskListItemDto(
    Guid Id,
    Guid ProjectId,
    string Title,
    string? Description,
    TaskItemStatus Status,
    TaskPriority Priority,
    Guid? AssigneeId,
    string? AssigneeDisplayName,
    Guid CreatedById,
    string CreatedByDisplayName,
    DateTime? DueDate,
    int OrderIndex,
    DateTime CreatedAt,
    DateTime UpdatedAt);

public sealed record TaskDetailDto(
    Guid Id,
    Guid ProjectId,
    string ProjectName,
    string Title,
    string? Description,
    TaskItemStatus Status,
    TaskPriority Priority,
    Guid? AssigneeId,
    string? AssigneeDisplayName,
    Guid CreatedById,
    string CreatedByDisplayName,
    DateTime? DueDate,
    int OrderIndex,
    DateTime CreatedAt,
    DateTime UpdatedAt);
