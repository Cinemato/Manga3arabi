using System.Collections.Concurrent;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Manga3arabi.Api;
using Manga3arabi.Api.Pipeline;
using Manga3arabi.Api.Storage;
using Manga3arabi.Api.Translation;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Testcontainers.PostgreSql;

namespace Manga3arabi.Tests;

// The real API against a real PostgreSQL (Docker), with the Python worker and Gemini replaced
// by fakes, and jobs run on demand instead of by Hangfire.
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const int DailyPages = 5;

    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:17-alpine").Build();

    public string StoragePath { get; } = Path.Combine(Path.GetTempPath(), "manga3arabi-tests-" + Guid.NewGuid().ToString("N"));

    public FakeWorker Worker { get; } = new FakeWorker();

    public FakeTranslator Translator { get; } = new FakeTranslator();

    public ManualPageQueue Queue { get; } = new ManualPageQueue();

    public async Task InitializeAsync()
    {
        await _postgres.StartAsync();
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        await base.DisposeAsync();
        await _postgres.DisposeAsync();
        if (Directory.Exists(StoragePath))
        {
            Directory.Delete(StoragePath, recursive: true);
        }
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        // UseSetting, not ConfigureAppConfiguration: Program reads some values before Build().
        builder.UseSetting("ConnectionStrings:Default", _postgres.GetConnectionString());
        builder.UseSetting("Auth:SigningKey", "test-signing-key-0123456789-0123456789-0123456789");
        builder.UseSetting("FileStorage:Provider", "Local");
        builder.UseSetting("FileStorage:LocalPath", StoragePath);
        builder.UseSetting("Worker:RunInApi", "false");
        builder.UseSetting("Credits:DailyFreePages", DailyPages.ToString());
        builder.UseSetting("RateLimits:AuthPerMinute", "1000");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IWorkerClient>();
            services.AddSingleton<IWorkerClient>(provider =>
            {
                Worker.Storage = provider.GetRequiredService<IFileStorage>();
                return Worker;
            });
            services.RemoveAll<ITranslationProvider>();
            services.AddSingleton<ITranslationProvider>(Translator);
            services.RemoveAll<IPageQueue>();
            services.AddSingleton<IPageQueue>(Queue);
        });
    }

    // Runs every queued page job, as Hangfire would.
    public async Task RunQueuedJobsAsync()
    {
        while (Queue.Pending.TryDequeue(out Guid pageId))
        {
            using IServiceScope scope = Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<PageTranslationJob>().RunAsync(pageId, CancellationToken.None);
        }
    }

    // A new user with a signed-in client. Each test uses its own user, so credits and
    // projects never mix between tests.
    public async Task<HttpClient> SignedInClientAsync(string? email = null)
    {
        HttpClient client = CreateClient();
        email ??= $"user-{Guid.NewGuid():N}@test.local";
        HttpResponseMessage response = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest(email, "password-123", "Tester"));
        response.EnsureSuccessStatusCode();
        AuthResponse auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return client;
    }
}

public class ManualPageQueue : IPageQueue
{
    public ConcurrentQueue<Guid> Pending { get; } = new ConcurrentQueue<Guid>();

    public void Enqueue(Guid pageId)
    {
        Pending.Enqueue(pageId);
    }
}

public class FakeWorker : IWorkerClient
{
    public IFileStorage? Storage { get; set; }

    // Per image key: how many text blocks the page has. Default 2.
    public ConcurrentDictionary<string, int> BlockCounts { get; } = new ConcurrentDictionary<string, int>();

    public Exception? FailExtract { get; set; }

    public Task<ExtractResponse> ExtractAsync(ExtractRequest request, CancellationToken cancellationToken)
    {
        if (FailExtract != null)
        {
            throw FailExtract;
        }
        int count = BlockCounts.GetValueOrDefault(request.ImageKey, 2);
        ExtractResponse response = new ExtractResponse { Language = "ja" };
        for (int i = 0; i < count; i++)
        {
            response.Blocks.Add(new ExtractedBlock
            {
                Id = i,
                Text = $"text {i} of {request.ImageKey}",
                Extra = new Dictionary<string, System.Text.Json.JsonElement>
                {
                    ["box"] = System.Text.Json.JsonSerializer.SerializeToElement(new[] { 10, 20, 30, 40 }),
                },
            });
        }
        return Task.FromResult(response);
    }

    public List<RenderRequest> Renders { get; } = new List<RenderRequest>();

    public async Task<RenderResponse> RenderAsync(RenderRequest request, CancellationToken cancellationToken)
    {
        lock (Renders)
        {
            Renders.Add(request);
        }
        using MemoryStream image = new MemoryStream(TestImages.Jpeg("translated " + request.ImageKey));
        await Storage!.SaveAsync(request.OutputKey, image, "image/jpeg", cancellationToken);
        return new RenderResponse { OutputKey = request.OutputKey };
    }
}

public class FakeTranslator : ITranslationProvider
{
    public ConcurrentBag<TranslationRequest> Requests { get; } = new ConcurrentBag<TranslationRequest>();

    public Task<TranslationResult> TranslateAsync(TranslationRequest request, CancellationToken cancellationToken)
    {
        Requests.Add(request);
        List<TranslatedBlock> blocks = request.Blocks
            .Select(b => new TranslatedBlock(b.Id, $"ترجمة {b.Id}", false, "unknown", "none"))
            .ToList();
        return Task.FromResult(new TranslationResult(blocks, "fake-model", false, 100, 50, 0.0001m, 0));
    }
}

public static class TestImages
{
    public static byte[] Png(string marker = "")
    {
        return [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, .. System.Text.Encoding.UTF8.GetBytes(marker + new string('x', 64))];
    }

    public static byte[] Jpeg(string marker = "")
    {
        return [0xFF, 0xD8, 0xFF, 0xE0, .. System.Text.Encoding.UTF8.GetBytes(marker + new string('x', 64))];
    }
}
