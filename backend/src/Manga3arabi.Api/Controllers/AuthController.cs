using Manga3arabi.Api.Auth;
using Manga3arabi.Api.Configuration;
using Manga3arabi.Api.Data;
using Manga3arabi.Api.Entities;
using Manga3arabi.Api.Storage;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Manga3arabi.Api.Controllers;

[Route("api/auth")]
public class AuthController : ApiControllerBase
{
    private readonly AuthService _auth;
    private readonly AppDbContext _db;

    public AuthController(AuthService auth, AppDbContext db)
    {
        _auth = auth;
        _db = db;
    }

    [HttpPost("register")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        (AuthResponse? response, string? error) = await _auth.RegisterAsync(request);
        if (response == null)
        {
            return Error(StatusCodes.Status409Conflict, error!, "This email is already registered.");
        }
        return Ok(response);
    }

    [HttpPost("login")]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        (AuthResponse? response, string? error) = await _auth.LoginAsync(request);
        if (response == null)
        {
            int status = error == ErrorCodes.AccountDisabled ? StatusCodes.Status403Forbidden : StatusCodes.Status401Unauthorized;
            return Error(status, error!, error == ErrorCodes.AccountDisabled ? "This account is disabled." : "Wrong email or password.");
        }
        return Ok(response);
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<CurrentUserDto>> Me()
    {
        User? user = await _db.Users.FindAsync(CurrentUserId);
        if (user == null || !user.IsActive)
        {
            return Unauthorized();
        }
        return Ok(AuthService.ToDto(user));
    }
}

[Route("api/account")]
[Authorize]
public class AccountController : ApiControllerBase
{
    private readonly AuthService _auth;
    private readonly AppDbContext _db;
    private readonly IFileStorage _storage;

    public AccountController(AuthService auth, AppDbContext db, IFileStorage storage)
    {
        _auth = auth;
        _db = db;
        _storage = storage;
    }

    // Deletes the account, every project and every file. Asks for the password again.
    [HttpDelete]
    [EnableRateLimiting(RateLimitingSetup.AuthPolicy)]
    public async Task<IActionResult> Delete(DeleteAccountRequest request, CancellationToken cancellationToken)
    {
        User? user = await _db.Users.FindAsync([CurrentUserId], cancellationToken);
        if (user == null)
        {
            return Unauthorized();
        }
        if (!_auth.CheckPassword(user, request.Password))
        {
            return Error(StatusCodes.Status401Unauthorized, ErrorCodes.InvalidCredentials, "Wrong password.");
        }

        List<Guid> projectIds = await _db.Projects.Where(p => p.UserId == user.Id).Select(p => p.Id).ToListAsync(cancellationToken);
        // Rows first, then files: a page job still running sees its page gone and cleans up after itself.
        await _db.CreditCharges.Where(c => c.UserId == user.Id).ExecuteDeleteAsync(cancellationToken);
        _db.Users.Remove(user);
        await _db.SaveChangesAsync(cancellationToken);
        foreach (Guid projectId in projectIds)
        {
            await _storage.DeletePrefixAsync(StorageKeys.Project(projectId), CancellationToken.None);
        }
        return NoContent();
    }
}
