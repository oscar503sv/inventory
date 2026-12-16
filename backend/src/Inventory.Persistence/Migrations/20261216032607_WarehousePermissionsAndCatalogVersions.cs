using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Inventory.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WarehousePermissionsAndCatalogVersions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // xmin is a PostgreSQL system column and already exists on every row.
            migrationBuilder.Sql("""
                INSERT INTO permissions ("Id", "Code", "Description")
                VALUES (gen_random_uuid(), 'warehouses.read', 'Read warehouses'),
                       (gen_random_uuid(), 'warehouses.manage', 'Manage warehouses')
                ON CONFLICT ("Code") DO NOTHING;

                INSERT INTO role_permissions ("Id", "RoleId", "PermissionId")
                SELECT gen_random_uuid(), assignment."RoleId", added."Id"
                FROM role_permissions AS assignment
                JOIN permissions AS existing ON existing."Id" = assignment."PermissionId"
                JOIN (VALUES ('inventory.read', 'warehouses.read'), ('users.manage', 'warehouses.manage'))
                    AS mapping(old_code, new_code) ON mapping.old_code = existing."Code"
                JOIN permissions AS added ON added."Code" = mapping.new_code
                ON CONFLICT ("RoleId", "PermissionId") DO NOTHING;

                INSERT INTO user_permission_overrides ("Id", "UserId", "PermissionId", "OverrideType")
                SELECT gen_random_uuid(), assignment."UserId", added."Id", assignment."OverrideType"
                FROM user_permission_overrides AS assignment
                JOIN permissions AS existing ON existing."Id" = assignment."PermissionId"
                JOIN (VALUES ('inventory.read', 'warehouses.read'), ('users.manage', 'warehouses.manage'))
                    AS mapping(old_code, new_code) ON mapping.old_code = existing."Code"
                JOIN permissions AS added ON added."Code" = mapping.new_code
                WHERE assignment."OverrideType" IN ('Allow', 'Deny')
                ON CONFLICT ("UserId", "PermissionId") DO NOTHING;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DELETE FROM user_permission_overrides AS assignment
                USING permissions AS permission
                WHERE assignment."PermissionId" = permission."Id"
                  AND permission."Code" IN ('warehouses.read', 'warehouses.manage');

                DELETE FROM role_permissions AS assignment
                USING permissions AS permission
                WHERE assignment."PermissionId" = permission."Id"
                  AND permission."Code" IN ('warehouses.read', 'warehouses.manage');

                DELETE FROM permissions WHERE "Code" IN ('warehouses.read', 'warehouses.manage');
                """);
        }
    }
}
