using System.Net;
using System.Net.Http.Json;
using Inventory.Domain.Identity;
using Inventory.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.EntityFrameworkCore.Migrations.Operations;
using Microsoft.Extensions.DependencyInjection;
using Shared.Authorization;
using Shared.Contracts.Warehouses;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class WarehousePermissionMigrationTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string PreviousMigration = "20261214032457_SessionSecurityAndLifetime";
    private const string WarehouseMigration = "20261216032607_WarehousePermissionsAndCatalogVersions";

    [Fact]
    public async Task Upgrade_grants_existing_roles_the_matching_permissions_and_preserves_existing_rows()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(PreviousMigration);
        Assert.False(await db.Permissions.AnyAsync(p => p.Code.StartsWith("warehouses.")));

        var readName = $"Legacy inventory {Guid.NewGuid():N}";
        var manageName = $"Legacy administrators {Guid.NewGuid():N}";
        var reader = new Role(readName, "");
        var manager = new Role(manageName, "");
        reader.GrantPermission(await PermissionIdAsync(Permissions.Inventory.Read));
        manager.GrantPermission(await PermissionIdAsync(Permissions.Users.Manage));
        db.Roles.AddRange(reader, manager);
        await db.SaveChangesAsync();
        var warehouseVersion = await db.Warehouses.Where(w => w.Id == data.Source).Select(w => w.Version).SingleAsync();
        var productVersion = await db.Products.Where(p => p.Id == data.Product).Select(p => p.Version).SingleAsync();

        await migrator.MigrateAsync();
        Assert.False(db.Database.HasPendingModelChanges());
        var warehouseRead = await PermissionIdAsync(Permissions.Warehouses.Read);
        var warehouseManage = await PermissionIdAsync(Permissions.Warehouses.Manage);
        Assert.True(await db.RolePermissions.AnyAsync(p => p.RoleId == reader.Id && p.PermissionId == warehouseRead));
        Assert.True(await db.RolePermissions.AnyAsync(p => p.RoleId == manager.Id && p.PermissionId == warehouseManage));
        Assert.False(await db.RolePermissions.AnyAsync(p => p.RoleId == reader.Id && p.PermissionId == warehouseManage));
        Assert.False(await db.RolePermissions.AnyAsync(p => p.RoleId == manager.Id && p.PermissionId == warehouseRead));
        Assert.Equal(warehouseVersion, await db.Warehouses.Where(w => w.Id == data.Source).Select(w => w.Version).SingleAsync());
        Assert.Equal(productVersion, await db.Products.Where(p => p.Id == data.Product).Select(p => p.Version).SingleAsync());

        var user = await api.UserAsync([], [data.Source], role: readName, denies: [Permissions.Inventory.Read]);
        using var client = await api.LoginAsync(user);
        using var response = await client.GetAsync("/api/v1/warehouses");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var visible = (await response.Content.ReadFromJsonAsync<WarehouseDto[]>())!;
        Assert.Equal(data.Source, Assert.Single(visible).Id);

        Task<Guid> PermissionIdAsync(string code) => db.Permissions.Where(p => p.Code == code).Select(p => p.Id).SingleAsync();
    }

    [Fact]
    public async Task Allow_and_deny_overrides_survive_upgrade_rollback_and_reapplication()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync(PreviousMigration);
        var legacyCodes = new[] { Permissions.Inventory.Read, Permissions.Users.Manage };
        var allowed = await api.UserAsync(legacyCodes, [data.Source]);
        var denied = await api.UserAsync([], [], global: true, role: RoleDefinitions.Administrator, denies: legacyCodes);
        var ids = new[] { allowed.Id, denied.Id };
        var original = await LoadOverridesAsync();
        Assert.Equal(4, original.Length);

        await migrator.MigrateAsync(WarehouseMigration);
        var firstUpgrade = await LoadOverridesAsync();
        AssertDerivedOverrides(firstUpgrade);

        var migrations = db.GetService<IMigrationsAssembly>();
        var migration = migrations.CreateMigration(migrations.Migrations[WarehouseMigration], db.Database.ProviderName!);
        var seedSql = Assert.IsType<SqlOperation>(Assert.Single(migration.UpOperations));
        await db.Database.ExecuteSqlRawAsync(seedSql.Sql);
        Assert.Equal(firstUpgrade, await LoadOverridesAsync());

        var targetPermissionIds = firstUpgrade.Where(o => !legacyCodes.Contains(o.Code))
            .Select(o => o.PermissionId).Distinct().ToArray();
        await migrator.MigrateAsync(PreviousMigration);
        Assert.DoesNotContain(WarehouseMigration, await db.Database.GetAppliedMigrationsAsync());
        Assert.False(await db.Permissions.AnyAsync(p => p.Code.StartsWith("warehouses.")));
        Assert.False(await db.RolePermissions.AnyAsync(p => targetPermissionIds.Contains(p.PermissionId)));
        Assert.False(await db.UserPermissionOverrides.AnyAsync(p => targetPermissionIds.Contains(p.PermissionId)));
        Assert.Equal(original, await LoadOverridesAsync());

        await migrator.MigrateAsync(WarehouseMigration);
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
        AssertDerivedOverrides(await LoadOverridesAsync());

        const string warehouses = "/api/v1/warehouses";
        var request = new { code = $"W{Guid.NewGuid():N}"[..20], name = "Migrated access", address = "" };
        using var allowedClient = await api.LoginAsync(allowed);
        using var created = await allowedClient.PostAsJsonAsync(warehouses, request);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        using var deniedClient = await api.LoginAsync(denied);
        await OperationalApiData.ProblemAsync(await deniedClient.GetAsync(warehouses), HttpStatusCode.Forbidden, "forbidden");
        await OperationalApiData.ProblemAsync(await deniedClient.PostAsJsonAsync(warehouses, request),
            HttpStatusCode.Forbidden, "forbidden");

        Task<OverrideRow[]> LoadOverridesAsync() =>
            (from assignment in db.UserPermissionOverrides
             join permission in db.Permissions on assignment.PermissionId equals permission.Id
             where ids.Contains(assignment.UserId)
             orderby assignment.UserId, permission.Code
             select new OverrideRow(assignment.Id, assignment.UserId, assignment.PermissionId, permission.Code,
                 assignment.OverrideType)).ToArrayAsync();

        void AssertDerivedOverrides(OverrideRow[] rows)
        {
            Assert.Equal(original, rows.Where(o => legacyCodes.Contains(o.Code)));
            var derived = rows.Where(o => !legacyCodes.Contains(o.Code))
                .Select(o => (o.UserId, o.Code, o.Type)).ToArray();

            Assert.Equal(4, derived.Length);
            Assert.Contains((allowed.Id, Permissions.Warehouses.Read, OverrideType.Allow), derived);
            Assert.Contains((allowed.Id, Permissions.Warehouses.Manage, OverrideType.Allow), derived);
            Assert.Contains((denied.Id, Permissions.Warehouses.Read, OverrideType.Deny), derived);
            Assert.Contains((denied.Id, Permissions.Warehouses.Manage, OverrideType.Deny), derived);
        }
    }

    private sealed record OverrideRow(Guid Id, Guid UserId, Guid PermissionId, string Code, OverrideType Type);
}
