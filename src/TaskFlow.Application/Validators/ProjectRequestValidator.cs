using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Projects;

namespace TaskFlow.Application.Validators;

public static class ProjectRequestValidator
{
    public static void ValidateCreate(ProjectCreateRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateName(request.Name, errors);
        ValidateDescription(request.Description, errors);
        ValidateTeamId(request.TeamId, errors);
        ValidateDates(request.StartDate, request.EndDate, errors);
        ThrowIfErrors(errors);
    }

    public static void ValidateUpdate(ProjectUpdateRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateName(request.Name, errors);
        ValidateDescription(request.Description, errors);
        ValidateTeamId(request.TeamId, errors);
        ValidateDates(request.StartDate, request.EndDate, errors);
        ThrowIfErrors(errors);
    }

    public static void ValidateAddMember(ProjectMemberAddRequest request)
    {
        if (request.UserId == Guid.Empty)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["userId"] = ["UserId is required."]
            });
        }
    }

    public static ProjectListQuery NormalizeListQuery(ProjectListQuery? query)
    {
        var q = query ?? new ProjectListQuery();
        var page = q.Page < 1 ? 1 : q.Page;
        var pageSize = q.PageSize < 1 ? 20 : q.PageSize;
        if (pageSize > 100)
        {
            pageSize = 100;
        }

        var search = string.IsNullOrWhiteSpace(q.Search) ? null : q.Search.Trim();
        Guid? teamId = q.TeamId;
        if (teamId.HasValue && teamId.Value == Guid.Empty)
        {
            teamId = null;
        }

        return new ProjectListQuery
        {
            Page = page,
            PageSize = pageSize,
            Search = search,
            TeamId = teamId
        };
    }

    private static void ValidateName(string? name, Dictionary<string, string[]> errors)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            errors["name"] = ["Name is required."];
            return;
        }

        if (name.Trim().Length > 150)
        {
            errors["name"] = ["Name must be at most 150 characters."];
        }
    }

    private static void ValidateDescription(string? description, Dictionary<string, string[]> errors)
    {
        if (description is not null && description.Length > 2000)
        {
            errors["description"] = ["Description must be at most 2000 characters."];
        }
    }

    private static void ValidateTeamId(Guid? teamId, Dictionary<string, string[]> errors)
    {
        if (teamId.HasValue && teamId.Value == Guid.Empty)
        {
            errors["teamId"] = ["TeamId must be a valid GUID."];
        }
    }

    private static void ValidateDates(DateOnly? startDate, DateOnly? endDate, Dictionary<string, string[]> errors)
    {
        if (startDate.HasValue && endDate.HasValue && endDate.Value < startDate.Value)
        {
            errors["endDate"] = ["EndDate must be on or after StartDate."];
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
