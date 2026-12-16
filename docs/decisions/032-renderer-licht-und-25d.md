# ADR-032 — Babylon.js, Blender-Lightmaps und isometrische 3D-Ansicht

**Datum:** 16.12.2026 · **Status:** vorläufig, Abnahme auf echtem Zieltablet offen

## Entscheidung

**Babylon.js ist der einzige produktive 3D-Renderer.** WebGL2 ist die Basis. Three.js bleibt der Vergleichsprototyp. Die Integration ins Spiel entsteht später auf Grundlage des bestätigten Renderer-Entscheids. [Masterplan § 3.2 und § 9](../planning/QUESTORIA_2_MASTERPLAN.md) · [M0-Messbericht](../planning/2026-12-14_questoria-2-m0/REPORT.md)

**Blender Headless mit Cycles bleibt das Werkzeug für den Offline-Bake.** Der Bake schreibt Himmelslicht, Leuchten und Rückstrahlung in eine sRGB-Lightmap mit zweitem UV-Satz. Direkte Sonne und erforderliche dynamische Schatten berechnet Babylon zur Laufzeit. Sichtbarer Gewinn sind die besser lesbaren Flächen im Schatten und die ruhigere Ausleuchtung des Spielwegs. Die Lightmap kostet 3,11 MiB im 11,40-MiB-Paket. Der Offline-Bau braucht einen UV-Atlas und muss bei Änderungen an Geometrie oder Beleuchtung erneut laufen. Der Ablauf wurde zweimal ausgeführt, die Dauer eines vollständigen Bakes ist offen. Der Bake-Worker läuft lokal. [Szenenbau](../../tools/m0/scene/README.md) · [Bauprotokoll](../planning/2026-12-14_questoria-2-m0/phase-3a-aufwertung.md#report-back)

**Die isometrische Ansicht verwendet dieselbe 3D-Szene und eine orthografische Kamera.** Vorschau und Platzierung verwenden das gemeinsame Raster. Ein separates 2,5D-Profil mit vorgerenderten Sprites ist für den aktuellen Schnitt nicht erforderlich. Wenn die optimierte isometrische Babylon-Ansicht das Tablet-Budget verfehlt, wird 2,5D für diese Ansicht separat geprüft. [Iso-Befund](../planning/2026-12-14_questoria-2-m0/REPORT.md#bildvergleich-und-isometrische-ansicht)

## Begründung

Bei ähnlichem Ergebnis hat Babylon nach dem Masterplan Vorrang. Three kommt bei klar besserem Tablet-p95 oder sichtbar besserer Bildqualität im gleichen Budget in Betracht. Beide Renderer liegen am Desktop in beiden Spielprofilen bei 16,8 ms p95. Auf dem Smartphone erreicht Babylon 16,7 ms und Three 33,2 ms, in der Iso-Ansicht 16,7 bzw. 49,7 ms. Three lädt in den Seitenstart-Messungen schneller, zeigt im Standardprofil aber breitere Leuchthöfe über Details. Die Aufnahmen zeigen keinen klaren Qualitätsvorsprung für Three. [Vergleich und Bildbelege](../planning/2026-12-14_questoria-2-m0/REPORT.md)

## Tablet-Freigabe

Beide Prototypen auf demselben echten Zieltablet mit identischem Build, Canvas und Qualitätsprofil `tablet` vergleichen. Je Renderer drei Minuten pro Lichtprofil ohne Ladephase messen (Ziel 60 FPS, mindestens stabile 30 FPS und p95 höchstens 33,3 ms), die Iso-Ansicht und Platzierung mit Touch prüfen, Ladezeiten und Heap über zehn Szenenwechsel erfassen und zehn Minuten frei spielen. Spitzen über 100 ms, Eingabereaktion, Zielverständlichkeit und sichtbare Unterschiede protokollieren. Danach den Renderer anhand der Auswahlregel endgültig bestätigen oder die Entscheidung revidieren. [Messanleitung](../../tools/m0/scene/MESSEN.md)
