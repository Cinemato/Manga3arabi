using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Manga3arabi.Api.Configuration;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Pipeline;

// The Python image worker (worker/), on Google Cloud Run: it starts when a page arrives and
// scales to zero when idle, so the first call after a quiet spell waits for it to wake. It is
// stateless: it reads and writes images in the same storage by key, and never sees users,
// projects or credits. Contract (JSON, snake_case, header X-Worker-Key):
//
//   POST /extract  { image_key, source_language }
//               -> { language, blocks: [ { id, text, box, vertical, polys, confidence } ] }
//   POST /render   { image_key, output_key, blocks (as returned by /extract), translations: [ { id, arabic, keep_original } ] }
//               -> { output_key }
//
// The backend keeps the extract blocks as they came (extra fields included) and sends them
// back to /render, so geometry stays the worker's business.
public interface IWorkerClient
{
    Task<ExtractResponse> ExtractAsync(ExtractRequest request, CancellationToken cancellationToken);

    Task<RenderResponse> RenderAsync(RenderRequest request, CancellationToken cancellationToken);
}

public class ExtractRequest
{
    [JsonPropertyName("image_key")]
    public string ImageKey { get; set; } = string.Empty;

    [JsonPropertyName("source_language")]
    public string SourceLanguage { get; set; } = "auto";
}

public class ExtractedBlock
{
    [JsonPropertyName("id")]
    public int Id { get; set; }

    [JsonPropertyName("text")]
    public string Text { get; set; } = string.Empty;

    // Everything else the worker sent (box, lines, vertical...): kept and sent back as is.
    [JsonExtensionData]
    public Dictionary<string, JsonElement>? Extra { get; set; }
}

public class ExtractResponse
{
    // The detected language when the request said "auto".
    [JsonPropertyName("language")]
    public string Language { get; set; } = string.Empty;

    [JsonPropertyName("blocks")]
    public List<ExtractedBlock> Blocks { get; set; } = new List<ExtractedBlock>();
}

public class RenderTranslation
{
    [JsonPropertyName("id")]
    public int Id { get; set; }

    [JsonPropertyName("arabic")]
    public string Arabic { get; set; } = string.Empty;

    [JsonPropertyName("keep_original")]
    public bool KeepOriginal { get; set; }
}

public class RenderRequest
{
    [JsonPropertyName("image_key")]
    public string ImageKey { get; set; } = string.Empty;

    [JsonPropertyName("output_key")]
    public string OutputKey { get; set; } = string.Empty;

    [JsonPropertyName("blocks")]
    public List<ExtractedBlock> Blocks { get; set; } = new List<ExtractedBlock>();

    [JsonPropertyName("translations")]
    public List<RenderTranslation> Translations { get; set; } = new List<RenderTranslation>();
}

public class RenderResponse
{
    [JsonPropertyName("output_key")]
    public string OutputKey { get; set; } = string.Empty;
}

// The worker could not be reached or timed out: worth a free retry later.
public class WorkerUnavailableException : Exception
{
    public WorkerUnavailableException(string message, Exception? inner = null) : base(message, inner)
    {
    }
}

// The worker answered with an error for this page.
public class WorkerFailedException : Exception
{
    public WorkerFailedException(string message) : base(message)
    {
    }
}

public class HttpWorkerClient : IWorkerClient
{
    private readonly HttpClient _http;
    private readonly WorkerSettings _settings;
    private readonly ILogger<HttpWorkerClient> _logger;

    // Overridable in tests.
    public Func<TimeSpan, CancellationToken, Task> Delay { get; set; } = Task.Delay;

    public HttpWorkerClient(HttpClient http, IOptions<WorkerSettings> options, ILogger<HttpWorkerClient> logger)
    {
        WorkerSettings settings = options.Value;
        _settings = settings;
        _logger = logger;
        _http = http;
        // A bare "host:port" (a private network address) means plain http.
        string baseUrl = settings.BaseUrl.Contains("://", StringComparison.Ordinal) ? settings.BaseUrl : "http://" + settings.BaseUrl;
        _http.BaseAddress = new Uri(baseUrl.TrimEnd('/') + "/");
        _http.Timeout = TimeSpan.FromSeconds(settings.TimeoutSeconds);
        if (!string.IsNullOrEmpty(settings.ApiKey))
        {
            _http.DefaultRequestHeaders.Add("X-Worker-Key", settings.ApiKey);
        }
    }

    public Task<ExtractResponse> ExtractAsync(ExtractRequest request, CancellationToken cancellationToken)
    {
        return PostAsync<ExtractRequest, ExtractResponse>("extract", request, cancellationToken);
    }

    public Task<RenderResponse> RenderAsync(RenderRequest request, CancellationToken cancellationToken)
    {
        return PostAsync<RenderRequest, RenderResponse>("render", request, cancellationToken);
    }

    // Both calls are safe to repeat: /extract only reads, and /render writes the same output key.
    private async Task<TResponse> PostAsync<TRequest, TResponse>(string path, TRequest request, CancellationToken cancellationToken)
    {
        for (int attempt = 0; ; attempt++)
        {
            try
            {
                return await PostOnceAsync<TRequest, TResponse>(path, request, cancellationToken);
            }
            catch (WorkerUnavailableException exception) when (attempt < _settings.UnavailableRetries)
            {
                TimeSpan wait = TimeSpan.FromSeconds(_settings.RetryDelaySeconds * (attempt + 1));
                _logger.LogWarning("{Message}; trying again in {Seconds} s", exception.Message, wait.TotalSeconds);
                await Delay(wait, cancellationToken);
            }
        }
    }

    private async Task<TResponse> PostOnceAsync<TRequest, TResponse>(string path, TRequest request, CancellationToken cancellationToken)
    {
        HttpResponseMessage response;
        try
        {
            response = await _http.PostAsJsonAsync(path, request, cancellationToken);
        }
        catch (HttpRequestException exception)
        {
            throw new WorkerUnavailableException($"Worker /{path} unreachable: {exception.Message}", exception);
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            throw new WorkerUnavailableException($"Worker /{path} timed out", exception);
        }

        using (response)
        {
            // 429: Cloud Run has no free instance (max instances reached) right now.
            if ((int)response.StatusCode is 429 or 502 or 503 or 504)
            {
                throw new WorkerUnavailableException($"Worker /{path} returned {(int)response.StatusCode}");
            }
            if (!response.IsSuccessStatusCode)
            {
                string body = await response.Content.ReadAsStringAsync(cancellationToken);
                throw new WorkerFailedException($"Worker /{path} returned {(int)response.StatusCode}: {(body.Length > 400 ? body[..400] : body)}");
            }
            return await response.Content.ReadFromJsonAsync<TResponse>(cancellationToken)
                ?? throw new WorkerFailedException($"Worker /{path} returned an empty body");
        }
    }
}
