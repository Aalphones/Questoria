# Lane-Tower und Heldenteam: spielerisches Redesign

## Recherche (Primärquellen)
- [Plants vs. Zombies – offizielles EA-Handbuch](https://akamai.cdn.ea.com/eadownloads/u/f/manuals/GAME-PVZ/en_US_readme.html): feste Bahnen, Verteidiger mit eigenen Funktionen und Kosten, Vorratsaufbau, Wellen, letzte Abwehr. Daraus folgt eine sichtbare und verständliche taktische Verteidigung statt eines abstrakten Trefferzählers.
- [Plants vs. Zombies: Replanted – EA](https://www.ea.com/games/plants-vs-zombies/plants-vs-zombies-replanted): Bahnen bilden eine zusammenhängende Spielfläche, Hindernisse und Verteidigerauswahl variieren die Taktik; das Spielgeschehen muss auch ohne Zahlen lesbar sein.
- [PvZ3 TU2.0 – offizielle Entwicklungsnotizen](https://forums.ea.com/blog/plants-vs-zombies-game-info-hub-en/pvz3-state-of-the-lawn---title-update-2-0-tu2-0/13794780): klarere Schadensrückmeldung, taktische Zustände, schnellere Wellenübergänge und wertvolle Unterlagen machen Aktionsverlauf und Ursache sichtbar. Eigenständige Questoria-Gestaltung; kein Originalasset.
- [Star Wars: Galaxy of Heroes – StarWars.com](https://www.starwars.com/games-apps/star-wars-galaxy-of-heroes): cineastische rundenbasierte Kämpfe, komplementäre Teams und Charakterentwicklung. Questoria bindet das in seinen Weltbestand ein.
- [EA – Kit Reveal: Era of Rogue One](https://www.ea.com/games/starwars/galaxy-of-heroes/news/kit-reveal-era-of-rogue-one): temporäre Spezialeffekte, Auslöser, Abklingzeiten und verwertbare Schwachstellen erzeugen Teamdynamik. Questoria verwendet generische eigene Effekte, keine Figuren, Texte oder Werte des Vorbilds.
- [EA – Community Update: Overcharged](https://www.ea.com/games/starwars/galaxy-of-heroes/news/community-update-overcharged-era-arena-and-more): gut sichtbare Abklingzeiten und verfügbare Aktionen, erneuter Versuch ohne Wartezwang; nachvollziehbare Bedienung und Autoplay sind wichtiger als ein kleinteiliges Spielprotokoll.

## Tatsächliche Änderungen
**Lane-Tower:** Derselbe feste, deterministische 100-ms-Simulationskern, mit echten
persistierten Projektilobjekten, Bewegungssegmente prüfen den Treffer inklusive
Gegnerbewegung; ein näherer Gegner kann das Projektil abfangen. Gegner und
Verteidiger zeigen Lebensleisten, Treffer, Impulse, letzte Abwehr und erzeugten
Vorrat. Ein blinkender Bahnhinweis kündigt ankommende Wellen an. Legale
Platzierungsfelder werden hervorgehoben; Ressourcen als sichtbarer Abholknopf;
Cooldown-Leiste für gerade eingesetzte Einheiten. Portrait-Layout bleibt dieselbe
Bahnlogik in gedrehter Darstellung. Vorherige Speicherstände ohne projectiles
werden normalisiert. Das Feld ist auf 240 gleichzeitige Projektile begrenzt.

**Heldenteam:** Zusätzliche geschlossene Effekte: cleanse (Gift, Schwäche und
Entblößung entfernen), drain (Schaden mit Heilung um die Hälfte des verursachten
LP-Schadens), taunt (Einzelangriffe an das Ziel ziehen), expose (+30 % erlittener
Angriffsschaden), regenerate (8 % max LP pro eigenem Zug). Optional ignore_front
erlaubt zielgerichteten Fernangriff hinter die Vorderreihe, solange kein
Schutzruf aktiv ist. Gegner-KI und Autoplay bewerten Ziele und Effekte, z. B.
Heilung nach fehlenden LP, tödlichen Treffer, Gruppenheilung, Schwächung oder
Entblößung. Der gespeicherte Verlauf enthält weiterhin dieselben expliziten
Züge; neues visuelles Action-Frame und Effektdeltas werden deterministisch
abgeleitet, ohne doppelte Kampfbuchung. Die richtige Bewegung wird sofort
gesichert, die visuelle Aktion verhindert Folge-Eingaben bis zum freien Zug.
2× Tempo, Statussymbole mit Dauer, LP-/Schildbalken, Ziel-Vorschau, Bewegungs- und
Impulsanimationen. Eigene vorhandene Figuren-Sprites und optionaler
squad_battle.background; keine importierten Referenzspiel-Assets. RPG-Menü zeigt
Sammlungsfortschritt, nächste verfügbare Mission, Fragmentfortschritt und
Fähigkeitsbeschreibung aus demselben Regelmodul. Roster und Vergaben bleiben
der vorhandene versionierte Spielstand. Pause und reduzierte Bewegung bleiben
unterstützt.

## Mechanik-Labor (kurze Demonstrationen, keine neuen IDs)
Geprüfter veröffentlichten Stand: Welt afad30ecbd076d621f0ff47aed5ae097,
Release 6fde927d3975020f6d499abc04562c80. Missionen behalten vorhandene Karten,
Vergaben, Orte und Medien.
- Tower Defense, Mission 4ca071c60474147f09bbabec7c3eb8c3: 3 Bahnen und 7 Felder,
  Vorrat 70; Wellen bei Tick 30 und 110, erste 2 Wirbel auf Bahn 0 (12 Tick Abstand),
  zweite 2 Panzer auf Bahn 1 (22 Tick Abstand) plus 1 Wirbel auf Bahn 2.
  Wirbel LP18/Tempo8, Panzer LP26/Tempo6; Wasser auf Bahn1 Feld3 und blockiertes
  Feld auf Bahn2 Feld5, weiterhin Abholvorrat. So sind Auswahl, Ressourcen,
  Schuss und Wellen in ca. 20–40 Sekunden sichtbar, ohne langes Warten.
- Helden-Team & RPG, Mission 1401c436ffc7e756a2d14f1340625d1a: vorhandene zwei
  Wellen, Gegner-LP auf 54 und 60, einzigartige Geschwindigkeiten 17 und 21;
  Schild-Bot erhält Schutzruf, Heil-Bot Reinigung, Stern-Bot Energieentzug.
  Die neuen Optionen setzen ausgerolltes v2-Schema voraus. Vorhandene
  Figuren- und Skill-IDs beibehalten, neue Skills nur zusätzlich eintragen.
  Damit bleibt die Begegnung deutlich kürzer als ein reguläres RPG-Level.

## Grenzen
Die Live-Beispiele wurden nicht verändert. Es bleiben authored Wellenzeiten,
keine automatisch fortschreitenden Wellen, keine fremden markanten Charaktere,
kein 3D-Kampf und keine pro Figur erzeugte vollständige Sprite-Animation.
Neue Fähigkeiten sind optional, Alt-Inhalte und vorhandene explizite
Zugverläufe bleiben verwendbar. Die konkrete Dauer hängt von Auswahl und
Bedienung ab; technische Prüfungen ersetzen keine Spielabnahme.

### Truppmodule
Ein optionaler Katalog `troop_modules` ordnet der gesamten Bot-Gruppe einen fiktiven Energiemodul-Typ zu: Impuls, Blitz (häufigere kleinere Impulse), Kristallwelle (langsamere starke Pulse mit benachbartem Flächeneffekt). Ein Modulportal ersetzt eines der drei wählbaren Mengentore; beide Entscheidungsarten sind gleichwertige Alternativen. Flug- und Boden-Läufer sowie alte Truppkurse ohne Module bleiben unverändert. Module wechseln im deterministischen Simulationsschritt; unterwegs befindliche Impulse behalten ihren ursprünglich abgefeuerten Typ. Im HUD und auf dem Spielfeld ist das aktuelle Modul sichtbar.
