namespace Inventory.Domain.Common;

/// <summary>Raised when a domain invariant or business rule is violated.</summary>
public sealed class DomainException(string message, string code = ErrorCodes.BusinessRule, object? details = null)
    : Exception(message)
{
    public string Code { get; } = code;
    public object? Details { get; } = details;
}
