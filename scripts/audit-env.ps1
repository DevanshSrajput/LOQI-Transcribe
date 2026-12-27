<#
.SYNOPSIS
Read-only environment and greenfield repository readiness audit for Transcriber.
#>

$ErrorActionPreference = "Continue"
$repoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "=== Transcriber Environment & Readiness Audit ===" -ForegroundColor Cyan
Write-Host "Repo Root: $repoRoot"
Write-Host ""

Write-Host "[1] Core CLI Tools & Runtimes" -ForegroundColor Yellow
$tools = @("git", "gh", "python", "uv", "node", "npm", "ffmpeg", "ffprobe", "nvidia-smi", "rtk", "rg")
foreach ($tool in $tools) {
    $cmd = Get-Command $tool -ErrorAction SilentlyContinue
    if ($cmd) {
        Write-Host ("  [OK]   {0,-12} -> {1}" -f $tool, $cmd.Source) -ForegroundColor Green
    } else {
        Write-Host ("  [MISS] {0,-12} -> not in PATH" -f $tool) -ForegroundColor DarkGray
    }
}

Write-Host ""
Write-Host "[2] Versions & Hardware Check" -ForegroundColor Yellow
if (Get-Command python -ErrorAction SilentlyContinue) {
    $pyVer = & python --version 2>&1
    $sqVer = & python -c "import sqlite3; print(sqlite3.sqlite_version)" 2>&1
    Write-Host "  Python:  $pyVer (SQLite $sqVer)"
}
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
    $gpu = & nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader 2>&1
    Write-Host "  GPU:     $gpu"
}

Write-Host ""
Write-Host "[3] Required Foundation Files" -ForegroundColor Yellow
$requiredPaths = @(
    "AGENTS.md",
    "MEMORIES.md",
    "DECISIONS.md",
    "WORKFLOWS.md",
    "README.md",
    "Initial Docs/PRD.md",
    "Initial Docs/TRD.md",
    "agents/README.md",
    "standards/README.md",
    "references/README.md",
    "workflows/README.md",
    ".config/README.md",
    ".agents/skills/solid-os-orchestrator/SKILL.md"
)

$missing = 0
foreach ($rel in $requiredPaths) {
    $full = Join-Path $repoRoot $rel
    if (Test-Path $full) {
        Write-Host "  [OK]   $rel" -ForegroundColor Green
    } else {
        Write-Host "  [FAIL] $rel" -ForegroundColor Red
        $missing++
    }
}

Write-Host ""
if (Test-Path (Join-Path $repoRoot ".git")) {
    Write-Host "[4] Git Status: initialized" -ForegroundColor Green
} else {
    Write-Host "[4] Git Status: NOT initialized (pending ADR-007)" -ForegroundColor Yellow
}

if ($missing -gt 0) {
    Write-Host "`nAudit finished with $missing missing foundation file(s)." -ForegroundColor Red
    exit 1
}

Write-Host "`nAudit complete: foundation verified." -ForegroundColor Cyan
exit 0
