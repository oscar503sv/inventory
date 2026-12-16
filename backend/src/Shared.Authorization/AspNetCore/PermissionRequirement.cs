using Microsoft.AspNetCore.Authorization;

namespace Shared.Authorization.AspNetCore;

public sealed class PermissionRequirement : IAuthorizationRequirement
{
    public IReadOnlyList<string> AnyOf { get; }

    public PermissionRequirement(params string[] permissions) => AnyOf = permissions;
}
