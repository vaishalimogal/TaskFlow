namespace TaskFlow.Application.DTOs.Comments;

public sealed record TaskCommentCreateRequest(string Body);

public sealed record TaskCommentDto(
    Guid Id,
    Guid TaskId,
    Guid AuthorId,
    string AuthorDisplayName,
    string Body,
    DateTime CreatedAt);
