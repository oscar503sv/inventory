namespace Inventory.Infrastructure.Security;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "InventoryErp";
    public string Audience { get; set; } = "InventoryErp";
    public string SigningKey { get; set; } = string.Empty;
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 7;
    public int SessionMaxDays { get; set; } = 60;

    public void ValidateSessionLifetime()
    {
        if (SessionMaxDays is < 1 or > 90)
            throw new InvalidOperationException("Configure Jwt__SessionMaxDays between 1 and 90 days.");
    }
}
