using System.Net;
using System.Net.Http.Json;
using Inventory.Application.Common.Abstractions;
using Inventory.Infrastructure.Security;
using Inventory.Persistence;
using Inventory.Persistence.Seed;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class SessionLifetimeTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [Fact]
    public async Task Rotation_preserves_the_original_start_and_refresh_stops_at_the_configured_limit()
    {
        const int sessionMaxDays = 2;
        var start = DateTime.UtcNow.Date;
        var clock = new ManualClock { UtcNow = start };
        using var factory = fixture.Factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Jwt:SessionMaxDays", sessionMaxDays.ToString());
            builder.ConfigureTestServices(services =>
                services.Replace(ServiceDescriptor.Singleton<IDateTimeProvider>(clock)));
        });
        using var client = factory.CreateClient();
        using var login = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = TestAdmin.Email,
            password = TestAdmin.Password
        });
        login.EnsureSuccessStatusCode();
        var refreshToken = RefreshCookieHeaders.Token(login);

        var cutoff = start.AddDays(sessionMaxDays);
        clock.UtcNow = cutoff.AddSeconds(-1);
        using var rotation = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken });
        rotation.EnsureSuccessStatusCode();
        var successor = RefreshCookieHeaders.Token(rotation);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var tokens = scope.ServiceProvider.GetRequiredService<IRefreshTokenService>();
        var successorHash = tokens.Hash(successor);
        var stored = await db.RefreshTokens.SingleAsync(t => t.TokenHash == successorHash);
        Assert.Equal(start, stored.SessionStartedAtUtc);
        Assert.Equal(clock.UtcNow, stored.CreatedAtUtc);
        Assert.True(stored.IsActive(cutoff));

        clock.UtcNow = cutoff;
        using var rejected = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = successor });
        Assert.Equal(HttpStatusCode.Unauthorized, rejected.StatusCode);
        Assert.Equal("Bearer", Assert.Single(rejected.Headers.WwwAuthenticate).Scheme);
        var problem = (await rejected.Content.ReadFromJsonAsync<ProblemDetails>())!;
        Assert.Equal("Invalid or expired refresh token.", problem.Detail);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(91)]
    public void Invalid_session_lifetime_fails_startup_validation(int days)
    {
        var settings = new JwtOptions { SessionMaxDays = days };
        Assert.Throws<InvalidOperationException>(settings.ValidateSessionLifetime);
    }

    private sealed class ManualClock : IDateTimeProvider
    {
        public DateTime UtcNow { get; set; }
    }
}
