using System.Collections.Concurrent;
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
using Serilog.Core;
using Serilog.Events;
using Shared.Authorization;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class DuplicateWriteTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    [Fact]
    public async Task Warehouse_unique_violation_after_precheck_returns_and_logs_409_without_partial_scope_or_audit()
    {
        var code = $"W{Guid.NewGuid():N}"[..20].ToUpperInvariant();
        var pause = new SavePause(db => db.ChangeTracker.Entries<Warehouse>()
            .Any(e => e.Entity.Code == code && e.State == EntityState.Added));
        var correlation = Guid.NewGuid().ToString();
        var logs = new RequestLog(correlation);
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.AddSingleton<ILogEventSink>(logs);
            services.AddDbContext<AppDbContext>(options => options.AddInterceptors(pause));
        }));
        var api = new OperationalApiData(factory);
        var user = await api.UserAsync([Permissions.Warehouses.Manage], []);
        using var client = await api.LoginAsync(user);

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/warehouses")
        {
            Content = JsonContent.Create(new { code, name = "Losing warehouse", address = "" })
        };
        request.Headers.Add("X-Correlation-Id", correlation);
        var pending = client.SendAsync(request);
        using var scope = fixture.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var winner = Warehouse.Create(code, "Winning warehouse", "");
        try
        {
            await pause.Reached;
            db.Warehouses.Add(winner);
            await db.SaveChangesAsync();
        }
        finally
        {
            pause.Release();
        }

        var problem = await OperationalApiData.ProblemAsync(await pending, HttpStatusCode.Conflict, "conflict.duplicate");
        Assert.Equal("code", Assert.IsType<JsonElement>(problem.Extensions["details"]).GetProperty("field").GetString());
        Assert.Equal(correlation, problem.Extensions["correlationId"]?.ToString());
        Assert.Equal(winner.Id, await db.Warehouses.Where(w => w.Code == code).Select(w => w.Id).SingleAsync());
        Assert.False(await db.WarehouseScopes.AnyAsync(s => s.UserId == user.Id));
        Assert.False(await db.AuditLogs.AnyAsync(a => a.CorrelationId == correlation));
        Assert.Equal(409, Assert.Single(logs.StatusCodes));
    }

    [Fact]
    public async Task Concurrent_use_of_idempotency_key_with_different_products_hits_the_key_constraint()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        var pause = new SavePause(db => db.ChangeTracker.Entries<InventoryMovement>()
            .Any(e => e.State == EntityState.Added && e.Entity.Lines.Any(line => line.ProductId == data.Product)));
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddDbContext<AppDbContext>(options => options.AddInterceptors(pause))));
        using var client = await new OperationalApiData(factory).LoginAsync();
        const string entries = "/api/v1/inventory/entries";
        var first = new CreateEntryCommand(data.Source, [new(data.Product, 1)], IdempotencyKey: Guid.NewGuid());
        var pending = client.PostAsJsonAsync(entries, first);
        try
        {
            await pause.Reached;
            using var second = await client.PostAsJsonAsync(entries, first with { Lines = [new(data.OtherProduct, 1)] });
            Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        }
        finally
        {
            pause.Release();
        }

        await OperationalApiData.ProblemAsync(await pending, HttpStatusCode.Conflict, "idempotency.in_progress");
        await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(entries, first),
            HttpStatusCode.Conflict, "idempotency.key_conflict");
    }

    private sealed class RequestLog(string correlation) : ILogEventSink
    {
        public ConcurrentQueue<int> StatusCodes { get; } = new();

        public void Emit(LogEvent logEvent)
        {
            if (logEvent.Properties.TryGetValue("CorrelationId", out var id) &&
                id is ScalarValue { Value: string value } && value == correlation &&
                logEvent.Properties.TryGetValue("StatusCode", out var status) && status is ScalarValue { Value: int code })
                StatusCodes.Enqueue(code);
        }
    }
}
