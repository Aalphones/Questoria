# Prueft eine Sicherung und nennt Groessen und Pruefsumme.
#   -Dump     gzip-SQL-Abzug: muss vollstaendig lesbar sein und mit dem Ende-Zeichen schliessen
#   -Storage  Ordner mit der Kopie von backend/storage: zaehlt Dateien und Bytes
# Beendet mit Code 1, wenn der Abzug unvollstaendig ist.
param(
    [string]$Dump,
    [string]$Storage
)

$ErrorActionPreference = 'Stop'

if ($Dump) {
    $endMarker = '-- questoria-backup-ende'
    $compressedBytes = (Get-Item -LiteralPath $Dump).Length
    $tables = 0
    $lastLine = ''

    $file = [System.IO.File]::OpenRead($Dump)
    try {
        $gzip = New-Object System.IO.Compression.GZipStream($file, [System.IO.Compression.CompressionMode]::Decompress)
        $reader = New-Object System.IO.StreamReader($gzip, [System.Text.Encoding]::UTF8)
        while ($null -ne ($line = $reader.ReadLine())) {
            if ($line.StartsWith('DROP TABLE IF EXISTS')) { $tables++ }
            if ($line.Length -gt 0) { $lastLine = $line }
        }
    } catch {
        Write-Host "[FEHLER] Der Abzug ist kein vollstaendiges gzip: $($_.Exception.Message)"
        exit 1
    } finally {
        $file.Dispose()
    }

    if ($lastLine -ne $endMarker) {
        Write-Host '[FEHLER] Dem Abzug fehlt das Ende-Zeichen - der Server hat den Abzug abgebrochen.'
        exit 1
    }

    $hash = (Get-FileHash -LiteralPath $Dump -Algorithm SHA256).Hash.ToLower()
    Write-Host ("         Datenbank: {0} Tabellen, {1:N0} Bytes gzip, SHA256 {2}" -f $tables, $compressedBytes, $hash)
}

if ($Storage) {
    $files = @(Get-ChildItem -LiteralPath $Storage -Recurse -File)
    $bytes = ($files | Measure-Object -Property Length -Sum).Sum
    if ($null -eq $bytes) { $bytes = 0 }
    Write-Host ("         storage:   {0} Dateien, {1:N0} Bytes" -f $files.Count, $bytes)
}

exit 0
