[CmdletBinding()]
param(
    [string]$TargetDir = (Join-Path $HOME '.gemini\config\plugins\win-desktop-bridge')
)

$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    throw 'Node.js (>= 18.17) is required on PATH. Install Node.js first and re-run install.ps1.'
}

New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null

$copyPaths = @(
    'plugin.json',
    'mcp_config.json',
    'README.md',
    'README.zh-CN.md',
    'LICENSE',
    'assets',
    'bin',
    'ui',
    'rules',
    'skills',
    'config\custom-apps.example.json'
)

foreach ($rel in $copyPaths) {
    $src = Join-Path $repoRoot $rel
    if (-not (Test-Path -LiteralPath $src)) {
        throw "Missing required plugin asset: $src"
    }
    $dst = Join-Path $TargetDir $rel
    if (Test-Path -LiteralPath $src -PathType Container) {
        if (Test-Path -LiteralPath $dst) {
            Remove-Item -LiteralPath $dst -Recurse -Force
        }
        Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force
    } else {
        New-Item -ItemType Directory -Path (Split-Path -Parent $dst) -Force | Out-Null
        Copy-Item -LiteralPath $src -Destination $dst -Force
    }
}

Write-Host "Installed Windows Desktop Bridge to: $TargetDir" -ForegroundColor Green
Write-Host "Antigravity discovers plugins automatically. If updating an existing install, refresh MCP Servers in Antigravity."
