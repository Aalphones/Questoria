# 8 · Musik und zeitgesteuerte Szenen

## Befund am 01.01.2027

**Der Musik-Worker kann eine gewünschte Melodie nicht verlässlich ton- und rhythmusgetreu liefern.** Auch eine reduzierte Instrumentalfassung benötigt eine präzise Tonfolge mit Einsatzzeiten und Dauern. Die vorhandene Schnittstelle nimmt diese Informationen nicht entgegen. Das Urteil betrifft den eingebauten Weg. Ein Hörvergleich oder eine Generierung fand nicht statt.

| Beleg | Vorhanden | Konsequenz |
|---|---|---|
| Questoria `get_worker_status`, Desktop-Worker 1.1.10 | Musik und Geräusche als verfügbar gemeldet | Belegt die gemeldete Betriebsbereitschaft. Keine Aussage über die Ähnlichkeit eines Ergebnisses |
| `backend/src/Authoring/AudioJobs.php:input`, `backend/src/Mcp/AuthorTools.php` | Text, Musik 60–180 s, 40–200 BPM, Standard 90 s und 100 BPM. Keine Audioquellen, Noten oder MIDI im Auftrag | Tempo und Instrumentwunsch bestimmen keine Tonfolge |
| `tools/worker/audio.mjs:audioInput, configureAudio` | ACE-Step 1.5, Instrumentalvorgabe, kein Gesang, C-Dur und Vierertakt als feste Vorgaben, zufälliger Startwert je neuer Generierung | Klangfarbe lässt sich beschreiben. Tonart, Instrumentierung und Wiederholbarkeit sind keine zugesicherten Ausgabeeigenschaften. Ein fester Startwert allein würde keine Notentreue liefern |
| `tools/worker/loop.mjs:chooseStart, assemble` | Auswahl der Schnittstelle nach Lautstärke, Überblendung und MP3-Ausgabe im Musikpfad | Der Schnitt prüft weder Taktgrenze noch harmonischen Anschluss. Ein einmaliger Schluss oder ein festes Bildsignal braucht eine geprüfte Aufnahme mit gesetzter Zeitmarke |
| `tools/worker/audio.mjs`, `audioCapabilities` | Stable Audio 3 für 1–2 s lange Geräusche. Prüfung von Werkzeugen, Workflow und Ausgabemöglichkeiten | Geeignet für kurze Reaktionen. Kein Melodiekanal |
| `models/content.types.ts:MusicStudioConfig, LightSequenceConfig` | Klavierbank, Samples, geführte Melodie, Rhythmus, freie Eingabe | Geeignet für separate Übungen. Kein automatischer Filmmusik-Renderer |

Für freie Hintergrundmusik genügen eigenständige Instrumentalstücke nach Stimmung und Instrumenten mit Hörfreigabe. Für präzise vorgegebene Musik eine vom Nutzer bereitgestellte, für den Einsatz freigegebene Aufnahme als unveränderte Quelle einbinden. Für eigene Kompositionen oder vom Nutzer vollständig gelieferte Noten ist ein definiertes Noten- oder MIDI-Rendering mit festgelegten Instrumenten eine kontrollierbare Alternative. Das legt Tonhöhen, Einsätze und Dauern fest. Klang und Ausdruck einer Aufnahme bleiben gesonderte Eigenschaften. Ein neuer Synthesizer im Worker ist kein Bestandteil dieses Plans. Keine Beschaffung oder Rekonstruktion geschützter Stücke aus Titeln. Zu den drei Kapiteldokumenten waren keine Dateien hinterlegt.

## Ergänzung zum Modellvergleich

Der [Questoria-Vorschlag zur lokalen Medienqualität](https://questoria.info/development/proposals/11339fb34f932c9e353b87d5a1fa9e16), Version 1, ist eingereicht. Für die Melodietreue ist vor allem **ACE-Music V1 Flash** relevant. Das Modell kann laut [Herstellerdokumentation](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/COVER.md) eine vorgegebene Melodie und Akkorde in ABC-Notation berücksichtigen. Im dort beschriebenen Einzelversuch stimmten nach erneuter Transkription die Tonhöhen des Gesangs in 30 von 31 Takten überein. Das ist keine Trefferquote pro Note. Für instrumentale Melodien, Notendauern und exakte Einsätze liefert dieser Versuch keinen entsprechenden Nachweis. Die [allgemeinen Modellbewertungen](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/RESULTS.md) beantworten diese Frage ebenfalls nicht.

Lokaler Abgleich am 01.01.2027 auf der RTX 3060 mit 12 GiB Grafikspeicher. ComfyUI meldet im Knoten `TextEncodeAceMusicFlash` die Felder `use_abc` und `abc`. Im lokalen Modellkatalog und in der Auswahl von `CheckpointLoaderSimple` fehlt die [Flash-Modelldatei für ComfyUI](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash). Sichtbar sind ACE-Step 1.5 Turbo und Stable Audio 3 Medium. Der laufende Worker meldet die beiden bisherigen Audiofamilien. Sein Auftragsformat überträgt keine Partitur. Die vorhandenen Knoten allein machen Flash daher noch nicht nutzbar.

Die [Small-Varianten von Stable Audio 3](https://stability.ai/guides/stable-audio-3-model-comparison-guide) zielen auf geringeren Ressourcenbedarf oder schnelle Effekte. Medium bleibt für Geräusche gesetzt. [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) betrifft die Sprachausgabe. Für beide ergibt sich aus den Herstellerangaben kein Vorteil bei der exakten Wiedergabe einer notierten Instrumentalstimme.

**[Modellpiloten und direkte Worker-Integration](audio-piloten.md).** Bei einem Vergleich eigene, vollständig notierte kurze Teststücke mit Pausen, Auftakt und wiederkehrendem Motiv verwenden. Dieselbe Vorlage einmal mit einem festen Instrument direkt wiedergeben und die Flash-Ergebnisse bei gleicher Besetzung und mehreren Startwerten dagegen prüfen. Abweichende, zusätzliche und fehlende Töne, Einsatzzeiten, Dauern und Taktverschiebungen vor dem automatischen Schleifenschnitt erfassen. Anschließend Übergang, Klang und Ressourcenbedarf getrennt bewerten. Eine schöne Begleitung gleicht fehlende Töne nicht aus. Für taktgebundene Spielszenen bleibt eine geprüfte Audiodatei maßgeblich. Jeder erfolgreiche Modellpilot trägt die Worker-Integration der bestandenen Modi als direkt nächste Station ein. Bei offenem oder negativem Ergebnis entfällt diese Station.

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [Kapitel](kapitel.md), `docs/mechanics/cinematic-stage.md`. `services/music.service.ts` hat zwei Abspielkanäle, 1,5 s Überblendung, Endlosschleife und Absenkung auf 25 Prozent bei Sprachausgabe. `storybook/storybook.ts` übernimmt den Musikkanal beim Einstieg, pausiert ihn und gibt ihn beim Verlassen zurück. `cinematic-stage.ts` und `cinema-camera.ts` bieten zeitlich gesetzte Bühnenbewegungen und Geräusche. Diese Funktionen erhalten.

## Umsetzung

- [ ] Die vier [Audio-Piloten](audio-piloten.md) vor der Bühnensteuerung einzeln bewerten. Je Erfolg die Integrationsstation vor Abschluss des Piloten einfügen und ihre Position prüfen. Die Umsetzung der Bühnensteuerung nutzt weiterhin freigegebene Medien.

- [ ] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Die gemeinsame Bühnenzeit um Musikmarken ergänzen. Licht, Ton und Partikel derselben Zeitachse in Erzählung und Interaktion zuordnen.

- [ ] Optionales `music_cues`-Verzeichnis pro Mission. Jede ID verweist auf ein freigegebenes Musikmedium, Abspielart `once | loop`, Startversatz, Lautstärke und geordnete Marken in Millisekunden. Ereignisübergänge `start | continue | stop`. Fehlende Angaben verwenden die alte Musikregel. `MissionFlow.php`, `VisualReadiness.php`, `models/content.types.ts` und `services/music.rules.ts` prüfen IDs, Rollen, Reihenfolge und Zeitbereiche. Bei Austausch einer Aufnahme auch ihren Markensatz prüfen. Medienlimit von 10 MiB je Datei beachten.
- [ ] `features/episode/episode-run.ts` und `MusicService` halten die aktive Kennung über Ereignisgrenzen. Gleiche Kennung mit `continue` behält Abspielposition, ein Wechsel überblendet, `once` endet ohne ungeplanten Neustart. Beim Verlassen eines Storybooks mit aktiver Missionsmusik den Missionskanal behalten. Alte Komponenten dürfen keine inzwischen neu gestartete Musik stoppen. Hörer, Gain-Rampen, auslaufende Kanäle und Timer beim Verlassen bereinigen.
- [ ] `storybook/storybook.ts` und die in Phase 0 geteilten `scene-media/stage.ts` und `scene-media/stage-clock.ts` benutzen für synchronisierte Abschnitte die tatsächliche Abspielposition mit Abschnittsversatz. Bei Pause und verborgenem Fenster nichts nachholen. Nach Wiederaufnahme Pose aus aktueller Zeit bestimmen, keine bereits passierten Geräusche nachfeuern. Ein Schleifenumlauf darf nur ausdrücklich wiederholbare Marken erneut auslösen. Bei Stummschaltung, ausbleibender Startfreigabe, fehlendem Medium oder Ladefehler die lokale Szenenuhr ab letzter Position verwenden. Ein verspäteter Start darf die Handlung nicht zurücksetzen. Physik und Treffer laufen unabhängig von der Musik.
- [ ] Lichtintensität, Schatten, Reflexion, begrenzte Partikel, Spritewechsel und Fokus über vorhandene Bühnenobjekte steuern. Die freiwillige Laternenaktion in R18 als zeitlich offene Interaktion mit gleichem Hintergrund, fortlaufender Musik und automatischem Übergang bei Verzicht. Kein Tastenzwang, Countdown oder Wissensblock im emotionalen Teil. R23 und V07, V20, V21, V23 ebenso schützen. Reduzierte Bewegung behält Licht- und Zustandswechsel ohne Kamerafahrt. Rhythmusübung für M15b sowie optionale Instrumente R10, R17 und V03 bleiben eigene Ereignisse.
- [ ] Für einen neutralen Pilot vorhandene freigegebene Medien verwenden. Bei neu erzeugten eigenen Stücken zuerst Hörfreigabe für Anfang, Instrumente, Schleifennaht und Sprachverständlichkeit. Pegel und Dauer lokal prüfen. Geräusche bei gleichzeitigem Kontakt zusammenfassen. Kein neuer Medienauftrag in der Planungsphase.

## Abnahmekriterien

- Für jedes Modell liegt eine Entscheidung vor. Auf jeden bestandenen Pilot folgt genau eine nachgewiesene Worker-Integration der erfolgreichen Modi. Für offene oder abgelehnte Piloten bleibt der bisherige Pfad erhalten.

- Die beiden Varianten aus [Phase 8 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- Bei Dialog → Bühne → Interaktion → Bühne bleibt dieselbe Musik hörbar, ohne Neustart und ohne dazwischen einsetzende Weltmusik. Einmalstücke enden einmal. Nach Überspringen, Unterbrechen und Rückkehr keine doppelten Geräusche. Die Absenkung endet nach der Stimme.
- Bei laufender Wiedergabe die lokale Bühnenzeit an Anfang, Mitte, Ende und nach Pause mit den Marken der freigegebenen Datei vergleichen. Die Pose entspricht beim nächsten dargestellten Bild der aktuellen Marke. Hörbare Latenz auf Lautsprecher und Bluetooth getrennt protokollieren. Mit deaktiviertem Ton oder gesperrtem Audiostart erreicht die Szene denselben Abschluss.

## Report-Back
