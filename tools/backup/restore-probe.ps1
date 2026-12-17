# Spielt eine Sicherung aus deploy.cmd backup in eine frische, lokale Datenbank
# questoria_restore_probe ein und prueft sie mit check-restore.php.
#   -BackupDir  Ordner der Sicherung (enthaelt db.sql.gz und storage/)
#   -DbPassword Passwort des lokalen MySQL-Nutzers (oder Umgebung RESTORE_DB_PASS)
# Die Probe laeuft nur gegen Loopback: ein Versehen kann nie die Produktivdatenbank treffen.
param(
    [Parameter(Mandatory = $true)][string]$BackupDir,
    [string]$MysqlBin = 'C:\Program Files\MySQL\MySQL Server 8.4\bin',
    [string]$PhpCmd = 'C:\Users\sasch\develop\.tools\php.cmd',
    [string]$DbHost = '127.0.0.1',
    [int]$Port = 3306,
    [string]$DbUser = 'root',
    [string]$DbPassword = $env:RESTORE_DB_PASS
)

$ErrorActionPreference = 'Stop'

if ($DbHost -notin @('127.0.0.1', 'localhost', '::1')) {
    Write-Host "[FEHLER] Die Probe laeuft nur gegen eine lokale Datenbank, nicht gegen $DbHost."
    exit 1
}

$dump = Join-Path $BackupDir 'db.sql.gz'
$storage = Join-Path $BackupDir 'storage'
if (-not (Test-Path -LiteralPath $dump) -or -not (Test-Path -LiteralPath $storage)) {
    Write-Host "[FEHLER] In $BackupDir fehlen db.sql.gz oder storage/."
    exit 1
}

$mysql = Join-Path $MysqlBin 'mysql.exe'
$env:MYSQL_PWD = $DbPassword
$connection = @('--no-defaults', '--default-character-set=utf8mb4', '-h', $DbHost, '-P', "$Port", '-u', $DbUser)

$sqlFile = Join-Path $env:TEMP ('questoria-restore-' + [guid]::NewGuid().ToString('N') + '.sql')
try {
    $in = [IO.File]::OpenRead($dump)
    $gzip = New-Object IO.Compression.GZipStream($in, [IO.Compression.CompressionMode]::Decompress)
    $out = [IO.File]::Create($sqlFile)
    $gzip.CopyTo($out)
    $out.Close()
    $in.Close()

    Write-Host '[1/3] Frische Datenbank questoria_restore_probe anlegen ...'
    & $mysql @connection -e 'DROP DATABASE IF EXISTS questoria_restore_probe; CREATE DATABASE questoria_restore_probe CHARACTER SET utf8mb4'
    if ($LASTEXITCODE -ne 0) { throw 'Datenbank liess sich nicht anlegen.' }

    Write-Host '[2/3] Abzug einspielen ...'
    $source = 'source ' + ($sqlFile -replace '\\', '/')
    & $mysql @connection questoria_restore_probe -e $source
    if ($LASTEXITCODE -ne 0) { throw 'Der Abzug liess sich nicht einspielen.' }
} finally {
    Remove-Item -LiteralPath $sqlFile -ErrorAction SilentlyContinue
}

Write-Host '[3/3] Wiederhergestellten Stand pruefen ...'
$env:DB_HOST = $DbHost
$env:DB_PORT = "$Port"
$env:DB_NAME = 'questoria_restore_probe'
$env:DB_USER = $DbUser
$env:DB_PASS = $DbPassword
$check = Join-Path $PSScriptRoot 'check-restore.php'
& $PhpCmd $check "--storage=$storage"
exit $LASTEXITCODE
