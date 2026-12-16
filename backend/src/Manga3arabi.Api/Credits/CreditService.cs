using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Credits;

// Server-side page credits. A page reserves a credit when it is queued; success turns the
// reservation into a charge, failure deletes it. So a failed page never costs anything and its
// retry is free, while a user can never queue more pages than they have credits left today.
public class CreditService
{
    private readonly AppDbContext _db;
    private readonly CreditSettings _settings;
    private readonly TimeProvider _time;
    private readonly TimeZoneInfo _zone;

    public CreditService(AppDbContext db, IOptions<CreditSettings> settings, TimeProvider time)
    {
        _db = db;
        _settings = settings.Value;
        _time = time;
        _zone = TimeZoneInfo.FindSystemTimeZoneById(_settings.TimeZone);
    }

    public DateOnly Today()
    {
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(_time.GetUtcNow(), _zone).DateTime);
    }

    private DateTime NextReset()
    {
        DateTime nextLocalMidnight = Today().AddDays(1).ToDateTime(TimeOnly.MinValue);
        return TimeZoneInfo.ConvertTimeToUtc(nextLocalMidnight, _zone);
    }

    public async Task<CreditStatusDto> GetStatusAsync(int userId, CancellationToken cancellationToken = default)
    {
        int allowance = await AllowanceAsync(userId, cancellationToken);
        return await StatusAsync(userId, allowance, cancellationToken);
    }

    private async Task<int> AllowanceAsync(int userId, CancellationToken cancellationToken)
    {
        int? own = await _db.Users.Where(u => u.Id == userId).Select(u => u.DailyPageAllowance).FirstOrDefaultAsync(cancellationToken);
        return own ?? _settings.DailyFreePages;
    }

    private async Task<CreditStatusDto> StatusAsync(int userId, int allowance, CancellationToken cancellationToken)
    {
        DateOnly today = Today();
        var counts = await _db.CreditCharges
            .Where(c => c.UserId == userId && c.Day == today)
            .GroupBy(c => c.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);
        int used = counts.Where(c => c.Status == CreditChargeStatus.Charged).Sum(c => c.Count);
        int reserved = counts.Where(c => c.Status == CreditChargeStatus.Reserved).Sum(c => c.Count);
        return new CreditStatusDto(allowance, used, reserved, Math.Max(0, allowance - used - reserved), NextReset());
    }

    // Reserves one credit per page, in the given order, while credits last. Returns the pages
    // that got one. The user row is locked so two requests at once cannot both spend the
    // last credits. Must run inside the caller's transaction.
    public async Task<List<Guid>> ReserveAsync(int userId, IReadOnlyList<Guid> pageIds, CancellationToken cancellationToken = default)
    {
        await LockUserAsync(userId, cancellationToken);

        int allowance = await AllowanceAsync(userId, cancellationToken);
        CreditStatusDto status = await StatusAsync(userId, allowance, cancellationToken);
        List<Guid> granted = pageIds.Take(status.Remaining).ToList();
        DateOnly today = Today();
        DateTime now = _time.GetUtcNow().UtcDateTime;
        foreach (Guid pageId in granted)
        {
            _db.CreditCharges.Add(new CreditCharge
            {
                UserId = userId,
                PageId = pageId,
                Day = today,
                Status = CreditChargeStatus.Reserved,
                CreatedAt = now,
            });
        }
        await _db.SaveChangesAsync(cancellationToken);
        return granted;
    }

    // Holds the user's row until the transaction ends. Locking it again in the same
    // transaction is harmless.
    public async Task LockUserAsync(int userId, CancellationToken cancellationToken = default)
    {
        if (_db.Database.CurrentTransaction == null)
        {
            throw new InvalidOperationException("Credit reservations must run inside a transaction.");
        }
        await _db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM users WHERE id = {userId} FOR UPDATE", cancellationToken);
    }

    // The page succeeded. The charge stays on the day it was reserved.
    public async Task ChargeAsync(Guid pageId, CancellationToken cancellationToken = default)
    {
        DateTime now = _time.GetUtcNow().UtcDateTime;
        await _db.CreditCharges
            .Where(c => c.PageId == pageId && c.Status == CreditChargeStatus.Reserved)
            .ExecuteUpdateAsync(set => set
                .SetProperty(c => c.Status, CreditChargeStatus.Charged)
                .SetProperty(c => c.ChargedAt, now), cancellationToken);
    }

    // The page failed, had no text, or was deleted before finishing: give the credit back.
    public async Task ReleaseAsync(Guid pageId, CancellationToken cancellationToken = default)
    {
        await _db.CreditCharges
            .Where(c => c.PageId == pageId && c.Status == CreditChargeStatus.Reserved)
            .ExecuteDeleteAsync(cancellationToken);
    }
}
