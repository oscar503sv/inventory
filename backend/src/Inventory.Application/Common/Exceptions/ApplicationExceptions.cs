using Inventory.Domain.Common;

namespace Inventory.Application.Common.Exceptions;

/// <summary>A requested resource was not found.</summary>
public sealed class NotFoundException : Exception
{
    public NotFoundException(string message) : base(message) { }

    public static NotFoundException For(string entity, object key)
        => new($"{entity} '{key}' was not found.");
}

/// <summary>The caller is authenticated but not allowed to perform the action (e.g. warehouse scope).</summary>
public sealed class ForbiddenAccessException : Exception
{
    public ForbiddenAccessException(string message = "You are not allowed to perform this action.")
        : base(message) { }
}

/// <summary>The request conflicts with the current state (e.g. duplicate unique value).</summary>
public sealed class ConflictException(string message, string code = ErrorCodes.Conflict, object? details = null)
    : Exception(message)
{
    public string Code { get; } = code;
    public object? Details { get; } = details;

    public static ConflictException Duplicate(string field, string message)
        => new(message, ErrorCodes.Duplicate, new { field });

    public static void EnsureVersion(uint current, uint? requested)
    {
        if (current != requested)
            throw new ConflictException("The resource changed. Reload it before retrying.", ErrorCodes.ConcurrencyConflict);
    }
}

/// <summary>Aggregated input validation failures (one entry per field).</summary>
public sealed class ValidationException : Exception
{
    public IReadOnlyDictionary<string, string[]> Errors { get; }

    public ValidationException(IReadOnlyDictionary<string, string[]> errors)
        : base("One or more validation errors occurred.")
        => Errors = errors;
}

/// <summary>The supplied credentials no longer establish a valid session.</summary>
public sealed class UnauthorizedException(string message, string code = ErrorCodes.AuthRequired) : Exception(message)
{
    public string Code { get; } = code;
}
