using Manga3arabi.Api.Credits;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Microsoft.EntityFrameworkCore;

namespace Manga3arabi.Api.Pipeline;

public class TranslationQueue
{
    private readonly AppDbContext _db;
    private readonly CreditService _credits;
    private readonly IPageQueue _queue;
    private readonly TimeProvider _time;

    public TranslationQueue(AppDbContext db, CreditService credits, IPageQueue queue, TimeProvider time)
    {
        _db = db;
        _credits = credits;
        _queue = queue;
        _time = time;
    }

    // Queues pages in reading order while the user has credits. Pages already queued or
    // processing are never taken twice.
    public async Task<TranslateResultDto> QueueAsync(int userId, Guid projectId, TranslateRequest request, CancellationToken cancellationToken)
    {
        List<Guid> queued;
        int wanted;
        await using (var transaction = await _db.Database.BeginTransactionAsync(cancellationToken))
        {
            // Lock first, choose pages second: a second request for the same project waits here
            // and then sees the pages this one queued.
            await _credits.LockUserAsync(userId, cancellationToken);

            IQueryable<Page> pages = _db.Pages.Where(p => p.ProjectId == projectId);
            if (request.PageIds is { Count: > 0 })
            {
                pages = pages.Where(p => request.PageIds.Contains(p.Id));
            }
            List<PageStatus> allowed = [PageStatus.Uploaded, PageStatus.Failed];
            if (request.Retranslate)
            {
                allowed.Add(PageStatus.Done);
            }
            List<Page> candidates = await pages
                .Where(p => allowed.Contains(p.Status))
                .OrderBy(p => p.Number)
                .ToListAsync(cancellationToken);
            wanted = candidates.Count;

            queued = await _credits.ReserveAsync(userId, candidates.Select(p => p.Id).ToList(), cancellationToken);
            HashSet<Guid> granted = queued.ToHashSet();
            DateTime now = _time.GetUtcNow().UtcDateTime;
            foreach (Page page in candidates.Where(p => granted.Contains(p.Id)))
            {
                page.Status = PageStatus.Queued;
                page.Stage = null;
                page.ErrorCode = null;
                page.QueuedAt = now;
            }
            if (queued.Count > 0)
            {
                // A translation request counts as activity: it pushes back the deletion date.
                Project? project = await _db.Projects.FindAsync([projectId], cancellationToken);
                if (project != null)
                {
                    project.UpdatedAt = now;
                }
            }
            await _db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        foreach (Guid pageId in queued)
        {
            _queue.Enqueue(pageId);
        }
        CreditStatusDto credits = await _credits.GetStatusAsync(userId, cancellationToken);
        return new TranslateResultDto(queued.Count, wanted - queued.Count, credits);
    }
}
