namespace Inventory.Application.Common.Abstractions;

/// <summary>Coordinates movements and status changes that affect the same warehouses.</summary>
public interface IWarehouseTransaction
{
    Task<T> ExecuteAsync<T>(Guid[] warehouseIds, bool changingStatus, Func<Task<T>> operation, CancellationToken ct);
}
