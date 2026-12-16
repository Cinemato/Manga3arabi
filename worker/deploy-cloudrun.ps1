<#
Deploys the image worker to Google Cloud Run: it starts when a page arrives and scales to zero
when idle, so an idle worker costs nothing.

Needs: Google Cloud CLI (gcloud) signed in (`gcloud auth login`), a Google Cloud project with
billing enabled, Docker running, and worker/cloudrun.env.yaml (copy cloudrun.env.example.yaml).

    .\worker\deploy-cloudrun.ps1 -Project my-project-id
    .\worker\deploy-cloudrun.ps1 -Project my-project-id -SkipBuild    # settings change only

At the end it prints the worker URL and key to put in Render (Worker__BaseUrl, Worker__ApiKey).
#>
param(
    [Parameter(Mandatory = $true)][string]$Project,
    # europe-west1 (Belgium): a Tier 1 price region close to Render's Frankfurt region.
    [string]$Region = "europe-west1",
    [string]$Service = "manga3arabi-worker",
    [string]$Repository = "manga3arabi",
    # Upper bound on worker copies running at once: caps the bill. Match Worker__Concurrency in Render.
    [int]$MaxInstances = 2,
    [switch]$SkipBuild
)

# gcloud and docker print progress on stderr; Windows PowerShell 5.1 turns that into errors when
# output is redirected. Each step is judged by its exit code instead (Invoke-Step).
$ErrorActionPreference = "Continue"
$workerDir = $PSScriptRoot
$envFile = Join-Path $workerDir "cloudrun.env.yaml"
$image = "$Region-docker.pkg.dev/$Project/$Repository/worker:latest"

function Invoke-Step($what, [scriptblock]$command) {
    Write-Host "==> $what" -ForegroundColor Cyan
    & $command
    if ($LASTEXITCODE -ne 0) { throw "Failed: $what" }
}

if (-not (Test-Path $envFile)) {
    throw "Missing $envFile. Copy cloudrun.env.example.yaml to cloudrun.env.yaml and fill in the S3 values."
}

# A strong shared key, generated once and kept in the (git-ignored) settings file.
$settings = Get-Content $envFile -Raw
if ($settings -notmatch '(?m)^WORKER_API_KEY:\s*"?[A-Za-z0-9_-]{32,}') {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $key = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    $settings = ($settings -replace '(?m)^WORKER_API_KEY:.*\r?\n?', '').TrimEnd() + "`nWORKER_API_KEY: `"$key`"`n"
    Set-Content -Path $envFile -Value $settings -Encoding utf8 -NoNewline
    Write-Host "Generated a new WORKER_API_KEY in cloudrun.env.yaml"
}

Invoke-Step "Select project $Project" { gcloud config set project $Project --quiet }
Invoke-Step "Enable Cloud Run and Artifact Registry" { gcloud services enable run.googleapis.com artifactregistry.googleapis.com --quiet }

gcloud artifacts repositories describe $Repository --location $Region --format "value(name)" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    Invoke-Step "Create image repository $Repository" {
        gcloud artifacts repositories create $Repository --repository-format docker --location $Region --quiet
    }
}

if (-not $SkipBuild) {
    Invoke-Step "Let Docker push to $Region-docker.pkg.dev" { gcloud auth configure-docker "$Region-docker.pkg.dev" --quiet }
    Invoke-Step "Build the worker image" { docker build -t $image $workerDir }
    Invoke-Step "Push the image (large: the models are inside)" { docker push $image }
}

# 1 CPU / 4 GiB: Phase 3 ran as fast on 1 CPU as on 2; memory peaks at 2.3 GB (one language).
# concurrency 1: the worker handles one page at a time. min-instances 0: nothing runs when idle.
# Public URL, protected by the X-Worker-Key header the worker checks on every call.
Invoke-Step "Deploy $Service" {
    gcloud run deploy $Service `
        --image $image `
        --region $Region `
        --cpu 1 --memory 4Gi `
        --concurrency 1 `
        --min-instances 0 --max-instances $MaxInstances `
        --timeout 300 `
        --cpu-boost `
        --allow-unauthenticated `
        --env-vars-file $envFile `
        --quiet
}

$url = gcloud run services describe $Service --region $Region --format "value(status.url)"
$key = ([regex]::Match((Get-Content $envFile -Raw), '(?m)^WORKER_API_KEY:\s*"?([^"\r\n]+)')).Groups[1].Value
Write-Host ""
Write-Host "Worker deployed. Set these on the Render web service (Environment):" -ForegroundColor Green
Write-Host "  Worker__BaseUrl = $url"
Write-Host "  Worker__ApiKey  = $key"
Write-Host "  Worker__Concurrency = $MaxInstances"
