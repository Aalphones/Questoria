-- Startfassung der Leitfäden (ADR-048). Danach gilt die Fassung in der Datenbank, Änderungen laufen über Vorschläge.
-- INSERT IGNORE lässt vorhandene Leitfäden und Versionen unberührt.
INSERT IGNORE INTO documents (document_id, kind, slug, title, summary, version, created_at, updated_at) VALUES
('6c656974666164656e00000000000001', 'guide', 'ablauf', 'Ablauf: von der Idee zur Welt',
 'Zuerst lesen. In welcher Reihenfolge Konzept, Welt, Prüfung und Veröffentlichung entstehen.', 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6)),
('6c656974666164656e00000000000002', 'guide', 'designregeln', 'Designregeln für Welten',
 'Was eine Welt spielenswert macht und welche Fehler Spieler vertreiben. Vor dem Entwerfen von Missionen lesen.', 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6)),
('6c656974666164656e00000000000003', 'guide', 'konzeptvorlage', 'Vorlage für ein Spielkonzept',
 'Gliederung für den Text in save_concept, samt Bedarfsliste für Bilder, Töne und Modelle.', 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6)),
('6c656974666164656e00000000000004', 'guide', 'asset-quellen', 'Asset-Quellen und Lizenzen',
 'Welche Lizenzen erlaubt sind und welche Quellen für Modelle, Bilder, Musik und Geräusche geprüft sind.', 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6));

INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at) VALUES
('6c656974666164656e00000000000001', 1, 'Ablauf: von der Idee zur Welt', 'Diese Reihenfolge ist eine Empfehlung, keine Sperre. Sie verhindert, dass eine Welt fertig gebaut ist, bevor jemand gefragt hat, ob sie Spaß macht.

## Erst das Konzept

1. **Leitfäden lesen:** `designregeln` und `konzeptvorlage` mit `get_guide`. `asset-quellen` lesen, bevor du nach Bildern, Tönen oder Modellen suchst.
2. **Möglichkeiten kennen:** `get_capabilities` nennt Spielmechaniken und Grenzen. Plane nur mit dem, was dort steht.
3. **Konzept anlegen:** mit `save_concept` nach der Vorlage. Eine Welt ist dafür nicht nötig. Skizzen und Klangproben mit `add_concept_file` anhängen.
4. **Mit dem Nutzer abstimmen:** Zeige die Idee, den Ablauf und die offenen Fragen. Arbeite Änderungen in eine neue Version ein. Beginne erst mit der Welt, wenn der Nutzer zustimmt.

## Dann die Welt

5. **Entwurf beginnen:** mit `begin_draft`. Danach die `world_id` mit `save_concept` am Konzept eintragen, damit beides zusammen auffindbar bleibt.
6. **Bildstil festlegen:** einen englischen Stilsatz als `art_style`, bevor das erste Bild entsteht. Er gehört wörtlich in jeden Bildauftrag.
7. **Klein anfangen:** zuerst ein Gebiet mit einer Mission, die man ganz durchspielen kann. Erst wenn sie trägt, kommen weitere dazu.
8. **Prüfen und spielen:** `validate_draft` mit `level` gleich `full`, dann `preview_draft`. Der Nutzer spielt die Vorschau selbst, eine fehlerfreie Prüfung sagt nichts über den Spaß.
9. **Einreichen und veröffentlichen:** nur auf ausdrücklichen Wunsch. Das Gleiche gilt für Teilen und Sichtbarkeit.

Weicht der Bau vom Konzept ab, das Konzept nachziehen. Der nächste Agent liest dort nach.

## Fehlt ein Werkzeug

Ohne `save_concept` fehlt der Verbindung das Recht für Konzepte. Die App dann neu verbinden und das Recht bei der Zustimmung angekreuzt lassen. Bis dahin das Konzept im Chat abstimmen.

## Leitfäden verbessern

Stimmt eine Regel nicht oder fehlt eine, reicht `propose_guide_change` einen Vorschlag ein, wenn der Nutzer das möchte. Er wirkt erst, wenn der Betreiber ihn im Browser übernimmt. Den Stand zeigt `list_guide_proposals`.
', '', 'Questoria', 'browser', UTC_TIMESTAMP()),
('6c656974666164656e00000000000002', 1, 'Designregeln für Welten', 'Diese Regeln stammen aus dem, was Spieler an bisherigen Welten gestört oder begeistert hat. Zahlen und technische Grenzen stehen in `get_capabilities`.

## Missionen

- **Keine Mission aus einem einzelnen Rätsel.** Eine Mission erzählt etwas und hat mehrere Schritte: eine Idee sicher zeigen, steigern, überraschend drehen, abschließen.
- **Der Spaß kommt sofort.** Der Spieler tut etwas, bevor er viel lesen muss. Dialoge sind kurz.
- **Aufgaben gehören zur Szene.** Eine Rechnung öffnet das Schloss, das man gerade sieht. Eine Frage, die in jeder anderen Szene genauso stehen könnte, wirkt wie ein Formular.
- **Der Weg ist eindeutig.** Nach jedem Abschluss ist klar, wohin es geht. Niemand läuft auf Verdacht zurück, um den neuen Ort zu suchen.
- **Lernen ist möglich, nicht Pflicht.** Spiele zum Entspannen, für Geschick oder Strategie brauchen keine Frage.

## Belohnung und Basis

- **Keine Materialsperre ohne erreichbaren nächsten Zug.** Fehlt Material, gibt es dafür eine Mission oder ein Gebäude, das der Spieler jetzt schon nutzen kann, und der Text nennt es. Spiele den Weg vom ersten Start an in Gedanken durch.
- **Kein Warten am Anfang.** Die ersten Ausbauten gelingen mit dem, was die ersten Missionen geben.
- **Ausbau eröffnet etwas.** Ein Gebäude lohnt sich, wenn danach ein neuer Ort, eine neue Mission oder eine sichtbare Veränderung kommt, nicht nur eine höhere Zahl.
- **Es gibt immer ein Ziel, das man haben will,** und der Spieler kennt es.

## Bilder

- **Figuren passen in Licht und Größe zur Szene.** Gleiche Lichtrichtung, gleiche Farbstimmung, glaubwürdige Größe. Eine Figur, die wie ausgeschnitten davorsteht, zerstört das Bild.
- **Figuren sind vollständig im Bild,** nichts Wichtiges ist abgeschnitten.
- **Ein Stil für die ganze Welt.** Der Stilsatz aus `art_style` steht wörtlich in jedem Bildauftrag.
- **Karten bleiben sichtbar.** Orte so verteilen, dass ihre Markierungen weder das Motiv noch einander verdecken.

## Texte und Ton

- **Ortsnamen und Zahlen nur einmal nennen.** Steht der Name schon im Titel, wiederholen ihn Beschreibung und Dialog nicht. Kosten und Fortschritt zeigt das Spiel selbst.
- **Zahlen im Text stimmen mit der Welt überein.** Wer fünf Orte verspricht, zeigt fünf.
- **Hinweise sagen, was zu tun ist,** nicht nur, was fehlt.
- **Stimmen klingen lebendig.** Aufnahmen vor dem Einbau anhören, besonders Eigennamen.

## Eigenes statt Kopie

Ein Spielprinzip darf Vorbilder haben. Namen, Figuren, Bilder, Texte, Musik und Level sind eigene.
', '', 'Questoria', 'browser', UTC_TIMESTAMP()),
('6c656974666164656e00000000000003', 1, 'Vorlage für ein Spielkonzept', 'Kopiere die Gliederung in ein neues Konzept und fülle sie mit dem Nutzer. Was noch offen ist, kommt unter „Offene Fragen“, statt es zu erfinden. Kurz ist besser als vollständig.

```markdown
## Idee

Worum geht es, in zwei bis drei Sätzen? Für wen ist die Welt?

## Spielgefühl

Was tut der Spieler die meiste Zeit, und warum macht das Spaß? Welche Stimmung hat die Welt?

## Ablauf

Die ersten fünf Minuten Schritt für Schritt. Danach: Was kommt als Nächstes, worauf arbeitet der Spieler hin, wie endet die Welt?

## Orte

Je Ort: Name, Aussehen, was dort passiert, was ihn öffnet.

## Figuren

Je Figur: Name, Aussehen, Wesen, was sie will, wie sie spricht.

## Mechaniken

Nur Eventtypen aus get_capabilities. Je Mechanik: wo sie vorkommt und wie sie sich steigert.
Was die Engine noch nicht kann, gehört unter „Offene Fragen“.

## Bildstil

Ein englischer Satz. Er wird später als art_style wörtlich in jeden Bildauftrag übernommen.

## Asset-Bedarf

| Was | Wofür | Quelle | Urheber | Lizenz | Nötige Änderungen | Zielformat |
|---|---|---|---|---|---|---|

## Offene Fragen

Was muss der Nutzer entscheiden? Was ist noch ungeprüft?
```

## Zur Bedarfsliste

- Eine Zeile je Bild, Ton oder Modell. Erst suchen, dann selbst erzeugen: Der Leitfaden `asset-quellen` nennt erlaubte Lizenzen und geprüfte Quellen.
- Bei selbst erzeugten Medien steht unter Quelle das Werkzeug, Urheber und Lizenz entsprechend.
- Zielformate und Größen nennt `get_capabilities` mit `category` gleich `limits`.
- In der Recherche wird nur die Fundstelle festgehalten. Heruntergeladen und angepasst wird erst, wenn das Konzept steht.
', '', 'Questoria', 'browser', UTC_TIMESTAMP()),
('6c656974666164656e00000000000004', 1, 'Asset-Quellen und Lizenzen', '## Regeln

- **Freie Vorlagen anpassen,** statt von Grund auf zu bauen. Neu entsteht nur, was keine Vorlage hergibt.
- **Erlaubt sind CC0-1.0 und CC-BY-4.0.** Andere Lizenzen erst nach Freigabe durch den Betreiber.
- **Nur Kostenloses,** keine gekauften Pakete oder Abos.
- **Lizenz beim Anbieter lesen,** nicht aus einer Suche übernehmen. Bei Sammelseiten gilt die Angabe am einzelnen Stück.
- **Herkunft eintragen:** `origin` nennt Paket, Urheber und Quell-Link, `license` die Lizenz.
- **Je Welt möglichst wenige Paketfamilien,** damit der Stil zusammenhält.
- **Neue Quelle gefunden?** Mit gelesener Lizenz und Datum über `propose_guide_change` vorschlagen.

## Modelle, Texturen und Animationen

| Quelle | Inhalt | Lizenz | Kostenlos | Geprüft |
|---|---|---|---|---|
| [Quaternius: Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) | Skelett, etwa 13.000 Dreiecke; FBX, glTF | CC0-1.0 | nur zwei Superhero-Körper und sechs Haar- bzw. Bartteile; Teen und Regular kostenpflichtig | 23.12.2026 |
| [Quaternius: Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) | über 120 Bewegungen für ein gemeinsames Menschen-Skelett; FBX, GLB | CC0-1.0 | 43 Bewegungen; der [zweite Band](https://quaternius.itch.io/universal-animation-library-2) hat weitere 43, darunter Telefonieren im Stehen | 23.12.2026 |
| [Quaternius: Downtown City MegaKit](https://quaternius.com/packs/downtowncitymegakit.html) | Stadt-Baukasten im Stil Boston und New York; FBX, glTF | CC0-1.0 | 153 von über 300 Teilen: Fassaden, Fenster, Türen, Dächer, Straßen, drei fertige Häuser | 23.12.2026 |
| [Quaternius: Stylized Nature MegaKit](https://quaternius.com/packs/stylizednaturemegakit.html) | Bäume, Büsche, Gras, Blumen, Pilze, Felsen; FBX, glTF | CC0-1.0 | 68 von 116 Teilen | 23.12.2026 |
| [Quaternius: Cars](https://quaternius.com/packs/cars.html), Download über [itch.io](https://quaternius.itch.io/lowpoly-cars) | 7 Low-Poly-Autos samt Taxi und Polizei; FBX, OBJ, `.blend` | CC0-1.0 | alles | 23.12.2026 |
| [Quaternius: Ultimate Stylized Nature](https://quaternius.com/packs/ultimatestylizednature.html) | 63 Naturmodelle; FBX, OBJ, glTF, `.blend` | CC0-1.0 | alles; Texturen teils selbst zuweisen | 23.12.2026 |
| [Quaternius: Ultimate Buildings](https://quaternius.com/packs/ultimatetexturedbuildings.html) | Häuser mit einem bis sechs Stockwerken und Bauteile; FBX, OBJ, `.blend` | CC0-1.0 | alles; Texturen selbst zuweisen | 23.12.2026 |
| [KayKit: Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) | 5 Low-Poly-Figuren mit Skelett, Bewegungen und Texturen, über 25 Waffen und Zubehörteile; [weitere Pakete](https://kaylousberg.itch.io/) je Paket prüfen | CC0-1.0 | Grundfassung ja, Zusatzfiguren und `.blend` kostenpflichtig | 23.12.2026 |
| [Poly Haven](https://polyhaven.com/license) | Umgebungslicht-Bilder, Texturen, 3D-Modelle | CC0-1.0 | alles | 23.12.2026 |
| [ambientCG](https://docs.ambientcg.com/license/) | Materialien und Texturen | CC0-1.0 | alles | 23.12.2026, nur Lizenz |
| [Poly Pizza](https://poly.pizza/) | laut Anbieter über 10.800 Low-Poly-Modelle | je Modell verschieden, vor Nutzung am Modell lesen | ja | 23.12.2026 |
| [Sketchfab, freie Downloads](https://sketchfab.com/features/free-3d-models) | 3D-Modelle aller Art | je Modell verschieden; nur CC0 und CC-BY nehmen | nur die als herunterladbar markierten freien Modelle | 23.12.2026 |

Noch nicht geprüft, weil die Seiten automatisches Lesen ablehnen: [Kenney](https://kenney.nl/assets), [OpenGameArt](https://opengameart.org/content/faq).

## Musik und Geräusche

Standard ist die Erzeugung mit freien lokalen Modellen. Archive dienen als Ersatz, Online-Dienste nur für einzelne Stücke wie eine Titelmelodie. Ob eine Welt Musik oder Geräusche abspielen kann, zeigt `get_schema`.

### Archive

| Quelle | Inhalt | Lizenz | Zu beachten | Geprüft |
|---|---|---|---|---|
| [Freesound](https://freesound.org/help/faq/) | Geräusche von Nutzern | je Klang CC0, CC-BY oder CC-BY-NC | nur CC0 und CC-BY nehmen, CC-BY-Fassung am Klang lesen; Download mit Konto | 23.12.2026 |
| [Free Music Archive](https://freemusicarchive.org/License_Guide) | Musik | je Titel verschieden | nur CC0 und CC-BY nehmen | 23.12.2026 |
| [itch.io, CC0-Geräusche](https://itch.io/game-assets/assets-cc0/tag-sound-effects) | Geräuschpakete, etwa für Knöpfe und Umgebung | CC0-1.0 laut Ersteller | je Paketseite prüfen; einzelne Pakete sind KI-erzeugt | 23.12.2026 |
| [Sonniss GameAudioGDC](https://sonniss.com/gdc-bundle-license/) | große Geräuschsammlungen aus kommerziellen Bibliotheken | eigene Lizenz 2.0 | Spiele erlaubt, ohne Nennung; keine Weitergabe als Geräuschsammlung, kein KI-Training; braucht die Freigabe des Betreibers | 23.12.2026 |
| [Pixabay](https://pixabay.com/service/license-summary/) | Musik und Geräusche | Pixabay-Lizenz | keine Weitergabe der Datei allein; braucht die Freigabe des Betreibers | 23.12.2026, nur Kurzfassung |
| [Incompetech](https://incompetech.com/music/royalty-free/licenses/) | Musik | Creative Commons mit Namensnennung oder bezahlt | die Lizenzseite nennt die CC-Fassung nicht, vor Nutzung am Titel lesen | 23.12.2026 |

Nicht nutzbar oder ungeprüft: FreePD ist laut eigener Seite dauerhaft geschlossen. [Musopen](https://musopen.org/) und [Zapsplat](https://www.zapsplat.com/) lehnen automatisches Lesen ab, bei [Mixkit](https://mixkit.co/license/) ist der Lizenztext noch nicht gelesen. Kenneys Klangpakete (Interface Sounds, Music Jingles) erscheinen in der Websuche als CC0, die Seite selbst ist nicht gelesen.

### Lokale Modelle

| Modell | Kann | Lizenz | Zu beachten | Geprüft |
|---|---|---|---|---|
| [ACE-Step 1.5](https://huggingface.co/ACE-Step/Ace-Step1.5) | Musik, auch mit Gesang | MIT (Code und Gewichte) | kommerzielle Nutzung laut Modellkarte erlaubt; Grundfassung unter 4 GB, XL ab 12 GB mit Auslagern | 23.12.2026 |
| [Stable Audio 3 Medium](https://huggingface.co/stabilityai/stable-audio-3-medium) | Geräusche und Musik | [Stability AI Community License](https://stability.ai/license) | frei unter 1 Mio. USD Jahresumsatz, Ergebnisse gehören dem Nutzer; Zustimmung vor dem Download; enthaltene Gemma-Bedingungen nicht gelesen; Speicherbedarf nicht angegeben | 23.12.2026 |
| [MiniMax Music 3](https://huggingface.co/MiniMaxAI/MiniMax-Music3) | ganze Lieder | [MiniMax Community License](https://huggingface.co/MiniMaxAI/MiniMax-Music3/blob/main/LICENSE) | kommerziell nur mit sichtbarer Nennung; öffentlich als maschinell erzeugt kennzeichnen; etwa 8 GB mit Auslagern | 23.12.2026 |

### Online-Dienste (sparsam)

| Dienst | Nutzungsrecht | Kontingent | Geprüft |
|---|---|---|---|
| [Suno](https://suno.com/terms) | kostenlos nur privat und nicht kommerziell; kommerziell nur mit bezahltem Tarif und erlaubtem Download; Wasserzeichen nicht entfernen | laut [Preisseite](https://suno.com/pricing) kostenlos keine monatlichen Downloads, Pro 20 je Monat | 23.12.2026 |
| [Gemini (Lyria)](https://support.google.com/gemini/answer/16901237) | Google beansprucht kein Eigentum ([Bedingungen](https://policies.google.com/terms)), sagt aber keine kommerzielle Nutzung zu; nicht als menschengemacht ausgeben | kostenlos 30-Sekunden-Stücke, bis 3 Minuten mit Google-AI-Abo, Zahlen nicht genannt | 23.12.2026, Hilfeseite nur als Suchauszug |
', '', 'Questoria', 'browser', UTC_TIMESTAMP());
