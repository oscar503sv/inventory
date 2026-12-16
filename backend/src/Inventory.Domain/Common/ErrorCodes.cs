namespace Inventory.Domain.Common;

public static class ErrorCodes
{
    public const string ValidationFailed = "validation.failed";
    public const string AuthRequired = "auth.required";
    public const string InvalidCredentials = "auth.invalid_credentials";
    public const string InvalidRefreshToken = "auth.invalid_refresh_token";
    public const string RefreshHeaderRequired = "auth.refresh_header_required";
    public const string Forbidden = "forbidden";
    public const string NotFound = "not_found";
    public const string Conflict = "conflict";
    public const string Duplicate = "conflict.duplicate";
    public const string ConcurrencyConflict = "concurrency.conflict";
    public const string IdempotencyKeyConflict = "idempotency.key_conflict";
    public const string IdempotencyInProgress = "idempotency.in_progress";
    public const string InsufficientStock = "stock.insufficient";
    public const string WarehouseInactive = "warehouse.inactive";
    public const string WarehouseHasStock = "warehouse.has_stock";
    public const string BusinessRule = "business_rule";
    public const string RateLimited = "rate_limited";
    public const string ServiceUnavailable = "service_unavailable";
    public const string HttpError = "http_error";
    public const string Internal = "internal";
}
