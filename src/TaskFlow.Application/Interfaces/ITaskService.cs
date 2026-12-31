using TaskFlow.Application.DTOs.Tasks;

namespace TaskFlow.Application.Interfaces;

public interface ITaskService
{
    Task<IReadOnlyList<TaskListItemDto>> ListByProjectAsync(Guid projectId, TaskListQuery query, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskDetailDto> GetByIdAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskDetailDto> CreateAsync(Guid projectId, TaskCreateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskDetailDto> UpdateAsync(Guid taskId, TaskUpdateRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskDetailDto> MoveStatusAsync(Guid taskId, TaskStatusMoveRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskDetailDto> MoveOrderAsync(Guid taskId, TaskOrderMoveRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<TaskDetailDto> AssignAsync(Guid taskId, TaskAssignRequest request, Guid currentUserId, CancellationToken cancellationToken = default);
    Task DeleteAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default);
}
