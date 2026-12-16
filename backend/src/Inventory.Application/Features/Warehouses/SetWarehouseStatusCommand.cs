using FluentValidation;
using Inventory.Application.Common.Abstractions;
using Inventory.Application.Common.Exceptions;
using Inventory.Domain.Common;
using Inventory.Domain.Warehouses;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shared.Contracts.Warehouses;

namespace Inventory.Application.Features.Warehouses;

public sealed record SetWarehouseStatusCommand(Guid Id, uint? Version, WarehouseStatus Status) : IRequest<WarehouseDto>;

public sealed class SetWarehouseStatusCommandValidator : AbstractValidator<SetWarehouseStatusCommand>
{
    public SetWarehouseStatusCommandValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Version).NotNull();
        RuleFor(x => x.Status).IsInEnum();
    }
}

public sealed class SetWarehouseStatusCommandHandler(IApplicationDbContext db, IPermissionChecker permissions,
    IWarehouseTransaction warehouseTransaction)
    : IRequestHandler<SetWarehouseStatusCommand, WarehouseDto>
{
    public async Task<WarehouseDto> Handle(SetWarehouseStatusCommand request, CancellationToken ct)
    {
        await permissions.EnsureWarehouseAccessAsync(request.Id, ct);
        return await warehouseTransaction.ExecuteAsync([request.Id], changingStatus: true, async () =>
        {
            var warehouse = await db.Warehouses.SingleOrDefaultAsync(w => w.Id == request.Id, ct)
                ?? throw NotFoundException.For("Warehouse", request.Id);
            if (warehouse.Status == request.Status) return warehouse.ToDto();

            ConflictException.EnsureVersion(warehouse.Version, request.Version);
            if (request.Status == WarehouseStatus.Active)
            {
                warehouse.Activate();
            }
            else
            {
                if (await db.Stocks.AnyAsync(s => s.WarehouseId == request.Id &&
                    (s.Quantity > 0 || s.ReservedQuantity > 0), ct))
                    throw new ConflictException("A warehouse with stock or reservations cannot be deactivated.",
                        ErrorCodes.WarehouseHasStock, new { warehouseId = request.Id });

                warehouse.Deactivate();
            }

            await db.SaveChangesAsync(ct);
            return warehouse.ToDto();
        }, ct);
    }
}
