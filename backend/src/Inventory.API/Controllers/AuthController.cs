using Inventory.API.Authentication;
using Inventory.API.RateLimiting;
using Inventory.Application.Features.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Shared.Contracts.Identity;

namespace Inventory.API.Controllers;

[Route(RefreshCookie.Path)]
public sealed class AuthController(RefreshCookie refreshCookie) : ApiControllerBase
{
    [Authorize]
    [HttpPost("logout")]
    [RequireRefreshCookieHeader]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await Sender.Send(new RevokeSessionsCommand(), ct);
        refreshCookie.Clear(HttpContext);
        return NoContent();
    }

    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimits.PolicyName)]
    [ServiceFilter(typeof(AuthAccountRateLimitFilter))]
    [HttpPost("login")]
    public async Task<ActionResult<AuthResultDto>> Login([FromBody] LoginCommand command, CancellationToken ct)
        => SetSession(await Sender.Send(command, ct));

    [AllowAnonymous]
    [EnableRateLimiting(AuthRateLimits.PolicyName)]
    [ServiceFilter(typeof(AuthAccountRateLimitFilter))]
    [HttpPost("refresh")]
    [RequireRefreshCookieHeader]
    public async Task<ActionResult<AuthResultDto>> Refresh(
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] RefreshTokenRequest? body, CancellationToken ct)
    {
        var token = RefreshCookie.Read(Request, body?.RefreshToken) ?? string.Empty;
        return SetSession(await Sender.Send(new RefreshTokenCommand(token), ct));
    }

    private ActionResult<AuthResultDto> SetSession(AuthSessionResult session)
    {
        refreshCookie.Set(HttpContext, session.RefreshToken, session.RefreshTokenExpiresAtUtc);
        return Ok(session.Response);
    }
}
