<#
.SYNOPSIS
Start LOQI-Transcribe (API + built frontend + background worker) locally on 127.0.0.1:8000.
#>

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$py = Join-Path $repoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $py)) {
    throw "Python virtual environment not found at .venv. Run 'uv sync' first."
}

$distDir = Join-Path $repoRoot "frontend\dist"
if (-not (Test-Path $distDir)) {
    Write-Host "Building frontend bundle..." -ForegroundColor Yellow
    Push-Location (Join-Path $repoRoot "frontend")
    npm run build
    Pop-Location
}

$envFile = Join-Path $repoRoot ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
            [System.Environment]::SetEnvironmentVariable($matches[1], $matches[2], "Process")
        }
    }
}

if (-not $env:HF_HUB_OFFLINE) { $env:HF_HUB_OFFLINE = "1" }
$env:PYANNOTE_METRICS_ENABLED = "0"
if (-not $env:APP_HOST) { $env:APP_HOST = "127.0.0.1" }
if (-not $env:APP_PORT) { $env:APP_PORT = "8000" }

Write-Host "Starting LOQI-Transcribe worker and API on http://$($env:APP_HOST):$($env:APP_PORT) ..." -ForegroundColor Cyan

$worker = Start-Process -FilePath $py -ArgumentList "-m", "backend.worker" -WorkingDirectory $repoRoot -NoNewWindow -PassThru
$api = Start-Process -FilePath $py -ArgumentList "-m", "uvicorn", "backend.app.api:create_default_app", "--factory", "--host", $env:APP_HOST, "--port", $env:APP_PORT -WorkingDirectory $repoRoot -NoNewWindow -PassThru

try {
    Wait-Process -Id $api.Id
} finally {
    Write-Host "Stopping worker and API..." -ForegroundColor Yellow
    if (-not $worker.HasExited) { Stop-Process -Id $worker.Id -Force -ErrorAction SilentlyContinue }
    if (-not $api.HasExited) { Stop-Process -Id $api.Id -Force -ErrorAction SilentlyContinue }
}
