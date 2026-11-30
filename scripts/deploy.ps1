$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path (Join-Path $PSScriptRoot ".."))

$sha = "unknown"
try {
  $resolved = git rev-parse HEAD 2>$null
  if ($LASTEXITCODE -eq 0 -and $resolved) { $sha = $resolved.Trim() }
} catch {}
$version = "0.1.0"
try { $version = (Get-Content -Raw package.json | ConvertFrom-Json).version } catch {}
$env:GIT_SHA = $sha
$env:APP_VERSION = "$version"

function Set-EnvValue([string]$Key, [string]$Value) {
  $path = Join-Path (Get-Location) ".env"
  $lines = @([System.IO.File]::ReadAllLines($path))
  $found = $false
  $next = foreach ($line in $lines) {
    if ($line -match ("^" + [regex]::Escape($Key) + "=")) { $found = $true; "$Key=$Value" } else { $line }
  }
  if (-not $found) { $next = @($next) + "$Key=$Value" }
  $utf8 = New-Object System.Text.UTF8Encoding $false
  [System.IO.File]::WriteAllLines($path, $next, $utf8)
}

if (-not (Test-Path .env)) {
  $secret = -join ((1..48) | ForEach-Object { "{0:x}" -f (Get-Random -Max 16) })
  $db = -join ((1..32) | ForEach-Object { "{0:x}" -f (Get-Random -Max 16) })
  @"
APP_SECRET=$secret
POSTGRES_PASSWORD=$db
APP_PORT=
GIT_SHA=$sha
APP_VERSION=$version
"@ | Set-Content -Encoding ascii .env
} else {
  Set-EnvValue "GIT_SHA" $sha
  Set-EnvValue "APP_VERSION" "$version"
}

docker compose up -d --build
$mapped = docker compose port app 3000
if ($mapped -notmatch ":(\d+)$") { throw "没有拿到应用端口。" }
$port = $Matches[1]
$url = "http://127.0.0.1:$port"
Set-Content -Encoding ascii runtime-endpoint.txt $url

$addresses = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -ExpandProperty IPAddress)
Write-Output "访问地址"
Write-Output $url
foreach ($address in $addresses) { Write-Output "http://${address}:$port" }
Write-Output "初始账号 admin / admin"
