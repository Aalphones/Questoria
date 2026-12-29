# ADR-065 · Eine Stadt aus den Weltständen

**Angenommen am 29.12.2026.** Ergänzt [ADR-034](034-spielstand-und-konflikte.md), [ADR-052](052-stadtregeln.md) und [ADR-059](059-bauland-und-wachsende-stadt.md). Aus ADR-052 entfällt, dass Straßen der Welt und die letzte Straße an einem Gebäude liegen bleiben.

## Entscheidung

Jedes Spielerprofil hat genau eine Stadt. Sie ist kein eigenes Speicherdokument, sondern entsteht aus den Weltständen.

- **Jede Welt schreibt nur ihren eigenen Stand.** Gebäude, Rohstoffe, Produktion und Käufe bleiben dort, mit Koordinaten relativ zum Ursprung der Welt. Neu ist der Block `city`: der Ursprung auf der Stadtkarte (`origin`), verlegte Viertel (`shifts`) und eine Zusammenfassung für die anderen Welten (`share`).
- **`share` folgt jedem gelungenen Zug.** Sie nennt Land, verschlossene Viertel, Wasser, Straßen, belegte Flächen, Bewohner, Arbeitende und Freude in Stadtfeldern. Niemand rechnet sie nachträglich aus fremden Releases aus.
- **Die Nachbarschaft kommt aus den Regeln.** Das Journal legt die `share` der anderen Welten desselben Profils in `WorldRules.neighbourhood`, die Zugprüfung liest nur diese. Ohne Nachbarschaft gelten die bisherigen Regeln, auch die Grenze bei Spalte und Zeile 0.
- **Plätze vergibt `join_city`.** Die erste Welt bekommt (0,0), jede weitere den Platz rechts neben allem Bekannten mit zwei Feldern Abstand. Der Zug lässt sich gefahrlos wiederholen.
- **Bei Überschneidungen weicht die größere `world_id`.** Sie entstehen, wenn zwei Geräte offline Welten in die Stadt bringen. Liegt offenes Land auf offenem Land, rückt die ganze Welt. Trifft es nur ein verschlossenes Viertel, zieht dieses Viertel um, mit allem, was darin liegt.
- **`tidy_city` lagert nur ein.** Eigene Gebäude ohne Land oder auf Gebäuden einer Welt mit kleinerer Kennung wandern mit Stufe nach `stored`. Zentrale und Wahrzeichen bleiben stehen, ebenso ein Gebäude, dessen Vorrat das Lager nicht fasst.
- **Fehlt der Stand einer Welt, vergibt und räumt niemand Plätze.** Ist er nicht lesbar, lehnen `join_city` und `tidy_city` ab. Alles andere geht weiter, mit den Welten, die bekannt sind.
- **Jede Straße auf eigenem Land lässt sich entfernen**, auch eine aus dem Content. Der Stand merkt sich das in `removedRoads`, `lay_roads` stellt sie wieder her. Verliert ein Gebäude dadurch den Anschluss, wird bis dahin abgerechnet, danach ruht es.

Zustand 5 mit Weltfortschritt 4 trägt die neuen Felder. Der Browser liest 2 bis 5 und schreibt 5. Der Server prüft Form und Menge und weist wie bisher eine Rückstufung ab. Es gibt keine Tabellenmigration und keinen neuen Endpunkt.

## Alternativen

- **Eigenes Stadtdokument mit dem ganzen Wirtschaftsstand:** Verlangt die Migration jedes Spielstands, einen neuen Endpunkt und eine Buchung über zwei Dokumente bei jeder Missionsbelohnung.
- **Fremde Weltstände beim Prüfen selbst auswerten:** Bräuchte Release und Katalog jeder Welt, bevor ein Zug geprüft werden kann, auch beim Wiederholen offener Züge.
- **Bei Überschneidung weicht die jüngere Welt:** Zwei Geräte ohne Netz sind sich über die Reihenfolge nicht einig, über die Kennung immer.

## Konsequenzen

- Züge zweier Welten sind nicht gemeinsam atomar. Bis zum nächsten Abgleich kann eine Welt eine veraltete `share` sehen, `join_city` und `tidy_city` lösen das beim nächsten Öffnen auf.
- Wer `join_city` oder `tidy_city` auslöst, muss vorher die Stände aller Welten geladen haben.
- `share` kostet Platz im Weltstand. Der größte Stand der Sicherung vom 27.12.2026 wächst von 61.959 auf 63.321 Byte, eine künstliche Stadt mit 200 Gebäuden und 4096 Straßen auf 140.143 Byte. Die Grenze von 262.144 Byte bleibt.
- Eine noch zwischengespeicherte alte App kann einen Stand der Version 5 weder lesen noch überschreiben und fordert zum Neuladen auf.
- Backend und Frontend gehen gemeinsam hinaus, das Backend zuerst. Ein älteres Backend lehnt Version 5 ab.
