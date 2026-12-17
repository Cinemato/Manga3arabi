using System.ComponentModel.DataAnnotations;

namespace Manga3arabi.Api.Configuration;

// Every settings section in one file. Names match appsettings.json and the Render env vars
// (e.g. "Auth__SigningKey" binds to AuthSettings.SigningKey).

public class AuthSettings
{
    public const string SectionName = "Auth";

    [Required]
    public string Issuer { get; set; } = "Manga3arabi";

    [Required]
    public string Audience { get; set; } = "Manga3arabi";

    [Required]
    [MinLength(32, ErrorMessage = "Auth:SigningKey must be at least 32 characters long.")]
    public string SigningKey { get; set; } = string.Empty;

    [Range(1, 720)]
    public int ExpiryHours { get; set; } = 168;
}

public class AdminSeedSettings
{
    public const string SectionName = "AdminSeed";

    public string Email { get; set; } = string.Empty;

    public string Password { get; set; } = string.Empty;

    public string DisplayName { get; set; } = "Admin";
}

public class CorsSettings
{
    public const string SectionName = "Cors";

    public string[] AllowedOrigins { get; set; } = [];
}

public class DatabaseSettings
{
    public const string SectionName = "Database";

    public bool MigrateOnStartup { get; set; } = true;
}

public class ReverseProxySettings
{
    public const string SectionName = "ReverseProxy";

    // Render sits in front of the app: trust its X-Forwarded-For so rate limits see the real client.
    public bool TrustAllProxies { get; set; }
}

public class RateLimitSettings
{
    public const string SectionName = "RateLimits";

    // Sign-in, sign-up and account deletion, per client address.
    public int AuthPerMinute { get; set; } = 10;

    // Upload requests per user.
    public int UploadsPerMinute { get; set; } = 30;
}

public class RetentionSettings
{
    public const string SectionName = "Retention";

    // Projects are deleted, with their files, this many days after their last change
    // (upload, edit, reorder or translation request). Readers are told the date.
    [Range(1, 3650)]
    public int ProjectDays { get; set; } = 30;
}

public class FileStorageSettings
{
    public const string SectionName = "FileStorage";
    public const string LocalProvider = "Local";
    public const string S3Provider = "S3";

    public string Provider { get; set; } = LocalProvider;

    public string LocalPath { get; set; } = "storage";

    // Empty for AWS S3. Set for S3-compatible stores (e.g. MinIO in development).
    public string S3ServiceUrl { get; set; } = string.Empty;

    public string S3Region { get; set; } = "eu-north-1";

    public string S3Bucket { get; set; } = string.Empty;

    public string S3AccessKey { get; set; } = string.Empty;

    public string S3SecretKey { get; set; } = string.Empty;

    // How long a signed image link stays valid.
    [Range(1, 1440)]
    public int SignedUrlMinutes { get; set; } = 30;
}

public class WorkerSettings
{
    public const string SectionName = "Worker";

    // Run the Hangfire job server inside the API process (true on Render's single web service).
    public bool RunInApi { get; set; } = true;

    // Pages processed at the same time.
    [Range(1, 32)]
    public int Concurrency { get; set; } = 2;

    // The Python image worker (detection, OCR, text removal, lettering): its Cloud Run https URL
    // in production, http://localhost:8000 locally.
    public string BaseUrl { get; set; } = "http://localhost:8000";

    // Shared secret sent as X-Worker-Key.
    public string ApiKey { get; set; } = string.Empty;

    [Range(10, 900)]
    public int TimeoutSeconds { get; set; } = 180;

    // When the worker can't take the page (asleep and starting, busy, unreachable), try again
    // this many times, waiting RetryDelaySeconds, then twice that, before failing the page.
    [Range(0, 5)]
    public int UnavailableRetries { get; set; } = 2;

    [Range(0, 300)]
    public int RetryDelaySeconds { get; set; } = 20;
}

public class TranslationSettings
{
    public const string SectionName = "Translation";

    public GeminiSettings Gemini { get; set; } = new GeminiSettings();
}

public class GeminiSettings
{
    public string ApiKey { get; set; } = string.Empty;

    // Phase 3: 3.6 Flash with thinking "low" gave clearly better Arabic; Flash-Lite is the fallback
    // when Flash is overloaded or its quota is used up.
    public string Model { get; set; } = "gemini-3.6-flash";

    public string FallbackModel { get; set; } = "gemini-3.5-flash-lite";

    // Sent only to models whose name does not contain "lite". Empty to leave the model default.
    public string Thinking { get; set; } = "low";

    [Range(5, 600)]
    public int TimeoutSeconds { get; set; } = 60;

    // USD per 1M tokens, [input, output]. Output includes thinking tokens.
    public Dictionary<string, decimal[]> Prices { get; set; } = new Dictionary<string, decimal[]>();
}

public class CreditSettings
{
    public const string SectionName = "Credits";

    // Free pages per user per day. A user's own DailyPageAllowance overrides it.
    [Range(0, 100000)]
    public int DailyFreePages { get; set; } = 30;

    // The day resets at midnight in this time zone (IANA id).
    public string TimeZone { get; set; } = "UTC";
}

public class UploadSettings
{
    public const string SectionName = "Uploads";

    [Range(1, 200)]
    public int MaxImageMegabytes { get; set; } = 20;

    [Range(1, 2000)]
    public int MaxRequestMegabytes { get; set; } = 300;

    // Total uncompressed size of the images taken from one archive.
    [Range(1, 5000)]
    public int MaxArchiveMegabytes { get; set; } = 600;

    [Range(1, 5000)]
    public int MaxPagesPerProject { get; set; } = 300;

    [Range(1, 1000)]
    public int MaxProjectsPerUser { get; set; } = 200;
}
