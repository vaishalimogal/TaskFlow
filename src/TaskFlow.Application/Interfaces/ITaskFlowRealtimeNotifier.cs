using TaskFlow.Application.DTOs.Realtime;

namespace TaskFlow.Application.Interfaces;

public interface ITaskFlowRealtimeNotifier
{
    Task NotifyTaskCreatedAsync(TaskCreatedRealtimeDto payload, CancellationToken cancellationToken = default);
    Task NotifyTaskUpdatedAsync(TaskUpdatedRealtimeDto payload, CancellationToken cancellationToken = default);
    Task NotifyTaskStatusChangedAsync(TaskStatusChangedRealtimeDto payload, CancellationToken cancellationToken = default);
    Task NotifyTaskAssignedAsync(TaskAssignedRealtimeDto payload, CancellationToken cancellationToken = default);
    Task NotifyTaskDeletedAsync(TaskDeletedRealtimeDto payload, CancellationToken cancellationToken = default);
    Task NotifyTaskCommentAddedAsync(TaskCommentAddedRealtimeDto payload, CancellationToken cancellationToken = default);
    Task NotifyNotificationReceivedAsync(NotificationReceivedRealtimeDto payload, CancellationToken cancellationToken = default);
}
