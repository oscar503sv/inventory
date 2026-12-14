namespace Shared.Contracts.Identity;

public sealed record CurrentUserDto(
    Guid Id,
    string Email,
    string UserName,
    string FullName,
    IReadOnlyList<string> Permissions,
    bool HasAllWarehousesAccess,
    IReadOnlyList<Guid> WarehouseIds);

public sealed record PermissionCatalogItem(Guid Id, string Code, string Description);

public sealed record UserAccessOverrideDto(Guid PermissionId, int Type);

public sealed record UserAccessDto(
    Guid UserId,
    IReadOnlyList<Guid> RoleIds,
    IReadOnlyList<UserAccessOverrideDto> Overrides,
    bool HasAllWarehousesAccess,
    IReadOnlyList<Guid> WarehouseIds);
