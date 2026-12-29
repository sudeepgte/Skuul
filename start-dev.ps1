# Unified development startup script for SkillSkuul (Backend + Frontend)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting SkillSkuul Backend (port 4001)..." -ForegroundColor Cyan
$backend = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "start:dev" -WorkingDirectory (Join-Path $root "backend") -PassThru

Write-Host "Waiting for backend at http://127.0.0.1:4001/api/docs ..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  try {
    $res = Invoke-WebRequest -Uri "http://127.0.0.1:4001/api/docs" -UseBasicParsing -TimeoutSec 2
    if ($res.StatusCode -eq 200) {
      $ready = $true
      break
    }
  } catch {
    Start-Sleep -Seconds 1
  }
}

if (-not $ready) {
  Write-Host "Backend failed to start on port 4001." -ForegroundColor Red
  if (-not $backend.HasExited) { Stop-Process -Id $backend.Id -Force }
  exit 1
}

Write-Host "Backend is up! Starting Frontend (port 5173)..." -ForegroundColor Green
try {
  Push-Location (Join-Path $root "frontend")
  npm.cmd run dev
} finally {
  Pop-Location
  if (-not $backend.HasExited) {
    Stop-Process -Id $backend.Id -Force
  }
}
