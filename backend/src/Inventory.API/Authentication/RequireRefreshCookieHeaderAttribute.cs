using Inventory.Domain.Common;
using Inventory.API.Middleware;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Inventory.API.Authentication;

[AttributeUsage(AttributeTargets.Method)]
public sealed class RequireRefreshCookieHeaderAttribute : Attribute, IResourceFilter
{
    public const string HeaderName = "X-Requested-With";

    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        var request = context.HttpContext.Request;
        if (request.Cookies.ContainsKey(RefreshCookie.Name) && request.Headers[HeaderName] != "XMLHttpRequest")
            context.Result = new MissingHeaderResult();
    }

    public void OnResourceExecuted(ResourceExecutedContext context) { }

    private sealed class MissingHeaderResult : IActionResult
    {
        public Task ExecuteResultAsync(ActionContext context)
            => ProblemResponses.WriteAsync(context.HttpContext, new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Forbidden",
                Extensions = { ["code"] = ErrorCodes.RefreshHeaderRequired },
                Detail = "Cookie authentication requires X-Requested-With: XMLHttpRequest."
            });
    }
}
