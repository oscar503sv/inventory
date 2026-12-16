using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Inventory.Application.Features.Inventory;
using Inventory.Domain.Inventory;
using Inventory.Domain.Warehouses;
using Inventory.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shared.Authorization;
using Shared.Contracts.Warehouses;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class WarehouseAdministrationTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string Warehouses = "/api/v1/warehouses";

    [Fact]
    public async Task Scoped_creator_receives_location_and_access_without_users_manage()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        var user = await api.UserAsync([Permissions.Warehouses.Manage, Permissions.Warehouses.Read], []);
        using var client = await api.LoginAsync(user);
        Assert.Empty((await client.GetFromJsonAsync<WarehouseDto[]>(Warehouses))!);

        using var response = await client.PostAsJsonAsync(Warehouses, NewWarehouse());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var created = (await response.Content.ReadFromJsonAsync<WarehouseDto>())!;
        Assert.Equal(WarehousePath(created.Id), response.Headers.Location?.AbsolutePath);
        Assert.Equal(created, await client.GetFromJsonAsync<WarehouseDto>(response.Headers.Location));
        Assert.Equal(created, Assert.Single((await client.GetFromJsonAsync<WarehouseDto[]>(Warehouses))!));
        await AssertOutOfScopeAsync(client, data.Destination, created.Version);

        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(created.Id, await db.WarehouseScopes.Where(s => s.UserId == user.Id).Select(s => s.WarehouseId).SingleAsync());
    }

    [Fact]
    public async Task Global_creator_receives_no_scope_row()
    {
        var api = new OperationalApiData(fixture.Factory);
        var user = await api.UserAsync([Permissions.Warehouses.Manage, Permissions.Inventory.Read], [], global: true);
        using var client = await api.LoginAsync(user);
        using var response = await client.PostAsJsonAsync(Warehouses, NewWarehouse());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.WarehouseScopes.AnyAsync(s => s.UserId == user.Id));
    }

    [Theory]
    [InlineData(Permissions.Inventory.Read)]
    [InlineData(Permissions.Warehouses.Read)]
    [InlineData(Permissions.Users.Manage)]
    public async Task Read_permissions_allow_scoped_reads_and_each_write_requires_warehouse_manage(string permission)
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        var user = await api.UserAsync([permission], [data.Source]);
        using var client = await api.LoginAsync(user);
        if (permission == Permissions.Users.Manage)
        {
            await OperationalApiData.ProblemAsync(await client.GetAsync(Warehouses), HttpStatusCode.Forbidden, "forbidden");
            await OperationalApiData.ProblemAsync(await client.GetAsync(WarehousePath(data.Source)), HttpStatusCode.Forbidden, "forbidden");
        }
        else
        {
            var visible = Assert.Single((await client.GetFromJsonAsync<WarehouseDto[]>(Warehouses))!);
            Assert.Equal(data.Source, visible.Id);
            Assert.Equal(visible, await client.GetFromJsonAsync<WarehouseDto>(WarehousePath(data.Source)));
            await OperationalApiData.ProblemAsync(await client.GetAsync(WarehousePath(data.Destination)), HttpStatusCode.Forbidden, "forbidden");
        }
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(Warehouses, NewWarehouse()),
            HttpStatusCode.Forbidden, "forbidden");
        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(WarehousePath(data.Source), new { name = "Updated", address = "", version = 1 }),
            HttpStatusCode.Forbidden, "forbidden");
        foreach (var action in new[] { "activate", "deactivate" })
            await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(WarehousePath(data.Source) + "/" + action, new { version = 1 }),
                HttpStatusCode.Forbidden, "forbidden");
    }

    [Fact]
    public async Task Update_and_status_transitions_require_version_and_audit_only_actual_changes()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var client = await api.LoginAsync();
        var path = WarehousePath(data.Source);
        var original = (await client.GetFromJsonAsync<WarehouseDto>(path))!;

        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(path, new { name = "Updated", address = "" }),
            HttpStatusCode.BadRequest, "validation.failed");
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(path + "/deactivate", new { }), HttpStatusCode.BadRequest, "validation.failed");

        using var update = await client.PutAsJsonAsync(path, new { name = "Updated", address = "Address", original.Version });
        update.EnsureSuccessStatusCode();
        var updated = (await update.Content.ReadFromJsonAsync<WarehouseDto>())!;
        Assert.NotEqual(original.Version, updated.Version);
        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(path, new { name = "Stale", address = "", original.Version }),
            HttpStatusCode.Conflict, "concurrency.conflict");
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(path + "/deactivate", new { original.Version }),
            HttpStatusCode.Conflict, "concurrency.conflict");

        var inactive = await ChangeStatusAsync(client, path, "deactivate", updated.Version);
        Assert.Equal("Inactive", inactive.Status);
        Assert.NotEqual(updated.Version, inactive.Version);
        Assert.Equal(inactive, await ChangeStatusAsync(client, path, "deactivate", updated.Version));

        var active = await ChangeStatusAsync(client, path, "activate", inactive.Version);
        Assert.Equal("Active", active.Status);
        Assert.NotEqual(inactive.Version, active.Version);
        Assert.Equal(active, await ChangeStatusAsync(client, path, "activate", inactive.Version));

        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = JsonSerializer.Serialize(new { Id = data.Source });
        var audit = await db.AuditLogs.Where(e => e.Entity == "Warehouse" && e.Action == "Updated" &&
            EF.Functions.JsonContains(e.NewValues!, id)).ToListAsync();
        var changes = audit.Select(e => (From: ReadStatus(e.OldValues!), To: ReadStatus(e.NewValues!))).ToArray();
        Assert.Equal(3, changes.Length);
        Assert.Single(changes, change => change == (WarehouseStatus.Active, WarehouseStatus.Inactive));
        Assert.Single(changes, change => change == (WarehouseStatus.Inactive, WarehouseStatus.Active));

        await OperationalApiData.ProblemAsync(await client.GetAsync(WarehousePath(Guid.NewGuid())), HttpStatusCode.NotFound, "not_found");
    }

    [Theory]
    [InlineData("activate")]
    [InlineData("deactivate")]
    public async Task Changing_status_of_missing_warehouse_returns_not_found_for_global_user(string action)
    {
        var api = new OperationalApiData(fixture.Factory);
        var global = await api.UserAsync([Permissions.Warehouses.Manage], [], global: true);
        using var client = await api.LoginAsync(global);
        await OperationalApiData.ProblemAsync(
            await client.PostAsJsonAsync($"{WarehousePath(Guid.NewGuid())}/{action}", new { version = 1 }),
            HttpStatusCode.NotFound, "not_found");
    }

    [Fact]
    public async Task Put_conflicts_when_status_changes_after_it_reads_the_warehouse()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        const string editedName = "Concurrent warehouse edit";
        var pause = new SavePause(db => db.ChangeTracker.Entries<Warehouse>().Any(e =>
            e.Entity.Id == data.Source && e.Entity.Name == editedName && e.State == EntityState.Modified));
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddDbContext<AppDbContext>(options => options.AddInterceptors(pause))));
        using var client = await new OperationalApiData(factory).LoginAsync();
        var path = WarehousePath(data.Source);
        var original = (await client.GetFromJsonAsync<WarehouseDto>(path))!;
        var pending = client.PutAsJsonAsync(path, new { name = editedName, address = "Updated address", original.Version });
        WarehouseDto inactive;
        try
        {
            await pause.Reached;
            inactive = await ChangeStatusAsync(client, path, "deactivate", original.Version);
        }
        finally
        {
            pause.Release();
        }

        await OperationalApiData.ProblemAsync(await pending, HttpStatusCode.Conflict, "concurrency.conflict");
        Assert.Equal("Inactive", inactive.Status);
        Assert.Equal(original.Name, inactive.Name);
        Assert.Equal(original.Address, inactive.Address);
        Assert.NotEqual(original.Version, inactive.Version);
        Assert.Equal(inactive, await client.GetFromJsonAsync<WarehouseDto>(path));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Cannot_deactivate_with_stock_including_fully_reserved_stock(bool reserve)
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var client = await api.LoginAsync();
        await OperationalApiData.MoveAsync(client, data, "entries", 5);
        if (reserve)
        {
            using var scope = fixture.Factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stock = await db.Stocks.SingleAsync(s => s.ProductId == data.Product && s.WarehouseId == data.Source);
            stock.Reserve(5);
            await db.SaveChangesAsync();
        }
        var path = WarehousePath(data.Source);
        var warehouse = (await client.GetFromJsonAsync<WarehouseDto>(path))!;
        var problem = await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(path + "/deactivate", new { warehouse.Version }),
            HttpStatusCode.Conflict, "warehouse.has_stock");
        Assert.Equal(data.Source, Assert.IsType<JsonElement>(problem.Extensions["details"]).GetProperty("warehouseId").GetGuid());
        Assert.Equal(warehouse, await client.GetFromJsonAsync<WarehouseDto>(path));
    }

    [Fact]
    public async Task New_entry_and_transfer_into_a_deactivated_warehouse_fail()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var client = await api.LoginAsync();
        var path = WarehousePath(data.Destination);
        var warehouse = (await client.GetFromJsonAsync<WarehouseDto>(path))!;
        await OperationalApiData.MoveAsync(client, data, "entries", 4);
        await ChangeStatusAsync(client, path, "deactivate", warehouse.Version);
        MovementLineInput[] lines = [new(data.Product, 1)];
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync("/api/v1/inventory/entries",
            new CreateEntryCommand(data.Destination, lines, IdempotencyKey: Guid.NewGuid())),
            HttpStatusCode.UnprocessableEntity, "warehouse.inactive");
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync("/api/v1/inventory/transfers",
            new CreateTransferCommand(data.Source, data.Destination, lines, IdempotencyKey: Guid.NewGuid())),
            HttpStatusCode.UnprocessableEntity, "warehouse.inactive");
    }

    [Fact]
    public async Task Deactivation_waits_for_an_entry_already_writing_stock()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        var pause = new SavePause(db => db.ChangeTracker.Entries<InventoryMovement>().Any(e => e.State == EntityState.Added));
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddDbContext<AppDbContext>(options => options.AddInterceptors(pause))));
        using var client = await new OperationalApiData(factory).LoginAsync();
        var path = WarehousePath(data.Source);
        var warehouse = (await client.GetFromJsonAsync<WarehouseDto>(path))!;
        var movement = OperationalApiData.MoveAsync(client, data, "entries", 5);
        Task<HttpResponseMessage> deactivation;
        try
        {
            await pause.Reached;
            deactivation = client.PostAsJsonAsync(path + "/deactivate", new { warehouse.Version });
        }
        finally
        {
            pause.Release();
        }

        await movement;
        await OperationalApiData.ProblemAsync(await deactivation, HttpStatusCode.Conflict, "warehouse.has_stock");
    }

    [Fact]
    public async Task Warehouse_validation_and_duplicate_errors_include_stable_codes()
    {
        var api = new OperationalApiData(fixture.Factory);
        using var client = await api.LoginAsync();
        var body = NewWarehouse();
        using var created = await client.PostAsJsonAsync(Warehouses, body);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var warehouse = (await created.Content.ReadFromJsonAsync<WarehouseDto>())!;
        var duplicate = await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(Warehouses, body),
            HttpStatusCode.Conflict, "conflict.duplicate");
        Assert.Equal("code", Assert.IsType<JsonElement>(duplicate.Extensions["details"]).GetProperty("field").GetString());
        using var sameName = await client.PostAsJsonAsync(Warehouses, new { NewWarehouse().Code, body.Name, body.Address });
        Assert.Equal(HttpStatusCode.Created, sameName.StatusCode);

        var address = new string('a', 513);
        var createError = await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(Warehouses,
            new { NewWarehouse().Code, body.Name, address }), HttpStatusCode.BadRequest, "validation.failed");
        Assert.True(Assert.IsType<JsonElement>(createError.Extensions["errors"]).TryGetProperty("Address", out _));
        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(WarehousePath(warehouse.Id),
            new { body.Name, address, warehouse.Version }), HttpStatusCode.BadRequest, "validation.failed");
        var bindingError = await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(WarehousePath(warehouse.Id),
            new { body.Name, body.Address, version = "invalid" }), HttpStatusCode.BadRequest, "validation.failed");
        Assert.Equal(JsonValueKind.Object, Assert.IsType<JsonElement>(bindingError.Extensions["errors"]).ValueKind);
    }

    private static async Task AssertOutOfScopeAsync(HttpClient client, Guid id, uint version)
    {
        var path = WarehousePath(id);
        await OperationalApiData.ProblemAsync(await client.GetAsync(path), HttpStatusCode.Forbidden, "forbidden");
        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(path, new { name = "Out of scope", address = "", version }),
            HttpStatusCode.Forbidden, "forbidden");
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(path + "/deactivate", new { version }),
            HttpStatusCode.Forbidden, "forbidden");
    }

    private static async Task<WarehouseDto> ChangeStatusAsync(HttpClient client, string path, string action, uint version)
    {
        using var response = await client.PostAsJsonAsync(path + "/" + action, new { version });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<WarehouseDto>())!;
    }

    private static WarehouseStatus ReadStatus(string values)
    {
        using var json = JsonDocument.Parse(values);
        return (WarehouseStatus)json.RootElement.GetProperty("Status").GetInt32();
    }

    private static string WarehousePath(Guid id) => $"{Warehouses}/{id}";
    private sealed record WarehouseBody(string Code, string Name, string Address);

    private static WarehouseBody NewWarehouse() => new($"W{Guid.NewGuid():N}"[..20], "New warehouse", "");
}
