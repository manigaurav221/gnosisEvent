param(
    [switch]$SkipSeed
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host '=== Project R.A.V.E.N — Local Startup ===' -ForegroundColor Cyan

# 1. Ensure .env exists
if (-not (Test-Path '.env')) {
    Write-Host 'Creating .env from .env.example...' -ForegroundColor Yellow
    Copy-Item '.env.example' '.env'
}

# 2. Install dependencies if missing
if (-not (Test-Path 'node_modules')) {
    Write-Host 'Installing npm dependencies...' -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# 3. Verify Docker daemon is running & start PostgreSQL
Write-Host 'Checking Docker...' -ForegroundColor Cyan
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host 'Docker daemon is not running. Please start Docker Desktop and re-run .\run-local.ps1.' -ForegroundColor Red
    exit 1
}

Write-Host 'Starting PostgreSQL container...' -ForegroundColor Cyan
docker compose up -d
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host 'Waiting for PostgreSQL to become ready...' -ForegroundColor Cyan
$maxAttempts = 20
$ready = $false
for ($i = 1; $i -le $maxAttempts; $i++) {
    docker exec raven_postgres pg_isready -U raven -d raven_db *> $null
    if ($LASTEXITCODE -eq 0) {
        $ready = $true
        break
    }
    Start-Sleep -Seconds 1
}

if (-not $ready) {
    Write-Host 'PostgreSQL did not become ready in time.' -ForegroundColor Red
    exit 1
}

# 4. Push Drizzle schema & seed database
Write-Host 'Pushing database schema...' -ForegroundColor Cyan
npm run db:push
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not $SkipSeed) {
    Write-Host 'Seeding database (idempotent)...' -ForegroundColor Cyan
    npm run db:seed
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# 5. Start backend & frontend dev servers
Write-Host ''
Write-Host 'Starting dev servers:' -ForegroundColor Green
Write-Host '  Frontend: http://localhost:5173' -ForegroundColor Green
Write-Host '  Backend:  http://localhost:4000' -ForegroundColor Green
Write-Host '  Admin:    admin@college.edu (OTP prints in this terminal)' -ForegroundColor DarkGray
Write-Host ''

npm run dev
