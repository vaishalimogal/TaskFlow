using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.Common.Security;
using TaskFlow.Application.DTOs.Comments;
using TaskFlow.Application.Interfaces;

namespace TaskFlow.API.Controllers;

[ApiController]
[Route("api/v1/tasks/{taskId:guid}/comments")]
[Authorize(Policy = AppPolicies.AuthenticatedUser)]
public sealed class TaskCommentsController : ControllerBase
{
    private readonly ITaskCommentService _taskCommentService;
    private readonly ICurrentUserService _currentUserService;

    public TaskCommentsController(ITaskCommentService taskCommentService, ICurrentUserService currentUserService)
    {
        _taskCommentService = taskCommentService;
        _currentUserService = currentUserService;
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<TaskCommentDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<TaskCommentDto>>> List([FromRoute] Guid taskId, CancellationToken cancellationToken)
    {
        var result = await _taskCommentService.ListByTaskAsync(taskId, GetCurrentUserId(), cancellationToken);
        return Ok(result);
    }

    [HttpPost]
    [ProducesResponseType(typeof(TaskCommentDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<TaskCommentDto>> Create([FromRoute] Guid taskId, [FromBody] TaskCommentCreateRequest request, CancellationToken cancellationToken)
    {
        var result = await _taskCommentService.CreateAsync(taskId, request, GetCurrentUserId(), cancellationToken);
        return StatusCode(StatusCodes.Status201Created, result);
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
