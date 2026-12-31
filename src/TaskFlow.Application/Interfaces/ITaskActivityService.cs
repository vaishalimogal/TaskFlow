using TaskFlow.Application.DTOs.Activity;

namespace TaskFlow.Application.Interfaces;

public interface ITaskActivityService
{
    Task<IReadOnlyList<TaskActivityDto>> ListByTaskAsync(Guid taskId, Guid currentUserId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TaskActivityDto>> ListByProjectAsync(Guid projectId, TaskActivityListQuery query, Guid currentUserId, CancellationToken cancellationToken = default);
}
