# Filmische Dialoge (V2)
Bisheriger Klassik-Dialog bleibt unverändert Standard; keine erzwungene automatische Wiedergabe. Neuer Kinomodus nutzt vorhandene Hintergrund- und Pose-Sprites, Zweier-Bühnenplätze, Nuancen der aktiven Stimme, optionale Kurz-Captions. Kein zusätzlicher Medienvertrag: `background`, `lines[].sprite`, `audio_path` bleiben die bestehenden Assetrollen. Kleine Regiebewegungen sind zusätzliche darstellerische Hilfe, keine behauptete Lippen- oder Gesichtsanimation. Ein Wechsel zu tatsächlich anderen Gesichtsausdrücken erfolgt mit vorhandenen unterschiedlichen Pose-Sprites pro Zeile.

**Lab, kurze Authored Konfiguration:** Im aktiven Release 102bd8bd62bf5a676d58132068ae8a1d hat die bestehende Dialog-Mission (feb03aabb54f40a1d5bb13fab50d6e2c) drei kurze Zeilen und eine Sammelkarte. Nur die erste Event-Konfiguration ersetzen; Missionsidentität, Node, Hintergrund, Reward, bestehende Texte und Sprites behalten. Der einzige vorhandene Voice-Asset im Labor ist ein allgemeines Testsprache-/Tonsignal, kein verifiziertes Voice-over für diese drei Sätze; deshalb keine unpassende Aufnahme zuordnen. TTS übernimmt zunächst die tatsächlichen Sätze im Vorlesemodus, explizite spätere sprachidentische Voice-Assets können über die vorhandenen `audio_path`-Felder ergänzt werden.

```json
{
  "type": "dialog",
  "config": {
    "presentation": "cinematic",
    "auto_advance": true,
    "subtitles": "brief",
    "background": "f20804f1ab3f7003663f534cfa92c29d.svg",
    "lines": [
      {
        "position": "left", "name": "Nox",
        "sprite": "afad30ecbd076d621f0ff47a0000000b.svg",
        "text": "Das Archiv leuchtet nicht mehr. Weißt du, wo der Sternenkristall ist?",
        "subtitle": "Wo ist der Sternenkristall?",
        "motion": "thoughtful", "transition": "fade", "linger_ms": 400
      },
      {
        "position": "right", "name": "Pip",
        "sprite": "afad30ecbd076d621f0ff47a00000010.svg",
        "text": "Ich habe ihn im Garten versteckt! Er funkelt nur im Dunkeln.",
        "subtitle": "Im Garten!", "motion": "bright", "transition": "slide"
      },
      {
        "position": "left", "name": "Nox",
        "sprite": "afad30ecbd076d621f0ff47a0000000e.svg",
        "text": "Dann folgen wir dem Licht. Auf zur Sternenstation!",
        "subtitle": "Auf zur Sternenstation!", "motion": "nod", "transition": "slide"
      }
    ]
  }
}
```

Drei gesprochene kurze Zeilen benötigen typischerweise weniger als 30 Sekunden, abhängig von Stimme und Abspielgeschwindigkeit. Der Abschluss kommt nicht durch einen festen Zeittimer zustande: Sprachende muss tatsächlich gemeldet sein. Bei blockiertem Autoplay, Fehler, ausgeschaltetem Ton, Lesemodus oder Pause bleibt der Dialogtext sichtbar; keine stille automatische Überspringung. Bedienung: vorherige Zeile, Wiedergabe/Pause, CC (volle Zeile bei kurzer/verborgener Caption), Auto an/aus, nächste Zeile, bewusstes Überspringen. Wiederaufnahme am bestehenden Zeilenindex; kein zusätzlicher persistierter Zustand.

Technische Tests: `node tools/adventure/dialog-cinematic.cjs` (V1-/V2-Schema, volle Fallback-Caption, Auto ausschließlich nach Ende, tatsächliche Audio-/TTS-Callbacksemantik mit EventTarget-Stubs und blockiertem Retry). Angular-Lint/Produktionsbuild. Keine manuellen Spieltests. Assetqualität, konkrete Voice und visueller Gerätekomfort sind vom Bild-/Stimmenbestand abhängig.
