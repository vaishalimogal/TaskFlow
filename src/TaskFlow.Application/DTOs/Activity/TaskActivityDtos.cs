using TaskFlow.Domain.Enums;

namespace TaskFlow.Application.DTOs.Activity;

public sealed record TaskActivityDto(
    Guid Id,
    Guid TaskId,
    Guid ProjectId,
    Guid ActorId,
    string ActorDisplayName,
    ActivityType Type,
    string? OldValue,
    string? NewValue,
    DateTime CreatedAt);

public sealed record TaskActivityListQuery
{
    public int Page { get; init; } = 1;
    public int PageSize { get; init; } = 20;
}
