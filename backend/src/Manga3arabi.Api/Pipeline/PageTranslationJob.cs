using System.Text.Json;
using Hangfire;
using Manga3arabi.Api.Credits;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Manga3arabi.Api.Storage;
using Manga3arabi.Api.Translation;
using Microsoft.EntityFrameworkCore;

namespace Manga3arabi.Api.Pipeline;

public interface IPageQueue
{
    void Enqueue(Guid pageId);
}

public class HangfirePageQueue : IPageQueue
{
    private readonly IBackgroundJobClient _jobs;

    public HangfirePageQueue(IBackgroundJobClient jobs)
    {
        _jobs = jobs;
    }

    public void Enqueue(Guid pageId)
    {
        _jobs.Enqueue<PageTranslationJob>(job => job.RunAsync(pageId, CancellationToken.None));
    }
}

// One page, start to finish: extract text (worker), translate (provider), letter the Arabic
// (worker), then charge the credit. Any failure marks the page Failed and gives the credit
// back; the user retries for free. No automatic Hangfire retries: the worker and provider
// clients already retry what is worth retrying.
public class PageTranslationJob
{
    private readonly AppDbContext _db;
    private readonly IWorkerClient _worker;
    private readonly ITranslationProvider _translator;
    private readonly CreditService _credits;
    private readonly IFileStorage _storage;
    private readonly TimeProvider _time;
    private readonly ILogger<PageTranslationJob> _logger;

    public PageTranslationJob(AppDbContext db, IWorkerClient worker, ITranslationProvider translator, CreditService credits,
        IFileStorage storage, TimeProvider time, ILogger<PageTranslationJob> logger)
    {
        _db = db;
        _worker = worker;
        _translator = translator;
        _credits = credits;
        _storage = storage;
        _time = time;
        _logger = logger;
    }

    [AutomaticRetry(Attempts = 0)]
    [JobDisplayName("Translate page {0}")]
    public async Task RunAsync(Guid pageId, CancellationToken cancellationToken)
    {
        Page? page = await _db.Pages.Include(p => p.Project).FirstOrDefaultAsync(p => p.Id == pageId, cancellationToken);
        if (page == null)
        {
            // Deleted while queued.
            await _credits.ReleaseAsync(pageId, CancellationToken.None);
            return;
        }
        // Processing too: the server stopped mid-page and Hangfire runs the job again.
        if (page.Status is not (PageStatus.Queued or PageStatus.Processing))
        {
            return;
        }
        Project project = page.Project!;

        try
        {
            page.Status = PageStatus.Processing;
            page.Stage = PageStages.Extracting;
            page.Attempts++;
            await _db.SaveChangesAsync(cancellationToken);

            ExtractResponse extract = await _worker.ExtractAsync(
                new ExtractRequest { ImageKey = page.OriginalKey, SourceLanguage = project.SourceLanguage }, cancellationToken);
            page.ExtractJson = JsonSerializer.Serialize(extract.Blocks);
            page.TextBlockCount = extract.Blocks.Count;

            if (extract.Blocks.Count == 0)
            {
                // Covers, blank and wordless pages: nothing to translate, so no credit is used.
                page.TranslatedKey = page.OriginalKey;
                await FinishAsync(page, charge: false, cancellationToken);
                return;
            }

            page.Stage = PageStages.Translating;
            await _db.SaveChangesAsync(cancellationToken);

            string language = project.SourceLanguage == SourceLanguages.Auto && !string.IsNullOrEmpty(extract.Language)
                ? extract.Language
                : project.SourceLanguage;
            TranslationResult translation = await _translator.TranslateAsync(new TranslationRequest(
                language,
                project.ArabicStyle,
                extract.Blocks.Select(b => new SourceBlock(b.Id, b.Text)).ToList(),
                project.Characters.Select(c => new GlossaryCharacter(c.Arabic, c.SourceNames, c.Gender, c.About)).ToList(),
                project.Notes,
                await PreviousPageTextAsync(page, cancellationToken)), cancellationToken);

            page.TranslationJson = JsonSerializer.Serialize(translation.Blocks);
            page.TranslationModel = translation.Model;
            page.InputTokens = translation.InputTokens;
            page.OutputTokens = translation.OutputTokens;
            page.CostUsd = translation.CostUsd;
            page.Stage = PageStages.Rendering;
            await _db.SaveChangesAsync(cancellationToken);

            string outputKey = StorageKeys.Translated(project.Id, page.Id);
            Dictionary<int, TranslatedBlock> byId = translation.Blocks.ToDictionary(b => b.Id);
            await _worker.RenderAsync(new RenderRequest
            {
                ImageKey = page.OriginalKey,
                OutputKey = outputKey,
                Blocks = extract.Blocks,
                Translations = extract.Blocks
                    .Where(b => byId.ContainsKey(b.Id))
                    .Select(b => new RenderTranslation { Id = b.Id, Arabic = byId[b.Id].Arabic, KeepOriginal = byId[b.Id].KeepOriginal })
                    .ToList(),
            }, cancellationToken);

            page.TranslatedKey = outputKey;
            await FinishAsync(page, charge: true, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Server shutting down: Hangfire runs the job again after the restart.
            throw;
        }
        catch (DbUpdateConcurrencyException)
        {
            await CleanUpDeletedAsync(project.Id, pageId);
        }
        catch (Exception exception)
        {
            string code = exception switch
            {
                WorkerUnavailableException => ErrorCodes.WorkerUnavailable,
                WorkerFailedException => ErrorCodes.WorkerFailed,
                TranslationUnavailableException => ErrorCodes.TranslationUnavailable,
                HttpRequestException or InvalidDataException or JsonException => ErrorCodes.TranslationFailed,
                _ => ErrorCodes.Unexpected,
            };
            _logger.LogWarning(exception, "Page {PageId} failed: {Code}", pageId, code);
            await FailAsync(page, code);
        }
    }

    private async Task FinishAsync(Page page, bool charge, CancellationToken cancellationToken)
    {
        page.Status = PageStatus.Done;
        page.Stage = null;
        page.ErrorCode = null;
        page.CompletedAt = _time.GetUtcNow().UtcDateTime;
        await using var transaction = await _db.Database.BeginTransactionAsync(cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        if (charge)
        {
            await _credits.ChargeAsync(page.Id, cancellationToken);
        }
        else
        {
            await _credits.ReleaseAsync(page.Id, cancellationToken);
        }
        await transaction.CommitAsync(cancellationToken);
    }

    private async Task FailAsync(Page page, string code)
    {
        try
        {
            page.Status = PageStatus.Failed;
            page.Stage = null;
            page.ErrorCode = code;
            await _db.SaveChangesAsync(CancellationToken.None);
            await _credits.ReleaseAsync(page.Id, CancellationToken.None);
        }
        catch (DbUpdateConcurrencyException)
        {
            await CleanUpDeletedAsync(page.ProjectId, page.Id);
        }
    }

    // The page or its project was deleted while the job ran: the render may have written a file
    // after the delete removed the folder, so remove it again, and give the credit back.
    private async Task CleanUpDeletedAsync(Guid projectId, Guid pageId)
    {
        _db.ChangeTracker.Clear();
        await _storage.DeletePrefixAsync(StorageKeys.PageFolder(projectId, pageId), CancellationToken.None);
        await _credits.ReleaseAsync(pageId, CancellationToken.None);
    }

    // The source text of the page before, for context (names, who is talking).
    private async Task<List<string>?> PreviousPageTextAsync(Page page, CancellationToken cancellationToken)
    {
        string? json = await _db.Pages
            .Where(p => p.ProjectId == page.ProjectId && p.Number < page.Number && p.ExtractJson != null)
            .OrderByDescending(p => p.Number)
            .Select(p => p.ExtractJson)
            .FirstOrDefaultAsync(cancellationToken);
        if (json == null)
        {
            return null;
        }
        List<ExtractedBlock>? blocks = JsonSerializer.Deserialize<List<ExtractedBlock>>(json);
        return blocks?.Select(b => b.Text).ToList();
    }
}
