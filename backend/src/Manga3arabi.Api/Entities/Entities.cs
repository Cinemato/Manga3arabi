namespace Manga3arabi.Api.Entities;

public static class Roles
{
    public const string Admin = "Admin";
    public const string User = "User";
}

public class User
{
    public int Id { get; set; }

    public string Email { get; set; } = string.Empty;

    public string NormalizedEmail { get; set; } = string.Empty;

    public string DisplayName { get; set; } = string.Empty;

    public string PasswordHash { get; set; } = string.Empty;

    public string Role { get; set; } = Roles.User;

    public bool IsActive { get; set; } = true;

    // Overrides Credits:DailyFreePages for this user when set.
    public int? DailyPageAllowance { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime LastLoginAt { get; set; }

    public List<Project> Projects { get; set; } = new List<Project>();
}

public static class SourceLanguages
{
    public const string Auto = "auto";
    public static readonly string[] All = ["auto", "ja", "ko", "zh", "en"];
}

public static class ArabicStyles
{
    public const string Standard = "msa";
    public static readonly string[] All = ["msa", "casual", "egyptian", "gulf"];
}

// One upload set: usually a chapter. Private to its owner.
public class Project
{
    public Guid Id { get; set; }

    public int UserId { get; set; }

    public User? User { get; set; }

    public string Title { get; set; } = string.Empty;

    public string SourceLanguage { get; set; } = SourceLanguages.Auto;

    public string ArabicStyle { get; set; } = ArabicStyles.Standard;

    // Character list sent with every page (Phase 3: without it, genders and names come out wrong).
    public List<ProjectCharacter> Characters { get; set; } = new List<ProjectCharacter>();

    // Free notes for the translator, e.g. who talks to whom.
    public string? Notes { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public List<Page> Pages { get; set; } = new List<Page>();
}

public static class Genders
{
    public static readonly string[] All = ["male", "female", "unknown"];
}

public class ProjectCharacter
{
    // The name as it must appear in Arabic.
    public string Arabic { get; set; } = string.Empty;

    // How the name is written in the source, in any script.
    public List<string> SourceNames { get; set; } = new List<string>();

    public string Gender { get; set; } = "unknown";

    public string? About { get; set; }
}

public enum PageStatus
{
    Uploaded,
    Queued,
    Processing,
    Done,
    Failed,
}

public static class PageStages
{
    public const string Extracting = "extracting";
    public const string Translating = "translating";
    public const string Rendering = "rendering";
}

public class Page
{
    public Guid Id { get; set; }

    public Guid ProjectId { get; set; }

    public Project? Project { get; set; }

    // Reading order, 1-based.
    public int Number { get; set; }

    public string OriginalFileName { get; set; } = string.Empty;

    public string OriginalKey { get; set; } = string.Empty;

    public string ContentType { get; set; } = string.Empty;

    public long SizeBytes { get; set; }

    public PageStatus Status { get; set; } = PageStatus.Uploaded;

    // Step inside Processing, for progress display.
    public string? Stage { get; set; }

    public string? TranslatedKey { get; set; }

    // Machine-readable failure code, e.g. "worker_unavailable". Never raw exception text.
    public string? ErrorCode { get; set; }

    // Raw JSON from the worker's /extract (blocks with their geometry), passed back to /render.
    public string? ExtractJson { get; set; }

    // Raw JSON of the translation items (id, arabic, keep_original, speaker, addressee).
    public string? TranslationJson { get; set; }

    public int? TextBlockCount { get; set; }

    public string? TranslationModel { get; set; }

    public int? InputTokens { get; set; }

    public int? OutputTokens { get; set; }

    public decimal? CostUsd { get; set; }

    // Times the page was started; retries included.
    public int Attempts { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? QueuedAt { get; set; }

    public DateTime? CompletedAt { get; set; }
}

public enum CreditChargeStatus
{
    // Held while the page is queued or processing.
    Reserved,

    // The page succeeded: the credit is used.
    Charged,
}

// One row per page translation attempt that holds or uses a credit. Failures delete their row,
// so failed pages never cost anything.
public class CreditCharge
{
    public long Id { get; set; }

    public int UserId { get; set; }

    public Guid PageId { get; set; }

    // The credit day (in Credits:TimeZone) the charge counts against.
    public DateOnly Day { get; set; }

    public CreditChargeStatus Status { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? ChargedAt { get; set; }
}
