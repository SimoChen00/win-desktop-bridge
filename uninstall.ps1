[CmdletBinding()]
param(
    [string]$TargetDir = (Join-Path $HOME '.gemini\config\plugins\win-desktop-bridge')
)

$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $TargetDir) {
    Remove-Item -LiteralPath $TargetDir -Recurse -Force
    Write-Host "Removed Windows Desktop Bridge from: $TargetDir" -ForegroundColor Yellow
} else {
    Write-Host "Not installed at: $TargetDir"
}
