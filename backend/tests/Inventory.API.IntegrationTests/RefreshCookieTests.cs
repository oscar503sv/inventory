using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Inventory.Application.Common.Abstractions;
using Inventory.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Net.Http.Headers;
using Shared.Contracts.Identity;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class RefreshCookieTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string RefreshPath = "/api/v1/auth/refresh";
    private const string LogoutPath = "/api/v1/auth/logout";

    [Theory]
    [InlineData("http", "Development", false, false)]
    [InlineData("https", "Development", false, true)]
    [InlineData("http", "Testing", false, true)]
    [InlineData("https", "Testing", true, true)]
    public async Task Login_and_cookie_rotation_set_session_attributes(
        string scheme, string environment, bool crossSite, bool isSecure)
    {
        using var factory = fixture.Factory.WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment(environment);
            if (crossSite)
            {
                builder.UseSetting("Cors:AllowedOrigins:0", "https://app.example.test");
                builder.UseSetting("Cors:AllowCrossSiteRefreshCookie", "true");
            }
        });
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri($"{scheme}://localhost"),
            HandleCookies = false
        });
        using var login = await Login(client);
        await AssertSession(factory, login, isSecure, crossSite);

        using var refreshRequest = RefreshCookieHeaders.RefreshRequest(RefreshCookieHeaders.Token(login));
        using var rotation = await client.SendAsync(refreshRequest);
        await AssertSession(factory, rotation, isSecure, crossSite);
        Assert.NotEqual(RefreshCookieHeaders.Token(login), RefreshCookieHeaders.Token(rotation));
    }

    [Fact]
    public async Task Cookie_takes_precedence_and_json_token_is_supported_without_cookie()
    {
        using var client = fixture.Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        using var login = await Login(client);
        var token = RefreshCookieHeaders.Token(login);
        using var invalidCookie = RefreshCookieHeaders.RefreshRequest("unknown-cookie-token");
        invalidCookie.Content = JsonContent.Create(new { refreshToken = token });
        using var rejected = await client.SendAsync(invalidCookie);
        await AssertProblem(rejected, HttpStatusCode.Unauthorized);
        Assert.Equal("Bearer", Assert.Single(rejected.Headers.WwwAuthenticate).Scheme);

        using var validCookie = RefreshCookieHeaders.RefreshRequest(token);
        validCookie.Content = JsonContent.Create(new { refreshToken = "unknown-body-token" });
        using var rotation = await client.SendAsync(validCookie);
        rotation.EnsureSuccessStatusCode();

        using var legacy = await client.PostAsJsonAsync(RefreshPath, new { refreshToken = RefreshCookieHeaders.Token(rotation) });
        legacy.EnsureSuccessStatusCode();
        Assert.NotEqual(RefreshCookieHeaders.Token(rotation), RefreshCookieHeaders.Token(legacy));
    }

    [Fact]
    public async Task Refresh_and_logout_require_csrf_header_and_logout_clears_and_revokes_session()
    {
        using var client = fixture.Factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
        using var login = await Login(client);
        var auth = (await login.Content.ReadFromJsonAsync<AuthResultDto>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);

        using var blockedRefresh = await client.PostAsync(RefreshPath, null);
        await AssertProblem(blockedRefresh, HttpStatusCode.Forbidden);
        using var blockedLogout = await client.PostAsync(LogoutPath, null);
        await AssertProblem(blockedLogout, HttpStatusCode.Forbidden);
        using var incorrectHeader = new HttpRequestMessage(HttpMethod.Post, RefreshPath);
        incorrectHeader.Headers.Add("X-Requested-With", "incorrect");
        using var rejected = await client.SendAsync(incorrectHeader);
        await AssertProblem(rejected, HttpStatusCode.Forbidden);

        client.DefaultRequestHeaders.Add("X-Requested-With", "XMLHttpRequest");
        using var rotated = await client.PostAsync(RefreshPath, null);
        rotated.EnsureSuccessStatusCode();
        using var logout = await client.PostAsync(LogoutPath, null);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        AssertDeletedCookie(logout);

        using var noCookie = await client.PostAsync(RefreshPath, null);
        await AssertProblem(noCookie, HttpStatusCode.BadRequest);
        using var replay = await client.PostAsJsonAsync(RefreshPath, new { refreshToken = RefreshCookieHeaders.Token(rotated) });
        await AssertProblem(replay, HttpStatusCode.Unauthorized);
        using var me = await client.GetAsync("/api/v1/users/me");
        await AssertProblem(me, HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Self_revocation_clears_callers_cookie()
    {
        using var client = fixture.Factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });
        using var login = await Login(client);
        var auth = (await login.Content.ReadFromJsonAsync<AuthResultDto>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);

        using var revocation = await client.DeleteAsync($"/api/v1/users/{auth.UserId}/sessions");
        Assert.Equal(HttpStatusCode.NoContent, revocation.StatusCode);
        AssertDeletedCookie(revocation);
    }

    private static Task<HttpResponseMessage> Login(HttpClient client)
        => client.PostAsJsonAsync("/api/v1/auth/login", new { email = TestAdmin.Email, password = TestAdmin.Password });

    private static async Task AssertSession(WebApplicationFactory<Program> factory, HttpResponseMessage response,
        bool isSecure, bool crossSite)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(string.IsNullOrWhiteSpace(body.GetProperty("accessToken").GetString()));
        Assert.Equal(JsonValueKind.Null, body.GetProperty("refreshToken").ValueKind);
        var cookie = RefreshCookieHeaders.Read(response);
        Assert.True(cookie.HttpOnly);
        Assert.Equal(isSecure, cookie.Secure);
        Assert.Equal(crossSite ? SameSiteMode.None : SameSiteMode.Strict, cookie.SameSite);
        Assert.Equal("/api/v1/auth", cookie.Path.Value);
        Assert.False(cookie.Domain.HasValue);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var tokens = scope.ServiceProvider.GetRequiredService<IRefreshTokenService>();
        var hash = tokens.Hash(RefreshCookieHeaders.Token(response));
        var stored = await db.RefreshTokens.SingleAsync(t => t.TokenHash == hash);
        // Set-Cookie serializes Expires with second precision.
        Assert.Equal(new DateTimeOffset(stored.ExpiresAtUtc).ToUnixTimeSeconds(), cookie.Expires?.ToUnixTimeSeconds());
    }

    private static void AssertDeletedCookie(HttpResponseMessage response)
    {
        var cookie = RefreshCookieHeaders.Read(response);
        Assert.True(string.IsNullOrEmpty(cookie.Value.Value));
        Assert.True(cookie.Expires < DateTimeOffset.UtcNow);
        Assert.Equal("/api/v1/auth", cookie.Path.Value);
        Assert.True(cookie.HttpOnly);
        Assert.True(cookie.Secure);
        Assert.Equal(SameSiteMode.Strict, cookie.SameSite);
    }

    private static async Task AssertProblem(HttpResponseMessage response, HttpStatusCode status)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = (await response.Content.ReadFromJsonAsync<ProblemDetails>())!;
        Assert.Equal((int)status, problem.Status);
        Assert.True(problem.Extensions.ContainsKey("correlationId"));
    }
}
