@echo off
rem ==========================================================================
rem  Questoria - hochladen per Doppelklick.
rem    deploy.cmd            Backend und Frontend
rem    deploy.cmd backend    nur das Backend (samt Bruecke im Webbereich)
rem    deploy.cmd frontend   nur das Frontend
rem    deploy.cmd avatars    nur Profilbilder
rem    deploy.cmd backup     Datenbank und storage/ vom Server nach BACKUP_DIR holen
rem ==========================================================================
setlocal
chcp 65001 >nul
title Questoria Deploy
cd /d "%~dp0"

set "TARGET=%~1"
if not defined TARGET set "TARGET=all"

if /i "%TARGET%"=="all" goto :targetOk
if /i "%TARGET%"=="backend" goto :targetOk
if /i "%TARGET%"=="frontend" goto :targetOk
if /i "%TARGET%"=="avatars" goto :targetOk
if /i "%TARGET%"=="backup" goto :targetOk
echo [FEHLER] Unbekanntes Ziel "%TARGET%".
echo          Erlaubt sind: backend, frontend, avatars, backup, oder gar keine Angabe.
goto :fail

:targetOk
rem Der Tag-Workflow liefert nur SFTP/Migrationsdaten aus der geschuetzten Umgebung.
rem Er nutzt nie eine lokale deploy.env und fasst die Server-.env nicht an.
if /i "%QUESTORIA_CI_DEPLOY%"=="1" goto :ciConfig
set "QUESTORIA_CI_DEPLOY="
if exist "deploy.env" goto :configFound
echo [FEHLER] Die Datei deploy.env fehlt.
echo          Kopiere deploy.env.example nach deploy.env und trage deine
echo          Zugangsdaten ein.
goto :fail

:configFound
rem Einlesen bewusst ohne "delayed expansion": die wuerde ein Ausrufezeichen
rem im Passwort verschlucken. Ab dem setlocal darunter ist sie an, damit
rem Werte mit & ^| < > beim Schreiben nicht als Befehle gelesen werden.
for /f "usebackq eol=# tokens=1,* delims==" %%A in ("deploy.env") do set "%%A=%%B"
set "QUESTORIA_CI_DEPLOY="
goto :configReady

:ciConfig
if /i "%TARGET%"=="all" goto :configReady
echo [FEHLER] CI-Deploy erlaubt nur den Gesamtdeploy.
goto :fail

:configReady
setlocal enabledelayedexpansion

if not defined FRONTEND_DIST set "FRONTEND_DIST=frontend\dist\frontend\browser"
if not defined API_URL_SEGMENT set "API_URL_SEGMENT=api"
if not defined APP_ENV set "APP_ENV=production"
if not defined DB_PORT set "DB_PORT=3306"
if not defined AUTO_MIGRATE set "AUTO_MIGRATE=true"

if /i "!TARGET!"=="backup" goto :backup

set "MISSING="
call :needValue WINSCP_PATH
call :needValue SFTP_PROTOCOL
call :needValue SFTP_HOST
call :needValue SFTP_USER
call :needValue SFTP_PASSWORD
call :needValue REMOTE_BACKEND_PATH
call :needValue REMOTE_WEB_PATH
call :needValue PUBLIC_BASE_URL
if defined QUESTORIA_CI_DEPLOY goto :ciRequired
call :needValue DB_HOST
call :needValue DB_NAME
call :needValue DB_USER
call :needValue JWT_SECRET
call :needValue DIAG_TOKEN
call :needValue MIGRATE_TOKEN
call :needValue SETUP_TOKEN
call :needValue CORS_ORIGINS
goto :requiredDone
:ciRequired
call :needValue MIGRATE_TOKEN
:requiredDone
if defined MISSING goto :fail
if not defined QUESTORIA_CI_DEPLOY goto :pathsReady
rem Keine beliebigen Zielordner, kein unverschluesseltes FTP bei Automatik.
if /i not "!SFTP_PROTOCOL!"=="sftp" goto :ciConfigError
if not "!REMOTE_BACKEND_PATH!"=="/backend/" goto :ciConfigError
if not "!REMOTE_WEB_PATH!"=="/public/" goto :ciConfigError
if not "!API_URL_SEGMENT!"=="api" goto :ciConfigError
if not "!PUBLIC_BASE_URL!"=="https://questoria.info" goto :ciConfigError
goto :pathsReady
:ciConfigError
echo [FEHLER] CI-Ziel oder Protokoll entspricht nicht Questoria-Produktion.
goto :fail
:pathsReady

set "BRIDGE_PATH=!REMOTE_WEB_PATH!!API_URL_SEGMENT!/"

if exist "!WINSCP_PATH!" goto :winscpFound
echo [FEHLER] WinSCP wurde nicht gefunden:
echo          !WINSCP_PATH!
echo          Gebraucht wird WinSCP.com, nicht WinSCP.exe.
goto :fail

:winscpFound
if /i not "!SFTP_PROTOCOL!"=="sftp" goto :protocolOk
if defined SFTP_HOSTKEY goto :protocolOk
echo [FEHLER] SFTP_HOSTKEY fehlt in deploy.env.
echo          WinSCP einmal von Hand starten, verbinden, den angezeigten
echo          Fingerabdruck in deploy.env eintragen.
goto :fail

:protocolOk
set "DO_BACKEND="
set "DO_FRONTEND="
set "DO_AVATARS="
if /i "!TARGET!"=="all" set "DO_BACKEND=1"
if /i "!TARGET!"=="all" set "DO_FRONTEND=1"
if /i "!TARGET!"=="backend" set "DO_BACKEND=1"
if /i "!TARGET!"=="frontend" set "DO_FRONTEND=1"
if /i "!TARGET!"=="avatars" set "DO_AVATARS=1"

if defined DO_AVATARS (
    if not "!REMOTE_AVATAR_PATH!"=="/avatars/" goto :avatarError
    if not exist "data\avatars\*.png" goto :avatarError
)
goto :avatarReady
:avatarError
echo [FEHLER] REMOTE_AVATAR_PATH=/avatars/ und lokale PNG-Profilbilder erforderlich.
exit /b 1
:avatarReady

if defined QUESTORIA_CI_DEPLOY goto :prebuilt
if not defined DO_BACKEND goto :composerDone
if not defined COMPOSER_PATH goto :composerMissing
if not exist "!COMPOSER_PATH!" goto :composerMissing
echo [1/5] Abhaengigkeiten fuer den Server holen ...
call "!COMPOSER_PATH!" install --no-dev --optimize-autoloader --no-interaction --working-dir=backend
if errorlevel 1 (
    echo [FEHLER] composer install ist fehlgeschlagen. Es wird nichts hochgeladen.
    goto :fail
)
goto :composerDone

:composerMissing
if not exist "backend\vendor\autoload.php" (
    echo [FEHLER] Es gibt kein backend\vendor und keinen brauchbaren COMPOSER_PATH.
    echo          Ohne die Bibliotheken startet das Backend auf dem Server nicht.
    goto :fail
)
echo [1/5] COMPOSER_PATH nicht gesetzt - vorhandenes backend\vendor wird verwendet.

:composerDone
if not defined DO_FRONTEND goto :frontendReady
if exist "frontend\package.json" goto :buildFrontend
echo [2/5] Es gibt noch kein Frontend - dieser Teil wird ausgelassen.
set "DO_FRONTEND="
goto :frontendReady

:buildFrontend
echo [2/5] Frontend bauen ...
call npm --prefix frontend run build
if errorlevel 1 (
    echo [FEHLER] Der Frontend-Build ist fehlgeschlagen. Es wird nichts hochgeladen.
    goto :fail
)
if exist "!FRONTEND_DIST!" goto :frontendReady
echo [FEHLER] Der gebaute Ordner fehlt:
echo          !FRONTEND_DIST!
echo          Trage in deploy.env unter FRONTEND_DIST den echten Ausgabepfad ein.
goto :fail

:prebuilt
rem Im Workflow sind npm lint/build und Composer bereits ohne Secrets gelaufen.
if not exist "backend\vendor\autoload.php" goto :prebuiltError
if not exist "!FRONTEND_DIST!\ngsw.json" goto :prebuiltError
goto :frontendReady
:prebuiltError
echo [FEHLER] Vorbereiteter Gesamtbuild fehlt. Es wird nichts hochgeladen.
goto :fail

:frontendReady
if defined QUESTORIA_CI_DEPLOY goto :writeScript
if defined DO_BACKEND goto :writeEnv
if defined DO_FRONTEND goto :writeScript
if defined DO_AVATARS goto :writeScript
echo [FEHLER] Es bleibt nichts zu tun.
goto :fail

:writeEnv
rem Werte in einfache Anfuehrungszeichen: phpdotenv schneidet einen unquotierten
rem Wert am ersten Rautezeichen ab - ein Passwort mit # kaeme verstuemmelt an.
echo [3/5] backend\.env schreiben ...
> "backend\.env" echo APP_ENV='!APP_ENV!'
>>"backend\.env" echo DB_HOST='!DB_HOST!'
>>"backend\.env" echo DB_PORT='!DB_PORT!'
>>"backend\.env" echo DB_NAME='!DB_NAME!'
>>"backend\.env" echo DB_USER='!DB_USER!'
>>"backend\.env" echo DB_PASS='!DB_PASS!'
>>"backend\.env" echo JWT_SECRET='!JWT_SECRET!'
>>"backend\.env" echo DIAG_TOKEN='!DIAG_TOKEN!'
>>"backend\.env" echo MIGRATE_TOKEN='!MIGRATE_TOKEN!'
>>"backend\.env" echo SETUP_TOKEN='!SETUP_TOKEN!'
>>"backend\.env" echo BACKUP_TOKEN='!BACKUP_TOKEN!'
>>"backend\.env" echo AUTO_MIGRATE='!AUTO_MIGRATE!'
if defined MCP_ISSUER >>"backend\.env" echo MCP_ISSUER='!MCP_ISSUER!'
if not defined QUOTA_ASSET_BYTES set "QUOTA_ASSET_BYTES=524288000"
>>"backend\.env" echo QUOTA_ASSET_BYTES='!QUOTA_ASSET_BYTES!'
if defined ASSET_IMPORT_HOSTS >>"backend\.env" echo ASSET_IMPORT_HOSTS='!ASSET_IMPORT_HOSTS!'
if defined MCP_HTTPS_REDIRECTS >>"backend\.env" echo MCP_HTTPS_REDIRECTS='!MCP_HTTPS_REDIRECTS!'
if defined OPERATOR_USER_IDS >>"backend\.env" echo OPERATOR_USER_IDS='!OPERATOR_USER_IDS!'
>>"backend\.env" echo CORS_ORIGINS='!CORS_ORIGINS!'
>>"backend\.env" echo PUBLIC_BASE_URL='!PUBLIC_BASE_URL!'

:writeScript
if defined QUESTORIA_CI_DEPLOY goto :createUploadScript
rem Vorlauf: WinSCP legt Zielordner beim Abgleich nicht selbst an. Existieren sie
rem schon, meldet mkdir einen Fehler - deshalb laeuft das getrennt und ungeprueft.
set "PREP_SCRIPT=%TEMP%\questoria-prep-%RANDOM%%RANDOM%.txt"
call :writeSession "!PREP_SCRIPT!"
>>"!PREP_SCRIPT!" echo option batch continue
if defined DO_BACKEND >>"!PREP_SCRIPT!" echo mkdir !REMOTE_BACKEND_PATH!
if defined DO_BACKEND >>"!PREP_SCRIPT!" echo mkdir !BRIDGE_PATH!
if defined DO_FRONTEND >>"!PREP_SCRIPT!" echo mkdir !REMOTE_WEB_PATH!
if defined DO_AVATARS >>"!PREP_SCRIPT!" echo mkdir !REMOTE_AVATAR_PATH!
>>"!PREP_SCRIPT!" echo exit
"!WINSCP_PATH!" /ini=nul /script="!PREP_SCRIPT!" >nul 2>&1
del "!PREP_SCRIPT!" >nul 2>&1

:createUploadScript
set "WINSCP_SCRIPT=%TEMP%\questoria-deploy-%RANDOM%%RANDOM%.txt"
call :writeSession "!WINSCP_SCRIPT!"
rem CI muss die bestehende Produktionskonfiguration sehen, ohne sie zu lesen.
if defined QUESTORIA_CI_DEPLOY >>"!WINSCP_SCRIPT!" echo stat "!REMOTE_BACKEND_PATH!.env"
set "BACKEND_EXCLUDES=storage/;.env.example;logs/;.php-cs-fixer.php;.php-cs-fixer.cache;resources/v1/;resources/v2/"
if defined QUESTORIA_CI_DEPLOY set "BACKEND_EXCLUDES=.env;!BACKEND_EXCLUDES!"

rem logs/ bleibt ausgespart: dort schreibt der Server, ein -delete wuerde die
rem Protokolle bei jedem Lauf loeschen. .env.example gehoert nicht auf den Server.
if defined DO_BACKEND (
    >>"!WINSCP_SCRIPT!" echo synchronize remote -delete -filemask="|!BACKEND_EXCLUDES!" "backend" "!REMOTE_BACKEND_PATH!"
    >>"!WINSCP_SCRIPT!" echo put "data\_authoring\schemas\v1" "!REMOTE_BACKEND_PATH!resources/"
    >>"!WINSCP_SCRIPT!" echo put "data\_authoring\schemas\v2" "!REMOTE_BACKEND_PATH!resources/"
    >>"!WINSCP_SCRIPT!" echo synchronize remote -delete "api-bridge" "!BRIDGE_PATH!"
    >>"!WINSCP_SCRIPT!" echo put "frontend\public\.htaccess" "!REMOTE_WEB_PATH!"
)
rem Automatik: erst Backend und Bruecke abschliessen, dann serverseitig alle
rem Migrationen bestaetigen, bevor irgendeine neue Frontend-Datei hinaufgeht.
if not defined QUESTORIA_CI_DEPLOY goto :addFrontend
>>"!WINSCP_SCRIPT!" echo close
>>"!WINSCP_SCRIPT!" echo exit
echo [4/5] Backend, Schemas und Bruecke hochladen ...
call :transfer "!WINSCP_SCRIPT!"
if errorlevel 1 goto :fail
echo [4/5] Migrationen und Datenbankverbindung bestaetigen ...
node "tools\deploy\migrate-live.cjs"
if errorlevel 1 goto :fail
call :writeSession "!WINSCP_SCRIPT!"

:addFrontend
rem Der Frontend-Abgleich muss Bruecken- und Content-Ordner aussparen - sonst
rem raeumt -delete beim naechsten Lauf beide weg, weil sie im Build nicht
rem vorkommen.
if defined DO_FRONTEND (
    >>"!WINSCP_SCRIPT!" echo synchronize remote -delete -filemask="|!API_URL_SEGMENT!/;content/" "!FRONTEND_DIST!" "!REMOTE_WEB_PATH!"
)
if defined DO_AVATARS (
    >>"!WINSCP_SCRIPT!" echo synchronize remote -filemask="*.png|*/" "data\avatars" "!REMOTE_AVATAR_PATH!"
)
>>"!WINSCP_SCRIPT!" echo close
>>"!WINSCP_SCRIPT!" echo exit

echo [4/5] Verbinden und hochladen ...
call :transfer "!WINSCP_SCRIPT!"
if errorlevel 1 goto :fail

:done
if not defined DO_FRONTEND goto :report
echo.
echo [5/5] Oberflaeche auf dem Server mit dem Build vergleichen ...
node "tools\deploy\verify-live.cjs" "!FRONTEND_DIST!" "!PUBLIC_BASE_URL!"
if not errorlevel 1 goto :report
echo.
echo [FEHLER] Auf dem Server liegt nicht der gebaute Stand. Die oben genannten
echo          Dateien fehlen oder weichen ab - die App kann mittendrin abbrechen.
goto :fail

:report
echo.
echo [5/5] Fertig, alles ist oben.
if defined DO_BACKEND echo          Programmcode nach !REMOTE_BACKEND_PATH!
if defined DO_BACKEND echo          Bruecke      nach !BRIDGE_PATH!
if defined DO_FRONTEND echo          Oberflaeche  nach !REMOTE_WEB_PATH!
if defined DO_AVATARS echo          Profilbilder nach !REMOTE_AVATAR_PATH!
echo.
echo          Probe: !PUBLIC_BASE_URL!/!API_URL_SEGMENT!/health aufrufen.
echo          db_connected muss true sein - steht dort false, stimmen die
echo          Datenbankwerte in deploy.env nicht.
echo.
if not defined QUESTORIA_CI_DEPLOY pause
exit /b 0

:fail
echo.
if not defined QUESTORIA_CI_DEPLOY pause
exit /b 1

rem Gemeinsamer Transfer: Das CI-Protokoll darf keine WinSCP-Sitzungsdaten
rem enthalten. Bei lokalem Deploy bleibt die normale Konsolenausgabe.
:transfer
if defined QUESTORIA_CI_DEPLOY (
    "!WINSCP_PATH!" /ini=nul /script="%~1" >nul 2>&1
) else (
    "!WINSCP_PATH!" /ini=nul /script="%~1"
)
set "WINSCP_EXIT=!ERRORLEVEL!"
del "%~1" >nul 2>&1
if "!WINSCP_EXIT!"=="0" exit /b 0
echo.
echo [FEHLER] WinSCP hat abgebrochen, Code !WINSCP_EXIT!.
echo          Der Server ist eventuell nur halb aktualisiert.
echo          Zugangsdaten, Fingerabdruck und Zielpfade pruefen.
exit /b 1

rem Sicherung: Datenbank ueber den tokengeschuetzten Endpunkt, storage/ per WinSCP.
rem Beides landet in BACKUP_DIR\JJJJ-MM-TT_hhmm\ - nie im Repository.
:backup
set "MISSING="
call :needValue WINSCP_PATH
call :needValue SFTP_PROTOCOL
call :needValue SFTP_HOST
call :needValue SFTP_USER
call :needValue SFTP_PASSWORD
call :needValue REMOTE_BACKEND_PATH
call :needValue PUBLIC_BASE_URL
call :needValue BACKUP_TOKEN
call :needValue BACKUP_DIR
if defined MISSING goto :fail

if exist "!WINSCP_PATH!" goto :backupWinscpFound
echo [FEHLER] WinSCP wurde nicht gefunden:
echo          !WINSCP_PATH!
goto :fail

:backupWinscpFound
if /i not "!SFTP_PROTOCOL!"=="sftp" goto :backupProtocolOk
if defined SFTP_HOSTKEY goto :backupProtocolOk
echo [FEHLER] SFTP_HOSTKEY fehlt in deploy.env.
goto :fail

:backupProtocolOk
rem BACKUP_DIR darf Umgebungsvariablen wie %USERPROFILE% enthalten.
for /f "delims=" %%D in ('powershell -NoProfile -Command "[Environment]::ExpandEnvironmentVariables($env:BACKUP_DIR)"') do set "BACKUP_DIR=%%D"
for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "BACKUP_STAMP=%%T"
set "BACKUP_OUT=!BACKUP_DIR!\!BACKUP_STAMP!"
if not exist "!BACKUP_OUT!\db.sql.gz" goto :backupFresh
echo [FEHLER] Diese Sicherung gibt es schon: !BACKUP_OUT!
echo          Eine Minute warten und neu starten.
goto :fail

:backupFresh
mkdir "!BACKUP_OUT!\storage"
if exist "!BACKUP_OUT!\storage" goto :backupDirReady
echo [FEHLER] Der Zielordner laesst sich nicht anlegen: !BACKUP_OUT!
goto :fail

:backupDirReady
rem Das Token steht in einer Kopfdatei statt in der Befehlszeile, damit es in
rem keiner Prozessliste auftaucht.
set "BACKUP_HEADER=%TEMP%\questoria-backup-header-%RANDOM%%RANDOM%.txt"
> "!BACKUP_HEADER!" echo X-Backup-Token: !BACKUP_TOKEN!

echo [1/2] Datenbank abziehen ...
curl.exe -f -sS --max-time 900 -H "@!BACKUP_HEADER!" -o "!BACKUP_OUT!\db.sql.gz" "!PUBLIC_BASE_URL!/!API_URL_SEGMENT!/backup/db"
set "CURL_EXIT=!ERRORLEVEL!"
del "!BACKUP_HEADER!" >nul 2>&1
if "!CURL_EXIT!"=="0" goto :backupDumpLoaded
echo.
echo [FEHLER] Der Datenbank-Abzug ist fehlgeschlagen, curl-Code !CURL_EXIT!.
echo          Code 22 heisst: der Server antwortet mit 404 - BACKUP_TOKEN stimmt
echo          nicht mit dem Server ueberein oder das Backend ist noch nicht
echo          mit diesem Stand hochgeladen (deploy.cmd backend).
goto :fail

:backupDumpLoaded
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\backup\verify-backup.ps1" -Dump "!BACKUP_OUT!\db.sql.gz"
if not errorlevel 1 goto :backupDumpOk
echo.
echo [FEHLER] Der Abzug ist unbrauchbar und bleibt zur Ansicht liegen:
echo          !BACKUP_OUT!\db.sql.gz
goto :fail

:backupDumpOk
echo [2/2] storage/ herunterladen ...
set "BACKUP_SCRIPT=%TEMP%\questoria-backup-%RANDOM%%RANDOM%.txt"
call :writeSession "!BACKUP_SCRIPT!"
>>"!BACKUP_SCRIPT!" echo synchronize local "!BACKUP_OUT!\storage" "!REMOTE_BACKEND_PATH!storage"
>>"!BACKUP_SCRIPT!" echo close
>>"!BACKUP_SCRIPT!" echo exit
"!WINSCP_PATH!" /ini=nul /script="!BACKUP_SCRIPT!"
set "WINSCP_EXIT=!ERRORLEVEL!"
del "!BACKUP_SCRIPT!" >nul 2>&1
if "!WINSCP_EXIT!"=="0" goto :backupStorageLoaded
echo.
echo [FEHLER] WinSCP hat abgebrochen, Code !WINSCP_EXIT!.
echo          Der Datenbank-Abzug liegt trotzdem in !BACKUP_OUT!
goto :fail

:backupStorageLoaded
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\backup\verify-backup.ps1" -Storage "!BACKUP_OUT!\storage"
echo.
echo          Sicherung: !BACKUP_OUT!
echo          Wiederherstellen: docs\operations\backup.md
echo.
pause
exit /b 0

rem Zugangsdaten bewusst als eigene Schalter, nicht in der Adresse: ein # oder /
rem im Passwort wuerde die Adresse zerschneiden, ein ^| sogar die Skriptzeile.
:writeSession
> "%~1" echo option batch abort
>>"%~1" echo option confirm off
>>"%~1" echo option transfer binary
if defined QUESTORIA_CI_DEPLOY >>"%~1" echo option echo off
if /i "!SFTP_PROTOCOL!"=="sftp" goto :writeSessionSftp
>>"%~1" echo open !SFTP_PROTOCOL!://!SFTP_HOST!/ -username="!SFTP_USER!" -password="!SFTP_PASSWORD!"
exit /b 0
:writeSessionSftp
>>"%~1" echo open sftp://!SFTP_HOST!/ -username="!SFTP_USER!" -password="!SFTP_PASSWORD!" -hostkey="!SFTP_HOSTKEY!"
exit /b 0

:needValue
if not defined %~1 (
    echo [FEHLER] In deploy.env fehlt ein Wert: %~1
    set "MISSING=1"
)
exit /b 0
