using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Inventory.Application.Common.Abstractions;
using Inventory.Application.Features.Auth;
using Inventory.Domain.Common;
using Inventory.Domain.Identity.Events;
using Inventory.Persistence;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Identity;
using Shared.Contracts.Warehouses;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class UserAdministrationTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string Password = "Users#123456";

    private async Task<(HttpClient Client, (string AccessToken, string RefreshToken) Auth)> Login(string? email = null)
    {
        var client = fixture.Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        using var response = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = email ?? TestAdmin.Email,
            password = email is null ? TestAdmin.Password : Password
        });
        response.EnsureSuccessStatusCode();
        var auth = (await response.Content.ReadFromJsonAsync<AuthResultDto>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        return (client, (auth.AccessToken, RefreshCookieHeaders.Token(response)));
    }

    [Fact]
    public async Task Concurrent_refresh_issues_exactly_one_successor()
    {
        var (client, auth) = await Login();
        using var ownedClient = client;
        fixture.RotationGate.Arm();
        var responses = await Task.WhenAll(
            client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken }),
            client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken }));
        try
        {
            var success = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Unauthorized);
            var rotatedToken = RefreshCookieHeaders.Token(success);
            using var scope = fixture.Factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var tokens = scope.ServiceProvider.GetRequiredService<Inventory.Application.Common.Abstractions.IRefreshTokenService>();
            var original = await db.RefreshTokens.SingleAsync(t => t.TokenHash == tokens.Hash(auth.RefreshToken));
            Assert.NotNull(original.RevokedAtUtc);
            Assert.Equal(tokens.Hash(rotatedToken), original.ReplacedByTokenHash);
            Assert.Single(await db.RefreshTokens.Where(t => t.TokenHash == original.ReplacedByTokenHash
                && t.RevokedAtUtc != null).ToListAsync());
            using var next = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = rotatedToken });
            Assert.Equal(HttpStatusCode.Unauthorized, next.StatusCode);
        }
        finally
        {
            foreach (var response in responses) response.Dispose();
        }
    }

    [Fact]
    public async Task Concurrent_admin_revocation_invalidates_any_refresh_successor()
    {
        var (admin, _) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, auth) = await Login(user.Email);
        using var clientLifetime = client;

        fixture.RotationGate.Arm();
        var responses = await Task.WhenAll(
            client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken }),
            admin.DeleteAsync($"/api/v1/users/{user.Id}/sessions"));
        using var refresh = responses[0];
        using var revocation = responses[1];
        Assert.Equal(HttpStatusCode.NoContent, revocation.StatusCode);
        if (refresh.IsSuccessStatusCode)
        {
            var successor = (await refresh.Content.ReadFromJsonAsync<AuthResultDto>())!;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", successor.AccessToken);
            using var retry = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = RefreshCookieHeaders.Token(refresh) });
            Assert.Equal(HttpStatusCode.Unauthorized, retry.StatusCode);
        }
        else
        {
            Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
        }

        using var me = await client.GetAsync("/api/v1/users/me");
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);
    }

    [Fact]
    public async Task Reuse_revokes_all_user_sessions_and_records_security_event()
    {
        var (admin, adminAuth) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, original) = await Login(user.Email);
        using var clientLifetime = client;
        var (other, otherAuth) = await Login(user.Email);
        using var otherLifetime = other;
        using var rotation = await RefreshCookieHeaders.RefreshAsync(client, original.RefreshToken);
        rotation.EnsureSuccessStatusCode();
        var successor = (await rotation.Content.ReadFromJsonAsync<AuthResultDto>())!;
        other.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", successor.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await other.GetAsync("/api/v1/users/me")).StatusCode);
        var correlation = Guid.NewGuid().ToString();
        client.DefaultRequestHeaders.Add("X-Correlation-Id", correlation);
        using var replay = await RefreshCookieHeaders.RefreshAsync(client, original.RefreshToken);
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);
        using var successorAttempt = await RefreshCookieHeaders.RefreshAsync(client, RefreshCookieHeaders.Token(rotation));
        using var otherAttempt = await RefreshCookieHeaders.RefreshAsync(other, otherAuth.RefreshToken);
        Assert.Equal(HttpStatusCode.Unauthorized, successorAttempt.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, otherAttempt.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/users/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await other.GetAsync("/api/v1/users/me")).StatusCode);
        using var unaffected = await RefreshCookieHeaders.RefreshAsync(admin, adminAuth.RefreshToken);
        Assert.Equal(HttpStatusCode.OK, unaffected.StatusCode);

        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.RefreshTokens.AnyAsync(t => t.UserId == user.Id && t.RevokedAtUtc == null));
        var audit = await db.AuditLogs.SingleAsync(a => a.UserId == user.Id && a.Action == "RefreshTokenReuseDetected");
        Assert.Equal(correlation, audit.CorrelationId);
        Assert.Null(audit.OldValues);
        Assert.Null(audit.NewValues);
        using var repeated = await RefreshCookieHeaders.RefreshAsync(client, original.RefreshToken);
        Assert.Equal(HttpStatusCode.Unauthorized, repeated.StatusCode);
    }

    [Fact]
    public async Task Unknown_or_expired_unrotated_tokens_do_not_revoke_other_sessions()
    {
        var (admin, _) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, auth) = await Login(user.Email);
        using var clientLifetime = client;
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var tokens = scope.ServiceProvider.GetRequiredService<Inventory.Application.Common.Abstractions.IRefreshTokenService>();
        var expiredToken = tokens.Generate();
        var now = DateTime.UtcNow;
        db.RefreshTokens.Add(new Inventory.Domain.Identity.RefreshToken(user.Id, expiredToken.TokenHash,
            now.AddDays(-2), now.AddDays(-1)));
        await db.SaveChangesAsync();
        using var unknown = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = "unknown-token" });
        using var expired = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = expiredToken.Token });
        Assert.Equal(HttpStatusCode.Unauthorized, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, expired.StatusCode);
        Assert.False(await db.AuditLogs.AnyAsync(a => a.UserId == user.Id && a.Action == "RefreshTokenReuseDetected"));
        using var valid = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken });
        Assert.Equal(HttpStatusCode.OK, valid.StatusCode);
    }

    private static async Task<UserDto> Create(HttpClient admin)
    {
        var response = await admin.PostAsJsonAsync("/api/v1/users", new
        {
            email = $"{Guid.NewGuid():N}@test.local",
            userName = "user",
            fullName = "Test User",
            password = Password,
            roleIds = Array.Empty<Guid>(),
            hasAllWarehousesAccess = false,
            warehouseScopeIds = Array.Empty<Guid>()
        });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<UserDto>())!;
    }

    [Fact]
    public async Task Access_replacement_applies_roles_overrides_and_scopes_to_existing_tokens()
    {
        var (admin, _) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, _) = await Login(user.Email);
        using var clientLifetime = client;
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/products")).StatusCode);
        var roles = (await admin.GetFromJsonAsync<RoleDto[]>("/api/v1/roles"))!;
        var permissions = (await admin.GetFromJsonAsync<PermissionCatalogItem[]>("/api/v1/permissions"))!;
        var read = permissions.Single(p => p.Code == "products.read").Id;
        var role = roles.Single(r => r.Name == "Viewer").Id;
        var access = new { roleIds = new[] { role }, overrides = Array.Empty<object>(), hasAllWarehousesAccess = true, warehouseIds = Array.Empty<Guid>() };
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync($"/api/v1/users/{user.Id}/access", access)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/products")).StatusCode);
        await SetOverride(admin, user.Id, role, read, 2);
        Assert.DoesNotContain("products.read", (await client.GetFromJsonAsync<CurrentUserDto>("/api/v1/users/me"))!.Permissions);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/products")).StatusCode);
        await SetOverride(admin, user.Id, role, read, 1);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/products")).StatusCode);
        var empty = new { roleIds = Array.Empty<Guid>(), overrides = Array.Empty<object>(), hasAllWarehousesAccess = false, warehouseIds = Array.Empty<Guid>() };
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync($"/api/v1/users/{user.Id}/access", empty)).StatusCode);
        var me = (await client.GetFromJsonAsync<CurrentUserDto>("/api/v1/users/me"))!;
        Assert.Empty(me.Permissions);
        Assert.False(me.HasAllWarehousesAccess);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync($"/api/v1/users/{user.Id}/access", access)).StatusCode);
    }

    private static async Task SetOverride(HttpClient admin, Guid user, Guid role, Guid permission, int type)
    {
        var response = await admin.PutAsJsonAsync($"/api/v1/users/{user}/access", new
        {
            roleIds = new[] { role },
            overrides = new[] { new { permissionId = permission, type } },
            hasAllWarehousesAccess = true,
            warehouseIds = Array.Empty<Guid>()
        });
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task Logout_and_admin_revocation_reject_access_and_refresh_tokens()
    {
        var (admin, _) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, auth) = await Login(user.Email);
        using var lifetime = client;
        using var rotatedResponse = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken });
        rotatedResponse.EnsureSuccessStatusCode();
        var rotated = (await rotatedResponse.Content.ReadFromJsonAsync<AuthResultDto>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", rotated.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/users/me")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/v1/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = RefreshCookieHeaders.Token(rotatedResponse) })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/users/me")).StatusCode);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/users/me")).StatusCode);
        var (other, session) = await Login(user.Email);
        using var otherLifetime = other;
        Assert.Equal(HttpStatusCode.OK, (await other.GetAsync("/api/v1/users/me")).StatusCode);
        using var revocation = await admin.DeleteAsync($"/api/v1/users/{user.Id}/sessions");
        Assert.Equal(HttpStatusCode.NoContent, revocation.StatusCode);
        Assert.False(revocation.Headers.Contains("Set-Cookie"));
        Assert.Equal(HttpStatusCode.Unauthorized, (await other.GetAsync("/api/v1/users/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await other.PostAsJsonAsync("/api/v1/auth/refresh", new { session.RefreshToken })).StatusCode);

        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var audit = await db.AuditLogs.AsNoTracking()
            .Where(a => a.Entity == "User" && a.Action == "Updated" && a.UserId == user.Id)
            .ToListAsync();
        var logoutAudit = Assert.Single(audit);
        Assert.DoesNotContain("SecurityStamp", logoutAudit.OldValues!);
        Assert.DoesNotContain("SecurityStamp", logoutAudit.NewValues!);
    }

    [Fact]
    public async Task Reactivation_does_not_restore_revoked_access_or_refresh()
    {
        var (admin, _) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, auth) = await Login(user.Email);
        using var lifetime = client;
        var path = $"/api/v1/users/{user.Id}";
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync(path, new { user.Email, user.UserName, fullName = "Edited", isActive = false })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/users/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/login", new { user.Email, password = Password })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync(path, new { user.Email, user.UserName, fullName = "Edited", isActive = true })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/users/me")).StatusCode);
        var (newSession, _) = await Login(user.Email);
        using var newSessionLifetime = newSession;
        Assert.Equal("Edited", (await newSession.GetFromJsonAsync<CurrentUserDto>("/api/v1/users/me"))!.FullName);
    }

    [Fact]
    public async Task Warehouse_scopes_can_be_granted_and_removed_and_invalid_overrides_return_400()
    {
        var (admin, _) = await Login();
        using var lifetime = admin;
        var user = await Create(admin);
        var response = await admin.PostAsJsonAsync("/api/v1/warehouses", new
        {
            code = Guid.NewGuid().ToString("N")[..12],
            name = "Scope test",
            address = "A"
        });
        response.EnsureSuccessStatusCode();
        var warehouse = (await response.Content.ReadFromJsonAsync<WarehouseDto>())!;
        var path = $"/api/v1/users/{user.Id}/access";
        var access = new
        {
            roleIds = Array.Empty<Guid>(),
            overrides = Array.Empty<object>(),
            hasAllWarehousesAccess = false,
            warehouseIds = new[] { warehouse.Id }
        };
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync(path, access)).StatusCode);
        Assert.Equal(new[] { warehouse.Id }, (await admin.GetFromJsonAsync<UserAccessDto>(path))!.WarehouseIds);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync(path, access with { warehouseIds = Array.Empty<Guid>() })).StatusCode);
        Assert.Empty((await admin.GetFromJsonAsync<UserAccessDto>(path))!.WarehouseIds);
        var invalid = new
        {
            roleIds = Array.Empty<Guid>(),
            overrides = new[] { new { permissionId = Guid.NewGuid(), type = 99 } },
            hasAllWarehousesAccess = false,
            warehouseIds = Array.Empty<Guid>()
        };
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(path, invalid)).StatusCode);
    }

    [Fact]
    public async Task Profile_update_rejects_invalid_email_duplicates_and_missing_users()
    {
        var (admin, _) = await Login();
        using var lifetime = admin;
        var user = await Create(admin);
        var body = new { email = "invalid", userName = "user", fullName = "Test", isActive = true };
        var path = $"/api/v1/users/{user.Id}";
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(path, body)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync(path, body with { email = TestAdmin.Email })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync($"/api/v1/users/{Guid.NewGuid()}", body with { email = user.Email })).StatusCode);
    }

    [Fact]
    public async Task Expired_refresh_and_anonymous_logout_are_rejected()
    {
        using var anonymous = fixture.Factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsync("/api/v1/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/v1/users/me")).StatusCode);
        var (admin, _) = await Login();
        using var adminLifetime = admin;
        var user = await Create(admin);
        var (client, auth) = await Login(user.Email);
        using var lifetime = client;
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.RefreshTokens.Where(t => t.UserId == user.Id)
            .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.ExpiresAtUtc, DateTime.UtcNow.AddMinutes(-1)));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { auth.RefreshToken })).StatusCode);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Creation_rejects_unknown_warehouse_or_conflicting_global_scope(bool global)
    {
        var (admin, _) = await Login();
        using var lifetime = admin;
        var response = await admin.PostAsJsonAsync("/api/v1/users", new
        {
            email = $"{Guid.NewGuid():N}@test.local",
            userName = "invalid-scope",
            fullName = "Test",
            password = Password,
            roleIds = Array.Empty<Guid>(),
            hasAllWarehousesAccess = global,
            warehouseScopeIds = new[] { Guid.NewGuid() }
        });
        Assert.Equal(global ? HttpStatusCode.BadRequest : HttpStatusCode.NotFound, response.StatusCode);
    }

    [Theory]
    [InlineData("roles")]
    [InlineData("permissions")]
    [InlineData("warehouses")]
    public async Task Unknown_access_references_are_rejected_without_partial_changes(string kind)
    {
        var (admin, _) = await Login();
        using var lifetime = admin;
        var user = await Create(admin);
        var response = await admin.PutAsJsonAsync($"/api/v1/users/{user.Id}/access", new
        {
            roleIds = kind == "roles" ? new[] { Guid.NewGuid() } : Array.Empty<Guid>(),
            overrides = kind == "permissions" ? new[] { new { permissionId = Guid.NewGuid(), type = 1 } } : [],
            hasAllWarehousesAccess = false,
            warehouseIds = kind == "warehouses" ? new[] { Guid.NewGuid() } : Array.Empty<Guid>()
        });
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        var access = (await admin.GetFromJsonAsync<UserAccessDto>($"/api/v1/users/{user.Id}/access"))!;
        Assert.Empty(access.RoleIds);
        Assert.Empty(access.Overrides);
        Assert.Empty(access.WarehouseIds);
    }

    [Fact]
    public async Task Idempotent_access_replacement_emits_no_permission_events()
    {
        var dispatcher = new RecordingDispatcher();
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddSingleton<IDomainEventDispatcher>(dispatcher)));
        using var admin = factory.CreateClient();
        var login = await admin.PostAsJsonAsync("/api/v1/auth/login",
            new { email = TestAdmin.Email, password = TestAdmin.Password });
        login.EnsureSuccessStatusCode();
        var auth = (await login.Content.ReadFromJsonAsync<AuthResultDto>())!;
        admin.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        using var create = await admin.PostAsJsonAsync("/api/v1/users", new
        {
            email = $"{Guid.NewGuid():N}@test.local",
            userName = "idempotent",
            fullName = "Idempotent",
            password = Password,
            roleIds = Array.Empty<Guid>(),
            hasAllWarehousesAccess = false,
            warehouseScopeIds = Array.Empty<Guid>()
        });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var user = (await create.Content.ReadFromJsonAsync<UserDto>())!;
        var roles = (await admin.GetFromJsonAsync<RoleDto[]>("/api/v1/roles"))!;
        var access = new
        {
            roleIds = new[] { roles.Single(r => r.Name == "Viewer").Id },
            overrides = Array.Empty<object>(),
            hasAllWarehousesAccess = true,
            warehouseIds = Array.Empty<Guid>()
        };
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync($"/api/v1/users/{user.Id}/access", access)).StatusCode);
        dispatcher.Clear();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync($"/api/v1/users/{user.Id}/access", access)).StatusCode);
        Assert.Empty(dispatcher.Events);
    }

    [Fact]
    public async Task Creation_returns_201_and_duplicate_email_conflict_does_not_echo_the_address()
    {
        var (admin, _) = await Login();
        using var lifetime = admin;
        var email = $"{Guid.NewGuid():N}@test.local";
        var body = new
        {
            email,
            userName = "duplicate",
            fullName = "Duplicate",
            password = Password,
            roleIds = Array.Empty<Guid>(),
            hasAllWarehousesAccess = false,
            warehouseScopeIds = Array.Empty<Guid>()
        };
        using var first = await admin.PostAsJsonAsync("/api/v1/users", body);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.NotNull(await first.Content.ReadFromJsonAsync<UserDto>());
        using var second = await admin.PostAsJsonAsync("/api/v1/users", body);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        var content = await second.Content.ReadAsStringAsync();
        Assert.Contains("Email is already in use.", content);
        Assert.DoesNotContain(email, content, StringComparison.OrdinalIgnoreCase);
    }

    private sealed class RecordingDispatcher : IDomainEventDispatcher
    {
        public List<IDomainEvent> Events { get; } = [];

        public Task DispatchAsync(IReadOnlyCollection<IDomainEvent> domainEvents, CancellationToken cancellationToken = default)
        {
            Events.AddRange(domainEvents);
            return Task.CompletedTask;
        }

        public void Clear() => Events.Clear();
    }
}
