using Manga3arabi.Api.Auth;
using Microsoft.AspNetCore.Mvc;

namespace Manga3arabi.Api.Controllers;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    // Only valid on [Authorize] actions.
    protected int CurrentUserId => User.GetUserId() ?? throw new InvalidOperationException("No signed-in user.");

    protected ObjectResult Error(int statusCode, string code, string detail)
    {
        ProblemDetails problem = new ProblemDetails { Status = statusCode, Detail = detail };
        problem.Extensions["code"] = code;
        return new ObjectResult(problem) { StatusCode = statusCode };
    }

    // Someone else's project looks exactly like a missing one.
    protected ObjectResult NotFoundError()
    {
        return Error(StatusCodes.Status404NotFound, ErrorCodes.NotFound, "Not found.");
    }
}

[ApiController]
public class ApiNotFoundController : ControllerBase
{
    [Route("api/{**path}", Order = int.MaxValue)]
    public IActionResult NotFoundApi()
    {
        ProblemDetails problem = new ProblemDetails { Status = StatusCodes.Status404NotFound, Detail = "No such API route." };
        problem.Extensions["code"] = ErrorCodes.NotFound;
        return NotFound(problem);
    }
}
