#!/bin/bash
# Spielt den ganzen Beispiellauf von M3 Phase 15 gegen die Wegwerf-Datenbank durch (nie gegen backend/.env):
# beide Welten bauen und veröffentlichen, Beitrag prüfen und übernehmen, Folgerelease, Probe mit den Browser-Regeln.
# Aufruf in Git Bash:  tools/m3/run.sh [medienordner-signalhafen [medienordner-wolkengarten]]
# Ohne Medienordner entstehen neutrale Platzhalter. Zwischenstände liegen unter $M3_WORK (Standard: Temp/m3-probe).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
PHP="${PHP:-$REPO/../.tools/php/php.exe}"
export M3_WORK="${M3_WORK:-$(cygpath -m "${TEMP:-/tmp}")/m3-probe}"
mkdir -p "$M3_WORK"
EX="$(cygpath -m "$REPO")/data/_authoring/examples/m3"
SHDIR="${1:-$M3_WORK/ph_sh}"
WGDIR="${2:-$M3_WORK/ph_wg}"
export MEDIA_SH="$SHDIR" MEDIA_WG="$WGDIR"
rm -f "$M3_WORK"/*.state.json
rm -rf "$M3_WORK/cfg"

echo "[1/8] Wegwerf-Datenbank zurücksetzen"
powershell -NoProfile -ExecutionPolicy Bypass -File "$REPO/tools/testdb/testdb.ps1" reset | tail -1
if [ "$SHDIR" = "$M3_WORK/ph_sh" ]; then
  echo "[2/8] Platzhalter-Medien anlegen"
  for f in signalhafen signalhafen-beitrag; do "$PHP" "$HERE/placeholders.php" "$EX/$f.json" "$SHDIR"; done
  for f in wolkengarten wolkengarten-folgerelease; do "$PHP" "$HERE/placeholders.php" "$EX/$f.json" "$WGDIR"; done
fi
echo "[3/8] Signalhafen bauen"
"$PHP" "$HERE/build.php" "$EX/signalhafen.json" "$SHDIR" sh-owner | tee "$M3_WORK/out_build_sh.txt" | tail -25
echo "[4/8] Wolkengarten bauen"
"$PHP" "$HERE/build.php" "$EX/wolkengarten.json" "$WGDIR" wg-owner | tee "$M3_WORK/out_build_wg.txt" | tail -25
echo "[5/8] Beide Welten veröffentlichen"
"$PHP" "$HERE/flow.php" publish-sh | tail -8
"$PHP" "$HERE/flow.php" publish-wg | tail -8
echo "[6/8] Beitrag zu Signalhafen: Negativentwurf, Anschlussmission, Prüfung, Übernahme, Folgerelease"
"$PHP" "$HERE/flow.php" contrib > "$M3_WORK/out_contrib.txt"
"$PHP" "$HERE/flow.php" merge > "$M3_WORK/out_merge.txt"
echo "[7/8] Wolkengarten: Folgerelease mit neuen Medien"
"$PHP" "$HERE/flow.php" wg-follow > "$M3_WORK/out_wg_follow.txt"
echo "[8/8] Probe mit den Regeln des Browsers"
"$PHP" "$HERE/export.php" "$M3_WORK/cfg" > /dev/null
node "$HERE/build.cjs" "$M3_WORK"
node "$M3_WORK/probe.mjs" "$M3_WORK" | tee "$M3_WORK/out_probe.txt" | tail -n 12
