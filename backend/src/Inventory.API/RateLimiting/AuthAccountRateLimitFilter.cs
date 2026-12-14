using Inventory.API.Authentication;
using Inventory.Application.Common.Abstractions;
using Inventory.Application.Features.Auth;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Shared.Contracts.Identity;

namespace Inventory.API.RateLimiting;

// Use model binding to avoid parsing the request body a second time.
public sealed class AuthAccountRateLimitFilter(AuthRateLimits limits, IApplicationDbContext db,
    IRefreshTokenService tokens) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var login = context.ActionArguments.Values.OfType<LoginCommand>().FirstOrDefault();
        var email = login?.Email;
        var body = context.ActionArguments.Values.OfType<RefreshTokenRequest>().FirstOrDefault();
        var refreshToken = login is null ? RefreshCookie.Read(context.HttpContext.Request, body?.RefreshToken) : null;
        if (!string.IsNullOrWhiteSpace(refreshToken))
        {
            var hash = tokens.Hash(refreshToken);
            email = await (from token in db.RefreshTokens.AsNoTracking()
                           join user in db.Users.AsNoTracking() on token.UserId equals user.Id
                           where token.TokenHash == hash
                           select user.Email).FirstOrDefaultAsync(context.HttpContext.RequestAborted);
        }

        if (!string.IsNullOrWhiteSpace(email))
        {
            using var lease = limits.AcquireAccount(email);
            if (!lease.IsAcquired)
            {
                await AuthRateLimits.RejectAsync(context.HttpContext, lease);
                return;
            }
        }
        await next();
    }
}
