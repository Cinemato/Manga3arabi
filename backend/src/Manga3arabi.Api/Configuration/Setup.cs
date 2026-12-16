using System.Text;
using System.Threading.RateLimiting;
using Manga3arabi.Api.Auth;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

namespace Manga3arabi.Api.Configuration;

public static class ConnectionStringReader
{
    // Render gives "postgresql://user:pass@host/db"; Npgsql wants "Host=...;Database=...".
    public static string ToNpgsql(string connectionString)
    {
        bool isUrl = connectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
            || connectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase);
        if (!isUrl)
        {
            NpgsqlConnectionStringBuilder plain = new NpgsqlConnectionStringBuilder(connectionString);
            plain.GssEncryptionMode = GssEncryptionMode.Disable;
            return plain.ConnectionString;
        }

        Uri uri = new Uri(connectionString);
        string[] credentials = uri.UserInfo.Split(':', 2);

        NpgsqlConnectionStringBuilder builder = new NpgsqlConnectionStringBuilder();
        builder.GssEncryptionMode = GssEncryptionMode.Disable;
        builder.Host = uri.Host;
        builder.Port = uri.IsDefaultPort || uri.Port < 0 ? 5432 : uri.Port;
        builder.Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
        builder.Username = Uri.UnescapeDataString(credentials[0]);
        if (credentials.Length > 1)
        {
            builder.Password = Uri.UnescapeDataString(credentials[1]);
        }
        return builder.ConnectionString;
    }

    public static string Read(IConfiguration configuration)
    {
        string? connectionString = configuration.GetConnectionString("Default");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException("ConnectionStrings:Default is not configured.");
        }
        return ToNpgsql(connectionString);
    }
}

public class CorsOptionsSetup : IConfigureOptions<CorsOptions>
{
    private readonly CorsSettings _settings;

    public CorsOptionsSetup(IOptions<CorsSettings> settings)
    {
        _settings = settings.Value;
    }

    public void Configure(CorsOptions options)
    {
        CorsPolicyBuilder builder = new CorsPolicyBuilder();
        builder.WithOrigins(_settings.AllowedOrigins);
        builder.AllowAnyHeader();
        builder.AllowAnyMethod();
        builder.WithExposedHeaders("Content-Disposition");
        options.AddDefaultPolicy(builder.Build());
    }
}

public class JwtBearerOptionsSetup : IConfigureNamedOptions<JwtBearerOptions>
{
    private readonly AuthSettings _settings;

    public JwtBearerOptionsSetup(IOptions<AuthSettings> settings)
    {
        _settings = settings.Value;
    }

    public void Configure(string? name, JwtBearerOptions options)
    {
        Configure(options);
    }

    public void Configure(JwtBearerOptions options)
    {
        TokenValidationParameters parameters = new TokenValidationParameters();
        parameters.ValidateIssuer = true;
        parameters.ValidIssuer = _settings.Issuer;
        parameters.ValidateAudience = true;
        parameters.ValidAudience = _settings.Audience;
        parameters.ValidateIssuerSigningKey = true;
        parameters.IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_settings.SigningKey));
        parameters.ValidateLifetime = true;
        parameters.ClockSkew = TimeSpan.FromMinutes(1);
        parameters.NameClaimType = AppClaimTypes.DisplayName;
        parameters.RoleClaimType = AppClaimTypes.Role;

        options.MapInboundClaims = false;
        options.TokenValidationParameters = parameters;
    }
}

public static class RateLimitingSetup
{
    public const string AuthPolicy = "auth";
    public const string UploadPolicy = "upload";

    public static void Configure(RateLimiterOptions options, RateLimitSettings limits)
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        // Sign-in and sign-up: per client address, against password guessing.
        options.AddPolicy(AuthPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
            ClientAddress(context),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = limits.AuthPerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        // Uploads: per signed-in user.
        options.AddPolicy(UploadPolicy, context => RateLimitPartition.GetFixedWindowLimiter(
            context.User.GetUserId()?.ToString() ?? ClientAddress(context),
            _ => new FixedWindowRateLimiterOptions { PermitLimit = limits.UploadsPerMinute, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    }

    private static string ClientAddress(HttpContext context)
    {
        return context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }
}
