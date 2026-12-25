# THE DIVINE LEGACY — One-Click Windows Play Script
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$env:NODE_ENV = "production"
$env:SERVER_PORT = "4000"

# Automatically stop any previous server using port 4000
$existing = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
    $existing | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object {
        Write-Host "Stopping previous server on port 4000 (PID $_)..."
        Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Milliseconds 600
}

if (-not (Test-Path "Generated\BackendBuild\Backend\index.js") -or -not (Test-Path "Generated\FrontendBuild\index.html")) {
    Write-Host "Building THE DIVINE LEGACY..."
    npm run build
}

Write-Host "Launching THE DIVINE LEGACY at http://localhost:4000 ..."
Start-Job -ScriptBlock { Start-Sleep -Seconds 2; Start-Process "http://localhost:4000" } | Out-Null
node Generated/BackendBuild/Backend/index.js
