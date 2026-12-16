using Inventory.Application.Features.Warehouses;
using Inventory.Domain.Warehouses;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shared.Authorization;
using Shared.Authorization.AspNetCore;
using Shared.Contracts.Warehouses;

namespace Inventory.API.Controllers;

[Authorize]
[Route("api/v1/warehouses")]
public sealed class WarehousesController : ApiControllerBase
{
    [HttpGet]
    [Authorize(Policy = Permissions.Warehouses.ReadPolicy)]
    public async Task<ActionResult<IReadOnlyList<WarehouseDto>>> List(CancellationToken ct)
        => Ok(await Sender.Send(new GetWarehousesQuery(), ct));

    [HttpGet("{id:guid}")]
    [Authorize(Policy = Permissions.Warehouses.ReadPolicy)]
    public async Task<ActionResult<WarehouseDto>> Get(Guid id, CancellationToken ct)
        => Ok(await Sender.Send(new GetWarehouseQuery(id), ct));

    [HttpPost]
    [RequirePermission(Permissions.Warehouses.Manage)]
    public async Task<ActionResult<WarehouseDto>> Create([FromBody] CreateWarehouseCommand command, CancellationToken ct)
    {
        var warehouse = await Sender.Send(command, ct);
        return CreatedAtAction(nameof(Get), new { id = warehouse.Id }, warehouse);
    }

    public sealed record UpdateWarehouseRequest(string Name, string Address, uint? Version);
    public sealed record WarehouseStatusRequest(uint? Version);

    [HttpPut("{id:guid}")]
    [RequirePermission(Permissions.Warehouses.Manage)]
    public async Task<ActionResult<WarehouseDto>> Update(
        Guid id, [FromBody] UpdateWarehouseRequest request, CancellationToken ct)
        => Ok(await Sender.Send(new UpdateWarehouseCommand(id, request.Name, request.Address, request.Version), ct));

    [HttpPost("{id:guid}/activate")]
    [RequirePermission(Permissions.Warehouses.Manage)]
    public async Task<ActionResult<WarehouseDto>> Activate(
        Guid id, [FromBody] WarehouseStatusRequest request, CancellationToken ct)
        => Ok(await Sender.Send(new SetWarehouseStatusCommand(id, request.Version, WarehouseStatus.Active), ct));

    [HttpPost("{id:guid}/deactivate")]
    [RequirePermission(Permissions.Warehouses.Manage)]
    public async Task<ActionResult<WarehouseDto>> Deactivate(
        Guid id, [FromBody] WarehouseStatusRequest request, CancellationToken ct)
        => Ok(await Sender.Send(new SetWarehouseStatusCommand(id, request.Version, WarehouseStatus.Inactive), ct));
}
