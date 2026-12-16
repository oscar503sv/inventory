using Inventory.Application.Common.Abstractions;
using Inventory.Application.Common.Exceptions;
using Microsoft.EntityFrameworkCore;

namespace Inventory.Application.Features.Products;

internal static class ProductReferences
{
    public static async Task EnsureExistAsync(
        IApplicationDbContext db, Guid categoryId, Guid brandId, Guid unitOfMeasureId, CancellationToken ct)
    {
        if (!await db.Categories.AnyAsync(c => c.Id == categoryId, ct))
            throw NotFoundException.For("Category", categoryId);
        if (!await db.Brands.AnyAsync(b => b.Id == brandId, ct))
            throw NotFoundException.For("Brand", brandId);
        if (!await db.UnitsOfMeasure.AnyAsync(u => u.Id == unitOfMeasureId, ct))
            throw NotFoundException.For("UnitOfMeasure", unitOfMeasureId);
    }
}
