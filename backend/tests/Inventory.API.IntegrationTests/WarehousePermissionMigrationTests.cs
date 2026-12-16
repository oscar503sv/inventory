using System.Net;
using System.Net.Http.Json;
using Inventory.Domain.Identity;
using Inventory.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Shared.Authorization;
using Shared.Contracts.Warehouses;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class WarehousePermissionMigrationTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [Fact]
    public async Task Upgrade_grants_existing_roles_the_matching_permissions_and_preserves_existing_rows()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var migrator = db.GetService<IMigrator>();
        await migrator.MigrateAsync("20261214032457_SessionSecurityAndLifetime");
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
}
