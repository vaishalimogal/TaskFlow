using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using TaskFlow.Application.Interfaces;

namespace TaskFlow.API.Hubs;

[Authorize]
public sealed class TaskFlowHub : Hub
{
    private readonly IProjectAuthorizationService _projectAuthorizationService;

    public TaskFlowHub(IProjectAuthorizationService projectAuthorizationService)
    {
        _projectAuthorizationService = projectAuthorizationService;
    }

    public async Task JoinProject(Guid projectId)
    {
        var userId = GetUserId();
        if (projectId == Guid.Empty || userId == Guid.Empty)
        {
            throw new HubException("Invalid request.");
        }

        var canView = await _projectAuthorizationService.CanViewProjectAsync(projectId, userId, Context.ConnectionAborted);
        if (!canView)
        {
            throw new HubException("Forbidden.");
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, GroupName(projectId), Context.ConnectionAborted);
    }

    public Task LeaveProject(Guid projectId)
    {
        if (projectId == Guid.Empty)
        {
            throw new HubException("Invalid request.");
        }

        return Groups.RemoveFromGroupAsync(Context.ConnectionId, GroupName(projectId), Context.ConnectionAborted);
    }

    internal static string GroupName(Guid projectId) => $"project:{projectId}";

    private Guid GetUserId()
    {
        var value = Context.User?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Context.User?.FindFirstValue("sub");
        return Guid.TryParse(value, out var userId) ? userId : Guid.Empty;
    }
}
