# Manga3arabi backend

ASP.NET Core (.NET 10) API for Manga3arabi. It handles accounts, private projects, uploads, page credits and the translation job of each page. In production it also serves the React app from `wwwroot`. The image work (finding text, reading it, removing it, lettering the Arabic) is done by the Python worker in `worker/`, which the backend calls.

## Run it locally

Requirements: .NET 10 SDK and Docker Desktop.

```bash
cd backend
docker compose up -d                           # PostgreSQL on port 5434
dotnet run --project src/Manga3arabi.Api       # API on http://localhost:5080
cd ../frontend && npm run dev                  # Vite on 5173, sends /api to 5080
```

On start the API applies migrations and creates the admin account from `AdminSeed`. The development login is `admin@manga3arabi.local` / `Admin12345!`.

| URL | What |
|---|---|
| `http://localhost:5080/scalar/v1` | API reference (Development only) |
| `http://localhost:5080/hangfire` | Background jobs (Development only) |
| `http://localhost:5080/health` | Health check, database included |

Translation needs two more things:
- The Python worker running on `Worker:BaseUrl`. Its web service is Phase 6; until then, pages fail with `worker_unavailable`.
- A Gemini key in user secrets, not in a file in the repository:

  ```bash
  dotnet user-secrets --project src/Manga3arabi.Api set "Translation:Gemini:ApiKey" "..."
  ```

Tests: `dotnet test Manga3arabi.slnx`. They start their own PostgreSQL container, so Docker must be running.

## Layout

```
backend/
  docker-compose.yml               PostgreSQL for development
  src/Manga3arabi.Api/
    Program.cs                     Services and the HTTP pipeline
    Configuration/                 Settings classes (one file) and setup (JWT, CORS, rate limits)
    Entities/                      User, Project (+ character list), Page, CreditCharge
    Data/                          AppDbContext, migrations, startup (migrate, admin seed)
    Auth/                          Tokens, password hashing, sign-in
    Dtos/                          Request and response shapes, error codes
    Controllers/                   Auth, Account, Projects (pages, translate, status, download), Credits, Files
    Storage/                       IFileStorage: S3 in production, a local folder in development
    Uploads/                       Images and ZIP/CBZ archives: type check, natural order, limits
    Credits/                       Daily page credits
    Translation/                   ITranslationProvider and the Gemini provider
    Pipeline/                      Worker client, the per-page job, the queue
  tests/Manga3arabi.Tests/         API tests on a real PostgreSQL, with a fake worker and translator
```

## API

Every route except sign-in, sign-up and signed file links needs `Authorization: Bearer <token>`. Errors are ProblemDetails with a `code` (see `ErrorCodes` in `Dtos/Dtos.cs`); the frontend shows its own Arabic or English text for each code.

| Route | What |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | Returns a token and the user |
| `GET /api/auth/me` | The signed-in user |
| `DELETE /api/account` | Deletes the account, its projects and every file. Asks for the password again |
| `GET /api/credits` | Today's allowance, used, reserved, remaining, and when the day resets |
| `GET /api/projects`, `POST /api/projects` | List (with page counts and a cover) and create |
| `GET`, `PUT`, `DELETE /api/projects/{id}` | One project with its pages. PUT also sets the character list and notes |
| `POST /api/projects/{id}/pages` | Upload (multipart, field `files`): PNG, JPG, WEBP, ZIP, CBZ |
| `PUT /api/projects/{id}/pages/order` | Set the reading order |
| `DELETE /api/projects/{id}/pages/{pageId}` | Delete one page |
| `POST /api/projects/{id}/translate` | Queue pages. No ids: every uploaded or failed page, in order |
| `GET /api/projects/{id}/status` | Light polling: status and stage per page |
| `GET /api/projects/{id}/download?format=zip\|cbz` | All translated pages, in order |

## Rules the code keeps

- **Private.** Every project query filters by the signed-in user, and someone else's project returns 404, the same as a missing one. Storage keys contain only random ids. The browser gets signed links that expire after `FileStorage:SignedUrlMinutes`: S3 presigned URLs in production, HMAC-signed `/api/files/...` links with local storage.
- **Credits are server-side only.** Queuing a page reserves a credit, with the user's row locked so two requests can't both spend the last credits. Success turns the reservation into a charge. Failure, deletion, or a page with no text gives the credit back. So failed pages cost nothing and their retries are free. When credits run out, the pages first in reading order are queued and the rest wait.
- **One job per page** (Hangfire, stored in PostgreSQL):
  1. Worker `/extract`.
  2. Translation with the project's character list and the previous page's text.
  3. Worker `/render`.
  4. Done, and the credit is charged.

  Hangfire does no automatic retries; the worker and Gemini clients retry what's worth retrying. If the server restarts mid-page, Hangfire runs the job again.
- **Translation** follows the Phase 3 results (`docs/phase3-proof-of-concept.md`):
  - Model: Gemini 3.6 Flash with thinking set to low.
  - Fallback: Gemini 3.5 Flash-Lite, after two overloaded tries, or at once when the daily quota is used up.
  - Prompt: names the speaker and addressee before writing the Arabic.
  - Cleanup: removes stray characters from other scripts.

  Tokens, cost and the model used are stored per page.

## Worker contract (Phase 6 implements the worker side)

JSON with snake_case names and an `X-Worker-Key` header. The worker reads and writes images in the same storage, by key.

```
POST /extract  { image_key, source_language }            -> { language, blocks: [ { id, text, ...geometry } ] }
POST /render   { image_key, output_key, blocks, translations: [ { id, arabic, keep_original } ] } -> { output_key }
```

The backend stores the extract blocks unchanged, extra fields included, and sends them back to `/render`. Geometry stays the worker's business.

## Configuration

Everything is in `appsettings.json`, with a short comment per setting in `Configuration/Settings.cs`. On Render, settings are environment variables with `__` between levels, for example `Translation__Gemini__ApiKey`. These are entered once in the Render dashboard (`render.yaml`, `sync: false`):
- `FileStorage__S3Bucket`, `FileStorage__S3AccessKey`, `FileStorage__S3SecretKey`
- `Translation__Gemini__ApiKey`
- `Worker__BaseUrl`, `Worker__ApiKey`
- `AdminSeed__Email`, `AdminSeed__Password`

Change the database with `dotnet ef migrations add <Name> -p src/Manga3arabi.Api -o Data/Migrations`. The tool comes from `dotnet tool restore`.
