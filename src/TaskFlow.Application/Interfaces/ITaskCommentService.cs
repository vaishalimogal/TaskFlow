using TaskFlow.Application.DTOs.Comments;

namespace TaskFlow.Application.Interfaces;

public interface ITaskCommentService
{
    Task<IReadOnlyList<TaskCommentDto>> ListByTaskAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskCommentDto> CreateAsync(Guid taskId, TaskCommentCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
}
