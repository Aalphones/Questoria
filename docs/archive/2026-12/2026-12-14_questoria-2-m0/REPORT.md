# M0-Messbericht · Kanalhof

**Ergebnis vom 16.12.2026:** Babylon.js ist der einzige gewählte 3D-Renderer. Blender/Cycles bleibt für die Lightmap. Die isometrische Ansicht bleibt 3D. Die Rendererwahl wurde nach Abschluss von M0 verbindlich bestätigt. Tablet-Messwerte liegen weiterhin nicht vor. [ADR-032](../../../decisions/032-renderer-licht-und-25d.md)

## Geräte und Messaufbau

| Gerät | Modell und GPU | OS laut Browserkennung | Browserkennung | Pixeldichte / Canvas | Beleg |
| --- | --- | --- | --- | --- | --- |
| Desktop `leuchtkiste` | Modell offen, NVIDIA GeForce RTX 3060 (ANGLE/D3D11) | Windows NT 10.0, x64, genaue Version offen | Chrome/158.0.0.0 | 1,10 / 1.919 × 910 | [Gerätedaten](../../../../tools/m0/scene/results/babylon-leuchtkiste-2026-12-16T11-08-13.605Z.json) |
| Smartphone `phone` | Modell offen, ARM Mali-G615 MC6 (ANGLE/OpenGL ES 3.2) | Android 10 laut reduzierter Kennung, tatsächliche Version offen | Chrome/159.0.0.0 Mobile | 3 / 814 × 1.410 | [Gerätedaten](../../../../tools/m0/scene/results/babylon-phone-2026-12-16T11-08-32.058Z.json) |
| Zieltablet | offen | offen | offen | offen | kein Messprotokoll |

Alle 16 Geräteprotokolle tragen denselben Build-Zeitstempel (`2026-12-16T10:57:23.406Z`), Babylon 9.40.0 bzw. Three 0.187.0 und das Qualitätsprofil `standard`. Je Gerät und Renderer liefen drei Minuten `baked`, drei Minuten `dynamic`, eine Minute `iso` mit Bake und zehn Szenenwechsel. Headless-Läufe dienen der Funktionsprüfung. [Messanleitung](../../../../tools/m0/scene/MESSEN.md)

## Bildzeiten, Ladezeiten und Szenenwechsel

Die Tabellen entstehen aus den verlinkten Dateien mit `node scripts/summarize.mjs leuchtkiste phone` im Ordner `tools/m0/scene/`. Ladezeiten im Feld `cold` stammen vom jeweiligen Seitenstart und wiederholen sich pro Gerät und Renderer. Der Cachezustand wurde im Protokoll nicht erfasst. Eine warme Ladezeit liegt nur für den Szenenwechsel vor. Stimmen Browser und Canvas überein, bleibt die Bildzeit der gemeinsame Vergleichswert: Three zählt Durchgänge einschließlich Schatten und Nachbearbeitung, Babylon zählt aktive Szenenindizes. [Messcode](../../../../tools/m0/scene/src/core/metrics.ts) · [Messablauf](../../../../tools/m0/scene/src/core/app.ts)

| Gerät | Etappe | Renderer | Kalt / warm (ms) | p50 / p95 / p99 / max (ms) | >100 ms | Draw Calls / Dreiecke | Heap Start → Ende (MiB) | Datei |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| leuchtkiste | baked | babylon | 1.548 / offen | 16,7 / 16,8 / 16,8 / 66,7 | 0 | 115 / 121.807 | 91,74 → 81,98 | [babylon-leuchtkiste-2026-12-16T11-08-13.605Z.json](../../../../tools/m0/scene/results/babylon-leuchtkiste-2026-12-16T11-08-13.605Z.json) |
| leuchtkiste | baked | three | 690,5 / offen | 16,7 / 16,8 / 16,8 / 16,9 | 0 | 124 / 121.821 | 85,32 → 89,62 | [three-leuchtkiste-2026-12-16T11-15-42.832Z.json](../../../../tools/m0/scene/results/three-leuchtkiste-2026-12-16T11-15-42.832Z.json) |
| leuchtkiste | dynamic | babylon | 1.548 / offen | 16,7 / 16,8 / 16,8 / 83,3 | 0 | 212 / 333.875 | 81,98 → 86,73 | [babylon-leuchtkiste-2026-12-16T11-11-13.636Z.json](../../../../tools/m0/scene/results/babylon-leuchtkiste-2026-12-16T11-11-13.636Z.json) |
| leuchtkiste | dynamic | three | 690,5 / offen | 16,7 / 16,8 / 16,8 / 33,4 | 0 | 221 / 333.889 | 89,62 → 91,22 | [three-leuchtkiste-2026-12-16T11-18-42.868Z.json](../../../../tools/m0/scene/results/three-leuchtkiste-2026-12-16T11-18-42.868Z.json) |
| leuchtkiste | iso | babylon | 1.548 / offen | 16,7 / 16,8 / 16,8 / 316,6 | 1 | 141 / 219.291 | 86,73 → 88,05 | [babylon-leuchtkiste-2026-12-16T11-12-13.669Z.json](../../../../tools/m0/scene/results/babylon-leuchtkiste-2026-12-16T11-12-13.669Z.json) |
| leuchtkiste | iso | three | 690,5 / offen | 16,7 / 16,7 / 16,8 / 833,3 | 1 | 150 / 219.305 | 91,22 → 93,88 | [three-leuchtkiste-2026-12-16T11-19-42.902Z.json](../../../../tools/m0/scene/results/three-leuchtkiste-2026-12-16T11-19-42.902Z.json) |
| phone | baked | babylon | 2.715,9 / offen | 16,6 / 16,7 / 16,8 / 99,6 | 0 | 89 / 107.244 | 71,43 → 68,74 | [babylon-phone-2026-12-16T11-08-32.058Z.json](../../../../tools/m0/scene/results/babylon-phone-2026-12-16T11-08-32.058Z.json) |
| phone | baked | three | 2.504,6 / offen | 16,6 / 33,2 / 49,8 / 99,7 | 0 | 98 / 107.258 | 81,88 → 80,4 | [three-phone-2026-12-16T11-16-17.155Z.json](../../../../tools/m0/scene/results/three-phone-2026-12-16T11-16-17.155Z.json) |
| phone | dynamic | babylon | 2.715,9 / offen | 16,6 / 16,7 / 16,8 / 182,7 | 2 | 186 / 319.312 | 68,74 → 70,74 | [babylon-phone-2026-12-16T11-11-32.150Z.json](../../../../tools/m0/scene/results/babylon-phone-2026-12-16T11-11-32.150Z.json) |
| phone | dynamic | three | 2.504,6 / offen | 16,6 / 33,2 / 33,4 / 166,1 | 2 | 195 / 319.326 | 80,91 → 80,9 | [three-phone-2026-12-16T11-19-25.457Z.json](../../../../tools/m0/scene/results/three-phone-2026-12-16T11-19-25.457Z.json) |
| phone | iso | babylon | 2.715,9 / offen | 16,6 / 16,7 / 16,7 / 1.079,1 | 1 | 148 / 222.885 | 72,17 → 73,8 | [babylon-phone-2026-12-16T11-12-32.432Z.json](../../../../tools/m0/scene/results/babylon-phone-2026-12-16T11-12-32.432Z.json) |
| phone | iso | three | 2.504,6 / offen | 16,6 / 49,7 / 66,4 / 846,6 | 1 | 157 / 222.899 | 78,02 → 78,41 | [three-phone-2026-12-16T11-20-25.766Z.json](../../../../tools/m0/scene/results/three-phone-2026-12-16T11-20-25.766Z.json) |

| Gerät | Renderer | Kalt / letzter Wechsel (ms) | Heap Start → Ende (MiB) | Heap je Wechsel in Reihenfolge (MiB) | Datei |
| --- | --- | --- | --- | --- | --- |
| leuchtkiste | babylon | 1.548 / 1.091,7 | 88,05 → 127,17 | 83,54 / 61,05 / 102,3 / 163,69 / 195,27 / 113,53 / 162,11 / 196,57 / 64,09 / 127,17 | [babylon-leuchtkiste-2026-12-16T11-12-24.645Z.json](../../../../tools/m0/scene/results/babylon-leuchtkiste-2026-12-16T11-12-24.645Z.json) |
| leuchtkiste | three | 690,5 / 475,1 | 93,88 → 78,29 | 100,7 / 43,55 / 81,33 / 117,64 / 156,46 / 194,76 / 215,46 / 265,9 / 58,98 / 78,29 | [three-leuchtkiste-2026-12-16T11-19-48.002Z.json](../../../../tools/m0/scene/results/three-leuchtkiste-2026-12-16T11-19-48.002Z.json) |
| phone | babylon | 2.715,9 / 2.178 | 75,48 → 64,9 | 59,43 / 64,03 / 111,03 / 155,11 / 204,25 / 64,99 / 108,74 / 160,98 / 204,63 / 64,9 | [babylon-phone-2026-12-16T11-12-55.489Z.json](../../../../tools/m0/scene/results/babylon-phone-2026-12-16T11-12-55.489Z.json) |
| phone | three | 2.504,6 / 2.340,5 | 79,64 → 124,81 | 90,06 / 136,51 / 180,09 / 81,59 / 125,92 / 169,76 / 82,18 / 124,27 / 82,27 / 124,72 | [three-phone-2026-12-16T11-20-47.701Z.json](../../../../tools/m0/scene/results/three-phone-2026-12-16T11-20-47.701Z.json) |

- **Desktop:** In beiden Spielprofilen erreichen beide Renderer 16,8 ms p95. Three lädt in diesem Lauf schneller. In ISO verzeichnet jeder Renderer eine Spitze über 100 ms.
- **Smartphone:** Babylon erreicht in beiden Lichtprofilen 16,7 ms p95, Three 33,2 ms. ISO ergibt 16,7 bzw. 49,7 ms p95. Im gebackenen Spielprofil gibt es keine Spitze über 100 ms, im dynamischen zwei je Renderer und in ISO je eine. Für die Tablet-Abnahme fehlt die Messung am Zielgerät mit dem vorgesehenen Qualitätsprofil.
- **Heap:** Alle vier Wechselprotokolle zeigen zwischenzeitliche Rückgänge. Three erreicht am Desktop 265,90 MiB und endet bei 78,29 MiB. Babylon endet am Smartphone bei 64,90 MiB und Three bei 124,81 MiB. Die Messung erfasst JavaScript-Heap. GPU-Speicher und Langzeitverhalten sind offen.

## Paket und Spielgefühl

Das gemeinsame erste Medienpaket umfasst **11.948.606 Byte (11,40 MiB von 20 MiB)**. Es enthält [Fixture-GLB, Lightmap und Metadaten](../../../../tools/m0/scene/public/fixture/), [Figur, HDR-Himmel und vier Töne](../../../../tools/m0/scene/public/assets/). Größenbeleg ist der Dateibestand, geprüft mit [check-fixture.mjs](../../../../tools/m0/scene/scripts/check-fixture.mjs). Transfergröße mit gedrosseltem Netz ist offen.

Alle acht Spiel-Replays aus den Tabellenzeilen `baked` und `dynamic` sammelten acht Kugeln, erreichten das Ziel nach **30.617 ms Spielzeit** und meldeten null Retries. Die [Aufzeichnung](../../../../tools/m0/scene/replays/standard.json) prüft den gemeinsamen Ablauf. Freie Läufe und Notizen zum Spielgefühl fehlen. Direkte Reaktion beim Laufen, Springen und Aussteigen aus dem Lift, Sichtbarkeit von Figur und Ziel beim Kameradrehen, Verständlichkeit des Ziels ohne Erklärung, Bildpräferenz und Bedienbarkeit über zehn Minuten bleiben offen. Touch-Zielgröße, Eingabelatenz und Tonwahrnehmung sind auf dem Zieltablet offen.

## Bildvergleich und isometrische Ansicht

| Konzeptbild | Babylon · gebacken · Shot 1 | Three · gebacken · Shot 1 |
| --- | --- | --- |
| ![Konzeptbild mit warmem Kanalhof, Brücken und weichen Formen](../../../../tools/m0/scene/concept/ziel.webp) | ![Babylon-Ansicht ab Startposition](../../../../tools/m0/scene/results/screens/babylon-baked-1.png) | ![Three-Ansicht ab Startposition](../../../../tools/m0/scene/results/screens/three-baked-1.png) |

Beide Fassungen zeigen Terrakottadächer, Arkaden und eine sichtbare Kugelroute. Das Konzept zeigt stärker gerundete Formen, wärmeres Abendlicht und türkisfarbene Lichtakzente. Im Prototyp dominieren dunkleres Pflaster und fast weiße Kugeln. Three streut das Leuchten im Standardprofil weiter über Fassaden und Weg, Babylon hält die Konturen klarer. Gegenüber dem dynamischen Profil macht der Bake den Boden und den Treppenbereich gleichmäßiger lesbar. In den dynamischen Bildern ziehen sich große blaue Schlagschatten über den Spielweg. Der lokale Lichtschein der Laternen bleibt schwach. [Babylon dynamisch](../../../../tools/m0/scene/results/screens/babylon-dynamic-1.png) · [Three dynamisch](../../../../tools/m0/scene/results/screens/three-dynamic-1.png)

In beiden Iso-Aufnahmen bleiben Gebäude, Dächer, Kanal und Wegführung räumlich erkennbar. Schwenken, Zoom und der Platzierungs-Ghost mit Prüfung freier Rasterzellen sind im [gemeinsamen Iso-Kern](../../../../tools/m0/scene/src/core/iso.ts) und [Eingabeweg](../../../../tools/m0/scene/src/core/input.ts) umgesetzt. Die ISO-Messdateien belegen die Bildzeiten. Ein manuelles Platzierungsprotokoll auf Touch fehlt. Die isometrische Basis bleibt mit Babylon in 3D. Die Ausreißer auf beiden Geräten werden beim Tablet-Lauf mitgeprüft. [Babylon ISO](../../../../tools/m0/scene/results/screens/babylon-baked-3.png) · [Three ISO](../../../../tools/m0/scene/results/screens/three-baked-3.png)

## MCP und Strato

| Prüfpunkt | Ergebnis |
| --- | --- |
| OAuth, `initialize`, `tools/list`, `get_capabilities` | Lokal mit Claude Code und Codex geprüft. MCP ohne Bearer und mit reiner Spielersitzung liefert 401. |
| Claude Code 2.1.346, lokal | Inline-Base64 und binärer PUT jeweils 89 Byte, SHA-256 gleich der Quelle. Der PUT lief über ein lokales Hilfsskript. |
| Codex 0.177.4, lokal | Inline-Base64 und binärer PUT jeweils 89 Byte, SHA-256 gleich der Quelle. Der PUT lief über ein lokales Hilfsskript. |
| Uploadgrenzen, lokal | Oberhalb der Probegrenzen von 256 KiB inline bzw. 5 MiB per PUT abgewiesen. |
| Strato-Ziel, Uploadgröße und PHP-Laufzeit | Offen. Isolierter Zielordner und eigene Datenbank fehlen. |
| Strato-Staging außerhalb des Webroots | Offen. Lokale Bildprobe schreibt außerhalb von `public/`. |
| Strato-Release mit atomarem Zeiger | Offen. Abbruch, Rückweg und Wiederherstellung sind ungemessen. |
| Strato-Zugriff auf Bilder und Töne | Offen. Besitzer-/Fremdzugriff, Sperre und Zeit je Anfrage mit und ohne MySQL-Prüfung sind ungemessen. |
| claude.ai und ChatGPT gegen Strato | Offen. OAuth, `get_capabilities` und Bildtransfer pro Client stehen aus. |
| Aufräumen im Strato-Testbereich | Offen bis zur Freigabe für ein benanntes Ziel. |

Beleg für die lokale Abnahme ist der [Report-Back aus Phase 6](phase-6-mcp-strato.md#report-back). Hosting-Grenzen werden nach der Fernprobe in [ADR-027](../../../decisions/027-autorenebene-php-mcp-auf-strato.md) nachgetragen.
