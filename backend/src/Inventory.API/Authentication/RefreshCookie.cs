using Inventory.API.Configuration;

namespace Inventory.API.Authentication;

public sealed class RefreshCookie(IWebHostEnvironment environment, CorsSettings cors)
{
    public const string Name = "refreshToken";
    public const string Path = "/api/v1/auth";

    public static string? Read(HttpRequest request, string? fallback = null)
        => request.Cookies[Name] ?? fallback;

    public void Set(HttpContext context, string token, DateTime expiresAtUtc)
    {
        var options = Options(context.Request);
        options.Expires = expiresAtUtc;
        context.Response.Cookies.Append(Name, token, options);
    }

    public void Clear(HttpContext context) => context.Response.Cookies.Delete(Name, Options(context.Request));

    private CookieOptions Options(HttpRequest request) => new()
    {
        Path = Path,
        HttpOnly = true,
        Secure = request.IsHttps || !environment.IsDevelopment(),
        SameSite = cors.AllowCrossSiteRefreshCookie ? SameSiteMode.None : SameSiteMode.Strict
    };
}
