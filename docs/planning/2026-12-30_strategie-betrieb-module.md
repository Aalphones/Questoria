# Strategie: Betriebsmodule (V3/V5)

Der optionale Bereich `strategy_simulation.operations` erweitert dasselbe
Raster, dieselbe Spielzeit, dasselbe Journal und dieselben lokalen Lager.
Keine zweite Partie, keine neuen permanenten Ressourcen oder Migration
für alte Weltstände. Alle Einrichtungen sind austauschbare Creator-Daten,
die Referenzbeispiele sind keine Pflichtwelt.

**Implementierte Spielpfade:**

- **Personal:** individuelle Mitarbeiter, Rollen/Qualifikationen, Schichten
  und Pausen über Simulationszeit, Fahrt-/Wegezeit, Vergütung, Ermüdung,
  kostenpflichtige autorisierte Weiterbildung und manuelle Standortzuweisung.
  Eine deterministische, atomare Reservierung bindet eine Person jeweils
  nur an einen tatsächlichen Auftrag. Service, Produktion und Disposition
  verwenden dieselben Reservierungsfunktionen.
- **Disposition:** Freigabezeit, Frist, Priorität, Vorgänger, Rolle und
  Qualifikation, Werkzeug-/Materialescrow, Fahrzeugplätze, Anfahrt und
  Arbeit. Gruppen treffen sich am Einsatzfahrzeug, sitzen eindeutig auf
  diesem, steigen am Ziel aus und kehren nach dem Einsatz zurück. Manuell
  auslösen/abbrechen oder automatische Priorisierung. Ausfall pausiert
  gebundene Arbeit oder fordert per `replace_staff` eine vollständige
  gleichwertige Ersatzbesatzung an; ein Auftrag kann nicht dieselben Kräfte
  doppelt belegen. Manuelle Auswahl einzelner verfügbarer Kräfte und
  Dienstplan-Meter zeigen Bedarf, Planung, Präsenz und freie Kapazität.
- **Kalender:** Solo-Simulationszeit, Aufbau/Öffnung/Abbau/Nachbereitung,
  Wiederholungen, Vorbedingungen, flexible Verschiebung und sichtbarer
  Konflikt fester Termine. Kosten, Personal und Material atomar zu Beginn.
  Manuell verschieben oder absagen; visuelle Zeitachse mit geplanter Dauer
  und aktuellem Tick. Pausen und Laden führen keine Zeit nach.
- **Versorgung:** freie Medienkennung, Quellen, Speicher, Verbrauch,
  priorisierte Zuteilung über kapazitätsbegrenzte gerichtete oder
  bidirektionale Netze. Straßen-/Leistungsversorgung eines Gebäudes wird
  vom selben Zustand geprüft; bei fehlender Pflichtversorgung pausieren
  lokale Produktion, Betriebsaufträge und Produktfertigung. Spieler
  können Anschlüsse und Leitungen schalten. Überschuss lädt Speicher.
- **Transport:** wiederkehrende Stationsfolge, Rundkurs oder Pendelroute,
  optionale Wegpunkte, physische Rasterbewegung, Haltezeit,
  Abschnittsbelegung, reale Ladegrenze, Wartungszustand. Eingangslager
  wird beim Laden reserviert. Fracht liegt eindeutig auf dem Fahrzeug
  und wird am Ziel ein Mal deponiert. Service-Gastgruppen behalten ihre
  einzelnen IDs zwischen Warten, Einsteigen und Ankunft; aktive Buchungen
  lassen sich nicht doppelt zuweisen.
- **Filialen:** Gebäudegruppen als Standorte mit lokalen Beständen,
  Mietintervallen und Standortbudgets. Kosten und Umsätze je Standort,
  echter Transfer mit Fahrzeit statt fiktiver Verkauf zwischen Filialen;
  Standortfilter ändert nie die Simulationszeit.
- **Innenräume:** Grundrisse mit mehreren Ebenen, Eingängen, Türen,
  Wänden, Treppen, Möbelkatalog, Drehung und Bedienseite. Nutzung von
  Raster-/Platzierungsbausteinen. BFS prüft Wege zu jeder Möbel-Bedienseite
  und Tür, inkl. Treppen. Abgewiesener Umbau ändert weder Geld noch Möbel.
  Einzel- oder Gruppensitze atomar reservieren, Reinigung sperrt erneute
  Nutzung für die konfigurierte Zeit. Belegte/verschmutzte Möbel bleiben
  bis zur Freigabe unverändert. Bedienung über echte Grundrissfläche,
  Palette, Drehen und Vorschau.
- **Produktentwicklung:** dieselbe tatsächliche Angular-Komponente
  `assembly_composer` eingebettet; ihre Geometrie, Mengen, Metriken und
  Prüfregeln bleiben dieselben. Produkt-Entwurf wird ohne Materialkosten
  gesichert, Übernahme erzeugt die nächste Revision aus validierter
  Anordnung und Mengen. Zutatenliste wird aus allen tatsächlichen
  Teilinstanzen hergeleitet, einschließlich mehrfach gleicher Teile.
  Produktion reserviert reale Zutaten und Ausgangsraum, bindet Personal,
  pausiert bei Ausfall und erzeugt das Ergebnis einmalig. Laufende Aufträge
  behalten alte Revision und alten Preis. Verkauf verbraucht Ausgangsware
  und verbucht einmalig, Preisgrenzen kommen aus der Definition.

**Speicher/Aktionen:** `OperationsCommand` ist Teil des bestehenden
Strategiebefehlsjournals; unveränderter bestehender Spielstand ohne
`operations`; jede aktive Operation wird durch denselben Tick fortgeschrieben.
Escrow-Rückgabekapazität, Produkt-Ausgangsraum und Fahrzeugfracht zählen zum
bestehenden lokalen Lagerplatz. Die UI speichert über den vorhandenen
atomaren Checkpoint, auf Replay wird der gesamte logische Zustand geprüft.
Abbruch und Produktverkauf werden außerdem an eindeutige Auftrags-IDs und
Zustände geknüpft; keine freie vom Browser eingesandte Münzbilanz.

**MCP:** `get_schema(strategy_simulation,2)` enthält das neue
`strategy_operations_config` samt Beispieldatensatz `operations_lab`.
Autorenseitige PHP-Semantikprüfungen decken Referenzen, Zyklen,
Rollen, Warenkapazitäten, Wege-/Möbelkonflikte und Montage-Definitionen ab.
Betriebsziel `goal.kind=operations`: einzelne Aufgabe, Veranstaltung
oder Produktmenge, ohne Selektor alle Aufgaben.

**Technikproben:** `node tools/strategy/operations-probe.cjs` und
`php tools/strategy/operations-probe.php` prüfen echte integrierte Ticks,
Konkurrenz um einen Mitarbeiter, physisches Einsteigen/Fahren/Rückkehr,
feste/flexible Termine, Ausfall und Wiederanlauf, Mengen-/Geldbuchungen,
Doppelverkauf, alte Revisionen, Gruppenplätze/Reinigung,
Fracht-/Gastidentität, Speicher-Replay, fehlerhafte Autorenentwürfe und
ein erfolgreiches Betriebsziel.

**Grenzen dieses Moduls:** Die Fahrwege sind rasterbasierte Wegepunkte und
keine physisch interpolierten Höhen-/Kurvenschienen. Automatischer Schichtersatz ist optional für Einsatzaufträge, Kalender und
Produktion verfügbar (vollständige passende Gruppe oder unveränderte
Reservierung); Servicebuchungen pausieren bei fehlender Besatzung, sofern
deren Adapter keinen Wechsel vorsieht. Spezifische Übergabepuffer-Zeiten
werden noch nicht separat modelliert.
Der eingelagerte Entwurf lässt sich wieder öffnen, aber der gerade
unbestätigte Bearbeitungsschritt im offenen Composer wird nicht separat
pro Pinsel-/Drag-Geste journalisiert. Filialnachfrage ist Datenfeld,
vollständige eigenständige Filialleiter-/Marktanteils-/Franchise-KI benötigt
den übergreifenden Management-/Wirtschaftsverbund. Keine echten
10.000-Gäste- oder Smartphone-Benchmarks in diesem Modul; keine
manuelle Spielprüfung oder Prod-Veröffentlichung.
