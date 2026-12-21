# Lokale Wegwerf-MySQL fuer Pruefskripte, getrennt von backend/.env (die zeigt auf die Produktivdatenbank).
#   start  legt das Datenverzeichnis bei Bedarf an, startet den Server und spielt alle Migrationen ein
#   reset  verwirft die Datenbank und spielt alle Migrationen neu ein
#   stop   faehrt den Server herunter und loescht das Datenverzeichnis
# Aufruf: powershell -NoProfile -ExecutionPolicy Bypass -File tools/testdb/testdb.ps1 start
# Pruefskripte binden tools/testdb/bootstrap.php ein statt backend/.env zu laden.
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [ValidateSet('start', 'reset', 'stop')]
    [string]$Action,
    [string]$MysqlBin = 'C:\Program Files\MySQL\MySQL Server 8.4\bin'
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# Port wie in bootstrap.php; der Ordner gehoert nur diesem Skript, deshalb darf stop ihn loeschen.
$port = 3399
$root = Join-Path $env:LOCALAPPDATA 'questoria-testdb'
$dataDir = Join-Path $root 'data'
$mysqld = Join-Path $MysqlBin 'mysqld.exe'
$mysqladmin = Join-Path $MysqlBin 'mysqladmin.exe'
$php = Join-Path (Split-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) -Parent) '.tools\php\php.exe'

foreach ($tool in $mysqld, $mysqladmin, $php) {
    if (-not (Test-Path -LiteralPath $tool)) {
        Write-Output "Abbruch: $tool nicht gefunden."
        exit 2
    }
}

function Get-TestServer {
    Get-CimInstance Win32_Process -Filter "Name='mysqld.exe'" |
        Where-Object { $_.CommandLine -like "*$dataDir*" }
}

function Test-Port {
    [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Start-TestServer {
    if (Get-TestServer) { return }
    if (Test-Port) {
        Write-Output "Abbruch: Port $port ist von einem anderen Programm belegt."
        exit 1
    }
    if (-not (Test-Path -LiteralPath $dataDir)) {
        New-Item -ItemType Directory -Force $root | Out-Null
        $output = & $mysqld --no-defaults --initialize-insecure "--datadir=$dataDir" --console 2>&1
        if ($LASTEXITCODE -ne 0) {
            $output | Select-Object -Last 20 | ForEach-Object { "$_" }
            exit 1
        }
    }
    Start-Process -FilePath $mysqld -WindowStyle Hidden -ArgumentList @(
        '--no-defaults', "`"--datadir=$dataDir`"", "--port=$port", '--bind-address=127.0.0.1', '--mysqlx=OFF',
        "`"--log-error=$root\server.log`""
    )
    foreach ($attempt in 1..30) {
        if (Test-Port) { return }
        Start-Sleep -Seconds 1
    }
    Write-Output "Abbruch: Server startet nicht, siehe $root\server.log"
    exit 1
}

if ($Action -eq 'stop') {
    if (Get-TestServer) {
        Write-Output '[1/2] Server herunterfahren'
        & $mysqladmin --no-defaults --protocol=TCP --host=127.0.0.1 "--port=$port" --user=root shutdown
        foreach ($attempt in 1..30) {
            if (-not (Get-TestServer)) { break }
            Start-Sleep -Seconds 1
        }
        if (Get-TestServer) {
            Write-Output 'Abbruch: Server laeuft noch, Datenverzeichnis bleibt stehen.'
            exit 1
        }
    }
    if (Test-Path -LiteralPath $root) {
        Write-Output '[2/2] Datenverzeichnis loeschen'
        Remove-Item -LiteralPath $root -Recurse -Force -Confirm:$false
    }
    Write-Output 'Testdatenbank gestoppt.'
    exit 0
}

Write-Output "[1/2] Server auf 127.0.0.1:$port"
Start-TestServer
Write-Output '[2/2] Migrationen'
$bootstrapArgs = @((Join-Path $PSScriptRoot 'bootstrap.php'))
if ($Action -eq 'reset') { $bootstrapArgs += '--fresh' }
& $php $bootstrapArgs
exit $LASTEXITCODE
