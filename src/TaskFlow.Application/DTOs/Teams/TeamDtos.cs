namespace TaskFlow.Application.DTOs.Teams;

public sealed record TeamCreateRequest(string Name, string? Description);

public sealed record TeamUpdateRequest(string Name, string? Description);

public sealed record TeamMemberAddRequest(Guid UserId);

public sealed record TeamMemberDto(
    Guid UserId,
    string DisplayName,
    string Email,
    DateTime JoinedAt);

public sealed record TeamListItemDto(
    Guid Id,
    string Name,
    string? Description,
    DateTime CreatedAt,
    int MemberCount);

public sealed record TeamDetailDto(
    Guid Id,
    string Name,
    string? Description,
    Guid CreatedById,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    IReadOnlyList<TeamMemberDto> Members);
