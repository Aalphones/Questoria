# Mobile Stadtansicht: Gebäude trotz Überdeckung finden

## Offizielles Vorbild

InnoGames dokumentiert einen flachen Bau-Modus: Er blendet Gebäudegrafiken
aus und zeigt das Raster mit Straßenverbindungen und freien Flächen.
[Offizielle Ankündigung](https://us0.forgeofempires.com/page/media/news/introducing%3A%2Bbuilding%2Bflat%2Bmode%21/)
und [deutscher Kundensupport](https://support.innogames.com/kb/ForgeOfEmpires/de_DE/4287).
Die offizielle [Bauanleitung](https://support.innogames.com/kb/ForgeOfEmpires/de_DE/1358/Wie-kann-ich-Geb%C3%A4ude-in-meiner-Stadt-platzieren)
trennt Auswahl, Verschieben und Bestätigen; der
[Umbau-Modus](https://support.innogames.com/kb/ForgeOfEmpires/en_DK/1354/How-can-I-rebuild-my-city-With-the-Reconstruction-Mode)
erlaubt vorübergehendes Einlagern und erneutes Platzieren. Die folgenden
Zusatzschalter sind Questoria-eigene ergonomische Umsetzung, keine Behauptung,
dass Forge genau dieselbe Bedienung verwendet.

## Befund und Korrektur

Questoria besaß bereits einen flachen „Plan“ und eine Gebäudeliste.
Beide waren unter „Ansicht“ versteckt. Das Raster war nur im Bau-Modus
sichtbar, Planfüllungen überzeichneten die gewählte Grundfläche, und
Produktionsblasen konnten die Auswahl abfangen. Der alte Spritetreffer
lieferte ausschließlich das vorderste Bild, bei hohen Gebäuden sogar nur
Treffer in ihrer Grundfläche.

- Ständig erreichbare Plan-/Finden-/Zoom-/Fokus-Schalter, 44px Mindestgröße,
  sichere Bildschirmränder. Plan bleibt auch beim Platzieren verfügbar.
- Plan zeigt Raster, Kachelgrenzen und gewählte Grundfläche; Sammlungsblasen
  stören die Auswahl nicht. Die vorhandenen familienübergreifenden
  Bodentexturen und Stadtflächen bleiben unverändert.
- Illustrationsansicht ermittelt alle opaken Spritetreffer plus Grundflächen-
  gebäude. Bei Überdeckung bleibt die Wahl explizit: Foto, Name, Welt und
  Lage helfen beim Unterscheiden. Die Auswahl löst keinen Verschiebezug
  aus; im Plan bzw. über Finder und Mehrfachauswahl wird nicht automatisch
  abgeholt. Der bestehende normale Blickmodus und explizite Bau-/Umbau-
  und Abrissmodus bleiben erhalten.
- Suchbare Gebäudeliste und Viertelliste über Name, Welt und Zustand.
  Ausgewählte Gebäude lassen sich vergrößern und in den freien
  Bildschirmbereich holen. Bei normaler Auswahl zoomt die Kamera nur
  nötigenfalls heraus, um das Bild samt Dach über dem Infofenster zu zeigen.
- Anzahl der belegten Felder und ursprüngliche Sprite-Geometrie bleiben
  erhalten. Antippen statt präzisem Drag bewegt den Bau-Umriss; erst die
  separate Bestätigung baut wirklich. Mobile Bestätigungsleiste liegt
  in Daumennähe. Bestehende Regeln, Kosten, Produktion und Freischaltungen
  bleiben allein zuständig.

Keine Änderung am Spielstand, an der Stadtgeometrie, an Berechtigungen
oder an gemeinsamen Oberflächenfamilien. Bei extrem großen Bildern kann
der erlaubte Kamerazoom das Bild nicht vollständig verkleinern; dann hilft
die Planansicht. Technische Prüfung von Kamera-Fit und Trefferkandidaten,
Angular-Compiler und ESLint, keine manuellen Gerätetests.
