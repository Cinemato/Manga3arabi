using Hangfire;
using Hangfire.PostgreSql;
using Manga3arabi.Api.Auth;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Credits;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Manga3arabi.Api.Pipeline;
using Manga3arabi.Api.Storage;
using Manga3arabi.Api.Translation;
using Manga3arabi.Api.Uploads;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);
IConfiguration config = builder.Configuration;

// ---- Settings
builder.Services.AddOptions<AuthSettings>().Bind(config.GetSection(AuthSettings.SectionName)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<AdminSeedSettings>().Bind(config.GetSection(AdminSeedSettings.SectionName));
builder.Services.AddOptions<CorsSettings>().Bind(config.GetSection(CorsSettings.SectionName));
builder.Services.AddOptions<DatabaseSettings>().Bind(config.GetSection(DatabaseSettings.SectionName));
builder.Services.AddOptions<FileStorageSettings>().Bind(config.GetSection(FileStorageSettings.SectionName)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<WorkerSettings>().Bind(config.GetSection(WorkerSettings.SectionName)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<TranslationSettings>().Bind(config.GetSection(TranslationSettings.SectionName));
builder.Services.AddOptions<CreditSettings>().Bind(config.GetSection(CreditSettings.SectionName)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<RetentionSettings>().Bind(config.GetSection(RetentionSettings.SectionName)).ValidateDataAnnotations().ValidateOnStart();
builder.Services.AddOptions<UploadSettings>().Bind(config.GetSection(UploadSettings.SectionName)).ValidateDataAnnotations().ValidateOnStart();

UploadSettings uploadLimits = config.GetSection(UploadSettings.SectionName).Get<UploadSettings>() ?? new UploadSettings();
long maxRequestBytes = uploadLimits.MaxRequestMegabytes * 1024L * 1024L;
builder.WebHost.ConfigureKestrel(kestrel => kestrel.Limits.MaxRequestBodySize = maxRequestBytes);
builder.Services.Configure<FormOptions>(form => form.MultipartBodyLengthLimit = maxRequestBytes);

ReverseProxySettings proxy = config.GetSection(ReverseProxySettings.SectionName).Get<ReverseProxySettings>() ?? new ReverseProxySettings();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    if (proxy.TrustAllProxies)
    {
        options.KnownIPNetworks.Clear();
        options.KnownProxies.Clear();
    }
});

// ---- Database and jobs
string connectionString = ConnectionStringReader.Read(config);
builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString).UseSnakeCaseNamingConvention());

WorkerSettings workerSettings = config.GetSection(WorkerSettings.SectionName).Get<WorkerSettings>() ?? new WorkerSettings();
builder.Services.AddHangfire(hangfire => hangfire
    .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
    .UseSimpleAssemblyNameTypeSerializer()
    .UseRecommendedSerializerSettings()
    .UsePostgreSqlStorage(storage => storage.UseNpgsqlConnection(connectionString),
        new PostgreSqlStorageOptions { SchemaName = "hangfire", PrepareSchemaIfNecessary = true }));
if (workerSettings.RunInApi)
{
    builder.Services.AddHangfireServer(server => server.WorkerCount = workerSettings.Concurrency);
}

// ---- Auth and HTTP
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.ConfigureOptions<JwtBearerOptionsSetup>();
builder.Services.AddAuthorization();
builder.Services.AddCors();
builder.Services.ConfigureOptions<CorsOptionsSetup>();
RateLimitSettings rateLimits = config.GetSection(RateLimitSettings.SectionName).Get<RateLimitSettings>() ?? new RateLimitSettings();
builder.Services.AddRateLimiter(options => RateLimitingSetup.Configure(options, rateLimits));
builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks().AddDbContextCheck<AppDbContext>();

// ---- App services
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddSingleton<TokenService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<CreditService>();
builder.Services.AddScoped<UploadService>();
builder.Services.AddScoped<TranslationQueue>();
builder.Services.AddScoped<PageTranslationJob>();
builder.Services.AddScoped<ProjectCleanupJob>();
builder.Services.AddScoped<IPageQueue, HangfirePageQueue>();
builder.Services.AddSingleton<FileLinkSigner>();
builder.Services.AddHttpClient<IWorkerClient, HttpWorkerClient>();
builder.Services.AddHttpClient<ITranslationProvider, GeminiTranslationProvider>();

string storageProvider = config.GetSection(FileStorageSettings.SectionName)["Provider"] ?? FileStorageSettings.LocalProvider;
if (string.Equals(storageProvider, FileStorageSettings.S3Provider, StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddSingleton<IFileStorage, S3FileStorage>();
}
else
{
    builder.Services.AddSingleton<IFileStorage, LocalFileStorage>();
}

WebApplication app = builder.Build();

app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
    // Job dashboard, Development only (it has no sign-in of its own here).
    app.UseHangfireDashboard("/hangfire");
}

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health");
app.MapFallbackToFile("index.html");

await DatabaseInitializer.InitializeAsync(app.Services);
// Daily at 03:00 UTC: delete projects past their retention date.
app.Services.GetRequiredService<IRecurringJobManager>()
    .AddOrUpdate<ProjectCleanupJob>("project-cleanup", job => job.RunAsync(CancellationToken.None), Cron.Daily(3));
await app.RunAsync();

public partial class Program;
