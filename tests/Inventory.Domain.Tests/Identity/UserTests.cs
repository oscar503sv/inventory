using FluentAssertions;
using Inventory.Domain.Common;
using Inventory.Domain.Identity;
using Inventory.Domain.Identity.Events;

namespace Inventory.Domain.Tests.Identity;

public class UserTests
{
    private static User Create() => User.Create("Admin@Test.com", "admin", "Admin", "hash");

    [Fact]
    public void Create_normalizes_email_and_raises_UserCreated()
    {
        var user = Create();

        user.Email.Should().Be("admin@test.com");
        user.IsActive.Should().BeTrue();
        user.DomainEvents.Should().ContainSingle(e => e is UserCreatedDomainEvent);
    }

    [Fact]
    public void Create_without_password_hash_is_rejected()
    {
        var act = () => User.Create("a@b.com", "u", "n", " ");

        act.Should().Throw<DomainException>().WithMessage("*Password hash*");
    }

    [Fact]
    public void AssignRole_is_idempotent()
    {
        var user = Create();
        var roleId = Guid.NewGuid();

        user.AssignRole(roleId);
        user.AssignRole(roleId);

        user.Roles.Should().ContainSingle(r => r.RoleId == roleId);
    }

    [Fact]
    public void SetOverride_replaces_previous_override_for_same_permission()
    {
        var user = Create();
        var permissionId = Guid.NewGuid();

        user.SetOverride(permissionId, OverrideType.Allow);
        user.SetOverride(permissionId, OverrideType.Deny);

        user.Overrides.Should().ContainSingle(o => o.PermissionId == permissionId)
            .Which.OverrideType.Should().Be(OverrideType.Deny);
    }

    [Fact]
    public void GrantAllWarehousesAccess_clears_specific_scopes()
    {
        var user = Create();
        user.GrantWarehouseScope(Guid.NewGuid());

        user.GrantAllWarehousesAccess();

        user.HasAllWarehousesAccess.Should().BeTrue();
        user.Scopes.Should().BeEmpty();
    }

    [Fact]
    public void GrantWarehouseScope_is_ignored_when_user_has_all_access()
    {
        var user = Create();
        user.GrantAllWarehousesAccess();

        user.GrantWarehouseScope(Guid.NewGuid());

        user.Scopes.Should().BeEmpty();
    }

    [Fact]
    public void Idempotent_access_operations_do_not_raise_permission_events()
    {
        var user = Create();
        var roleId = Guid.NewGuid();
        var permissionId = Guid.NewGuid();
        var warehouseId = Guid.NewGuid();
        user.AssignRole(roleId);
        user.SetOverride(permissionId, OverrideType.Allow);
        user.GrantWarehouseScope(warehouseId);
        user.ClearDomainEvents();

        user.AssignRole(roleId);
        user.SetOverride(permissionId, OverrideType.Allow);
        user.GrantWarehouseScope(warehouseId);
        user.RemoveRole(Guid.NewGuid());
        user.RemoveOverride(Guid.NewGuid());
        user.RevokeWarehouseScope(Guid.NewGuid());

        user.GrantAllWarehousesAccess();
        user.ClearDomainEvents();
        user.GrantAllWarehousesAccess();
        user.RevokeAllWarehousesAccess();
        user.ClearDomainEvents();
        user.RevokeAllWarehousesAccess();

        user.DomainEvents.OfType<PermissionChangedDomainEvent>().Should().BeEmpty();
    }

    [Fact]
    public void Real_access_changes_raise_permission_events()
    {
        var user = Create();
        var permissionId = Guid.NewGuid();
        var warehouseId = Guid.NewGuid();
        user.ClearDomainEvents();

        user.SetOverride(permissionId, OverrideType.Allow);
        user.SetOverride(permissionId, OverrideType.Deny);
        user.GrantWarehouseScope(warehouseId);
        user.RevokeWarehouseScope(warehouseId);
        user.GrantAllWarehousesAccess();
        user.RevokeAllWarehousesAccess();
        user.AssignRole(Guid.NewGuid());
        user.RemoveRole(user.Roles.Single().RoleId);
        user.SetOverride(permissionId, OverrideType.Allow);
        user.RemoveOverride(permissionId);

        user.DomainEvents.OfType<PermissionChangedDomainEvent>().Should().HaveCount(10);
    }

    [Fact]
    public void Removing_missing_assignments_keeps_state_and_events_unchanged()
    {
        var user = Create();
        user.ClearDomainEvents();

        user.RemoveRole(Guid.NewGuid());
        user.RemoveOverride(Guid.NewGuid());
        user.RevokeWarehouseScope(Guid.NewGuid());

        user.Roles.Should().BeEmpty();
        user.Overrides.Should().BeEmpty();
        user.Scopes.Should().BeEmpty();
        user.DomainEvents.Should().BeEmpty();
    }
}
