# ADR-065 · Eine Stadt aus den Weltständen

**Angenommen am 29.12.2026.** Ergänzt [ADR-034](034-spielstand-und-konflikte.md), [ADR-052](052-stadtregeln.md) und [ADR-059](059-bauland-und-wachsende-stadt.md). Aus ADR-052 entfällt, dass Straßen der Welt und die letzte Straße an einem Gebäude liegen bleiben.

## Entscheidung

Jedes Spielerprofil hat genau eine Stadt. Sie ist kein eigenes Speicherdokument, sondern entsteht aus den Weltständen.

- **Jede Welt schreibt nur ihren eigenen Stand.** Gebäude, Rohstoffe, Produktion und Käufe bleiben dort, mit Koordinaten relativ zum Ursprung der Welt. Neu ist der Block `city`: der Ursprung auf der Stadtkarte (`origin`), verlegte Viertel (`shifts`) und eine Zusammenfassung für die anderen Welten (`share`).
- **`share` folgt jedem gelungenen Zug.** Sie nennt Land, verschlossene Viertel, Wasser, Straßen, belegte Flächen, Bewohner, Arbeitende und Freude in Stadtfeldern. Niemand rechnet sie nachträglich aus fremden Releases aus.
- **Die Nachbarschaft kommt aus den Regeln.** Das Journal legt die `share` der anderen Welten desselben Profils in `WorldRules.neighbourhood`, die Zugprüfung liest nur diese. Ohne Nachbarschaft gelten die bisherigen Regeln, auch die Grenze bei Spalte und Zeile 0.
- **Plätze vergibt `join_city`.** Die erste Welt bekommt (0,0), jede weitere einen kollisionsfreien Platz unmittelbar rechts neben allem Bekannten, mit gemeinsamer Kante auch bei versetztem Gelände. Bereits liegende Ursprünge bleiben unverändert. Der Zug lässt sich gefahrlos wiederholen.
- **Verbindungsgelände.** Die früheren zwei Felder Abstand (auch ein Feld breite Reste) zwischen vorhandenen Vierteln werden in passende Rechtecke mit Kaufangebot zerlegt. Das offene westliche bzw. nördliche Viertel hat Vorrang, sonst das offene gegenüberliegende. Andere Randstücke werden nach ADR-059 an den Grenzen bestehender Viertel zugeschnitten. Kein gekauftes Land, keine Straße, kein Gebäude rückt dafür weg. Der Preis eines Verbindungsstücks entspricht seinem Anteil an einem regulären Randstück, je Rohstoff aufgerundet; ohne eigene Expansionsregel lässt sich nur dieses einmalige Verbindungsgelände kostenlos erschließen. Es gibt keine künstliche verbindende Straße: Nach dem Kauf zieht der Spieler Straßen auf dem eigenen Land; echte Straßen beider Welten zählen zusammen. Ohne vollständige bekannte Nachbarschaft werden die neuen Angebote nicht gezeigt.
- **Bei Überschneidungen weicht die größere `world_id`.** Sie entstehen, wenn zwei Geräte offline Welten in die Stadt bringen. Liegt offenes Land auf offenem Land, rückt die ganze Welt. Trifft es nur ein verschlossenes Viertel, zieht dieses Viertel um, mit allem, was darin liegt.
- **`tidy_city` lagert nur ein.** Eigene Gebäude ohne Land oder auf Gebäuden einer Welt mit kleinerer Kennung wandern mit Stufe nach `stored`. Zentrale und Wahrzeichen bleiben stehen, ebenso ein Gebäude, dessen Vorrat das Lager nicht fasst.
- **Fehlt der Stand einer Welt, vergibt und räumt niemand Plätze.** Ist er nicht lesbar, lehnen `join_city` und `tidy_city` ab. Alles andere geht weiter, mit den Welten, die bekannt sind.
- **Gemeinsame Texturfamilie (30.12.2026).** Wiese, Wege/Pflaster, Wasser und Ufer stammen für die ganze Stadt aus derselben bevorzugten Welt, nicht aus den einzelnen Vierteln. Vorrang hat die vollständige Familie; bei Gleichstand die in mehreren Welten bytegleich vorhandene Familie (Release-Prüfsummen), dann eine Welt mit angelegtem Wasser, der feste Galaxieplatz und schließlich die Welt-ID. Ein neuer unvollständiger Testbezirk, der Karteneinstieg und die Grundstückslage entscheiden das nicht. Fehlt ein Bild oder lässt es sich nicht laden, wird je Material in derselben Reihenfolge stadtweit eine Ersatzquelle genommen; erst ohne Bild folgt die gemeinsame Ersatzfarbe. Das Raster beginnt bei (0,0), auch bei negativen Grundstückskoordinaten. Unter Gebäuden, auf Straßen, Brücken, Plätzen und an Ufern gelten dieselben Beläge; geschlossene Flächen werden aus diesen Bildern grau getönt. `grass` und nicht ausdrücklich bezeichnetes Land verwenden dieselbe Wiesentextur, `paved` den Straßenbelag. Wald, Sand, Schnee und Fels verwenden dieselbe Grundtextur in passender Tönung; Übergänge blenden die Textur statt einer deckenden Fläche. Die Geländegeometrie, Kultur der Gebäude, Eigentums- und Kaufgrenzen bleiben erhalten. Keine Änderung des Content- oder Spielstandsformats.
- **Jede Straße auf eigenem Land lässt sich entfernen**, auch eine aus dem Content. Der Stand merkt sich das in `removedRoads`, `lay_roads` stellt sie wieder her. Verliert ein Gebäude dadurch den Anschluss, wird bis dahin abgerechnet, danach ruht es.

Zustand 5 mit Weltfortschritt 4 führte die gemeinsame Stadt ein. Seit dem Verbindungsgelände schreibt der Browser Zustand 6 mit Weltfortschritt 5 und liest weiterhin 2 bis 6. Die Form bleibt unverändert; die Parzellen-ID `land:x:y:columns:rows:template` erlaubt jetzt auch negative Weltkoordinaten, die Vorlage 999 bezeichnet trockenes Verbindungsland. Der Server prüft Form und Menge und weist eine Rückstufung ab. Es gibt keine Tabellenmigration und keinen neuen Endpunkt.

## Alternativen

- **Eigenes Stadtdokument mit dem ganzen Wirtschaftsstand:** Verlangt die Migration jedes Spielstands, einen neuen Endpunkt und eine Buchung über zwei Dokumente bei jeder Missionsbelohnung.
- **Fremde Weltstände beim Prüfen selbst auswerten:** Bräuchte Release und Katalog jeder Welt, bevor ein Zug geprüft werden kann, auch beim Wiederholen offener Züge.
- **Bei Überschneidung weicht die jüngere Welt:** Zwei Geräte ohne Netz sind sich über die Reihenfolge nicht einig, über die Kennung immer.

## Konsequenzen

- Züge zweier Welten sind nicht gemeinsam atomar. Bis zum nächsten Abgleich kann eine Welt eine veraltete `share` sehen, `join_city` und `tidy_city` lösen das beim nächsten Öffnen auf.
- Wer `join_city` oder `tidy_city` auslöst, muss vorher die Stände aller Welten geladen haben.
- `share` kostet Platz im Weltstand. Der größte Stand der Sicherung vom 27.12.2026 wächst von 61.959 auf 63.321 Byte, eine künstliche Stadt mit 200 Gebäuden und 4096 Straßen auf 140.143 Byte. Die Grenze von 262.144 Byte bleibt.
- Eine noch zwischengespeicherte alte App kann einen Stand der Version 6 weder lesen noch überschreiben und fordert zum Neuladen auf.
- Backend und Frontend gehen gemeinsam hinaus, das Backend zuerst. Ein älteres Backend lehnt Version 6 ab.

## Verbindliches Architekturziel: gemeinsamer Strategie-/Städtebau-Kern (30.12.2026)

Die künftige generische Strategie-Engine baut auf der bestehenden Stadt auf; **nicht** zwei getrennte Gebäudesimulationen entwickeln. Die dauerhafte Stadt nutzt am Ende dieselben fachlichen Regelbausteine für Raster, Grundflächen, Platzierung, Belegung, Verkehrs-/Versorgungsnetze, Gebäudezustände, Ressourcenbuchung, Produktion, Bau und Ausbau wie konfigurierte Strategiepartien. Dasselbe gilt für geeignete Kamera-, Auswahl-, Planansicht-, Touch- und Präsentationsbausteine. Die vorhandenen unabhängigen kleinen Spielmechaniken bleiben eigenständig.

Der Zustand bleibt nach fachlichem Zweck getrennt: die persistente Stadt eines Spielerprofils nutzt die Weltstände, Herkunft und share nach dieser ADR; eine Partie hat ihren isolierten versionierten Zustand, ihr Datenregelwerk, deterministisches Journal und eigene Zeitskala. Es entsteht keine zweite permanente Stadt. Nur ein autorisiertes, servergeprüftes Partieergebnis schreibt definierte Gewinne über den vorhandenen Vergabeweg; freie Partiebestände werden niemals ungeprüft übertragen.

Vor jeder Strategie-Ausbaustufe vorhandene Stadt-/Kampf-/Save-Module prüfen, geeignete gemeinsame reine Regeln extrahieren, bestehende Stadt mit Adaptern auf denselben Kern führen und Rückwärtskompatibilität sichern. Erstes vollständiges Echtzeit-Szenario muss mindestens einen tatsächlichen Kernbaustein für Karte/Platzierung/Ressourcen gemeinsam nutzen. Keine bloße parallele Neuentwicklung mit späterem unverbindlichem Zusammenführungsversprechen. Keine Speicherformatänderung ohne getestete und versionierte Migration; frühere Stadtstände und Gebäude-IDs bleiben erhalten. Dieses Ziel beschreibt die künftige Strategie-Engine; es ist **noch keine** Behauptung, dass deren vollständige Simulation bereits existiert. Maßgeblich ist Strategie-Konzept v7 (14030d52f746e0414e4e886ffd5890f9), inklusive aller vorherigen Liefer- und Abnahmebedingungen.
