using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Manga3arabi.Api;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Pipeline;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Manga3arabi.Tests;

public class ApiTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ApiTests(ApiFactory factory)
    {
        _factory = factory;
    }

    // ---- Helpers

    private static async Task<ProjectDto> CreateProjectAsync(HttpClient client, string title = "Chapter 1")
    {
        HttpResponseMessage response = await client.PostAsJsonAsync("/api/projects", new CreateProjectRequest(title, "ja", "msa"));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ProjectDto>())!;
    }

    private static async Task<HttpResponseMessage> UploadAsync(HttpClient client, Guid projectId, params (string Name, byte[] Data)[] files)
    {
        using MultipartFormDataContent form = new MultipartFormDataContent();
        foreach ((string name, byte[] data) in files)
        {
            ByteArrayContent content = new ByteArrayContent(data);
            content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            form.Add(content, "files", name);
        }
        return await client.PostAsync($"/api/projects/{projectId}/pages", form);
    }

    private static async Task<List<PageDto>> UploadPagesAsync(HttpClient client, Guid projectId, int count)
    {
        (string, byte[])[] files = Enumerable.Range(1, count).Select(i => ($"p{i}.png", TestImages.Png($"page {i}"))).ToArray();
        HttpResponseMessage response = await UploadAsync(client, projectId, files);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<UploadResultDto>())!.Added;
    }

    private static async Task<CreditStatusDto> CreditsAsync(HttpClient client)
    {
        return (await client.GetFromJsonAsync<CreditStatusDto>("/api/credits"))!;
    }

    private static async Task<string?> ErrorCodeAsync(HttpResponseMessage response)
    {
        using JsonDocument json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.TryGetProperty("code", out JsonElement code) ? code.GetString() : null;
    }

    // ---- Auth

    [Fact]
    public async Task Register_login_and_me()
    {
        HttpClient anonymous = _factory.CreateClient();
        string email = $"login-{Guid.NewGuid():N}@test.local";
        HttpResponseMessage registered = await anonymous.PostAsJsonAsync("/api/auth/register", new RegisterRequest(email, "password-123", "Suad"));
        Assert.Equal(HttpStatusCode.OK, registered.StatusCode);

        HttpResponseMessage again = await anonymous.PostAsJsonAsync("/api/auth/register", new RegisterRequest(email.ToUpperInvariant(), "password-123", "Suad"));
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal(ErrorCodes.EmailTaken, await ErrorCodeAsync(again));

        HttpResponseMessage wrong = await anonymous.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "nope-nope-nope"));
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal(ErrorCodes.InvalidCredentials, await ErrorCodeAsync(wrong));

        HttpResponseMessage login = await anonymous.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "password-123"));
        AuthResponse auth = (await login.Content.ReadFromJsonAsync<AuthResponse>())!;
        HttpClient client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        CurrentUserDto me = (await client.GetFromJsonAsync<CurrentUserDto>("/api/auth/me"))!;
        Assert.Equal("Suad", me.DisplayName);

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync("/api/projects")).StatusCode);
    }

    // ---- Privacy

    [Fact]
    public async Task Another_users_project_is_not_found_everywhere()
    {
        HttpClient owner = await _factory.SignedInClientAsync();
        HttpClient other = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(owner);
        List<PageDto> pages = await UploadPagesAsync(owner, project.Id, 1);
        string url = $"/api/projects/{project.Id}";

        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync(url + "/status")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync(url + "/download")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync(url, new UpdateProjectRequest("mine", null, null, null, null))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync(url + "/translate", new TranslateRequest(null))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await UploadAsync(other, project.Id, ("x.png", TestImages.Png()))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.DeleteAsync($"{url}/pages/{pages[0].Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.DeleteAsync(url)).StatusCode);
        Assert.Empty((await other.GetFromJsonAsync<List<ProjectSummaryDto>>("/api/projects"))!);

        // Still the owner's, untouched.
        ProjectDto mine = (await owner.GetFromJsonAsync<ProjectDto>(url))!;
        Assert.Equal("Chapter 1", mine.Title);
        Assert.Single(mine.Pages);
    }

    [Fact]
    public async Task File_links_are_signed_and_expire()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        PageDto page = (await UploadPagesAsync(client, project.Id, 1))[0];
        HttpClient anonymous = _factory.CreateClient();

        // The signed link works without signing in (like an S3 presigned URL)...
        HttpResponseMessage ok = await anonymous.GetAsync(page.OriginalUrl);
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(TestImages.Png("page 1"), await ok.Content.ReadAsByteArrayAsync());

        // ...but not once changed or expired.
        Assert.Equal(HttpStatusCode.Forbidden, (await anonymous.GetAsync(page.OriginalUrl.Replace("sig=", "sig=0"))).StatusCode);
        string expired = System.Text.RegularExpressions.Regex.Replace(page.OriginalUrl, "expires=\\d+", "expires=1000");
        Assert.Equal(HttpStatusCode.Forbidden, (await anonymous.GetAsync(expired)).StatusCode);
    }

    // ---- Uploads

    [Fact]
    public async Task Upload_keeps_natural_order_and_skips_what_is_not_an_image()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);

        using MemoryStream zipBytes = new MemoryStream();
        using (ZipArchive zip = new ZipArchive(zipBytes, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach ((string name, byte[] data) in new[]
            {
                ("ch1/10.jpg", TestImages.Jpeg()), ("ch1/2.jpg", TestImages.Jpeg()), ("ch1/1.jpg", TestImages.Jpeg()),
                ("__MACOSX/ch1/._1.jpg", TestImages.Jpeg()), ("ComicInfo.xml", "<ComicInfo/>"u8.ToArray()),
            })
            {
                using Stream entry = zip.CreateEntry(name).Open();
                entry.Write(data);
            }
        }

        HttpResponseMessage response = await UploadAsync(client, project.Id,
            ("page10.png", TestImages.Png()), ("notes.txt", "hello"u8.ToArray()), ("page2.webp", [.. "RIFF"u8, 0, 0, 0, 0, .. "WEBPVP8 "u8]),
            ("chapter.cbz", zipBytes.ToArray()));
        response.EnsureSuccessStatusCode();
        UploadResultDto result = (await response.Content.ReadFromJsonAsync<UploadResultDto>())!;

        Assert.Equal(["1.jpg", "2.jpg", "10.jpg", "page2.webp", "page10.png"], result.Added.Select(p => p.FileName));
        Assert.Equal([1, 2, 3, 4, 5], result.Added.Select(p => p.Number));
        SkippedFileDto skipped = Assert.Single(result.Skipped);
        Assert.Equal(("notes.txt", "not_an_image"), (skipped.Name, skipped.Reason));

        // Later uploads go after the existing pages.
        List<PageDto> more = await UploadPagesAsync(client, project.Id, 1);
        Assert.Equal(6, more[0].Number);
    }

    [Fact]
    public async Task Reorder_and_delete_pages_keep_numbers_continuous()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        List<PageDto> pages = await UploadPagesAsync(client, project.Id, 3);

        List<Guid> reversed = pages.Select(p => p.Id).Reverse().ToList();
        Assert.Equal(HttpStatusCode.NoContent,
            (await client.PutAsJsonAsync($"/api/projects/{project.Id}/pages/order", new ReorderPagesRequest(reversed))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PutAsJsonAsync($"/api/projects/{project.Id}/pages/order", new ReorderPagesRequest(reversed.Take(2).ToList()))).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/projects/{project.Id}/pages/{reversed[0]}")).StatusCode);
        ProjectDto after = (await client.GetFromJsonAsync<ProjectDto>($"/api/projects/{project.Id}"))!;
        Assert.Equal([reversed[1], reversed[2]], after.Pages.Select(p => p.Id));
        Assert.Equal([1, 2], after.Pages.Select(p => p.Number));
    }

    // ---- Translation and credits

    [Fact]
    public async Task Translation_charges_one_credit_per_page_and_sends_the_character_list()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        UpdateProjectRequest update = new UpdateProjectRequest(null, null, null,
        [
            new CharacterDto("مجدي", ["マジディ"], "male", "Shy schoolboy"),
            new CharacterDto("سعاد", ["スアード"], "female", null),
        ], "Majdy and Suad talk to each other.");
        (await client.PutAsJsonAsync($"/api/projects/{project.Id}", update)).EnsureSuccessStatusCode();
        List<PageDto> pages = await UploadPagesAsync(client, project.Id, 2);

        HttpResponseMessage queued = await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest(null));
        TranslateResultDto result = (await queued.Content.ReadFromJsonAsync<TranslateResultDto>())!;
        Assert.Equal(2, result.Queued);
        Assert.Equal((0, 2, ApiFactory.DailyPages - 2), (result.Credits.Used, result.Credits.Reserved, result.Credits.Remaining));

        // Asking again while they wait does not queue them twice.
        HttpResponseMessage twice = await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest(null));
        Assert.Equal(ErrorCodes.NothingToTranslate, await ErrorCodeAsync(twice));

        await _factory.RunQueuedJobsAsync();

        ProjectStatusDto status = (await client.GetFromJsonAsync<ProjectStatusDto>($"/api/projects/{project.Id}/status"))!;
        Assert.All(status.Pages, p => Assert.Equal("done", p.Status));
        Assert.All(status.Pages, p => Assert.NotNull(p.TranslatedUrl));
        CreditStatusDto credits = await CreditsAsync(client);
        Assert.Equal((2, 0, ApiFactory.DailyPages - 2), (credits.Used, credits.Reserved, credits.Remaining));

        // The translator got the characters, and page 2 got page 1's text as context.
        string firstKeyPart = pages[0].Id.ToString("N");
        var requests = _factory.Translator.Requests.Where(r => r.Blocks[0].Text.Contains(project.Id.ToString("N"))).ToList();
        Assert.Equal(2, requests.Count);
        Assert.All(requests, r => Assert.Equal(["مجدي", "سعاد"], r.Characters.Select(c => c.Arabic)));
        Assert.All(requests, r => Assert.Equal("Majdy and Suad talk to each other.", r.Notes));
        TranslationRequestOf(requests, pages[1].Id, r => Assert.Contains(r.PreviousPage!, t => t.Contains(firstKeyPart)));

        // The worker got the extract blocks back with their geometry, and the Arabic.
        RenderRequest render = _factory.Worker.Renders.Last(r => r.ImageKey.Contains(pages[1].Id.ToString("N")));
        Assert.True(render.Blocks[0].Extra!.ContainsKey("box"));
        Assert.Equal("ترجمة 0", render.Translations[0].Arabic);

        // Download: both pages in order.
        HttpResponseMessage download = await client.GetAsync($"/api/projects/{project.Id}/download?format=cbz");
        Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Equal("application/vnd.comicbook+zip", download.Content.Headers.ContentType!.MediaType);
        using ZipArchive archive = new ZipArchive(await download.Content.ReadAsStreamAsync());
        Assert.Equal(["001.jpg", "002.jpg"], archive.Entries.Select(e => e.FullName));
    }

    private static void TranslationRequestOf(IEnumerable<Manga3arabi.Api.Translation.TranslationRequest> requests, Guid pageId,
        Action<Manga3arabi.Api.Translation.TranslationRequest> check)
    {
        check(requests.Single(r => r.Blocks[0].Text.Contains(pageId.ToString("N"))));
    }

    [Fact]
    public async Task Failed_page_costs_nothing_and_its_retry_is_free()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        PageDto page = (await UploadPagesAsync(client, project.Id, 1))[0];

        _factory.Worker.FailExtract = new WorkerUnavailableException("down");
        try
        {
            (await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest(null))).EnsureSuccessStatusCode();
            await _factory.RunQueuedJobsAsync();
        }
        finally
        {
            _factory.Worker.FailExtract = null;
        }

        ProjectStatusDto failed = (await client.GetFromJsonAsync<ProjectStatusDto>($"/api/projects/{project.Id}/status"))!;
        Assert.Equal(("failed", ErrorCodes.WorkerUnavailable), (failed.Pages[0].Status, failed.Pages[0].ErrorCode));
        CreditStatusDto afterFailure = await CreditsAsync(client);
        Assert.Equal((0, 0, ApiFactory.DailyPages), (afterFailure.Used, afterFailure.Reserved, afterFailure.Remaining));

        // Retry: failed pages are picked up again.
        (await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest([page.Id]))).EnsureSuccessStatusCode();
        await _factory.RunQueuedJobsAsync();
        ProjectStatusDto done = (await client.GetFromJsonAsync<ProjectStatusDto>($"/api/projects/{project.Id}/status"))!;
        Assert.Equal(("done", null), (done.Pages[0].Status, done.Pages[0].ErrorCode));
        Assert.Equal(1, (await CreditsAsync(client)).Used);
    }

    [Fact]
    public async Task Only_as_many_pages_as_credits_left_are_queued()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        List<PageDto> pages = await UploadPagesAsync(client, project.Id, ApiFactory.DailyPages + 2);

        TranslateResultDto result = (await (await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate",
            new TranslateRequest(null))).Content.ReadFromJsonAsync<TranslateResultDto>())!;
        Assert.Equal((ApiFactory.DailyPages, 2, 0), (result.Queued, result.NotQueuedForCredits, result.Credits.Remaining));

        ProjectStatusDto status = (await client.GetFromJsonAsync<ProjectStatusDto>($"/api/projects/{project.Id}/status"))!;
        // The first pages in reading order got the credits.
        Assert.All(status.Pages.Take(ApiFactory.DailyPages), p => Assert.Equal("queued", p.Status));
        Assert.All(status.Pages.Skip(ApiFactory.DailyPages), p => Assert.Equal("uploaded", p.Status));

        HttpResponseMessage noMore = await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest(null));
        Assert.Equal(HttpStatusCode.Conflict, noMore.StatusCode);
        Assert.Equal(ErrorCodes.NoCredits, await ErrorCodeAsync(noMore));
        await _factory.RunQueuedJobsAsync();
    }

    [Fact]
    public async Task Page_without_text_is_done_and_free()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        PageDto page = (await UploadPagesAsync(client, project.Id, 1))[0];
        ProjectDto full = (await client.GetFromJsonAsync<ProjectDto>($"/api/projects/{project.Id}"))!;
        string key = OriginalKeyOf(full.Pages[0].OriginalUrl);
        _factory.Worker.BlockCounts[key] = 0;

        (await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest(null))).EnsureSuccessStatusCode();
        await _factory.RunQueuedJobsAsync();

        ProjectDto after = (await client.GetFromJsonAsync<ProjectDto>($"/api/projects/{project.Id}"))!;
        Assert.Equal(("done", 0), (after.Pages[0].Status, after.Pages[0].TextBlocks));
        Assert.NotNull(after.Pages[0].TranslatedUrl);
        Assert.Equal(0, (await CreditsAsync(client)).Used);
        Assert.Equal(0, (await CreditsAsync(client)).Reserved);
    }

    [Fact]
    public async Task Deleting_a_project_removes_its_files_and_returns_held_credits()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        List<PageDto> pages = await UploadPagesAsync(client, project.Id, 2);
        (await client.PostAsJsonAsync($"/api/projects/{project.Id}/translate", new TranslateRequest(null))).EnsureSuccessStatusCode();
        Assert.Equal(2, (await CreditsAsync(client)).Reserved);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/projects/{project.Id}")).StatusCode);
        await _factory.RunQueuedJobsAsync();

        CreditStatusDto credits = await CreditsAsync(client);
        Assert.Equal((0, 0, ApiFactory.DailyPages), (credits.Used, credits.Reserved, credits.Remaining));
        Assert.False(Directory.Exists(Path.Combine(_factory.StoragePath, "projects", project.Id.ToString("N"))));
        Assert.Equal(HttpStatusCode.NotFound, (await _factory.CreateClient().GetAsync(pages[0].OriginalUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/projects/{project.Id}")).StatusCode);
    }

    [Fact]
    public async Task Projects_past_their_retention_date_are_deleted_unless_still_translating()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto old = await CreateProjectAsync(client, "Old");
        await UploadPagesAsync(client, old.Id, 1);
        ProjectDto busy = await CreateProjectAsync(client, "Old but translating");
        await UploadPagesAsync(client, busy.Id, 1);
        (await client.PostAsJsonAsync($"/api/projects/{busy.Id}/translate", new TranslateRequest(null))).EnsureSuccessStatusCode();
        ProjectDto fresh = await CreateProjectAsync(client, "Fresh");
        Assert.Equal(fresh.UpdatedAt.AddDays(30), fresh.ExpiresAt);

        using (IServiceScope scope = _factory.Services.CreateScope())
        {
            AppDbContext db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            DateTime longAgo = DateTime.UtcNow.AddDays(-31);
            await db.Projects.Where(p => p.Id == old.Id || p.Id == busy.Id)
                .ExecuteUpdateAsync(set => set.SetProperty(p => p.UpdatedAt, longAgo));
            await scope.ServiceProvider.GetRequiredService<ProjectCleanupJob>().RunAsync(CancellationToken.None);
        }

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/projects/{old.Id}")).StatusCode);
        Assert.False(Directory.Exists(Path.Combine(_factory.StoragePath, "projects", old.Id.ToString("N"))));
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/projects/{busy.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/api/projects/{fresh.Id}")).StatusCode);
        await _factory.RunQueuedJobsAsync();
    }

    [Fact]
    public async Task Deleting_the_account_removes_everything()
    {
        HttpClient client = await _factory.SignedInClientAsync();
        ProjectDto project = await CreateProjectAsync(client);
        await UploadPagesAsync(client, project.Id, 1);

        HttpRequestMessage wrongPassword = new HttpRequestMessage(HttpMethod.Delete, "/api/account")
        {
            Content = JsonContent.Create(new DeleteAccountRequest("wrong-password")),
        };
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(wrongPassword)).StatusCode);

        HttpRequestMessage delete = new HttpRequestMessage(HttpMethod.Delete, "/api/account")
        {
            Content = JsonContent.Create(new DeleteAccountRequest("password-123")),
        };
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(delete)).StatusCode);
        Assert.False(Directory.Exists(Path.Combine(_factory.StoragePath, "projects", project.Id.ToString("N"))));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
    }

    private static string OriginalKeyOf(string signedUrl)
    {
        string path = signedUrl.Split('?')[0];
        return path["/api/files/".Length..];
    }
}
