namespace TaskFlow.Application.Common.Exceptions;

public abstract class AppException : Exception
{
    protected AppException(string message, string errorCode, int statusCode)
        : base(message)
    {
        ErrorCode = errorCode;
        StatusCode = statusCode;
    }

    public string ErrorCode { get; }
    public int StatusCode { get; }
}

public sealed class ValidationAppException : AppException
{
    public ValidationAppException(string message)
        : base(message, "validation_error", 400)
    {
        Errors = new Dictionary<string, string[]>();
    }

    public ValidationAppException(IDictionary<string, string[]> errors)
        : base("One or more validation errors occurred.", "validation_error", 400)
    {
        Errors = errors;
    }

    public IDictionary<string, string[]> Errors { get; }
}

public sealed class UnauthorizedAppException : AppException
{
    public UnauthorizedAppException(string message = "Authentication failed.")
        : base(message, "unauthorized", 401)
    {
    }
}

public sealed class ConflictAppException : AppException
{
    public ConflictAppException(string message)
        : base(message, "conflict", 409)
    {
    }
}

public sealed class NotFoundAppException : AppException
{
    public NotFoundAppException(string message)
        : base(message, "not_found", 404)
    {
    }
}

public sealed class ForbiddenAppException : AppException
{
    public ForbiddenAppException(string message = "You do not have permission to perform this action.")
        : base(message, "forbidden", 403)
    {
    }
}
