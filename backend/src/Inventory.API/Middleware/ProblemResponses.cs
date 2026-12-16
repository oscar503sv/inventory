using Inventory.API.Authentication;
using Inventory.Domain.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;

namespace Inventory.API.Middleware;

public static class ProblemResponses
{
    public static Task WriteAsync(HttpContext context, ProblemDetails problem)
    {
        context.Response.StatusCode = problem.Status ?? StatusCodes.Status500InternalServerError;
        Enrich(context, problem);
        return context.Response.WriteAsJsonAsync(problem, options: (System.Text.Json.JsonSerializerOptions?)null,
            contentType: "application/problem+json", cancellationToken: context.RequestAborted);
    }

    public static void Enrich(HttpContext context, ProblemDetails problem)
    {
        problem.Extensions.TryAdd("code", CodeForStatus(problem.Status ?? context.Response.StatusCode));
        problem.Extensions["correlationId"] = context.Items[CurrentUser.CorrelationIdItem];
    }

    internal static string CodeForStatus(int status) => status switch
    {
        StatusCodes.Status400BadRequest => ErrorCodes.ValidationFailed,
        StatusCodes.Status401Unauthorized => ErrorCodes.AuthRequired,
        StatusCodes.Status403Forbidden => ErrorCodes.Forbidden,
        StatusCodes.Status404NotFound => ErrorCodes.NotFound,
        StatusCodes.Status409Conflict => ErrorCodes.Conflict,
        StatusCodes.Status422UnprocessableEntity => ErrorCodes.BusinessRule,
        StatusCodes.Status429TooManyRequests => ErrorCodes.RateLimited,
        StatusCodes.Status503ServiceUnavailable => ErrorCodes.ServiceUnavailable,
        >= 500 => ErrorCodes.Internal,
        _ => ErrorCodes.HttpError
    };

    public static Task WriteStatusAsync(StatusCodeContext status)
        => WriteAsync(status.HttpContext, new ProblemDetails
        {
            Status = status.HttpContext.Response.StatusCode,
            Title = ReasonPhrases.GetReasonPhrase(status.HttpContext.Response.StatusCode)
        });
}
