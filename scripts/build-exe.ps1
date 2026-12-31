<#
.SYNOPSIS
Compile LOQI-Transcribe.exe at repository root and optionally create a Desktop shortcut.
#>

param(
    [switch]$CreateDesktopShortcut
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$launcherDir = Join-Path $PSScriptRoot "launcher"
$py = Join-Path $repoRoot ".venv\Scripts\python.exe"
$icoPath = Join-Path $launcherDir "logo.ico"
$csPath = Join-Path $launcherDir "LoqiLauncher.cs"
$outExe = Join-Path $repoRoot "LOQI-Transcribe.exe"

if (-not (Test-Path $py)) {
    throw "Missing .venv Python at $py. Run 'uv sync' first."
}

& $py (Join-Path $launcherDir "make_icon.py")
if (-not (Test-Path $icoPath)) {
    throw "Failed to generate icon at $icoPath."
}

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
    throw "Built-in .NET compiler not found at $csc."
}

& $csc `
    /nologo `
    /target:winexe `
    /optimize+ `
    "/win32icon:$icoPath" `
    "/out:$outExe" `
    /r:System.Windows.Forms.dll `
    /r:System.Drawing.dll `
    $csPath

if ($LASTEXITCODE -ne 0) {
    throw "csc.exe failed with exit code $LASTEXITCODE"
}

Write-Host "Built: $outExe" -ForegroundColor Green

if ($CreateDesktopShortcut) {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $lnkPath = Join-Path $desktop "LOQI-Transcribe.lnk"
    $ws = New-Object -ComObject WScript.Shell
    $sc = $ws.CreateShortcut($lnkPath)
    $sc.TargetPath = $outExe
    $sc.WorkingDirectory = $repoRoot
    $sc.IconLocation = "$outExe,0"
    $sc.Description = "Launch LOQI Transcribe local dashboard"
    $sc.Save()
    Write-Host "Desktop shortcut created: $lnkPath" -ForegroundColor Green
}
