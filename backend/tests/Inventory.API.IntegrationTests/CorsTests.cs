using System.Net;
using Microsoft.AspNetCore.Hosting;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class CorsTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string AllowedOrigin = "https://app.example.test";

    [Theory]
    [InlineData(AllowedOrigin, true)]
    [InlineData("https://untrusted.example.test", false)]
    [InlineData("http://localhost:5173", false)]
    public async Task Preflight_allows_only_configured_origins(string origin, bool isAllowed)
    {
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.UseSetting("Cors:AllowedOrigins:0", AllowedOrigin));
        using var client = factory.CreateClient();
        using var request = Preflight(origin);
        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        if (!isAllowed)
        {
            Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
            Assert.False(response.Headers.Contains("Access-Control-Allow-Credentials"));
            return;
        }

        Assert.Equal(origin, Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.Equal("true", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Credentials")));
        Assert.Contains("POST", response.Headers.GetValues("Access-Control-Allow-Methods"));
        var headers = response.Headers.GetValues("Access-Control-Allow-Headers")
            .SelectMany(value => value.Split(',', StringSplitOptions.TrimEntries)).ToArray();
        Assert.Contains("Authorization", headers, StringComparer.OrdinalIgnoreCase);
        Assert.Contains("Content-Type", headers, StringComparer.OrdinalIgnoreCase);
        Assert.Contains("X-Requested-With", headers, StringComparer.OrdinalIgnoreCase);
        Assert.Contains("X-Correlation-Id", headers, StringComparer.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Empty_allow_list_does_not_enable_cors()
    {
        using var client = fixture.Factory.CreateClient();
        using var request = Preflight("http://localhost:5173");
        using var response = await client.SendAsync(request);
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task Development_allows_vite_origin()
    {
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.UseEnvironment("Development"));
        using var client = factory.CreateClient();
        using var request = Preflight("http://localhost:5173");
        using var response = await client.SendAsync(request);
        Assert.Equal("http://localhost:5173", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.Equal("true", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Credentials")));
    }

    [Fact]
    public async Task Allowed_origin_receives_correlation_headers_on_authenticated_endpoint_rejection()
    {
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.UseSetting("Cors:AllowedOrigins:0", AllowedOrigin));
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/logout");
        request.Headers.Add("Origin", AllowedOrigin);
        request.Headers.Add("X-Correlation-Id", "test-correlation-id");

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(AllowedOrigin, Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.Equal("X-Correlation-Id,Retry-After,Location", Assert.Single(response.Headers.GetValues("Access-Control-Expose-Headers")));
        Assert.Equal("test-correlation-id", Assert.Single(response.Headers.GetValues("X-Correlation-Id")));
    }

    private static HttpRequestMessage Preflight(string origin)
    {
        var request = new HttpRequestMessage(HttpMethod.Options, "/api/v1/auth/refresh");
        request.Headers.Add("Origin", origin);
        request.Headers.Add("Access-Control-Request-Method", "POST");
        request.Headers.Add("Access-Control-Request-Headers", "authorization, content-type, x-requested-with, x-correlation-id");
        return request;
    }
}
