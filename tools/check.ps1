# Prueft den Arbeitsstand vor der Fertigmeldung einer Station (.verwalter/stationen.json):
# PHP-Syntax, PHP-Stil, Angular-Lint und Produktionsbuild. Exit 1, sobald ein Schritt scheitert.
# Aufruf: powershell -NoProfile -ExecutionPolicy Bypass -File tools/check.ps1
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$repo = Split-Path $PSScriptRoot -Parent
$toolsDir = Join-Path (Split-Path $repo -Parent) '.tools'
$php = Join-Path $toolsDir 'php\php.exe'
$composer = Join-Path $toolsDir 'composer.cmd'
$fixer = Join-Path $repo 'backend\vendor\bin\php-cs-fixer'

foreach ($tool in $php, $composer) {
    if (-not (Test-Path -LiteralPath $tool)) {
        Write-Output "Abbruch: $tool nicht gefunden."
        exit 2
    }
}

function Test-PhpSyntax {
    $files = @(git -C $repo ls-files --cached --others --exclude-standard -- '*.php' |
        ForEach-Object { Join-Path $repo $_ } |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
    if ($files.Count -eq 0) {
        Write-Output 'Keine PHP-Dateien gefunden.'
        $global:LASTEXITCODE = 1
        return
    }
    # PHP ab 8.3 prueft mehrere Dateien in einem Aufruf.
    & $php -l $files 2>&1 | Where-Object { "$_" -and "$_" -notlike 'No syntax errors*' }
}

function Test-PhpStyle {
    # deploy.cmd installiert mit --no-dev und entfernt den Fixer dabei jedes Mal.
    if (-not (Test-Path -LiteralPath $fixer)) {
        & $composer install --no-interaction --quiet --working-dir="$repo\backend" 2>&1
        if ($LASTEXITCODE -ne 0) { return }
    }
    & $composer lint --working-dir="$repo\backend" 2>&1
}

function Test-MobileLayoutAndLearning {
    foreach ($probe in 'tools/ui/galaxy-layout-probe.cjs', 'tools/ui/galaxy-real-layout-probe.cjs', 'tools/ui/story-caption-layout-probe.cjs', 'tools/ui/number-line-layout-probe.cjs', 'tools/ui/game-chrome-probe.cjs', 'tools/ui/direct-game-menu-probe.cjs', 'tools/m3/robot-blocks-probe.cjs', 'tools/adventure/dress-up-atelier.cjs', 'tools/m3/learning-layout-probe.cjs', 'tools/m3/learning-touch-probe.mjs', 'tools/m3/semantic-save-probe.cjs', 'tools/m3/phoneme-runtime-probe.cjs') {
        & node.exe (Join-Path $repo $probe) 2>&1
        if ($LASTEXITCODE -ne 0) { return }
    }
}

$steps = @(
    @{ Name = 'PHP-Syntax'; Run = { Test-PhpSyntax } }
    @{ Name = 'PHP-Stil'; Run = { Test-PhpStyle } }
    @{ Name = 'Robot-Block-Vertrag'; Run = { & $php (Join-Path $repo 'tools/m3/robot-blocks-probe.php') 2>&1 } },
    @{ Name = 'Semantic-Speicher-Vertrag'; Run = { & $php (Join-Path $repo 'tools/m3/semantic-save-probe.php') 2>&1 } },
    @{ Name = 'Szenen-Medien-Vertrag'; Run = { & $php (Join-Path $repo 'tools/scene-media/probe.php') 2>&1; if ($LASTEXITCODE -eq 0) { & node.exe (Join-Path $repo 'tools/scene-media/run.cjs') 2>&1 } } },
    @{ Name = 'Kampf-und-Kampagnen-Vertrag'; Run = { & $php (Join-Path $repo 'tools/squad/probe.php') 2>&1; if ($LASTEXITCODE -eq 0) { & node.exe (Join-Path $repo 'tools/squad/run.cjs') 2>&1 } } },
    @{ Name = 'Bewegungsprofil-Vertrag'; Run = { & $php (Join-Path $repo 'tools/platformer/physics-v2-probe.php') 2>&1; if ($LASTEXITCODE -eq 0) { & node.exe (Join-Path $repo 'tools/platformer/physics-v2-probe.mjs') 2>&1 } } },
    @{ Name = 'Flut-und-Verfolgungs-Vertrag'; Run = { & $php (Join-Path $repo 'tools/platformer/flood-probe.php') 2>&1; if ($LASTEXITCODE -eq 0) { & node.exe (Join-Path $repo 'tools/platformer/flood-probe.mjs') 2>&1 } } },
    @{ Name = 'Segelprofil-Vertrag'; Run = { & $php (Join-Path $repo 'tools/physics-hill/sailing-probe.php') 2>&1; if ($LASTEXITCODE -eq 0) { & node.exe (Join-Path $repo 'tools/physics-hill/sailing-probe.mjs') 2>&1 } } },
    @{ Name = 'Mobile-Layout-und-Lernvertrag'; Run = { Test-MobileLayoutAndLearning } },
    @{ Name = 'Angular-Lint'; Run = { npm.cmd --prefix "$repo\frontend" run lint 2>&1 } }
    @{ Name = 'Angular-Build'; Run = { npm.cmd --prefix "$repo\frontend" run build -- --progress=false 2>&1 } }
)

$failed = 0
$index = 0
foreach ($step in $steps) {
    $index++
    Write-Output "[$index/$($steps.Count)] $($step.Name)"
    $global:LASTEXITCODE = 0
    $output = @(& $step.Run)
    if ($LASTEXITCODE -ne 0) {
        $failed++
        Write-Output "FEHLER in $($step.Name) (Exit $LASTEXITCODE):"
        # Leere stderr-Zeilen macht PowerShell 5.1 zum Text "System.Management...RemoteException".
        $output | ForEach-Object { "$_" } |
            Where-Object { $_ -ne 'System.Management.Automation.RemoteException' } |
            Select-Object -Last 60
    }
}

if ($failed -gt 0) {
    Write-Output "$failed von $($steps.Count) Pruefungen gescheitert."
    exit 1
}
Write-Output 'Alle Pruefungen bestanden.'
exit 0
