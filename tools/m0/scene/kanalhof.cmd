@echo off
setlocal
cd /d "%~dp0"
title Questoria - Kanalhof
curl.exe --noproxy "*" --silent --fail --max-time 2 http://127.0.0.1:5180/ | findstr /C:"<title>Kanalhof" >nul
if not errorlevel 1 (
  start "" "http://127.0.0.1:5180/"
  exit /b 0
)
echo [1/3] Abhaengigkeiten pruefen
where npm.cmd >nul 2>nul || goto fehler
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci || goto fehler
)
echo [2/3] Spielversionen bauen
call npm.cmd run build || goto fehler
echo [3/3] Vorschau starten. Dieses Fenster beim Spielen offen lassen.
echo http://127.0.0.1:5180/
call node_modules\.bin\vite.cmd preview --host 127.0.0.1 --port 5180 --strictPort --open
if errorlevel 1 goto fehler
exit /b 0

:fehler
echo Start fehlgeschlagen. Bitte die Meldung oben pruefen.
pause
exit /b 1
