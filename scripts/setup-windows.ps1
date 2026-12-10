# Preparacion del entorno LOCAL en Windows (PowerShell). Idempotente.
# No instala PostgreSQL: requiere un PostgreSQL 16+ ya instalado en ESTE equipo y un usuario administrador local.
# Solo se conecta a 127.0.0.1/localhost. No imprime contrasenas.
#   Uso:  powershell -ExecutionPolicy Bypass -File scripts\setup-windows.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

function Test-Step { if ($LASTEXITCODE -ne 0) { throw "Fallo el paso anterior (codigo $LASTEXITCODE)." } }
function New-Secret {
  $b = New-Object byte[] 24
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  [Convert]::ToBase64String($b).Replace('+', 'A').Replace('/', 'B').Replace('=', 'C')
}

$major = [int](node -p "process.versions.node.split('.')[0]")
if ($major -lt 22) { throw "Se requiere Node.js 22 o superior (instalado: $major)." }

if (-not (Test-Path .env.local)) {
  Write-Host 'Creando .env.local (ignorado por Git) con contrasenas aleatorias para los cuatro roles de MAREVIX.'
  $port = Read-Host 'Puerto de su PostgreSQL local [5432]'; if (-not $port) { $port = '5432' }
  $admin = Read-Host 'Usuario administrador (superusuario) local de PostgreSQL [postgres]'; if (-not $admin) { $admin = 'postgres' }
  $sec = Read-Host 'Contrasena de ese usuario administrador' -AsSecureString
  $adminPw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  $lines = @(
    'PGHOST=127.0.0.1', "PGPORT=$port", "PG_ADMIN_USER=$admin", "PG_ADMIN_PASSWORD=$adminPw", 'MAREVIX_DB_NAME=marevix_dev',
    "MAREVIX_OWNER_PASSWORD=$(New-Secret)", "MAREVIX_APP_PASSWORD=$(New-Secret)", "MAREVIX_PLATFORM_PASSWORD=$(New-Secret)", "MAREVIX_AUTH_PASSWORD=$(New-Secret)"
  )
  [IO.File]::WriteAllLines((Join-Path (Get-Location) '.env.local'), $lines, (New-Object Text.UTF8Encoding $false))
} else { Write-Host '.env.local ya existe: no se modifica.' }

npm install;               Test-Step
npm run db:generate;       Test-Step
npm run db:bootstrap;      Test-Step
npm run db:migrate;        Test-Step
npm run setup:web-env;     Test-Step
npm run typecheck;         Test-Step
Write-Host ''
Write-Host 'Listo. Siguiente paso: crear su acceso de desarrollo y levantar la web (ver docs\SETUP_WINDOWS.md):'
Write-Host '  npm run dev:access -- --email SU_CORREO --name "Su Nombre" --company-slug ecolia --company-name ECOLIA'
Write-Host '  npm run dev      ->  http://localhost:3000'
