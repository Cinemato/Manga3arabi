using System.IO.Compression;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Manga3arabi.Api.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Manga3arabi.Api.Uploads;

public static class ImageTypes
{
    // Decided from the file's first bytes, never from its name or the browser's claim.
    public static (string ContentType, string Extension)? Detect(ReadOnlySpan<byte> head)
    {
        if (head.Length >= 8 && head[0] == 0x89 && head[1] == 0x50 && head[2] == 0x4E && head[3] == 0x47
            && head[4] == 0x0D && head[5] == 0x0A && head[6] == 0x1A && head[7] == 0x0A)
        {
            return ("image/png", ".png");
        }
        if (head.Length >= 3 && head[0] == 0xFF && head[1] == 0xD8 && head[2] == 0xFF)
        {
            return ("image/jpeg", ".jpg");
        }
        if (head.Length >= 12 && head[0] == 'R' && head[1] == 'I' && head[2] == 'F' && head[3] == 'F'
            && head[8] == 'W' && head[9] == 'E' && head[10] == 'B' && head[11] == 'P')
        {
            return ("image/webp", ".webp");
        }
        return null;
    }

    public static bool IsZip(ReadOnlySpan<byte> head)
    {
        return head.Length >= 4 && head[0] == 0x50 && head[1] == 0x4B && head[2] == 0x03 && head[3] == 0x04;
    }
}

// "page2" before "page10": compares digit runs as numbers.
public class NaturalComparer : IComparer<string>
{
    public static readonly NaturalComparer Instance = new NaturalComparer();

    public int Compare(string? x, string? y)
    {
        if (x == null || y == null)
        {
            return string.Compare(x, y, StringComparison.Ordinal);
        }
        int i = 0;
        int j = 0;
        while (i < x.Length && j < y.Length)
        {
            if (char.IsAsciiDigit(x[i]) && char.IsAsciiDigit(y[j]))
            {
                int startI = i;
                int startJ = j;
                while (i < x.Length && char.IsAsciiDigit(x[i])) i++;
                while (j < y.Length && char.IsAsciiDigit(y[j])) j++;
                ReadOnlySpan<char> a = x.AsSpan(startI, i - startI).TrimStart('0');
                ReadOnlySpan<char> b = y.AsSpan(startJ, j - startJ).TrimStart('0');
                if (a.Length != b.Length)
                {
                    return a.Length.CompareTo(b.Length);
                }
                int digits = a.CompareTo(b, StringComparison.Ordinal);
                if (digits != 0)
                {
                    return digits;
                }
            }
            else
            {
                int letters = char.ToLowerInvariant(x[i]).CompareTo(char.ToLowerInvariant(y[j]));
                if (letters != 0)
                {
                    return letters;
                }
                i++;
                j++;
            }
        }
        return (x.Length - i).CompareTo(y.Length - j);
    }
}

public record UploadOutcome(List<Page> Added, List<SkippedFileDto> Skipped, string? ErrorCode);

public class UploadService
{
    public const string NotAnImage = "not_an_image";
    public const string TooLarge = "too_large";
    public const string BadArchive = "bad_archive";
    public const string ArchiveTooLarge = "archive_too_large";
    public const string PageLimit = "page_limit";

    private readonly AppDbContext _db;
    private readonly IFileStorage _storage;
    private readonly UploadSettings _settings;

    public UploadService(AppDbContext db, IFileStorage storage, IOptions<UploadSettings> settings)
    {
        _db = db;
        _storage = storage;
        _settings = settings.Value;
    }

    // Each accepted image waits in a temporary file until the order is known, so memory holds
    // at most one image at a time (the web service has 512 MB).
    private record Candidate(string SortKey, string FileName, string TempPath, long Size, string ContentType, string Extension);

    // Adds pages after the project's last page. Plain images and archive entries are put in
    // natural order of their names ("archive.zip/001.png" sorts with the archive's name), which
    // keeps a chapter's order whether it comes as one archive or as many files.
    public async Task<UploadOutcome> AddAsync(Project project, IReadOnlyList<IFormFile> files, CancellationToken cancellationToken)
    {
        List<Candidate> candidates = new List<Candidate>();
        try
        {
            return await AddCoreAsync(project, files, candidates, cancellationToken);
        }
        finally
        {
            foreach (Candidate candidate in candidates)
            {
                File.Delete(candidate.TempPath);
            }
        }
    }

    private async Task<UploadOutcome> AddCoreAsync(Project project, IReadOnlyList<IFormFile> files, List<Candidate> candidates,
        CancellationToken cancellationToken)
    {
        List<SkippedFileDto> skipped = new List<SkippedFileDto>();
        long maxImageBytes = _settings.MaxImageMegabytes * 1024L * 1024L;

        foreach (IFormFile file in files)
        {
            string name = Path.GetFileName(file.FileName);
            if (file.Length > maxImageBytes && !LooksLikeArchiveName(name))
            {
                skipped.Add(new SkippedFileDto(name, TooLarge));
                continue;
            }

            byte[] head = new byte[12];
            await using (Stream peek = file.OpenReadStream())
            {
                await peek.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, cancellationToken);
            }

            if (ImageTypes.IsZip(head))
            {
                await ReadArchiveAsync(file, name, candidates, skipped, maxImageBytes, cancellationToken);
                continue;
            }

            (string ContentType, string Extension)? type = ImageTypes.Detect(head);
            if (type == null)
            {
                skipped.Add(new SkippedFileDto(name, NotAnImage));
                continue;
            }
            string tempPath = Path.GetTempFileName();
            candidates.Add(new Candidate(name, name, tempPath, file.Length, type.Value.ContentType, type.Value.Extension));
            await using (Stream stream = file.OpenReadStream())
            await using (FileStream temp = File.Create(tempPath))
            {
                await stream.CopyToAsync(temp, cancellationToken);
            }
        }

        candidates.Sort((a, b) => NaturalComparer.Instance.Compare(a.SortKey, b.SortKey));

        int existing = await _db.Pages.CountAsync(p => p.ProjectId == project.Id, cancellationToken);
        int room = Math.Max(0, _settings.MaxPagesPerProject - existing);
        List<Candidate> accepted = candidates.Take(room).ToList();
        foreach (Candidate extra in candidates.Skip(room))
        {
            skipped.Add(new SkippedFileDto(extra.FileName, PageLimit));
        }
        if (accepted.Count == 0)
        {
            return new UploadOutcome(new List<Page>(), skipped, room == 0 ? ErrorCodes.TooManyPages : ErrorCodes.NoFiles);
        }

        int lastNumber = await _db.Pages.Where(p => p.ProjectId == project.Id)
            .Select(p => (int?)p.Number).MaxAsync(cancellationToken) ?? 0;
        List<Page> added = new List<Page>();
        DateTime now = DateTime.UtcNow;
        try
        {
            foreach (Candidate candidate in accepted)
            {
                Page page = new Page
                {
                    Id = Guid.NewGuid(),
                    ProjectId = project.Id,
                    Number = ++lastNumber,
                    OriginalFileName = candidate.FileName.Length > 260 ? candidate.FileName[^260..] : candidate.FileName,
                    ContentType = candidate.ContentType,
                    SizeBytes = candidate.Size,
                    Status = PageStatus.Uploaded,
                    CreatedAt = now,
                };
                page.OriginalKey = StorageKeys.Original(project.Id, page.Id, candidate.Extension);
                await using FileStream content = File.OpenRead(candidate.TempPath);
                await _storage.SaveAsync(page.OriginalKey, content, candidate.ContentType, cancellationToken);
                added.Add(page);
            }

            _db.Pages.AddRange(added);
            project.UpdatedAt = now;
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            // Do not leave files behind that no page points to.
            foreach (Page page in added)
            {
                await _storage.DeletePrefixAsync(StorageKeys.PageFolder(project.Id, page.Id), CancellationToken.None);
            }
            throw;
        }
        return new UploadOutcome(added, skipped, null);
    }

    private static bool LooksLikeArchiveName(string name)
    {
        return name.EndsWith(".zip", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".cbz", StringComparison.OrdinalIgnoreCase);
    }

    private async Task ReadArchiveAsync(IFormFile file, string archiveName, List<Candidate> candidates,
        List<SkippedFileDto> skipped, long maxImageBytes, CancellationToken cancellationToken)
    {
        long budget = _settings.MaxArchiveMegabytes * 1024L * 1024L;
        try
        {
            await using Stream stream = file.OpenReadStream();
            using ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read);
            foreach (ZipArchiveEntry entry in archive.Entries)
            {
                string path = entry.FullName.Replace('\\', '/');
                string entryName = Path.GetFileName(path);
                bool isFolder = path.EndsWith('/') || entryName.Length == 0;
                bool isJunk = path.StartsWith("__MACOSX/", StringComparison.Ordinal) || entryName.StartsWith('.');
                if (isFolder || isJunk)
                {
                    continue;
                }
                string label = $"{archiveName}/{path}";
                // entry.Length is the declared size; the read below enforces it, so a lying
                // header cannot make us read more than the limits.
                if (entry.Length > maxImageBytes)
                {
                    skipped.Add(new SkippedFileDto(label, TooLarge));
                    continue;
                }
                if (entry.Length > budget)
                {
                    skipped.Add(new SkippedFileDto(label, ArchiveTooLarge));
                    break;
                }

                byte[] head = new byte[12];
                await using Stream entryStream = await entry.OpenAsync(cancellationToken);
                int headLength = await entryStream.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, cancellationToken);
                (string ContentType, string Extension)? type = ImageTypes.Detect(head.AsSpan(0, headLength));
                if (type == null)
                {
                    // Archives often carry a ComicInfo.xml or a text file: skip quietly.
                    continue;
                }

                string tempPath = Path.GetTempFileName();
                Candidate candidate = new Candidate(label, entryName, tempPath, entry.Length, type.Value.ContentType, type.Value.Extension);
                candidates.Add(candidate);
                long written = headLength;
                await using (FileStream temp = File.Create(tempPath))
                {
                    await temp.WriteAsync(head.AsMemory(0, headLength), cancellationToken);
                    byte[] buffer = new byte[81920];
                    int read;
                    // Stop at the declared size: a lying header cannot make us store more.
                    while ((read = await entryStream.ReadAsync(buffer, cancellationToken)) > 0)
                    {
                        written += read;
                        if (written > entry.Length)
                        {
                            break;
                        }
                        await temp.WriteAsync(buffer.AsMemory(0, read), cancellationToken);
                    }
                }
                if (written != entry.Length)
                {
                    candidates.Remove(candidate);
                    File.Delete(tempPath);
                    skipped.Add(new SkippedFileDto(label, BadArchive));
                    continue;
                }
                budget -= written;
            }
        }
        catch (InvalidDataException)
        {
            skipped.Add(new SkippedFileDto(archiveName, BadArchive));
        }
    }
}
