using Inventory.Domain.Common;
using FluentValidation;
using Inventory.Application.Common.Abstractions;
using Inventory.Application.Common.Exceptions;
using Inventory.Application.Common.Security;
using Inventory.Application.Common.Validation;
using Inventory.Domain.Identity;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shared.Contracts.Identity;

namespace Inventory.Application.Features.Auth;

public sealed record LoginCommand(string Email, string Password) : IRequest<AuthSessionResult>;

public sealed class LoginCommandValidator : AbstractValidator<LoginCommand>
{
    public LoginCommandValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(IdentityInputLimits.EmailLength);
        RuleFor(x => x.Password).NotEmpty().SetValidator(new PasswordValidator());
    }
}

public sealed class LoginCommandHandler : IRequestHandler<LoginCommand, AuthSessionResult>
{
    private readonly IApplicationDbContext _db;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IJwtTokenGenerator _jwt;
    private readonly IRefreshTokenService _refreshTokens;
    private readonly IDateTimeProvider _clock;
    private readonly ICurrentUser _currentUser;
    private readonly ILogger<LoginCommandHandler> _logger;

    public LoginCommandHandler(
        IApplicationDbContext db,
        IPasswordHasher passwordHasher,
        IJwtTokenGenerator jwt,
        IRefreshTokenService refreshTokens,
        IDateTimeProvider clock,
        ICurrentUser currentUser,
        ILogger<LoginCommandHandler> logger)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _jwt = jwt;
        _refreshTokens = refreshTokens;
        _clock = clock;
        _currentUser = currentUser;
        _logger = logger;
    }

    public async Task<AuthSessionResult> Handle(LoginCommand request, CancellationToken cancellationToken)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users
            .Include(u => u.Roles)
            .FirstOrDefaultAsync(u => u.Email == email, cancellationToken);

        var isPasswordValid = _passwordHasher.Verify(request.Password, user?.PasswordHash ?? _passwordHasher.DummyHash);
        if (user is null || !user.IsActive || !isPasswordValid)
        {
            _logger.LogWarning("Failed login for account {AccountHash} from {ClientIp}",
                AccountPseudonymizer.Pseudonymize(email), _currentUser.IpAddress ?? "unknown");
            throw new UnauthorizedException("Invalid credentials.", ErrorCodes.InvalidCredentials);
        }

        var roleIds = user.Roles.Select(r => r.RoleId).ToList();
        var roleNames = await _db.Roles
            .Where(r => roleIds.Contains(r.Id))
            .Select(r => r.Name)
            .ToListAsync(cancellationToken);

        var now = _clock.UtcNow;
        var accessToken = _jwt.GenerateAccessToken(user.Id, user.Email, user.SecurityStamp, roleNames);
        var (token, tokenHash) = _refreshTokens.Generate();
        var refreshExpiry = _refreshTokens.GetRefreshTokenExpiry(now);

        await _db.ExecuteSessionUpdateAsync(user.Id, async () =>
        {
            if (!await _db.Users.AnyAsync(u => u.Id == user.Id && u.IsActive && u.SecurityStamp == user.SecurityStamp,
                cancellationToken))
                throw new UnauthorizedException("Invalid credentials.", ErrorCodes.InvalidCredentials);

            _db.RefreshTokens.Add(new RefreshToken(user.Id, tokenHash, now, refreshExpiry));
            await _db.SaveChangesAsync(cancellationToken);
        }, cancellationToken);

        var response = new AuthResultDto(
            accessToken, null, _jwt.GetAccessTokenExpiry(now), user.Id, user.Email, roleNames);
        return new AuthSessionResult(response, token, refreshExpiry);
    }
}
