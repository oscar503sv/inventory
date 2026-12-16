using FluentValidation;
using Inventory.Application.Common.Abstractions;
using Inventory.Application.Common.Exceptions;
using Inventory.Domain.Warehouses;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shared.Authorization;
using Shared.Contracts.Warehouses;

namespace Inventory.Application.Features.Warehouses;

internal static class WarehouseMapping
{
    public static WarehouseDto ToDto(this Warehouse w) =>
        new(w.Id, w.Code, w.Name, w.Address, w.Status.ToString(), w.Version);
}

public sealed record CreateWarehouseCommand(string Code, string Name, string Address) : IRequest<WarehouseDto>;

public sealed class CreateWarehouseCommandValidator : AbstractValidator<CreateWarehouseCommand>
{
    public CreateWarehouseCommandValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(32);
        RuleFor(x => x.Name).NotEmpty().MaximumLength(256);
        RuleFor(x => x.Address).MaximumLength(512);
    }
}

public sealed class CreateWarehouseCommandHandler(
    IApplicationDbContext db, ICurrentUser currentUser, IUserAuthorizationProvider authorization)
    : IRequestHandler<CreateWarehouseCommand, WarehouseDto>
{
    public async Task<WarehouseDto> Handle(CreateWarehouseCommand request, CancellationToken ct)
    {
        var userId = currentUser.UserId ?? throw new UnauthorizedException("Authentication is required.");
        var warehouse = Warehouse.Create(request.Code, request.Name, request.Address);
        // Scope changes and the automatic scope grant must be applied in a consistent order.
        await db.ExecuteAdministratorUpdateAsync(async () =>
        {
            authorization.Invalidate(userId);
            var access = await authorization.GetAuthorizationDataAsync(userId, ct);
            if (!PermissionEngine.HasPermission(access, Permissions.Warehouses.Manage))
                throw new ForbiddenAccessException();

            if (await db.Warehouses.AnyAsync(w => w.Code == warehouse.Code, ct))
                throw ConflictException.Duplicate("code", $"A warehouse with code '{warehouse.Code}' already exists.");

            db.Warehouses.Add(warehouse);
            if (!access.HasAllWarehousesAccess)
            {
                var user = await db.Users.SingleAsync(u => u.Id == userId, ct);
                user.GrantWarehouseScope(warehouse.Id);
                db.WarehouseScopes.Add(user.Scopes.Single(s => s.WarehouseId == warehouse.Id));
            }

            await db.SaveChangesAsync(ct);
        }, ct);
        return warehouse.ToDto();
    }
}

public sealed record UpdateWarehouseCommand(Guid Id, string Name, string Address, uint? Version) : IRequest<WarehouseDto>;

public sealed class UpdateWarehouseCommandValidator : AbstractValidator<UpdateWarehouseCommand>
{
    public UpdateWarehouseCommandValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(256);
        RuleFor(x => x.Address).MaximumLength(512);
        RuleFor(x => x.Version).NotNull();
    }
}

public sealed class UpdateWarehouseCommandHandler(IApplicationDbContext db, IPermissionChecker permissions)
    : IRequestHandler<UpdateWarehouseCommand, WarehouseDto>
{
    public async Task<WarehouseDto> Handle(UpdateWarehouseCommand request, CancellationToken ct)
    {
        await permissions.EnsureWarehouseAccessAsync(request.Id, ct);
        var warehouse = await db.Warehouses.FirstOrDefaultAsync(w => w.Id == request.Id, ct)
            ?? throw NotFoundException.For("Warehouse", request.Id);

        ConflictException.EnsureVersion(warehouse.Version, request.Version);
        warehouse.Update(request.Name, request.Address);
        await db.SaveChangesAsync(ct);
        return warehouse.ToDto();
    }
}

public sealed record GetWarehousesQuery : IRequest<IReadOnlyList<WarehouseDto>>;

public sealed class GetWarehousesQueryHandler(IApplicationDbContext db, IPermissionChecker permissions)
    : IRequestHandler<GetWarehousesQuery, IReadOnlyList<WarehouseDto>>
{
    public async Task<IReadOnlyList<WarehouseDto>> Handle(GetWarehousesQuery request, CancellationToken ct)
    {
        var access = await permissions.GetCurrentUserAuthorizationAsync(ct);
        var query = db.Warehouses.AsNoTracking();
        if (!access.HasAllWarehousesAccess)
            query = query.Where(w => access.WarehouseScopes.Contains(w.Id));
        return await query
            .OrderBy(w => w.Code)
            .Select(w => new WarehouseDto(w.Id, w.Code, w.Name, w.Address, w.Status.ToString(), w.Version))
            .ToListAsync(ct);
    }
}

public sealed record GetWarehouseQuery(Guid Id) : IRequest<WarehouseDto>;

public sealed class GetWarehouseQueryHandler(IApplicationDbContext db, IPermissionChecker permissions)
    : IRequestHandler<GetWarehouseQuery, WarehouseDto>
{
    public async Task<WarehouseDto> Handle(GetWarehouseQuery request, CancellationToken ct)
    {
        await permissions.EnsureWarehouseAccessAsync(request.Id, ct);
        var warehouse = await db.Warehouses.AsNoTracking().FirstOrDefaultAsync(w => w.Id == request.Id, ct)
            ?? throw NotFoundException.For("Warehouse", request.Id);
        return warehouse.ToDto();
    }
}
