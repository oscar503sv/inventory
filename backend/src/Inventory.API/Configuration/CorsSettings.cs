namespace Inventory.API.Configuration;

public sealed record CorsSettings(string[] AllowedOrigins, bool AllowCrossSiteRefreshCookie)
{
    public static CorsSettings Load(IConfiguration configuration)
    {
        var section = configuration.GetSection("Cors:AllowedOrigins");
        if (!string.IsNullOrEmpty(section.Value))
            throw new InvalidOperationException("Cors:AllowedOrigins must be an array of HTTP or HTTPS origins.");

        var origins = section.GetChildren().Select(ParseOrigin).Distinct(StringComparer.Ordinal).ToArray();
        return new CorsSettings(origins, configuration.GetValue<bool>("Cors:AllowCrossSiteRefreshCookie"));
    }

    private static string ParseOrigin(IConfigurationSection entry)
    {
        var value = entry.Value;
        var authorityStart = value?.IndexOf("://", StringComparison.Ordinal) ?? -1;
        if (value is null || authorityStart < 0 || value.Contains('*') || !Uri.IsWellFormedUriString(value, UriKind.Absolute)
            || !Uri.TryCreate(value, UriKind.Absolute, out var uri)
            || uri.Scheme is not ("http" or "https") || uri.Host.Length == 0
            || value.AsSpan(authorityStart + 3).IndexOfAny('/', '?', '#') >= 0
            || value.Contains('@'))
            throw new InvalidOperationException($"{entry.Path} must be an HTTP or HTTPS origin with no path, query, fragment, credentials or wildcard.");

        return new UriBuilder(uri) { Host = uri.IdnHost }.Uri.GetLeftPart(UriPartial.Authority);
    }
}
