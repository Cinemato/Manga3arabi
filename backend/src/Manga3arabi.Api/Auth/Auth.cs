using System.Security.Claims;
using System.Text;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Manga3arabi.Api.Auth;

public static class AppClaimTypes
{
    public const string UserId = "sub";
    public const string Email = "email";
    public const string DisplayName = "display_name";
    public const string Role = "role";
}

public static class ClaimsPrincipalExtensions
{
    public static int? GetUserId(this ClaimsPrincipal? principal)
    {
        if (principal?.Identity == null || !principal.Identity.IsAuthenticated)
        {
            return null;
        }
        return int.TryParse(principal.FindFirstValue(AppClaimTypes.UserId), out int userId) ? userId : null;
    }
}

public static class EmailAddresses
{
    public const int MaxLength = 254;
    public const string Pattern = @"^[^\s@]+@[^\s@]+\.[^\s@]+$";

    public static string Clean(string email)
    {
        return email.Trim();
    }

    public static string Normalize(string email)
    {
        return email.Trim().ToUpperInvariant();
    }
}

public class TokenService
{
    private readonly AuthSettings _settings;
    private readonly JsonWebTokenHandler _handler = new JsonWebTokenHandler();

    public TokenService(IOptions<AuthSettings> settings)
    {
        _settings = settings.Value;
    }

    public (string Token, DateTime ExpiresAt) CreateToken(User user)
    {
        List<Claim> claims =
        [
            new Claim(AppClaimTypes.UserId, user.Id.ToString()),
            new Claim(AppClaimTypes.Email, user.Email),
            new Claim(AppClaimTypes.DisplayName, user.DisplayName),
            new Claim(AppClaimTypes.Role, user.Role),
        ];

        DateTime expiresAt = DateTime.UtcNow.AddHours(_settings.ExpiryHours);
        SecurityTokenDescriptor descriptor = new SecurityTokenDescriptor
        {
            Issuer = _settings.Issuer,
            Audience = _settings.Audience,
            Subject = new ClaimsIdentity(claims),
            Expires = expiresAt,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_settings.SigningKey)), SecurityAlgorithms.HmacSha256),
        };
        return (_handler.CreateToken(descriptor), expiresAt);
    }
}

public class AuthService
{
    private readonly AppDbContext _db;
    private readonly IPasswordHasher<User> _passwordHasher;
    private readonly TokenService _tokens;

    public AuthService(AppDbContext db, IPasswordHasher<User> passwordHasher, TokenService tokens)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _tokens = tokens;
    }

    public async Task<(AuthResponse? Response, string? ErrorCode)> RegisterAsync(RegisterRequest request)
    {
        string normalized = EmailAddresses.Normalize(request.Email);
        if (await _db.Users.AnyAsync(u => u.NormalizedEmail == normalized))
        {
            return (null, ErrorCodes.EmailTaken);
        }

        User user = new User
        {
            Email = EmailAddresses.Clean(request.Email),
            NormalizedEmail = normalized,
            DisplayName = request.DisplayName.Trim(),
            Role = Roles.User,
            CreatedAt = DateTime.UtcNow,
        };
        user.LastLoginAt = user.CreatedAt;
        user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);
        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return (BuildResponse(user), null);
    }

    public async Task<(AuthResponse? Response, string? ErrorCode)> LoginAsync(LoginRequest request)
    {
        string normalized = EmailAddresses.Normalize(request.Email);
        User? user = await _db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalized);
        if (user == null)
        {
            return (null, ErrorCodes.InvalidCredentials);
        }

        PasswordVerificationResult check = _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (check == PasswordVerificationResult.Failed)
        {
            return (null, ErrorCodes.InvalidCredentials);
        }
        if (!user.IsActive)
        {
            return (null, ErrorCodes.AccountDisabled);
        }
        if (check == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);
        }

        user.LastLoginAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return (BuildResponse(user), null);
    }

    public bool CheckPassword(User user, string password)
    {
        return _passwordHasher.VerifyHashedPassword(user, user.PasswordHash, password) != PasswordVerificationResult.Failed;
    }

    private AuthResponse BuildResponse(User user)
    {
        (string token, DateTime expiresAt) = _tokens.CreateToken(user);
        return new AuthResponse(token, expiresAt, ToDto(user));
    }

    public static CurrentUserDto ToDto(User user)
    {
        return new CurrentUserDto(user.Id, user.Email, user.DisplayName, user.Role);
    }
}
