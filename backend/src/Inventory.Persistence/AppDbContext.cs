using Inventory.Application.Common.Abstractions;
using Inventory.Application.Common.Exceptions;
using Inventory.Domain.Audit;
using Inventory.Domain.Catalog;
using Inventory.Domain.Common;
using Inventory.Domain.Identity;
using Inventory.Domain.Inventory;
using Inventory.Domain.Warehouses;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Inventory.Persistence;

public sealed class AppDbContext : DbContext, IApplicationDbContext, IWarehouseTransaction
{
    // Every administrator profile/access PUT must use this same transaction-scoped lock.
    internal const long AdministratorUpdateLockKey = 471047;
    private readonly IDomainEventDispatcher _dispatcher;
    private List<IDomainEvent>? _pendingTransactionEvents;

    public AppDbContext(DbContextOptions<AppDbContext> options, IDomainEventDispatcher dispatcher)
        : base(options)
    {
        _dispatcher = dispatcher;
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<UserPermissionOverride> UserPermissionOverrides => Set<UserPermissionOverride>();
    public DbSet<WarehouseScope> WarehouseScopes => Set<WarehouseScope>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<Product> Products => Set<Product>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Brand> Brands => Set<Brand>();
    public DbSet<UnitOfMeasure> UnitsOfMeasure => Set<UnitOfMeasure>();

    public DbSet<Warehouse> Warehouses => Set<Warehouse>();

    public DbSet<Stock> Stocks => Set<Stock>();
    public DbSet<InventoryMovement> InventoryMovements => Set<InventoryMovement>();
    public DbSet<InventoryMovementLine> InventoryMovementLines => Set<InventoryMovementLine>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasSequence<long>("inventory_movement_number_seq").StartsAt(1).IncrementsBy(1).IsCyclic(false);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var domainEvents = ChangeTracker
            .Entries<AggregateRoot>()
            .SelectMany(e => e.Entity.DomainEvents)
            .ToList();

        int result;
        try
        {
            result = await base.SaveChangesAsync(cancellationToken);
        }
        catch (Exception ex) when (TranslateWriteConflict(ex) is { } conflict)
        {
            ChangeTracker.Clear();
            throw conflict;
        }

        // Dispatch after commit so handlers observe persisted state (ADR-004).
        if (domainEvents.Count > 0)
        {
            foreach (var entry in ChangeTracker.Entries<AggregateRoot>())
                entry.Entity.ClearDomainEvents();

            if (_pendingTransactionEvents is not null)
                _pendingTransactionEvents.AddRange(domainEvents);
            else
                await _dispatcher.DispatchAsync(domainEvents, cancellationToken);
        }

        return result;
    }

    public async Task<bool> TryRotateRefreshTokenAsync(
        Guid tokenId, RefreshToken replacement, DateTime nowUtc, CancellationToken cancellationToken)
    {
        await using var transaction = await Database.BeginTransactionAsync(cancellationToken);
        await LockUserSessionsAsync(replacement.UserId, cancellationToken);
        var affected = await RefreshTokens
            .Where(t => t.Id == tokenId && t.UserId == replacement.UserId
                && t.RevokedAtUtc == null && t.ExpiresAtUtc > nowUtc)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(t => t.RevokedAtUtc, nowUtc)
                .SetProperty(t => t.ReplacedByTokenHash, replacement.TokenHash), cancellationToken);
        if (affected != 1) return false;

        RefreshTokens.Add(replacement);
        await SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task ExecuteSessionUpdateAsync(Guid userId, Func<Task> operation, CancellationToken cancellationToken)
    {
        await using var transaction = Database.CurrentTransaction is null
            ? await Database.BeginTransactionAsync(cancellationToken)
            : null;
        await LockUserSessionsAsync(userId, cancellationToken);
        await operation();
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);
    }

    // Session issuance and revocation must observe each other before committing.
    private Task LockUserSessionsAsync(Guid userId, CancellationToken cancellationToken)
        => Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({userId.ToString()}, 0))", cancellationToken);

    public Task ExecuteAdministratorUpdateAsync(Func<Task> operation, CancellationToken ct)
        => ExecuteWithDeferredEventsAsync(async () =>
        {
            await Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({AdministratorUpdateLockKey})", ct);
            await operation();
            return true;
        }, ct);

    public Task<T> ExecuteAsync<T>(
        Guid[] warehouseIds, bool changingStatus, Func<Task<T>> operation, CancellationToken ct)
        => ExecuteWithDeferredEventsAsync(async () =>
        {
            // Shared locks allow concurrent movements. A status change waits for them before checking stock.
            if (changingStatus)
                await Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT 1 FROM warehouses WHERE \"Id\" = ANY({warehouseIds}) ORDER BY \"Id\" FOR NO KEY UPDATE", ct);
            else
                await Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT 1 FROM warehouses WHERE \"Id\" = ANY({warehouseIds}) ORDER BY \"Id\" FOR SHARE", ct);
            return await operation();
        }, ct);

    private async Task<T> ExecuteWithDeferredEventsAsync<T>(Func<Task<T>> operation, CancellationToken ct)
    {
        await using var transaction = await Database.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted, ct);
        _pendingTransactionEvents = [];
        try
        {
            var result = await operation();
            await transaction.CommitAsync(ct);
            var events = _pendingTransactionEvents;
            _pendingTransactionEvents = null;
            if (events.Count > 0) await _dispatcher.DispatchAsync(events, ct);
            return result;
        }
        finally
        {
            _pendingTransactionEvents = null;
        }
    }

    private static ConflictException? TranslateWriteConflict(Exception exception)
    {
        if (exception is DbUpdateConcurrencyException concurrency)
            return concurrency.Entries.Any(e => e.Entity is Stock)
                ? new ConflictException("Stock changed concurrently. Retry the complete request with the same idempotency key.",
                    ErrorCodes.ConcurrencyConflict)
                : new ConflictException("The resource changed. Reload it before retrying.", ErrorCodes.ConcurrencyConflict);

        // Npgsql's execution strategy wraps transient PostgreSQL errors in InvalidOperationException.
        for (Exception? current = exception; current is not null; current = current.InnerException)
        {
            if (current is not PostgresException postgres) continue;
            if (postgres.SqlState is PostgresErrorCodes.DeadlockDetected or PostgresErrorCodes.SerializationFailure)
                return ConcurrentInventoryWrite();
            if (postgres.SqlState != PostgresErrorCodes.UniqueViolation) return null;

            switch (postgres.ConstraintName)
            {
                case "IX_inventory_movements_CreatedBy_IdempotencyKey":
                    return new ConflictException("A request with this key committed concurrently. Retry with the same idempotency key.",
                        ErrorCodes.IdempotencyInProgress);
                case "IX_stocks_ProductId_WarehouseId":
                case "IX_inventory_movements_MovementNumber":
                    return ConcurrentInventoryWrite();
            }

            var field = postgres.ConstraintName switch
            {
                "IX_products_Sku" => "sku",
                "IX_warehouses_Code" or "IX_units_of_measure_Code" or "IX_permissions_Code" => "code",
                "IX_categories_Name" or "IX_brands_Name" or "IX_roles_Name" => "name",
                "IX_users_Email" => "email",
                _ => null
            };
            return field is null
                ? new ConflictException("A record with the same unique value already exists.", ErrorCodes.Duplicate)
                : ConflictException.Duplicate(field, "A record with the same unique value already exists.");
        }
        return null;
    }

    private static ConflictException ConcurrentInventoryWrite()
        => new("An inventory request conflicted with another write. Retry the complete request with the same idempotency key.",
            ErrorCodes.ConcurrencyConflict);
}
