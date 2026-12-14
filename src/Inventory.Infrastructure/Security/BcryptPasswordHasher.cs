using Inventory.Application.Common.Abstractions;
using Microsoft.Extensions.Logging;

namespace Inventory.Infrastructure.Security;

/// <summary>BCrypt-based password hashing (PRD: Security — secure password hashing).</summary>
public sealed class BcryptPasswordHasher : IPasswordHasher
{
    private const int WorkFactor = 12;
    private readonly ILogger<BcryptPasswordHasher> _logger;

    public BcryptPasswordHasher(ILogger<BcryptPasswordHasher> logger) => _logger = logger;

    // Non-secret placeholder, precomputed so missing users still pay one verification at the real cost.
    public string DummyHash => "$2a$12$TTO8a5Rw3oa3aNGFonqeZuB3PoO0vpboy7dDvzsUxcsdMHGobBt1G";

    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, workFactor: WorkFactor);

    public bool Verify(string password, string passwordHash)
    {
        try
        {
            return BCrypt.Net.BCrypt.Verify(password, passwordHash);
        }
        catch (Exception ex)
        {
            // A wrong password returns false; an exception means the stored hash is unusable.
            _logger.LogError(ex, "Password hash verification failed with a hashing error.");
            return false;
        }
    }
}
