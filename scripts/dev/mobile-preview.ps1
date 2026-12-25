# Disposable LAN preview. Never load personal data, site credentials or uploads.
param([Parameter(Mandatory)][ipaddress]$Address, [int]$Port = 5180, [int]$ApiPort = 8018)
$ErrorActionPreference = 'Stop'
$ip = $Address.IPAddressToString
if ($ip -notmatch '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)') { throw 'Use a private IPv4 address.' }
Get-NetIPAddress -IPAddress $ip -ErrorAction Stop | Out-Null
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$web = Join-Path $root 'apps/web'
$log = New-Item -ItemType Directory -Path "$root/logs/mobile-$(Get-Date -Format yyyyMMdd-HHmmss)"
$db = Join-Path $log.FullName 'preview.db'
if (Get-NetTCPConnection -State Listen | Where-Object LocalPort -in $Port,$ApiPort) { throw 'A preview port is already in use.' }
$env:ZHITU_API_ORIGIN = "http://127.0.0.1:$ApiPort"
$env:NEXT_PUBLIC_API_BASE_URL = '/'
$env:V1_WEB_ORIGINS = "http://${ip}:$Port"
$env:APP_ENV = 'development'
$env:DATABASE_URL = 'sqlite+aiosqlite:///' + $db.Replace('\','/')
$env:AGENT_REASONER = 'rule'
$env:LLM_API_KEY = ''
$env:TAVILY_API_KEY = ''
$env:ASSET_STORAGE_DIR = Join-Path $log.FullName 'uploads'
$env:APP_SECRET_KEY = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:PYTHONPATH = $root
$python = "$root/.venv/Scripts/python.exe"
$preview = New-Item -ItemType Directory -Path "$web/artifacts/phone-$(Get-Date -Format yyyyMMdd-HHmmss)"
foreach ($item in 'src','public','package.json','tsconfig.json','next.config.mjs','next-env.d.ts') {
  Copy-Item -LiteralPath "$web/$item" -Destination $preview.FullName -Recurse
}
Push-Location $preview.FullName
try {
  node "$web/node_modules/next/dist/bin/next" build
  if ($LASTEXITCODE) { throw 'Mobile build failed' }
} finally { Pop-Location }
Push-Location $root
try {
  & $python -m alembic -c backend/alembic.ini upgrade head
  if ($LASTEXITCODE) { throw 'Preview database migration failed' }
} finally { Pop-Location }
$api = Start-Process -FilePath $python -ArgumentList @('-m','uvicorn','backend.api.main:app','--host','127.0.0.1','--port',"$ApiPort") -WorkingDirectory $log.FullName -WindowStyle Hidden -PassThru -RedirectStandardOutput "$log/api.out" -RedirectStandardError "$log/api.err"
try {
  $ui = Start-Process -FilePath (Get-Command node).Source -ArgumentList @('../../node_modules/next/dist/bin/next','start','--hostname',$ip,'--port',"$Port") -WorkingDirectory $preview.FullName -WindowStyle Hidden -PassThru -RedirectStandardOutput "$log/web.out" -RedirectStandardError "$log/web.err"
  for ($i=0; $i -lt 60; $i++) {
    if ($ui.HasExited -or $api.HasExited) { throw "Startup failed. Check $log" }
    try {
      Invoke-WebRequest "$env:ZHITU_API_ORIGIN/ready" -TimeoutSec 3 -NoProxy | Out-Null
      Invoke-WebRequest "$env:V1_WEB_ORIGINS/workspace/home" -TimeoutSec 5 -NoProxy | Out-Null
      Write-Output "Ready $env:V1_WEB_ORIGINS/workspace/home web=$($ui.Id) api=$($api.Id)"
      return
    } catch { Start-Sleep -Seconds 1 }
  }
  throw 'Preview did not become ready.'
} catch {
  if ($ui -and !$ui.HasExited) { $ui.Kill() }
  if (!$api.HasExited) { $api.Kill() }
  throw
}
