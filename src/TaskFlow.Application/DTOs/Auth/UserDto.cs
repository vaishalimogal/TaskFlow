namespace TaskFlow.Application.DTOs.Auth;

public sealed record UserDto(
    Guid Id,
    string Email,
    string DisplayName,
    IReadOnlyList<string> Roles);
