namespace TaskFlow.Application.Interfaces;

public interface IProjectAuthorizationService
{
    Task<bool> CanViewProjectAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default);
    Task<bool> CanManageProjectAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default);
    Task<bool> CanManageTasksAsync(Guid projectId, Guid userId, CancellationToken cancellationToken = default);
    Task<bool> CanUpdateTaskStatusAsync(Guid taskId, Guid userId, CancellationToken cancellationToken = default);
    Task<bool> CanCommentOnTaskAsync(Guid taskId, Guid userId, CancellationToken cancellationToken = default);
}
