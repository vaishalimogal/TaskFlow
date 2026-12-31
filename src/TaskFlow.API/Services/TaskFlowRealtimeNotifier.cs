using Microsoft.AspNetCore.SignalR;
using TaskFlow.API.Hubs;
using TaskFlow.Application.DTOs.Realtime;
using TaskFlow.Application.Interfaces;

namespace TaskFlow.API.Services;

public sealed class TaskFlowRealtimeNotifier : ITaskFlowRealtimeNotifier
{
    private const string TaskCreatedEvent = "taskCreated";
    private const string TaskUpdatedEvent = "taskUpdated";
    private const string TaskStatusChangedEvent = "taskStatusChanged";
    private const string TaskAssignedEvent = "taskAssigned";
    private const string TaskDeletedEvent = "taskDeleted";
    private const string TaskCommentAddedEvent = "taskCommentAdded";
    private const string NotificationReceivedEvent = "notificationReceived";
    private const string ConnectionIdHeaderName = "X-SignalR-ConnectionId";

    private readonly IHubContext<TaskFlowHub> _hubContext;
    private readonly IHttpContextAccessor _httpContextAccessor;

    public TaskFlowRealtimeNotifier(IHubContext<TaskFlowHub> hubContext, IHttpContextAccessor httpContextAccessor)
    {
        _hubContext = hubContext;
        _httpContextAccessor = httpContextAccessor;
    }

    public Task NotifyTaskCreatedAsync(TaskCreatedRealtimeDto payload, CancellationToken cancellationToken = default)
        => PublishToProjectGroupAsync(payload.ProjectId, TaskCreatedEvent, payload, cancellationToken);

    public Task NotifyTaskUpdatedAsync(TaskUpdatedRealtimeDto payload, CancellationToken cancellationToken = default)
        => PublishToProjectGroupAsync(payload.ProjectId, TaskUpdatedEvent, payload, cancellationToken);

    public Task NotifyTaskStatusChangedAsync(TaskStatusChangedRealtimeDto payload, CancellationToken cancellationToken = default)
        => PublishToProjectGroupAsync(payload.ProjectId, TaskStatusChangedEvent, payload, cancellationToken);

    public Task NotifyTaskAssignedAsync(TaskAssignedRealtimeDto payload, CancellationToken cancellationToken = default)
        => PublishToProjectGroupAsync(payload.ProjectId, TaskAssignedEvent, payload, cancellationToken);

    public Task NotifyTaskDeletedAsync(TaskDeletedRealtimeDto payload, CancellationToken cancellationToken = default)
        => PublishToProjectGroupAsync(payload.ProjectId, TaskDeletedEvent, payload, cancellationToken);

    public Task NotifyTaskCommentAddedAsync(TaskCommentAddedRealtimeDto payload, CancellationToken cancellationToken = default)
        => PublishToProjectGroupAsync(payload.ProjectId, TaskCommentAddedEvent, payload, cancellationToken);

    public Task NotifyNotificationReceivedAsync(NotificationReceivedRealtimeDto payload, CancellationToken cancellationToken = default)
        => _hubContext.Clients.User(payload.UserId.ToString()).SendAsync(NotificationReceivedEvent, payload, cancellationToken);

    private Task PublishToProjectGroupAsync<TPayload>(Guid projectId, string eventName, TPayload payload, CancellationToken cancellationToken)
    {
        var group = TaskFlowHub.GroupName(projectId);
        var connectionId = GetOriginConnectionId();
        if (!string.IsNullOrWhiteSpace(connectionId))
        {
            return _hubContext.Clients.GroupExcept(group, [connectionId]).SendAsync(eventName, payload, cancellationToken);
        }

        return _hubContext.Clients.Group(group).SendAsync(eventName, payload, cancellationToken);
    }

    private string? GetOriginConnectionId()
    {
        var headerValue = _httpContextAccessor.HttpContext?.Request.Headers[ConnectionIdHeaderName].FirstOrDefault();
        return string.IsNullOrWhiteSpace(headerValue) ? null : headerValue.Trim();
    }
}
