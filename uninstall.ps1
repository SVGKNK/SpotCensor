$ErrorActionPreference = "SilentlyContinue"
Write-Host ""
Write-Host "=== SpotCensor Uninstaller ===" -ForegroundColor Yellow

$spicetifyCmd = Get-Command spicetify -ErrorAction SilentlyContinue
if ($spicetifyCmd) {
    $userData = (spicetify path userdata).Trim()
    $extDst = Join-Path (Join-Path $userData "Extensions") "spotcensor.js"
    if (Test-Path $extDst) { Remove-Item $extDst -Force }
    spicetify config extensions spotcensor.js-
    spicetify apply
    Write-Host "[OK] Removed SpotCensor from Spicetify." -ForegroundColor Green
} else {
    Write-Host "[!] Spicetify not found." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Done! SpotCensor has been uninstalled." -ForegroundColor Green
