using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Manga3arabi.Api.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Pipeline;

// Deletes projects, and their files, once they pass the retention date (last change plus
// Retention:ProjectDays). Runs daily from Hangfire. A project with pages still queued or being
// translated is left for the next run.
public class ProjectCleanupJob
{
    private const int BatchSize = 100;

    private readonly AppDbContext _db;
    private readonly IFileStorage _storage;
    private readonly RetentionSettings _settings;
    private readonly TimeProvider _time;
    private readonly ILogger<ProjectCleanupJob> _logger;

    public ProjectCleanupJob(AppDbContext db, IFileStorage storage, IOptions<RetentionSettings> settings, TimeProvider time,
        ILogger<ProjectCleanupJob> logger)
    {
        _db = db;
        _storage = storage;
        _settings = settings.Value;
        _time = time;
        _logger = logger;
    }

    public async Task<int> RunAsync(CancellationToken cancellationToken)
    {
        DateTime cutoff = _time.GetUtcNow().UtcDateTime.AddDays(-_settings.ProjectDays);
        int deleted = 0;
        while (true)
        {
            List<Project> expired = await _db.Projects
                .Where(p => p.UpdatedAt < cutoff)
                .Where(p => !p.Pages.Any(page => page.Status == PageStatus.Queued || page.Status == PageStatus.Processing))
                .OrderBy(p => p.UpdatedAt)
                .Take(BatchSize)
                .ToListAsync(cancellationToken);
            if (expired.Count == 0)
            {
                break;
            }
            // Rows first, then files: as with a delete by the user, files are cleaned up best-effort.
            _db.Projects.RemoveRange(expired);
            await _db.SaveChangesAsync(cancellationToken);
            foreach (Project project in expired)
            {
                await _storage.DeletePrefixAsync(StorageKeys.Project(project.Id), CancellationToken.None);
            }
            deleted += expired.Count;
            if (expired.Count < BatchSize)
            {
                break;
            }
        }
        if (deleted > 0)
        {
            _logger.LogInformation("Deleted {Count} projects not changed since {Cutoff:yyyy-MM-dd}", deleted, cutoff);
        }
        return deleted;
    }
}
