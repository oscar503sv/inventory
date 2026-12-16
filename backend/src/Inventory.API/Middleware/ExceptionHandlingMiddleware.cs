using Inventory.Application.Common.Exceptions;
using Inventory.Domain.Common;
using Microsoft.AspNetCore.Mvc;

namespace Inventory.API.Middleware;

/// <summary>Maps domain/application exceptions to RFC 7807 ProblemDetails responses.</summary>
public sealed class ExceptionHandlingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ExceptionHandlingMiddleware> _logger;

    public ExceptionHandlingMiddleware(RequestDelegate next, ILogger<ExceptionHandlingMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (Exception ex) when (!context.Response.HasStarted && !context.RequestAborted.IsCancellationRequested)
        {
            await HandleAsync(context, ex);
        }
    }

    private async Task HandleAsync(HttpContext context, Exception exception)
    {
        var (status, title) = exception switch
        {
            ValidationException => (StatusCodes.Status400BadRequest, "Validation failed"),
            NotFoundException => (StatusCodes.Status404NotFound, "Resource not found"),
            UnauthorizedException => (StatusCodes.Status401Unauthorized, "Unauthorized"),
            ForbiddenAccessException => (StatusCodes.Status403Forbidden, "Forbidden"),
            ConflictException => (StatusCodes.Status409Conflict, "Conflict"),
            DomainException => (StatusCodes.Status422UnprocessableEntity, "Business rule violation"),
            _ => (StatusCodes.Status500InternalServerError, "An unexpected error occurred")
        };

        var (code, details) = exception switch
        {
            UnauthorizedException unauthorized => (unauthorized.Code, null),
            ConflictException conflict => (conflict.Code, conflict.Details),
            DomainException domain => (domain.Code, domain.Details),
            _ => (ProblemResponses.CodeForStatus(status), null)
        };

        if (status == StatusCodes.Status401Unauthorized)
            context.Response.Headers.WWWAuthenticate = "Bearer";

        if (status == StatusCodes.Status500InternalServerError)
            _logger.LogError(exception, "Unhandled exception");
        else
            _logger.LogWarning("Request rejected with {ErrorCode}", code);

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = status == StatusCodes.Status500InternalServerError ? "An unexpected error occurred." : exception.Message
        };

        problem.Extensions["code"] = code;
        if (details is not null)
            problem.Extensions["details"] = details;

        if (exception is ValidationException validation)
            problem.Extensions["errors"] = validation.Errors;

        await ProblemResponses.WriteAsync(context, problem);
    }
}
