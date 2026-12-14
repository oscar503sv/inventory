namespace Inventory.API.IntegrationTests;

// Testing never seeds a default administrator; the suite supplies its own bootstrap credentials.
internal static class TestAdmin
{
    public const string Email = "admin@tests.inventory.local";
    public const string Password = "TestAdmin#12345";
}
