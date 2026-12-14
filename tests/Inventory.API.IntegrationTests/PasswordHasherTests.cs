using Inventory.Infrastructure.Security;
using Microsoft.Extensions.Logging;

namespace Inventory.API.IntegrationTests;

public sealed class PasswordHasherTests
{
    [Fact]
    public void Malformed_hash_is_logged_as_error_without_credentials()
    {
        var logger = new RecordingLogger<BcryptPasswordHasher>();
        var hasher = new BcryptPasswordHasher(logger);

        Assert.False(hasher.Verify("correct-horse-battery", "not-a-bcrypt-hash"));

        var entry = Assert.Single(logger.Entries);
        Assert.Equal(LogLevel.Error, entry.Level);
        Assert.DoesNotContain("correct-horse-battery", entry.Message);
        Assert.DoesNotContain("not-a-bcrypt-hash", entry.Message);
    }

    [Fact]
    public void Wrong_password_is_not_reported_as_a_hashing_error()
    {
        var logger = new RecordingLogger<BcryptPasswordHasher>();
        var hasher = new BcryptPasswordHasher(logger);

        Assert.False(hasher.Verify("wrong-password", hasher.Hash("right-password")));

        Assert.Empty(logger.Entries);
    }
}
