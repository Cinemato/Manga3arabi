# Run the Phase 3 proof of concept in the worker image (CPU only, like production).
#   .\worker\poc.ps1                         # all test pages, translations from worker/translations
#   .\worker\poc.ps1 -Translator gemini      # real translation; reads GEMINI_API_KEY from worker/.env
#   .\worker\poc.ps1 -Pages "test-pages/scene/ja_*.png"
param(
    [string[]]$Pages = @("test-pages/peppercarrot/ja_*.jpg", "test-pages/peppercarrot/kr_*.jpg", "test-pages/peppercarrot/cn_*.jpg",
                         "test-pages/peppercarrot/en_*.jpg", "test-pages/scene/ja_*.png", "test-pages/scene/cn_*.png",
                         "test-pages/scene/kr_*.png", "test-pages/scene/en_*.png"),
    [ValidateSet("file", "gemini")][string]$Translator = "file",
    [string]$Out = "out",
    [string]$Font = "cairo",
    [string]$Cpus = "",        # e.g. "2" to match a Render plan
    [string]$Memory = "",      # e.g. "4g"
    [string]$Model = "",       # Gemini model, overrides GEMINI_MODEL, e.g. "gemini-3.6-flash"
    [string]$Thinking = ""     # Gemini thinking level for Flash models, e.g. "low"
)
$worker = $PSScriptRoot
$envFile = Join-Path $worker ".env"
$envArgs = @()
if (Test-Path $envFile) { $envArgs = @("--env-file", $envFile) }
$pageArgs = $Pages | ForEach-Object { "/data/$_" }
$limitArgs = @()
# Libraries size their thread pools from the host's core count, not the container quota: pin them.
if ($Cpus) { $n = [math]::Max(1, [int][math]::Floor([double]$Cpus)); $limitArgs += @("--cpus", $Cpus, "-e", "OMP_NUM_THREADS=$n", "-e", "MKL_NUM_THREADS=$n", "-e", "OPENBLAS_NUM_THREADS=$n", "-e", "WORKER_THREADS=$n") }
if ($Model) { $envArgs += @("-e", "GEMINI_MODEL=$Model") }
if ($Thinking) { $envArgs += @("-e", "GEMINI_THINKING=$Thinking") }
if ($Memory) { $limitArgs += @("--memory", $Memory, "--memory-swap", $Memory) }
docker run --rm @envArgs @limitArgs `
    -v "${worker}:/data" `
    -v "${worker}\manga_worker:/app/manga_worker" `
    -v "${worker}\poc:/app/poc" `
    -v manga3arabi-model-cache:/root/.cache `
    manga3arabi-worker python -m poc.run --pages @pageArgs --out "/data/$Out" --translator $Translator --font $Font
