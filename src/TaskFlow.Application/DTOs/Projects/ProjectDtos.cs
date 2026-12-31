namespace TaskFlow.Application.DTOs.Projects;

public sealed record ProjectCreateRequest(
    string Name,
    string? Description,
    Guid? TeamId,
    DateOnly? StartDate,
    DateOnly? EndDate);

public sealed record ProjectUpdateRequest(
    string Name,
    string? Description,
    Guid? TeamId,
    DateOnly? StartDate,
    DateOnly? EndDate);

public sealed record ProjectMemberAddRequest(Guid UserId);

public sealed record ProjectMemberDto(
    Guid UserId,
    string DisplayName,
    string Email,
    DateTime JoinedAt);

public sealed record ProjectListItemDto(
    Guid Id,
    string Name,
    string? Description,
    Guid? TeamId,
    Guid OwnerId,
    string OwnerDisplayName,
    DateOnly? StartDate,
    DateOnly? EndDate,
    DateTime CreatedAt,
    int TotalTasks,
    int DoneTasks);

public sealed record ProjectDetailDto(
    Guid Id,
    string Name,
    string? Description,
    Guid? TeamId,
    string? TeamName,
    Guid OwnerId,
    string OwnerDisplayName,
    DateOnly? StartDate,
    DateOnly? EndDate,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    int TotalTasks,
    int DoneTasks,
    IReadOnlyList<ProjectMemberDto> Members);

public sealed class ProjectListQuery
{
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
    public string? Search { get; set; }
    public Guid? TeamId { get; set; }
}
