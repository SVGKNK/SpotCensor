$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "       SpotCensor v2.0 Installer        " -ForegroundColor Green
Write-Host "    (Standalone - no server needed!)    " -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""

# 1. Check Spicetify
$spicetifyCmd = Get-Command spicetify -ErrorAction SilentlyContinue
if (-not $spicetifyCmd) {
    Write-Host "[!] Spicetify not found." -ForegroundColor Yellow
    $ans = Read-Host "Install Spicetify automatically now? (Y/n)"
    if ($ans -eq "" -or $ans -match "^[yY]") {
        iwr -useb https://raw.githubusercontent.com/spicetify/cli/main/install.ps1 | iex
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
        $spicetifyCmd = Get-Command spicetify -ErrorAction SilentlyContinue
    }
    if (-not $spicetifyCmd) {
        Write-Host "[ERROR] Please install Spicetify (https://spicetify.app) and run INSTALL.bat again." -ForegroundColor Red
        exit 1
    }
}
Write-Host "[OK] Spicetify found: $(spicetify -v)" -ForegroundColor Cyan

# 2. Copy standalone extension into Spicetify
$extSrc = Join-Path $scriptDir "spotcensor.js"
$userData = (spicetify path userdata).Trim()
$extDstDir = Join-Path $userData "Extensions"
New-Item -ItemType Directory -Force -Path $extDstDir | Out-Null
$extDst = Join-Path $extDstDir "spotcensor.js"

Copy-Item -Path $extSrc -Destination $extDst -Force
Write-Host "[OK] Installed extension to: $extDst" -ForegroundColor Cyan

# 3. Register extension & apply Spicetify
spicetify config extensions spotcensor.js
spicetify apply

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  ALL DONE! Open Spotify and enjoy :)   " -ForegroundColor Green
Write-Host "  Works automatically on every launch!  " -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
