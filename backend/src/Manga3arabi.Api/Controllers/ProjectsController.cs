using System.IO.Compression;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Credits;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Manga3arabi.Api.Pipeline;
using Manga3arabi.Api.Storage;
using Manga3arabi.Api.Uploads;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Controllers;

// Every query here filters by the signed-in user: a project of someone else is "not found".
[Route("api/projects")]
[Authorize]
public class ProjectsController : ApiControllerBase
{
    private readonly AppDbContext _db;
    private readonly IFileStorage _storage;
    private readonly UploadService _uploads;
    private readonly TranslationQueue _translation;
    private readonly UploadSettings _uploadSettings;
    private readonly TimeProvider _time;
    private readonly RetentionSettings _retention;

    public ProjectsController(AppDbContext db, IFileStorage storage, UploadService uploads, TranslationQueue translation,
        IOptions<UploadSettings> uploadSettings, IOptions<RetentionSettings> retention, TimeProvider time)
    {
        _retention = retention.Value;
        _db = db;
        _storage = storage;
        _uploads = uploads;
        _translation = translation;
        _uploadSettings = uploadSettings.Value;
        _time = time;
    }

    private IQueryable<Project> MyProjects => _db.Projects.Where(p => p.UserId == CurrentUserId);

    [HttpGet]
    public async Task<ActionResult<List<ProjectSummaryDto>>> List(CancellationToken cancellationToken)
    {
        var rows = await MyProjects
            .OrderByDescending(p => p.UpdatedAt)
            .Select(p => new
            {
                Project = p,
                Statuses = p.Pages.Select(page => page.Status).ToList(),
                Cover = p.Pages.OrderBy(page => page.Number).Select(page => page.TranslatedKey ?? page.OriginalKey).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);

        return rows.Select(r => new ProjectSummaryDto(
            r.Project.Id, r.Project.Title, r.Project.SourceLanguage, r.Project.ArabicStyle,
            Counts(r.Statuses),
            r.Cover == null ? null : _storage.GetReadUrl(r.Cover),
            r.Project.CreatedAt, r.Project.UpdatedAt, r.Project.UpdatedAt.AddDays(_retention.ProjectDays))).ToList();
    }

    [HttpPost]
    public async Task<ActionResult<ProjectDto>> Create(CreateProjectRequest request, CancellationToken cancellationToken)
    {
        if (!IsValidChoice(request.SourceLanguage, SourceLanguages.All) || !IsValidChoice(request.ArabicStyle, ArabicStyles.All))
        {
            return Error(StatusCodes.Status400BadRequest, ErrorCodes.Validation, "Unknown source language or Arabic style.");
        }
        if (await MyProjects.CountAsync(cancellationToken) >= _uploadSettings.MaxProjectsPerUser)
        {
            return Error(StatusCodes.Status409Conflict, ErrorCodes.TooManyProjects, "Project limit reached.");
        }

        DateTime now = _time.GetUtcNow().UtcDateTime;
        Project project = new Project
        {
            Id = Guid.NewGuid(),
            UserId = CurrentUserId,
            Title = request.Title.Trim(),
            SourceLanguage = request.SourceLanguage ?? SourceLanguages.Auto,
            ArabicStyle = request.ArabicStyle ?? ArabicStyles.Standard,
            CreatedAt = now,
            UpdatedAt = now,
        };
        _db.Projects.Add(project);
        await _db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = project.Id }, ToDto(project, new List<Page>()));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProjectDto>> Get(Guid id, CancellationToken cancellationToken)
    {
        Project? project = await MyProjects.Include(p => p.Pages).FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (project == null)
        {
            return NotFoundError();
        }
        return ToDto(project, project.Pages);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ProjectDto>> Update(Guid id, UpdateProjectRequest request, CancellationToken cancellationToken)
    {
        Project? project = await MyProjects.Include(p => p.Pages).FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (project == null)
        {
            return NotFoundError();
        }
        if (!IsValidChoice(request.SourceLanguage, SourceLanguages.All) || !IsValidChoice(request.ArabicStyle, ArabicStyles.All)
            || request.Characters?.Any(c => !Genders.All.Contains(c.Gender)) == true)
        {
            return Error(StatusCodes.Status400BadRequest, ErrorCodes.Validation, "Unknown source language, Arabic style or gender.");
        }

        if (request.Title != null) project.Title = request.Title.Trim();
        if (request.SourceLanguage != null) project.SourceLanguage = request.SourceLanguage;
        if (request.ArabicStyle != null) project.ArabicStyle = request.ArabicStyle;
        if (request.Notes != null) project.Notes = request.Notes.Trim().Length == 0 ? null : request.Notes.Trim();
        if (request.Characters != null)
        {
            project.Characters = request.Characters.Select(c => new ProjectCharacter
            {
                Arabic = c.Arabic.Trim(),
                SourceNames = (c.SourceNames ?? new List<string>())
                    .Select(n => n.Trim()).Where(n => n.Length is > 0 and <= 60).Distinct().ToList(),
                Gender = c.Gender,
                About = string.IsNullOrWhiteSpace(c.About) ? null : c.About.Trim(),
            }).ToList();
        }
        project.UpdatedAt = _time.GetUtcNow().UtcDateTime;
        await _db.SaveChangesAsync(cancellationToken);
        return ToDto(project, project.Pages);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        Project? project = await MyProjects.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (project == null)
        {
            return NotFoundError();
        }
        // Rows first (credits of queued pages are released by their jobs), then files.
        _db.Projects.Remove(project);
        await _db.SaveChangesAsync(cancellationToken);
        await _storage.DeletePrefixAsync(StorageKeys.Project(id), CancellationToken.None);
        return NoContent();
    }

    // ---- Pages

    [HttpPost("{id:guid}/pages")]
    [EnableRateLimiting(RateLimitingSetup.UploadPolicy)]
    [RequestFormLimits(ValueCountLimit = 2000)]
    public async Task<ActionResult<UploadResultDto>> Upload(Guid id, [FromForm] List<IFormFile> files, CancellationToken cancellationToken)
    {
        Project? project = await MyProjects.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (project == null)
        {
            return NotFoundError();
        }
        if (files.Count == 0)
        {
            return Error(StatusCodes.Status400BadRequest, ErrorCodes.NoFiles, "No files were sent.");
        }

        UploadOutcome outcome = await _uploads.AddAsync(project, files, cancellationToken);
        if (outcome.ErrorCode != null)
        {
            ObjectResult error = Error(StatusCodes.Status400BadRequest, outcome.ErrorCode, "No pages could be added.");
            ((ProblemDetails)error.Value!).Extensions["skipped"] = outcome.Skipped;
            return error;
        }
        return Ok(new UploadResultDto(outcome.Added.Select(ToDto).ToList(), outcome.Skipped));
    }

    [HttpDelete("{id:guid}/pages/{pageId:guid}")]
    public async Task<IActionResult> DeletePage(Guid id, Guid pageId, CancellationToken cancellationToken)
    {
        Page? page = await _db.Pages.FirstOrDefaultAsync(p => p.Id == pageId && p.ProjectId == id && p.Project!.UserId == CurrentUserId, cancellationToken);
        if (page == null)
        {
            return NotFoundError();
        }
        _db.Pages.Remove(page);
        await _db.SaveChangesAsync(cancellationToken);
        await RenumberAsync(id, cancellationToken);
        await _storage.DeletePrefixAsync(StorageKeys.PageFolder(id, pageId), CancellationToken.None);
        return NoContent();
    }

    // Sets the reading order. Must list every page of the project exactly once.
    [HttpPut("{id:guid}/pages/order")]
    public async Task<IActionResult> Reorder(Guid id, ReorderPagesRequest request, CancellationToken cancellationToken)
    {
        Project? project = await MyProjects.Include(p => p.Pages).FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (project == null)
        {
            return NotFoundError();
        }
        bool samePages = request.PageIds.Count == project.Pages.Count
            && request.PageIds.ToHashSet().SetEquals(project.Pages.Select(p => p.Id));
        if (!samePages)
        {
            return Error(StatusCodes.Status400BadRequest, ErrorCodes.Validation, "The list must hold every page of the project once.");
        }
        Dictionary<Guid, Page> byId = project.Pages.ToDictionary(p => p.Id);
        for (int i = 0; i < request.PageIds.Count; i++)
        {
            byId[request.PageIds[i]].Number = i + 1;
        }
        project.UpdatedAt = _time.GetUtcNow().UtcDateTime;
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/translate")]
    public async Task<ActionResult<TranslateResultDto>> Translate(Guid id, TranslateRequest request, CancellationToken cancellationToken)
    {
        if (!await MyProjects.AnyAsync(p => p.Id == id, cancellationToken))
        {
            return NotFoundError();
        }
        TranslateResultDto result = await _translation.QueueAsync(CurrentUserId, id, request, cancellationToken);
        if (result.Queued == 0)
        {
            return result.NotQueuedForCredits > 0
                ? Error(StatusCodes.Status409Conflict, ErrorCodes.NoCredits, "No credits left today.")
                : Error(StatusCodes.Status409Conflict, ErrorCodes.NothingToTranslate, "No pages waiting for translation.");
        }
        return Ok(result);
    }

    // Light endpoint for polling progress.
    [HttpGet("{id:guid}/status")]
    public async Task<ActionResult<ProjectStatusDto>> Status(Guid id, CancellationToken cancellationToken)
    {
        if (!await MyProjects.AnyAsync(p => p.Id == id, cancellationToken))
        {
            return NotFoundError();
        }
        List<Page> pages = await _db.Pages.Where(p => p.ProjectId == id).OrderBy(p => p.Number).ToListAsync(cancellationToken);
        return new ProjectStatusDto(
            Counts(pages.Select(p => p.Status)),
            pages.Select(p => new PageStatusDto(p.Id, p.Number, StatusName(p.Status), p.Stage, p.ErrorCode,
                p.Status == PageStatus.Done && p.TranslatedKey != null ? _storage.GetReadUrl(p.TranslatedKey) : null)).ToList());
    }

    // All translated pages as one archive, in reading order. format=cbz for comic readers.
    [HttpGet("{id:guid}/download")]
    public async Task<IActionResult> Download(Guid id, [FromQuery] string format = "zip", CancellationToken cancellationToken = default)
    {
        Project? project = await MyProjects.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (project == null)
        {
            return NotFoundError();
        }
        List<Page> done = await _db.Pages
            .Where(p => p.ProjectId == id && p.Status == PageStatus.Done && p.TranslatedKey != null)
            .OrderBy(p => p.Number)
            .ToListAsync(cancellationToken);
        if (done.Count == 0)
        {
            return Error(StatusCodes.Status409Conflict, ErrorCodes.NothingToDownload, "No translated pages yet.");
        }

        // Built in a temporary file, not in memory: chapters can be large.
        FileStream archiveFile = new FileStream(Path.GetTempFileName(), FileMode.Create, FileAccess.ReadWrite, FileShare.None,
            81920, FileOptions.DeleteOnClose | FileOptions.Asynchronous);
        try
        {
            using (ZipArchive zip = new ZipArchive(archiveFile, ZipArchiveMode.Create, leaveOpen: true))
            {
                int digits = Math.Max(3, done.Max(p => p.Number).ToString().Length);
                foreach (Page page in done)
                {
                    await using Stream? source = await _storage.OpenReadAsync(page.TranslatedKey!, cancellationToken);
                    if (source == null)
                    {
                        continue;
                    }
                    // Images are already compressed: storing them is as small and much faster.
                    ZipArchiveEntry entry = zip.CreateEntry(page.Number.ToString().PadLeft(digits, '0') + Path.GetExtension(page.TranslatedKey),
                        CompressionLevel.NoCompression);
                    await using Stream target = entry.Open();
                    await source.CopyToAsync(target, cancellationToken);
                }
            }
            archiveFile.Position = 0;
        }
        catch
        {
            await archiveFile.DisposeAsync();
            throw;
        }

        string extension = string.Equals(format, "cbz", StringComparison.OrdinalIgnoreCase) ? ".cbz" : ".zip";
        string contentType = extension == ".cbz" ? "application/vnd.comicbook+zip" : "application/zip";
        return File(archiveFile, contentType, SafeFileName(project.Title) + extension);
    }

    // ---- Helpers

    private async Task RenumberAsync(Guid projectId, CancellationToken cancellationToken)
    {
        List<Page> pages = await _db.Pages.Where(p => p.ProjectId == projectId).OrderBy(p => p.Number).ToListAsync(cancellationToken);
        for (int i = 0; i < pages.Count; i++)
        {
            pages[i].Number = i + 1;
        }
        await _db.SaveChangesAsync(cancellationToken);
    }

    private static bool IsValidChoice(string? value, string[] allowed)
    {
        return value == null || allowed.Contains(value);
    }

    private static string StatusName(PageStatus status)
    {
        return status.ToString().ToLowerInvariant();
    }

    private static PageCountsDto Counts(IEnumerable<PageStatus> statuses)
    {
        List<PageStatus> list = statuses.ToList();
        return new PageCountsDto(
            list.Count,
            list.Count(s => s == PageStatus.Uploaded),
            list.Count(s => s == PageStatus.Queued),
            list.Count(s => s == PageStatus.Processing),
            list.Count(s => s == PageStatus.Done),
            list.Count(s => s == PageStatus.Failed));
    }

    private static string SafeFileName(string title)
    {
        char[] invalid = Path.GetInvalidFileNameChars();
        string clean = new string(title.Select(c => invalid.Contains(c) || c is '"' or '/' or '\\' ? '_' : c).ToArray()).Trim();
        return clean.Length == 0 ? "manga3arabi" : clean;
    }

    private PageDto ToDto(Page page)
    {
        bool done = page.Status == PageStatus.Done && page.TranslatedKey != null;
        string downloadName = $"{page.Number:000}{(done ? Path.GetExtension(page.TranslatedKey) : "")}";
        return new PageDto(
            page.Id,
            page.Number,
            page.OriginalFileName,
            StatusName(page.Status),
            page.Stage,
            page.ErrorCode,
            page.TextBlockCount,
            _storage.GetReadUrl(page.OriginalKey),
            done ? _storage.GetReadUrl(page.TranslatedKey!) : null,
            done ? _storage.GetReadUrl(page.TranslatedKey!, downloadName) : null,
            page.CompletedAt);
    }

    private ProjectDto ToDto(Project project, List<Page> pages)
    {
        List<Page> ordered = pages.OrderBy(p => p.Number).ToList();
        return new ProjectDto(
            project.Id,
            project.Title,
            project.SourceLanguage,
            project.ArabicStyle,
            project.Characters.Select(c => new CharacterDto(c.Arabic, c.SourceNames, c.Gender, c.About)).ToList(),
            project.Notes,
            Counts(ordered.Select(p => p.Status)),
            ordered.Select(ToDto).ToList(),
            project.CreatedAt,
            project.UpdatedAt,
            project.UpdatedAt.AddDays(_retention.ProjectDays));
    }
}

[Route("api/credits")]
[Authorize]
public class CreditsController : ApiControllerBase
{
    private readonly CreditService _credits;

    public CreditsController(CreditService credits)
    {
        _credits = credits;
    }

    [HttpGet]
    public async Task<ActionResult<CreditStatusDto>> Get(CancellationToken cancellationToken)
    {
        return await _credits.GetStatusAsync(CurrentUserId, cancellationToken);
    }
}

// Serves files from local storage through signed links (development). With S3, links point
// straight at S3 and this returns 404.
[Route("api/files")]
public class FilesController : ApiControllerBase
{
    private readonly IFileStorage _storage;
    private readonly FileLinkSigner _signer;

    public FilesController(IFileStorage storage, FileLinkSigner signer)
    {
        _storage = storage;
        _signer = signer;
    }

    [HttpGet("{**key}")]
    public async Task<IActionResult> Get(string key, [FromQuery] long expires, [FromQuery] string? sig, [FromQuery] string? download,
        CancellationToken cancellationToken)
    {
        if (_storage is not LocalFileStorage)
        {
            return NotFoundError();
        }
        if (!_signer.IsValid(key, expires, sig, download))
        {
            return Error(StatusCodes.Status403Forbidden, ErrorCodes.LinkExpired, "This link is invalid or has expired.");
        }
        Stream? stream = await _storage.OpenReadAsync(key, cancellationToken);
        if (stream == null)
        {
            return NotFoundError();
        }
        string contentType = Path.GetExtension(key).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg",
        };
        Response.Headers.CacheControl = "private, max-age=600";
        return download == null ? File(stream, contentType) : File(stream, contentType, download);
    }
}
