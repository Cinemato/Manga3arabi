using System.ComponentModel.DataAnnotations;
using Manga3arabi.Api.Auth;

namespace Manga3arabi.Api;

// Errors go out as ProblemDetails with a machine-readable "code"; the frontend shows its own
// Arabic or English text for each code.
public static class ErrorCodes
{
    public const string EmailTaken = "email_taken";
    public const string InvalidCredentials = "invalid_credentials";
    public const string AccountDisabled = "account_disabled";
    public const string NotFound = "not_found";
    public const string Validation = "validation";
    public const string NoFiles = "no_files";
    public const string TooManyPages = "too_many_pages";
    public const string TooManyProjects = "too_many_projects";
    public const string NoCredits = "no_credits";
    public const string NothingToTranslate = "nothing_to_translate";
    public const string PageBusy = "page_busy";
    public const string NothingToDownload = "nothing_to_download";
    public const string LinkExpired = "link_expired";

    // Page failure codes (Page.ErrorCode).
    public const string WorkerUnavailable = "worker_unavailable";
    public const string WorkerFailed = "worker_failed";
    public const string TranslationUnavailable = "translation_unavailable";
    public const string TranslationFailed = "translation_failed";
    public const string Unexpected = "unexpected";
}

// ---- Auth

public record RegisterRequest(
    [Required, MaxLength(EmailAddresses.MaxLength), RegularExpression(EmailAddresses.Pattern)] string Email,
    [Required, MinLength(8), MaxLength(128)] string Password,
    [Required, MinLength(2), MaxLength(60)] string DisplayName);

public record LoginRequest(
    [Required, MaxLength(EmailAddresses.MaxLength)] string Email,
    [Required, MaxLength(128)] string Password);

public record CurrentUserDto(int Id, string Email, string DisplayName, string Role);

public record AuthResponse(string Token, DateTime ExpiresAt, CurrentUserDto User);

public record DeleteAccountRequest([Required, MaxLength(128)] string Password);

// ---- Projects

public record CharacterDto(
    [Required, MaxLength(60)] string Arabic,
    [MaxLength(10)] List<string>? SourceNames,
    [Required] string Gender,
    [MaxLength(300)] string? About);

public record CreateProjectRequest(
    [Required, MinLength(1), MaxLength(120)] string Title,
    string? SourceLanguage,
    string? ArabicStyle);

public record UpdateProjectRequest(
    [MinLength(1), MaxLength(120)] string? Title,
    string? SourceLanguage,
    string? ArabicStyle,
    [MaxLength(50)] List<CharacterDto>? Characters,
    [MaxLength(2000)] string? Notes);

public record PageCountsDto(int Total, int Uploaded, int Queued, int Processing, int Done, int Failed);

public record ProjectSummaryDto(
    Guid Id,
    string Title,
    string SourceLanguage,
    string ArabicStyle,
    PageCountsDto Pages,
    string? CoverUrl,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    DateTime ExpiresAt);

public record PageDto(
    Guid Id,
    int Number,
    string FileName,
    string Status,
    string? Stage,
    string? ErrorCode,
    int? TextBlocks,
    string OriginalUrl,
    string? TranslatedUrl,
    string? DownloadUrl,
    DateTime? CompletedAt);

public record ProjectDto(
    Guid Id,
    string Title,
    string SourceLanguage,
    string ArabicStyle,
    List<CharacterDto> Characters,
    string? Notes,
    PageCountsDto Counts,
    List<PageDto> Pages,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    DateTime ExpiresAt);

// Light polling response: no signed links unless a page just finished.
public record PageStatusDto(Guid Id, int Number, string Status, string? Stage, string? ErrorCode, string? TranslatedUrl);

public record ProjectStatusDto(PageCountsDto Counts, List<PageStatusDto> Pages);

public record SkippedFileDto(string Name, string Reason);

public record UploadResultDto(List<PageDto> Added, List<SkippedFileDto> Skipped);

public record ReorderPagesRequest([Required] List<Guid> PageIds);

// PageIds empty or missing: every page that is uploaded or failed, in reading order.
// Retranslate: also take pages that are already done (each costs a credit again).
public record TranslateRequest(List<Guid>? PageIds, bool Retranslate = false);

public record TranslateResultDto(int Queued, int NotQueuedForCredits, CreditStatusDto Credits);

// ---- Credits

public record CreditStatusDto(int Allowance, int Used, int Reserved, int Remaining, DateTime ResetsAt);
