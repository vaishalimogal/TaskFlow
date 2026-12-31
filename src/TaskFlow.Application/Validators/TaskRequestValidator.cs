using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Tasks;
using TaskFlow.Domain.Enums;

namespace TaskFlow.Application.Validators;

public static class TaskRequestValidator
{
    public static void ValidateCreate(TaskCreateRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateTitle(request.Title, errors);
        ValidateDescription(request.Description, errors);
        ValidatePriority(request.Priority, errors);
        ValidateOptionalUserId(request.AssigneeId, "assigneeId", errors);
        ThrowIfErrors(errors);
    }

    public static void ValidateUpdate(TaskUpdateRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateTitle(request.Title, errors);
        ValidateDescription(request.Description, errors);
        ValidatePriority(request.Priority, errors);
        ThrowIfErrors(errors);
    }

    public static void ValidateMoveStatus(TaskStatusMoveRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (!Enum.IsDefined(request.NewStatus))
        {
            errors["newStatus"] = ["NewStatus is invalid."];
        }

        if (request.TargetOrderIndex < 0)
        {
            errors["targetOrderIndex"] = ["TargetOrderIndex must be greater than or equal to 0."];
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateMoveOrder(TaskOrderMoveRequest request)
    {
        if (request.TargetOrderIndex < 0)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["targetOrderIndex"] = ["TargetOrderIndex must be greater than or equal to 0."]
            });
        }
    }

    public static void ValidateAssign(TaskAssignRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.AssigneeId.HasValue && request.AssigneeId.Value == Guid.Empty)
        {
            errors["assigneeId"] = ["AssigneeId must be a valid GUID."];
        }

        ThrowIfErrors(errors);
    }

    public static TaskListQuery NormalizeListQuery(TaskListQuery? query)
    {
        var q = query ?? new TaskListQuery();
        var search = string.IsNullOrWhiteSpace(q.Search) ? null : q.Search.Trim();
        if (search is not null && search.Length > 200)
        {
            search = search[..200];
        }

        Guid? assigneeId = q.AssigneeId;
        if (assigneeId.HasValue && assigneeId.Value == Guid.Empty)
        {
            assigneeId = null;
        }

        if (q.DueDateFrom.HasValue && q.DueDateTo.HasValue && q.DueDateTo.Value < q.DueDateFrom.Value)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["dueDateTo"] = ["DueDateTo must be on or after DueDateFrom."]
            });
        }

        if (q.Status.HasValue && !Enum.IsDefined(q.Status.Value))
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["status"] = ["Status is invalid."]
            });
        }

        if (q.Priority.HasValue && !Enum.IsDefined(q.Priority.Value))
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["priority"] = ["Priority is invalid."]
            });
        }

        return new TaskListQuery
        {
            Status = q.Status,
            AssigneeId = assigneeId,
            Priority = q.Priority,
            DueDateFrom = q.DueDateFrom,
            DueDateTo = q.DueDateTo,
            Search = search
        };
    }

    private static void ValidateTitle(string? title, Dictionary<string, string[]> errors)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            errors["title"] = ["Title is required."];
            return;
        }

        if (title.Trim().Length > 200)
        {
            errors["title"] = ["Title must be at most 200 characters."];
        }
    }

    private static void ValidateDescription(string? description, Dictionary<string, string[]> errors)
    {
        if (description is not null && description.Length > 4000)
        {
            errors["description"] = ["Description must be at most 4000 characters."];
        }
    }

    private static void ValidatePriority(TaskPriority priority, Dictionary<string, string[]> errors)
    {
        if (!Enum.IsDefined(priority))
        {
            errors["priority"] = ["Priority is invalid."];
        }
    }

    private static void ValidateOptionalUserId(Guid? userId, string fieldName, Dictionary<string, string[]> errors)
    {
        if (userId.HasValue && userId.Value == Guid.Empty)
        {
            errors[fieldName] = [$"{char.ToUpperInvariant(fieldName[0])}{fieldName[1..]} must be a valid GUID."];
        }
    }

    private static void ThrowIfErrors(Dictionary<string, string[]> errors)
    {
        if (errors.Count > 0)
        {
            throw new ValidationAppException(errors);
        }
    }
}
