using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.Common.Security;
using TaskFlow.Application.DTOs.Activity;
using TaskFlow.Application.Interfaces;

namespace TaskFlow.API.Controllers;

[ApiController]
[Authorize(Policy = AppPolicies.AuthenticatedUser)]
public sealed class TaskActivityController : ControllerBase
{
    private readonly ITaskActivityService _taskActivityService;
    private readonly ICurrentUserService _currentUserService;

    public TaskActivityController(ITaskActivityService taskActivityService, ICurrentUserService currentUserService)
    {
        _taskActivityService = taskActivityService;
        _currentUserService = currentUserService;
    }

    [HttpGet("api/v1/tasks/{taskId:guid}/activity")]
    [ProducesResponseType(typeof(IReadOnlyList<TaskActivityDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<TaskActivityDto>>> ListByTask([FromRoute] Guid taskId, CancellationToken cancellationToken)
    {
        var result = await _taskActivityService.ListByTaskAsync(taskId, GetCurrentUserId(), cancellationToken);
        return Ok(result);
    }

    [HttpGet("api/v1/projects/{projectId:guid}/activity")]
    [ProducesResponseType(typeof(IReadOnlyList<TaskActivityDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<TaskActivityDto>>> ListByProject([FromRoute] Guid projectId, [FromQuery] TaskActivityListQuery query, CancellationToken cancellationToken)
    {
        var result = await _taskActivityService.ListByProjectAsync(projectId, query, GetCurrentUserId(), cancellationToken);
        return Ok(result);
    }

    private Guid GetCurrentUserId()
    {
        var userId = _currentUserService.UserId;
        if (userId is null || userId.Value == Guid.Empty)
        {
            throw new UnauthorizedAppException("Invalid user context.");
        }

        return userId.Value;
    }
}
