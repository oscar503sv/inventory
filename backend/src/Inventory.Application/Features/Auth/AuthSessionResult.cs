using Shared.Contracts.Identity;

namespace Inventory.Application.Features.Auth;

public sealed record AuthSessionResult(AuthResultDto Response, string RefreshToken, DateTime RefreshTokenExpiresAtUtc);
