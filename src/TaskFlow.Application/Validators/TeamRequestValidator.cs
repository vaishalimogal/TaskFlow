using TaskFlow.Application.Common.Exceptions;
using TaskFlow.Application.DTOs.Teams;

namespace TaskFlow.Application.Validators;

public static class TeamRequestValidator
{
    public static void ValidateCreate(TeamCreateRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateName(request.Name, errors);
        ValidateDescription(request.Description, errors);
        ThrowIfErrors(errors);
    }

    public static void ValidateUpdate(TeamUpdateRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateName(request.Name, errors);
        ValidateDescription(request.Description, errors);
        ThrowIfErrors(errors);
    }

    public static void ValidateAddMember(TeamMemberAddRequest request)
    {
        if (request.UserId == Guid.Empty)
        {
            throw new ValidationAppException(new Dictionary<string, string[]>
            {
                ["userId"] = ["UserId is required."]
            });
        }
    }

    private static void ValidateName(string? name, Dictionary<string, string[]> errors)
    {
        if (string.IsNullOrWhiteSpace(name))
        {
            errors["name"] = ["Name is required."];
            return;
        }

        if (name.Trim().Length > 100)
        {
            errors["name"] = ["Name must be at most 100 characters."];
        }
    }

    private static void ValidateDescription(string? description, Dictionary<string, string[]> errors)
    {
        if (description is not null && description.Length > 500)
        {
            errors["description"] = ["Description must be at most 500 characters."];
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
