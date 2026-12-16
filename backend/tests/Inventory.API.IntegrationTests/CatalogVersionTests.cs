using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Inventory.Domain.Catalog;
using Inventory.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Catalog;

namespace Inventory.API.IntegrationTests;

[Collection("Postgres API")]
public sealed class CatalogVersionTests(PostgresApiFixture fixture) : IClassFixture<PostgresApiFixture>
{
    private const string Products = "/api/v1/products";

    [Fact]
    public async Task Product_version_round_trips_and_stale_edits_leave_the_winner_intact()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var client = await api.LoginAsync();
        var path = $"{Products}/{data.Product}";
        var original = (await client.GetFromJsonAsync<ProductDto>(path))!;
        var listed = await OperationalApiData.PageAsync<ProductDto>(client, $"{Products}?search={original.Sku}");
        Assert.Equal(original.Version, Assert.Single(listed.Items).Version);
        var update = UpdateBody(original, "Updated");

        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(path, update with { Version = null }),
            HttpStatusCode.BadRequest, "validation.failed");
        using var response = await client.PutAsJsonAsync(path, update);
        var saved = await ReadProductAsync(response);
        Assert.NotEqual(original.Version, saved.Version);
        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync(path, update with { Name = "Stale" }),
            HttpStatusCode.Conflict, "concurrency.conflict");
        Assert.Equal(saved, await client.GetFromJsonAsync<ProductDto>(path));
    }

    [Fact]
    public async Task Product_xmin_conflicts_even_when_both_editors_initially_read_the_same_version()
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        var pause = new SavePause(db => db.ChangeTracker.Entries<Product>()
            .Any(e => e.Entity.Id == data.Product && e.State == EntityState.Modified));
        using var factory = fixture.Factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddDbContext<AppDbContext>(options => options.AddInterceptors(pause))));
        using var client = await new OperationalApiData(factory).LoginAsync();
        var path = $"{Products}/{data.Product}";
        var original = (await client.GetFromJsonAsync<ProductDto>(path))!;
        var pending = client.PutAsJsonAsync(path, UpdateBody(original, "First edit"));
        ProductDto winner;
        try
        {
            await pause.Reached;
            using var response = await client.PutAsJsonAsync(path, UpdateBody(original, "Second edit"));
            winner = await ReadProductAsync(response);
        }
        finally
        {
            pause.Release();
        }

        await OperationalApiData.ProblemAsync(await pending, HttpStatusCode.Conflict, "concurrency.conflict");
        Assert.Equal(winner, await client.GetFromJsonAsync<ProductDto>(path));
    }

    [Theory]
    [InlineData("Code")]
    [InlineData("Description")]
    public async Task Product_create_rejects_fields_beyond_database_limits(string field)
    {
        var api = new OperationalApiData(fixture.Factory);
        var data = await api.SeedAsync();
        using var client = await api.LoginAsync();
        var source = (await client.GetFromJsonAsync<ProductDto>($"{Products}/{data.Product}"))!;
        var create = new
        {
            sku = Guid.NewGuid().ToString("N"),
            code = field == "Code" ? new string('c', 65) : new string('c', 64),
            name = "New product",
            description = field == "Description" ? new string('d', 1025) : new string('d', 1024),
            source.CategoryId,
            source.BrandId,
            source.UnitOfMeasureId,
            source.MinimumStock
        };
        var problem = await OperationalApiData.ProblemAsync(await client.PostAsJsonAsync(Products, create),
            HttpStatusCode.BadRequest, "validation.failed");
        Assert.True(Assert.IsType<JsonElement>(problem.Extensions["errors"]).TryGetProperty(field, out _));

        using var response = await client.PostAsJsonAsync(Products, create with { code = new string('c', 64), description = new string('d', 1024) });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var saved = await ReadProductAsync(response);
        Assert.Equal(saved, await client.GetFromJsonAsync<ProductDto>(response.Headers.Location));
        await OperationalApiData.ProblemAsync(await client.PutAsJsonAsync($"{Products}/{saved.Id}",
            UpdateBody(saved, "New product") with { Description = new string('d', 1025) }),
            HttpStatusCode.BadRequest, "validation.failed");
    }

    private static async Task<ProductDto> ReadProductAsync(HttpResponseMessage response)
    {
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ProductDto>())!;
    }

    private static ProductUpdate UpdateBody(ProductDto p, string name)
        => new(name, p.Description, p.CategoryId, p.BrandId, p.UnitOfMeasureId, p.MinimumStock, p.Version);

    private sealed record ProductUpdate(string Name, string Description, Guid CategoryId, Guid BrandId,
        Guid UnitOfMeasureId, decimal MinimumStock, uint? Version);
}
