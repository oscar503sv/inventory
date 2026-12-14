using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using Inventory.Application.Common.Abstractions;
using Inventory.Infrastructure.Security;
using Inventory.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Shared.Contracts.Identity;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class SessionMigrationTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [Fact]
    public async Task Upgrade_backfills_legacy_sessions_and_downgrade_preserves_their_rows()
    {
        const string previousMigration = "20261116073942_MovementNumberSequence";
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(previousMigration);

        var userId = await db.Users.Select(u => u.Id).SingleAsync();
        var tokens = scope.ServiceProvider.GetRequiredService<IRefreshTokenService>();
        var (refreshToken, hash) = tokens.Generate();
        var tokenId = Guid.NewGuid();
        var createdAt = DateTime.UtcNow.Date.AddDays(-2);
        var expiresAt = createdAt.AddDays(7);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO refresh_tokens ("Id", "UserId", "TokenHash", "CreatedAtUtc", "ExpiresAtUtc")
            VALUES ({tokenId}, {userId}, {hash}, {createdAt}, {expiresAt});
            """);

        await migrator.MigrateAsync();
        Assert.False(db.Database.HasPendingModelChanges());
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        var stamp = await db.Users.Select(u => u.SecurityStamp).SingleAsync();
        Assert.NotEqual(Guid.Empty, stamp);
        var migrated = await db.RefreshTokens.AsNoTracking().SingleAsync(t => t.Id == tokenId);
        Assert.Equal(createdAt, migrated.SessionStartedAtUtc);
        Assert.Equal(expiresAt, migrated.ExpiresAtUtc);

        using var client = fixture.Factory.CreateClient();
        var jwt = scope.ServiceProvider.GetRequiredService<IOptions<JwtOptions>>().Value;
        var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.SigningKey));
        var unstampedToken = new JwtSecurityToken(jwt.Issuer, jwt.Audience,
            [new Claim(ClaimTypes.NameIdentifier, userId.ToString())], expires: DateTime.UtcNow.AddMinutes(5),
            signingCredentials: new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256));
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            new JwtSecurityTokenHandler().WriteToken(unstampedToken));
        using var legacyAccess = await client.GetAsync("/api/v1/users/me");
        Assert.Equal(HttpStatusCode.Unauthorized, legacyAccess.StatusCode);

        using var refresh = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken });
        refresh.EnsureSuccessStatusCode();
        var auth = (await refresh.Content.ReadFromJsonAsync<AuthResultDto>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        using var currentAccess = await client.GetAsync("/api/v1/users/me");
        Assert.Equal(HttpStatusCode.OK, currentAccess.StatusCode);

        await migrator.MigrateAsync(previousMigration);
        Assert.Equal(userId, await db.Users.Select(u => u.Id).SingleAsync());
        Assert.Equal(createdAt, await db.RefreshTokens.Where(t => t.Id == tokenId).Select(t => t.CreatedAtUtc).SingleAsync());
        var remainingColumns = await db.Database.SqlQuery<int>($"""
            SELECT count(*)::int AS "Value" FROM information_schema.columns
            WHERE table_schema = 'public'
              AND ((table_name = 'users' AND column_name = 'SecurityStamp')
                OR (table_name = 'refresh_tokens' AND column_name = 'SessionStartedAtUtc'))
            """).SingleAsync();
        Assert.Equal(0, remainingColumns);

        await migrator.MigrateAsync();
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
    }
}
