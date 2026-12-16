using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Manga3arabi.Api.Configuration;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Translation;

// The one provider abstraction in the app: providers really do need to be switchable.
public interface ITranslationProvider
{
    Task<TranslationResult> TranslateAsync(TranslationRequest request, CancellationToken cancellationToken);
}

public record SourceBlock(int Id, string Text);

public record GlossaryCharacter(
    [property: JsonPropertyName("arabic")] string Arabic,
    [property: JsonPropertyName("source_names")] List<string> SourceNames,
    [property: JsonPropertyName("gender")] string Gender,
    [property: JsonPropertyName("about")] string? About);

public record TranslationRequest(
    string SourceLanguage,
    string ArabicStyle,
    IReadOnlyList<SourceBlock> Blocks,
    IReadOnlyList<GlossaryCharacter> Characters,
    string? Notes,
    IReadOnlyList<string>? PreviousPage);

public record TranslatedBlock(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("arabic")] string Arabic,
    [property: JsonPropertyName("keep_original")] bool KeepOriginal,
    [property: JsonPropertyName("speaker")] string? Speaker,
    [property: JsonPropertyName("addressee")] string? Addressee);

public record TranslationResult(
    IReadOnlyList<TranslatedBlock> Blocks,
    string Model,
    bool FallbackUsed,
    int InputTokens,
    int OutputTokens,
    decimal? CostUsd,
    int Retries);

// The provider could not be reached (overloaded, quota, timeouts) after retries and fallback.
public class TranslationUnavailableException : Exception
{
    public TranslationUnavailableException(string message) : base(message)
    {
    }
}

public static class ArabicText
{
    private static readonly Regex StrayAfterPunctuation = new Regex("([؟!?.…])[اـ]+$", RegexOptions.Compiled);

    // Removes what models sometimes add by mistake: letters from other scripts (e.g. a stray
    // Georgian ფ) and an alef or tatweel after the closing punctuation («يرضيكَ؟!ا»).
    // Tashkeel stays: it can be the only mark of gender (أنتِ / أنتَ).
    public static string Clean(string text)
    {
        StringBuilder kept = new StringBuilder(text.Length);
        foreach (Rune rune in text.EnumerateRunes())
        {
            UnicodeCategory category = Rune.GetUnicodeCategory(rune);
            bool isLetterOrMark = category <= UnicodeCategory.OtherLetter
                || category is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark;
            if (isLetterOrMark && !rune.IsAscii && !IsArabic(rune))
            {
                continue;
            }
            kept.Append(rune.ToString());
        }
        return StrayAfterPunctuation.Replace(kept.ToString().Trim(), "$1");
    }

    private static bool IsArabic(Rune rune)
    {
        int c = rune.Value;
        return c is >= 0x0600 and <= 0x06FF or >= 0x0750 and <= 0x077F or >= 0x08A0 and <= 0x08FF
            or >= 0xFB50 and <= 0xFDFF or >= 0xFE70 and <= 0xFEFF;
    }
}

public class GeminiTranslationProvider : ITranslationProvider
{
    private static readonly Dictionary<string, string> Styles = new Dictionary<string, string>
    {
        ["msa"] = "Modern Standard Arabic (فصحى), simple and natural, as in a well-translated manga.",
        ["casual"] = "Light, casual Arabic close to everyday speech, readable across the Arab world.",
        ["egyptian"] = "Egyptian Arabic dialect (العامية المصرية).",
        ["gulf"] = "Gulf Arabic dialect (اللهجة الخليجية).",
    };

    private const string SystemPrompt = """
        You translate manga and comic lettering into Arabic for Arabic readers.

        You receive one page's text blocks, in reading order, as JSON. For each block return:
        - "id": the same id.
        - "speaker": who says this line, with gender, e.g. "Pepper (female)". "narration" for captions, "unknown" if it cannot be told.
        - "addressee": who the line is said to, with gender, e.g. "Carrot (male)". "none" if the line addresses nobody (narration, talking about a thing, thinking aloud).
        - "arabic": the Arabic translation. Its gender endings follow the speaker for "I" and the addressee for "you", never the other way round. A thing being talked about (a potion, a plan) takes its own grammatical gender, not a character's.
        - "keep_original": true if the block must stay as drawn: sound effects and onomatopoeia (e.g. ドクン, ぱらぱら, BOOM), credits, signatures, URLs and dates. Otherwise false.

        Rules:
        - Style: {style}
        - Translate meaning and tone, not word for word. Keep it short: it must fit the same speech bubble.
        - Character names: when a glossary is given, write each character's name exactly as its "arabic" field, whatever spelling the source uses.
        - Gender: Arabic marks the gender of the speaker and of the person spoken to (أنتَ/أنتِ, verb and adjective endings); the source usually does not. Use the glossary genders: work out who is speaking and who is being addressed (a name in the line, the notes, the previous page) and make every pronoun, verb and adjective agree. Never guess against the glossary.
        - Previous page: "previous_page" holds the source text of the page before, for context only. Do not translate it.
        - Use Arabic punctuation (، ؟ !) and the ellipsis character (…). Do not add tashkeel except where a word would be ambiguous.
        - The OCR text may contain small recognition errors: translate what was most likely written.
        - Never add notes, romanization or explanations. Output Arabic only in "arabic".
        """;

    // Speaker and addressee come before the Arabic, so the model decides who talks to whom
    // first (Phase 3: this fixed the gender of "you").
    private static readonly JsonObject Schema = JsonNode.Parse("""
        {
          "type": "OBJECT",
          "properties": {
            "items": {
              "type": "ARRAY",
              "items": {
                "type": "OBJECT",
                "properties": {
                  "id": { "type": "INTEGER" },
                  "speaker": { "type": "STRING" },
                  "addressee": { "type": "STRING" },
                  "arabic": { "type": "STRING" },
                  "keep_original": { "type": "BOOLEAN" }
                },
                "required": ["id", "speaker", "addressee", "arabic", "keep_original"],
                "propertyOrdering": ["id", "speaker", "addressee", "arabic", "keep_original"]
              }
            }
          },
          "required": ["items"]
        }
        """)!.AsObject();

    private static readonly HashSet<HttpStatusCode> RetryStatus =
    [
        HttpStatusCode.TooManyRequests, HttpStatusCode.InternalServerError, HttpStatusCode.BadGateway,
        HttpStatusCode.ServiceUnavailable, HttpStatusCode.GatewayTimeout,
    ];

    private readonly HttpClient _http;
    private readonly GeminiSettings _settings;
    private readonly ILogger<GeminiTranslationProvider> _logger;

    // Waits between retries; tests replace it to run instantly.
    public Func<TimeSpan, CancellationToken, Task> Delay { get; set; } = Task.Delay;

    public GeminiTranslationProvider(HttpClient http, IOptions<TranslationSettings> settings, ILogger<GeminiTranslationProvider> logger)
    {
        _http = http;
        _settings = settings.Value.Gemini;
        _logger = logger;
        _http.Timeout = Timeout.InfiniteTimeSpan; // per-attempt timeout below
    }

    public async Task<TranslationResult> TranslateAsync(TranslationRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(_settings.ApiKey))
        {
            throw new TranslationUnavailableException("Translation:Gemini:ApiKey is not configured.");
        }

        JsonObject body = BuildBody(request);
        bool hasFallback = !string.IsNullOrWhiteSpace(_settings.FallbackModel);
        string model = _settings.Model;
        // The main model gets two tries: past that, the reader is better served by the
        // fallback now than by the better model minutes later.
        (HttpResponseMessage? response, int retries) = await PostAsync(model, body, hasFallback ? 2 : 6, cancellationToken);
        if (response == null && hasFallback)
        {
            model = _settings.FallbackModel;
            _logger.LogWarning("Gemini {Main} unavailable, falling back to {Fallback}", _settings.Model, model);
            (response, int more) = await PostAsync(model, body, 5, cancellationToken);
            retries += more;
        }
        if (response == null)
        {
            throw new TranslationUnavailableException($"Gemini unavailable: {_settings.Model}" + (hasFallback ? $" and {_settings.FallbackModel}" : ""));
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                string error = await response.Content.ReadAsStringAsync(cancellationToken);
                // 402: the Gemini account's prepaid credits are used up. Not the page's fault and
                // the fallback model bills the same account, so report the service as unavailable.
                if (response.StatusCode == HttpStatusCode.PaymentRequired)
                {
                    _logger.LogError("Gemini billing: prepaid credits are used up; add funds in AI Studio. {Error}", Truncate(error, 300));
                    throw new TranslationUnavailableException($"Gemini {model} returned 402 (prepaid credits used up)");
                }
                throw new HttpRequestException($"Gemini {model} returned {(int)response.StatusCode}: {Truncate(error, 400)}");
            }
            JsonObject data = (await response.Content.ReadFromJsonAsync<JsonObject>(cancellationToken))!;
            return Parse(data, model, model != _settings.Model, retries);
        }
    }

    private JsonObject BuildBody(TranslationRequest request)
    {
        JsonObject payload = new JsonObject
        {
            ["source_language"] = request.SourceLanguage,
            ["blocks"] = new JsonArray(request.Blocks.Select(b => (JsonNode)new JsonObject { ["id"] = b.Id, ["text"] = b.Text }).ToArray()),
        };
        if (request.Characters.Count > 0 || !string.IsNullOrWhiteSpace(request.Notes))
        {
            JsonObject glossary = new JsonObject
            {
                ["characters"] = JsonSerializer.SerializeToNode(request.Characters),
            };
            if (!string.IsNullOrWhiteSpace(request.Notes))
            {
                glossary["notes"] = request.Notes;
            }
            payload["glossary"] = glossary;
        }
        if (request.PreviousPage is { Count: > 0 })
        {
            payload["previous_page"] = new JsonArray(request.PreviousPage.Select(t => (JsonNode)JsonValue.Create(t)!).ToArray());
        }

        string style = Styles.GetValueOrDefault(request.ArabicStyle, Styles["msa"]);
        return new JsonObject
        {
            ["systemInstruction"] = new JsonObject
            {
                ["parts"] = new JsonArray(new JsonObject { ["text"] = SystemPrompt.Replace("{style}", style) }),
            },
            ["contents"] = new JsonArray(new JsonObject
            {
                ["role"] = "user",
                ["parts"] = new JsonArray(new JsonObject { ["text"] = payload.ToJsonString() }),
            }),
            ["generationConfig"] = new JsonObject
            {
                ["responseMimeType"] = "application/json",
                ["responseSchema"] = Schema.DeepClone(),
                ["temperature"] = 0.3,
            },
        };
    }

    // Calls one model, retrying overload errors and timeouts. Returns null if the model was
    // still unavailable after all attempts, or at once if its daily quota is used up.
    private async Task<(HttpResponseMessage? Response, int Retries)> PostAsync(string model, JsonObject body, int attempts,
        CancellationToken cancellationToken)
    {
        JsonObject modelBody = body;
        if (!string.IsNullOrWhiteSpace(_settings.Thinking) && !model.Contains("lite", StringComparison.OrdinalIgnoreCase))
        {
            modelBody = body.DeepClone().AsObject();
            modelBody["generationConfig"]!["thinkingConfig"] = new JsonObject { ["thinkingLevel"] = _settings.Thinking };
        }
        string url = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent";
        string json = modelBody.ToJsonString();

        for (int attempt = 0; attempt < attempts; attempt++)
        {
            string reason;
            using CancellationTokenSource timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(_settings.TimeoutSeconds));
            try
            {
                using HttpRequestMessage message = new HttpRequestMessage(HttpMethod.Post, url);
                message.Headers.Add("x-goog-api-key", _settings.ApiKey);
                message.Content = new StringContent(json, Encoding.UTF8, "application/json");
                HttpResponseMessage response = await _http.SendAsync(message, timeout.Token);
                if (!RetryStatus.Contains(response.StatusCode))
                {
                    return (response, attempt);
                }
                string text = await response.Content.ReadAsStringAsync(cancellationToken);
                response.Dispose();
                if (response.StatusCode == HttpStatusCode.TooManyRequests && text.Contains("PerDay", StringComparison.Ordinal))
                {
                    // A daily quota (the free tier allows 20 Flash requests a day): waiting won't help.
                    _logger.LogWarning("Gemini {Model}: daily quota used up", model);
                    return (null, attempt);
                }
                reason = ((int)response.StatusCode).ToString();
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                reason = "timeout";
            }
            catch (HttpRequestException exception)
            {
                reason = exception.Message;
            }

            if (attempt < attempts - 1)
            {
                TimeSpan delay = TimeSpan.FromSeconds(Math.Min(Math.Pow(2, attempt) * 2, 30));
                _logger.LogInformation("Gemini {Model}: {Reason}, retrying in {Delay}s", model, reason, delay.TotalSeconds);
                await Delay(delay, cancellationToken);
            }
            else
            {
                _logger.LogWarning("Gemini {Model}: {Reason}, giving up", model, reason);
            }
        }
        return (null, attempts);
    }

    private TranslationResult Parse(JsonObject data, string model, bool fallbackUsed, int retries)
    {
        string text = data["candidates"]?[0]?["content"]?["parts"]?[0]?["text"]?.GetValue<string>()
            ?? throw new InvalidDataException("Gemini response has no text: " + Truncate(data.ToJsonString(), 400));
        JsonArray items = JsonNode.Parse(text)?["items"]?.AsArray()
            ?? throw new InvalidDataException("Gemini response has no items: " + Truncate(text, 400));

        List<TranslatedBlock> blocks = new List<TranslatedBlock>();
        foreach (JsonNode? item in items)
        {
            if (item == null)
            {
                continue;
            }
            bool keep = item["keep_original"]?.GetValue<bool>() ?? false;
            string arabic = item["arabic"]?.GetValue<string>() ?? string.Empty;
            blocks.Add(new TranslatedBlock(
                item["id"]!.GetValue<int>(),
                keep ? arabic.Trim() : ArabicText.Clean(arabic),
                keep,
                item["speaker"]?.GetValue<string>(),
                item["addressee"]?.GetValue<string>()));
        }

        JsonNode? usage = data["usageMetadata"];
        int input = usage?["promptTokenCount"]?.GetValue<int>() ?? 0;
        // Thinking tokens are billed as output.
        int output = (usage?["candidatesTokenCount"]?.GetValue<int>() ?? 0) + (usage?["thoughtsTokenCount"]?.GetValue<int>() ?? 0);
        decimal? cost = null;
        if (_settings.Prices.TryGetValue(model, out decimal[]? price) && price.Length == 2)
        {
            cost = (input * price[0] + output * price[1]) / 1_000_000m;
        }
        return new TranslationResult(blocks, model, fallbackUsed, input, output, cost, retries);
    }

    private static string Truncate(string text, int length)
    {
        return text.Length <= length ? text : text[..length] + "…";
    }
}
