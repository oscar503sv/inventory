using System.Security.Cryptography;
using System.Text;

namespace Inventory.Application.Common.Security;

/// <summary>
/// Stable pseudonym for an account email, safe to log or use as a rate-limit key. The email is
/// normalized exactly like login so the same address always produces the same identifier.
/// </summary>
public static class AccountPseudonymizer
{
    public static string Pseudonymize(string email)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(email.Trim().ToLowerInvariant())));
}
