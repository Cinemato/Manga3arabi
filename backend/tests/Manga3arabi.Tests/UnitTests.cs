using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Pipeline;
using Manga3arabi.Api.Translation;
using Manga3arabi.Api.Uploads;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Tests;

public class NaturalOrderTests
{
    [Fact]
    public void Numbers_sort_by_value()
    {
        List<string> names = ["page10.png", "Page2.png", "page1.png", "a/010.jpg", "a/9.jpg", "page02b.png"];
        names.Sort(NaturalComparer.Instance);
        Assert.Equal(["a/9.jpg", "a/010.jpg", "page1.png", "Page2.png", "page02b.png", "page10.png"], names);
    }
}

public class ImageTypeTests
{
    [Fact]
    public void Types_come_from_the_bytes()
    {
        Assert.Equal("image/png", ImageTypes.Detect(TestImages.Png())?.ContentType);
        Assert.Equal("image/jpeg", ImageTypes.Detect(TestImages.Jpeg())?.ContentType);
        Assert.Equal("image/webp", ImageTypes.Detect([.. "RIFF"u8, 1, 2, 3, 4, .. "WEBP"u8])?.ContentType);
        Assert.Null(ImageTypes.Detect("<svg></svg>"u8));
        Assert.True(ImageTypes.IsZip([0x50, 0x4B, 0x03, 0x04]));
    }
}

public class ArabicTextTests
{
    [Theory]
    [InlineData("أهذا يرضيكَ؟!ا", "أهذا يرضيكَ؟!")]
    [InlineData("أَسَعِيدَةٌ الآنَ؟!ფ", "أَسَعِيدَةٌ الآنَ؟!")]
    [InlineData("أمستحيل هذا!ـ", "أمستحيل هذا!")]
    [InlineData("  كنتُ في انتظارك يا مجدي…  ", "كنتُ في انتظارك يا مجدي…")]
    [InlineData("OK 2014!", "OK 2014!")]
    public void Clean_removes_stray_characters_and_keeps_tashkeel(string input, string expected)
    {
        Assert.Equal(expected, ArabicText.Clean(input));
    }
}

public class GeminiProviderTests
{
    private class ScriptedHandler : HttpMessageHandler
    {
        private readonly Func<string, string, HttpResponseMessage> _respond;

        public List<(string Model, string Body)> Calls { get; } = new List<(string, string)>();

        public ScriptedHandler(Func<string, string, HttpResponseMessage> respond)
        {
            _respond = respond;
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            string model = request.RequestUri!.AbsolutePath.Split('/').Last().Split(':')[0];
            string body = await request.Content!.ReadAsStringAsync(cancellationToken);
            Calls.Add((model, body));
            return _respond(model, body);
        }
    }

    private static HttpResponseMessage Ok(string arabic = "كنتُ في انتظاركَ يا مجدي.ا")
    {
        JsonObject inner = new JsonObject
        {
            ["items"] = new JsonArray(new JsonObject
            {
                ["id"] = 0, ["speaker"] = "سعاد (female)", ["addressee"] = "مجدي (male)", ["arabic"] = arabic, ["keep_original"] = false,
            }, new JsonObject
            {
                ["id"] = 1, ["speaker"] = "unknown", ["addressee"] = "none", ["arabic"] = "ドクン", ["keep_original"] = true,
            }),
        };
        JsonObject response = new JsonObject
        {
            ["candidates"] = new JsonArray(new JsonObject
            {
                ["content"] = new JsonObject { ["parts"] = new JsonArray(new JsonObject { ["text"] = inner.ToJsonString() }) },
            }),
            ["usageMetadata"] = new JsonObject { ["promptTokenCount"] = 700, ["candidatesTokenCount"] = 150, ["thoughtsTokenCount"] = 50 },
        };
        return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(response.ToJsonString(), Encoding.UTF8, "application/json") };
    }

    private static HttpResponseMessage Status(HttpStatusCode code, string body = "{}")
    {
        return new HttpResponseMessage(code) { Content = new StringContent(body) };
    }

    private static (GeminiTranslationProvider Provider, ScriptedHandler Handler) Create(Func<string, string, HttpResponseMessage> respond)
    {
        ScriptedHandler handler = new ScriptedHandler(respond);
        TranslationSettings settings = new TranslationSettings();
        settings.Gemini.ApiKey = "test-key";
        settings.Gemini.Prices["gemini-3.6-flash"] = [0.75m, 3.75m];
        GeminiTranslationProvider provider = new GeminiTranslationProvider(new HttpClient(handler), Options.Create(settings),
            NullLogger<GeminiTranslationProvider>.Instance);
        provider.Delay = (_, _) => Task.CompletedTask;
        return (provider, handler);
    }

    private static TranslationRequest Request()
    {
        return new TranslationRequest("ja", "msa", [new SourceBlock(0, "ずっと待っていたよ、マジディ。"), new SourceBlock(1, "ドクン")],
            [new GlossaryCharacter("مجدي", ["マジディ"], "male", null)], "Suad talks to Majdy.", ["まさか…"]);
    }

    [Fact]
    public async Task Used_up_prepaid_credits_report_the_service_unavailable()
    {
        (GeminiTranslationProvider provider, ScriptedHandler handler) = Create((_, _) =>
            Status(HttpStatusCode.PaymentRequired, "{\"error\":{\"code\":402,\"message\":\"Your prepayment credits are depleted.\"}}"));

        await Assert.ThrowsAsync<TranslationUnavailableException>(() => provider.TranslateAsync(Request(), CancellationToken.None));
        Assert.Single(handler.Calls); // no retries, no fallback: the same account pays for both
    }

    [Fact]
    public async Task Sends_glossary_thinking_and_schema_and_parses_the_answer()
    {
        (GeminiTranslationProvider provider, ScriptedHandler handler) = Create((_, _) => Ok());

        TranslationResult result = await provider.TranslateAsync(Request(), CancellationToken.None);

        (string model, string body) = Assert.Single(handler.Calls);
        Assert.Equal("gemini-3.6-flash", model);
        JsonNode sent = JsonNode.Parse(body)!;
        Assert.Equal("low", sent["generationConfig"]!["thinkingConfig"]!["thinkingLevel"]!.GetValue<string>());
        Assert.Equal("speaker", sent["generationConfig"]!["responseSchema"]!["properties"]!["items"]!["items"]!["propertyOrdering"]![1]!.GetValue<string>());
        JsonNode payload = JsonNode.Parse(sent["contents"]![0]!["parts"]![0]!["text"]!.GetValue<string>())!;
        Assert.Equal("مجدي", payload["glossary"]!["characters"]![0]!["arabic"]!.GetValue<string>());
        Assert.Equal("Suad talks to Majdy.", payload["glossary"]!["notes"]!.GetValue<string>());
        Assert.Equal("まさか…", payload["previous_page"]![0]!.GetValue<string>());

        Assert.Equal("كنتُ في انتظاركَ يا مجدي.", result.Blocks[0].Arabic); // stray alef removed
        Assert.True(result.Blocks[1].KeepOriginal);
        Assert.Equal((700, 200), (result.InputTokens, result.OutputTokens)); // thinking counts as output
        Assert.Equal((700 * 0.75m + 200 * 3.75m) / 1_000_000m, result.CostUsd);
        Assert.False(result.FallbackUsed);
    }

    [Fact]
    public async Task Overloaded_main_model_falls_back_after_two_tries()
    {
        (GeminiTranslationProvider provider, ScriptedHandler handler) = Create((model, _) =>
            model == "gemini-3.6-flash" ? Status(HttpStatusCode.ServiceUnavailable) : Ok());

        TranslationResult result = await provider.TranslateAsync(Request(), CancellationToken.None);

        Assert.Equal(["gemini-3.6-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"], handler.Calls.Select(c => c.Model));
        Assert.True(result.FallbackUsed);
        Assert.Equal("gemini-3.5-flash-lite", result.Model);
        // Flash-Lite does not think: no thinking setting is sent to it.
        Assert.Null(JsonNode.Parse(handler.Calls[2].Body)!["generationConfig"]!["thinkingConfig"]);
    }

    [Fact]
    public async Task Daily_quota_falls_back_at_once()
    {
        (GeminiTranslationProvider provider, ScriptedHandler handler) = Create((model, _) =>
            model == "gemini-3.6-flash"
                ? Status(HttpStatusCode.TooManyRequests, "{\"quotaId\":\"GenerateRequestsPerDayPerProjectPerModel-FreeTier\"}")
                : Ok());

        TranslationResult result = await provider.TranslateAsync(Request(), CancellationToken.None);

        Assert.Equal(["gemini-3.6-flash", "gemini-3.5-flash-lite"], handler.Calls.Select(c => c.Model));
        Assert.True(result.FallbackUsed);
    }

    [Fact]
    public async Task Both_models_down_is_unavailable()
    {
        (GeminiTranslationProvider provider, ScriptedHandler handler) = Create((_, _) => Status(HttpStatusCode.ServiceUnavailable));

        await Assert.ThrowsAsync<TranslationUnavailableException>(() => provider.TranslateAsync(Request(), CancellationToken.None));
        Assert.Equal(2 + 5, handler.Calls.Count);
    }
}

public class WorkerClientTests
{
    private class StatusHandler : HttpMessageHandler
    {
        private readonly Queue<HttpStatusCode> _codes;
        public int Calls { get; private set; }

        public StatusHandler(params HttpStatusCode[] codes)
        {
            _codes = new Queue<HttpStatusCode>(codes);
        }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            HttpStatusCode code = _codes.Count > 0 ? _codes.Dequeue() : HttpStatusCode.OK;
            return Task.FromResult(new HttpResponseMessage(code)
            {
                Content = new StringContent(code == HttpStatusCode.OK ? "{\"language\":\"ja\",\"blocks\":[]}" : "busy", Encoding.UTF8, "application/json"),
            });
        }
    }

    private static (HttpWorkerClient Client, List<TimeSpan> Waits) Create(StatusHandler handler, int retries = 2)
    {
        WorkerSettings settings = new WorkerSettings { BaseUrl = "https://worker.example", UnavailableRetries = retries, RetryDelaySeconds = 20 };
        HttpWorkerClient client = new HttpWorkerClient(new HttpClient(handler), Options.Create(settings), NullLogger<HttpWorkerClient>.Instance);
        List<TimeSpan> waits = new List<TimeSpan>();
        client.Delay = (wait, _) => { waits.Add(wait); return Task.CompletedTask; };
        return (client, waits);
    }

    [Fact]
    public async Task Waits_for_a_waking_worker_and_succeeds()
    {
        StatusHandler handler = new StatusHandler(HttpStatusCode.ServiceUnavailable, HttpStatusCode.TooManyRequests);
        (HttpWorkerClient client, List<TimeSpan> waits) = Create(handler);

        ExtractResponse response = await client.ExtractAsync(new ExtractRequest { ImageKey = "k" }, CancellationToken.None);

        Assert.Equal("ja", response.Language);
        Assert.Equal(3, handler.Calls);
        Assert.Equal(new[] { TimeSpan.FromSeconds(20), TimeSpan.FromSeconds(40) }, waits);
    }

    [Fact]
    public async Task Gives_up_after_the_retries()
    {
        StatusHandler handler = new StatusHandler(HttpStatusCode.ServiceUnavailable, HttpStatusCode.ServiceUnavailable, HttpStatusCode.ServiceUnavailable);
        (HttpWorkerClient client, _) = Create(handler);

        await Assert.ThrowsAsync<WorkerUnavailableException>(() => client.ExtractAsync(new ExtractRequest { ImageKey = "k" }, CancellationToken.None));
        Assert.Equal(3, handler.Calls);
    }

    [Fact]
    public async Task Does_not_retry_a_page_error()
    {
        StatusHandler handler = new StatusHandler(HttpStatusCode.InternalServerError);
        (HttpWorkerClient client, List<TimeSpan> waits) = Create(handler);

        await Assert.ThrowsAsync<WorkerFailedException>(() => client.ExtractAsync(new ExtractRequest { ImageKey = "k" }, CancellationToken.None));
        Assert.Equal(1, handler.Calls);
        Assert.Empty(waits);
    }
}
