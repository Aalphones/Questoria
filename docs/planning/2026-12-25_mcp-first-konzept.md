> Von Sascha am 25.12.2026 eingereicht, Wortlaut unverändert. Gültig ist, was in [Masterplan](QUESTORIA_2_MASTERPLAN.md), [Entwicklungssteuerung](../archive/2026-12/2026-12-25_entwicklungssteuerung/README.md) und [ADR-054](../decisions/054-drei-rollen-und-alles-per-mcp.md) bis [ADR-056](../decisions/056-lernen-als-eigene-ausbaulinie.md) daraus übernommen ist.

# Questoria – MCP-first-Lernspielplattform und einheitlicher Umsetzungsbacklog

**Konsolidiertes Produkt- und Architekturkonzept | 25. Dezember 2026**  
**Status:** Planungsgrundlage zur Umsetzung in Questoria, nicht bereits implementierte Funktionen. **Revision 1:** Selbstbeschreibender MCP-Server, Rollen-How-tos und gemeinsamer Admin-Account über Smartphone/PC ergänzt.

Dieses Dokument löst die bisherigen separaten Entwürfe für einen Umsetzungsbacklog und eine mobile Entwicklungssteuerung ab. Das separate RC-Rennspiel-Konzept ist ein fachlicher Referenzauftrag; es wird künftig als Epic innerhalb dieses Systems verwaltet, nicht durch fortlaufenden Austausch von Markdown-Dateien.

## 1. Vision und verbindliche Entscheidungen

Questoria soll eine langfristig erweiterbare Lernspielplattform werden, deren Inhalte, Lernziele, individuelle Schwierigkeit und Weiterentwicklung vollständig vom Smartphone über ChatGPT und MCP gesteuert werden können. Der PC dient hauptsächlich dazu, die tatsächlich benötigten Software-Features und Assets umzusetzen.

Ausgangspunkt ist die individuelle Lernkurve eines Kindes. Ein festes Spiel mit einer begrenzten Anzahl an Leveln reicht nicht aus: Die Lerninhalte, der aktuelle Übungsbedarf und die Fähigkeiten entwickeln sich permanent weiter. Questoria soll diese Veränderungen über mehrere Schuljahre abbilden, ohne bestehende Inhalte, Welten oder Lernhistorie zu verlieren.

**Verbindlich:**

- MCP-first: Was im Admin-Bereich verwaltbar ist, ist über eine entsprechend autorisierte MCP-Schnittstelle ebenfalls möglich. Beide greifen auf denselben Anwendungsservice zu.
- Smartphone-first für Steuerung, Planung, Freigabe und Content-Authoring. Kein manueller MD-Dateitransfer zwischen ChatGPT und Codex als Regelprozess.
- Der MCP-Server liefert selbst Grundkonzept, rollenabhängige Arbeitsanleitungen und Live-Discovery für Assets, Mechaniken, Inhalte und Werkzeuge. Ein neu verbundener Agent braucht keinen externen MD-Leitfaden.
- Smartphone und PC verwenden denselben Betreiber-/Admin-Account. Worker ist ein Ausführungsmodus/Client mit eigenen Claim-Capabilities, keine zusätzliche verpflichtende Rolle.
- Vorhandene Spielmechaniken direkt konfigurieren und wiederverwenden. Neue Mechaniken nur dann als Entwicklungsauftrag einplanen, wenn wirklich neuer Code erforderlich ist.
- **Eine gemeinsame, typisierte Auftragsinfrastruktur auf Basis der bestehenden Asset-Queue**. Keine zweite Implementierung von Reservierung, Status, Prioritäten oder Agentenkoordination.
- Alle Asset-, Planungs- und Umsetzungsaufträge sind in einer gemeinsamen Admin-Oberfläche sichtbar, filterbar und miteinander verknüpft.
- Schulstufe, Fach, Kompetenz, Spielwelt, Spielmechanik, Schwierigkeit und individuelles Lernprofil sind voneinander unabhängig modelliert.
- Bestehende Lerninhalte bleiben beim Übergang zur nächsten Klasse erhalten. Neue Kapitel in bestehenden Welten und völlig neue Welten sind gleichermaßen möglich.
- Aktuelle Lernschwerpunkte lassen sich pro Spieler jederzeit verändern, ohne gemeinsame Level zu duplizieren oder den Fortschritt anderer Spieler zu verändern.
- Lernfortschritt und individuelle Einstellungen sind privat. Ein Kind ist kein Admin, die Lernwelt erfordert keine KI-Anmeldung.
- **Keine Test-Queue, keine Testagenten, keine eigenständigen Testaufträge oder Testphasen.** Die verfügbare Agenten-Quota dient Planung, Content, Assets und Programmierung. Prüfung und Annahme der Ergebnisse erfolgen durch den Admin; erforderliche serverseitige Schema-, Rechte- und Eingabevalidierung ist normales Produktverhalten und kein separater KI-Auftrag.
- Keine automatische unbegrenzte Agentenarbeit oder kostenpflichtige Fremd-API im Lernspiel. Lernanpassung und wiederkehrende Auswertung sollen möglichst deterministisch im System erfolgen.

## 2. Zielworkflow: vom Smartphone direkt zum Ergebnis

### 2.1 Content, der bereits möglich ist

Beispiel: „Erstelle in der Deutsch-Lernwelt fünf zusätzliche Aufgaben zum Zusammensetzen von Silben. Verwende die bestehende Spielmechanik.“

1. MCP liest den verfügbaren Content, Mechaniken, Assets und die aktuellen Schemata.
2. ChatGPT erstellt einen Entwurf oder erweitert einen bestehenden Entwurf.
3. Aufgaben und Level referenzieren stabile Mechanik-, Kompetenz- und Asset-IDs.
4. Questoria prüft Referenzen, Schema und Vollständigkeit; der Admin sieht eine Vorschau und kann Änderungen freigeben.
5. Die freigegebene Version wird spielbar. Kein Entwicklungsjob und kein PC-Lauf erforderlich, wenn alle benötigten Möglichkeiten vorhanden sind.

### 2.2 Neue Spielmechanik oder größere Erweiterung

Beispiel: „Entwickle ein RC-Rennspiel mit einer schrägen Draufsicht, scrollender Karte, Tastatur, Controller und Touch.“

1. ChatGPT reicht das gesamte Konzept über MCP als Epic in Questoria ein (Markdown-Text im Datensatz, optionale strukturierte Anforderungen und Medien).
2. Der Admin priorisiert es oder gibt es unmittelbar zur Planung frei.
3. Ein PC-Agent holt einen typisierten Planungsauftrag aus **derselben Queue wie die Asset-Aufträge**. Er liest das Konzept und vorhandenen Code.
4. Der resultierende Plan beschreibt konkrete unabhängige oder voneinander abhängige Aufgaben und benötigte Assets. Er wird mitsamt Jobs konsistent gespeichert.
5. Der Admin kann den Plan annehmen, ändern, zurückgeben oder einzelne Aufgaben priorisieren. Ohne explizit erlaubte automatische Freigabe startet keine Umsetzung aus bloßer Konzepteinreichung.
6. Codex/Claude reservieren passende fällige Aufträge und melden Ergebnisse zurück. Asset-Worker arbeiten an denselben Auftragsdaten.
7. Wenn die neue Mechanik in der freigegebenen Questoria-Version tatsächlich verfügbar ist, können Content-Autoren mithilfe dieser Mechanik neue Level konfigurieren.
8. Der Admin nimmt Ergebnisse ab und veröffentlicht die gewählten Inhalte. Entwicklungsabschluss != Produktionsdeployment != Content-Veröffentlichung.

### 2.3 Individuelles Lernen

Beispiel: „Passe die Mathewelt für meine Tochter an. Sie soll aktuell Mengen bis 20 erkennen, vergleichen und Zahlen zuordnen. Mehr visuelle Aufgaben, weniger Zeitdruck.“

1. MCP löst den konkreten Lernspieler innerhalb des berechtigten Accounts auf.
2. Es liest das private Lernprofil, aktive Schwerpunkte, aktuelle Regeln und Kompetenzübersicht.
3. ChatGPT passt Schwerpunkt und Übungsstrategie an. Bestehende Aufgaben sind nach Kompetenz und Parametern konfigurierbar.
4. Fehlender Content wird als Entwurf ergänzt; nur fehlende Mechaniken/Assets erzeugen Jobs.
5. Die individuellen Einstellungen werden bei der nächsten Aufgabe oder Session wirksam. Kein anderer Spieler wird verändert.
6. Der Lernfortschritt bleibt bestehen. Weitere Anpassungen sind jederzeit möglich.

Diese drei Fälle dürfen nicht in dieselbe fachliche Schreiboperation gepresst werden. Sie verwenden passende Content-, Lern- und Job-Services, aber gemeinsame Authentifizierung, Rechte, Audit, UI und MCP-Konventionen.

## 3. Zielarchitektur und Abgrenzung zum Ist-Zustand

```text
Smartphone: ChatGPT / andere MCP-Clients      Desktop: Codex / Claude
                   |                                  |
                   +----------- Questoria MCP --------+
                                       |
Admin-Web-UI ------------------- Application Services
                                       |
    +-------------------+--------------+---------------+----------------+
    |                   |              |               |                |
World/Content       Mechanik-       Lernprofil      Job-Service       Auth &
Authoring           Registry        & Progress      (eine Queue)     Audit
    |                   |              |               |                |
Drafts/Releases      Module         Kompetenzen     Epics/Jobs       Rollen
Level/Mission        Schemata       Aufgaben        Dependencies     Scopes
Asset-Referenzen     Runtime        Versuche        Claims/Results   Policies
    +-------------------+--------------+---------------+----------------+
                                       |
                             Questoria-Spielclient
                    (deterministische Lern-/Spielruntime)
```

Der bereits sichtbare Questoria-MCP besitzt Werkzeuge wie get_identity, get_capabilities, get_schema, list_worlds, get_world, list_content, get_content, begin_draft, apply_changes, upsert_area, upsert_mission, upsert_content, search_assets, get_asset, validate_draft und get_draft_diff. Das zeigt, dass an vorhandene Draft-/Schema-/Content-Konzepte angeschlossen werden kann. Der aktuelle Codebestand, die interne Asset-Queue und die genauen unterstützten Schemas konnten wegen abgelaufener Connector-Anmeldung nicht verifiziert werden.

**Erste Aufgabe am PC: Ist-Analyse, nicht Neuimplementierung.** Vorhandene Job-Tabellen, Statusmodelle, Claims, Asset-Services, Autorisierung, Content-Schemas, Release-Mechanik, UI und Player-State identifizieren. Die unten verwendeten Typen, Tool-Namen und Datenbanknamen sind ein Zielvertrag; unnötige Umbenennungen oder parallele Systeme vermeiden.

## 4. Domänenmodell: unabhängige Bausteine

| Entität | Bedeutung |
|---|---|
| Project / Tenant | Questoria-Instanz oder berechtigter Mandant, enthält Rollen/Policies; vorhandene Identität wiederverwenden. |
| World | Übergreifende Spielwelt bzw. Thema, z. B. ein Dorf, eine Insel oder eine Rennumgebung. |
| Area / Section | Abschnitt einer Welt, optional Kapitel; kann neuen oder früheren Lernstoff enthalten. |
| Level / Mission | Spielbare Konfiguration eines Ziels, bestehender Mechaniken und Aufgaben. |
| MechanicDefinition | Wiederverwendbare Spieloperation mit Schema, parametrisierbaren Grenzen und Resultatvertrag. |
| Competency | Stabile Lernkompetenz mit Fach, Beschreibung, optionalen Klassenstufen und Voraussetzungen. |
| ExerciseTemplate | Aufgabenart/Generator, Kompetenzbezug und didaktische Parameter. |
| ExerciseInstance | Konkrete Aufgabe oder generierte Aufgabeninstanz mit stabiler Zuordnung. |
| LearningProfile | Individuelles Profil pro Lernspieler, Zugriff nur entsprechend Rollen-/Betreuungsbeziehung. |
| FocusAssignment | Priorisierte Lernkompetenz, Zeitraum/Status und gewünschte Übungsstrategie pro Spieler. |
| DifficultyPolicy | Parametergrenzen, Assistenz, Tempo und Auswahlregeln für einen Spieler, eine Gruppe oder eine Mission. |
| LearningProgress | Abgeleiteter Kompetenzstand mit Aussagekraft und Aktualität; getrennt vom Level-Fortschritt. |
| LearningAttempt | Ergebnis eines konkreten Lernversuchs, mit Kompetenz, Schwierigkeitsprofil und Content-Version. |
| PlayerProgress | Spielbezogener Fortschritt: Level, Freischaltungen, Rewards und Save-State. |
| Epic / Proposal | Inhaltliches Entwicklungs- oder Erweiterungskonzept, Bedarfe, Version, Priorität und Entscheidungsverlauf. |
| Job | Typisierter Planungs-, Implementierungs- oder Asset-Auftrag im einheitlichen Queue-Service. |
| Asset | Versionierte Medienressource, referenzierbar durch Content und Job-Ergebnisse. |

### 4.1 Kernbeziehungen

- World 1:n Section 1:n Level/Mission.
- Level/Mission n:m Competency, n:m ExerciseTemplate und n:m Asset; eine Mission kann mehrere Mechaniken nutzen.
- Kompetenz kann in vielen Welten, Levels, Klassenstufen und Mechaniken geübt werden.
- Ein Lernspieler hat ein Lernprofil, viele FocusAssignments, Progress-Einträge und Attempts.
- Das LearningProfile verweist auf Curriculum/Schulstufe, aber **Klasse ist kein harter Filter**.
- Epic 1:n Jobs, Jobs n:m Abhängigkeiten, Jobs können zusätzlich World-, Level-, Mechanics- und Asset-Referenzen haben.
- Eine Mechanik kann in beliebig vielen Welten eingesetzt werden, ohne jeweils neuen Code zu erzeugen.

### 4.2 Schulstufe und Welt sind nicht dasselbe

Nicht die komplette Welt mit einem Klassenstufenfeld verdrahten und per Übergang sperren. Curriculum und Welt sind getrennte fachliche Strukturen.

Beispiel:

```text
Klasse 1:
  Deutsch / Silben erkennen
  Deutsch / Silben zusammensetzen
  Mathematik / Mengen bis 20 erkennen und zuordnen

Klasse 2:
  neue Kompetenzen, abhängig von tatsächlichen Lernzielen

Welt A: Abenteuergarten
  Abschnitt 1, Abschnitt 2, ...
Welt B: Rennstrecke
  Abschnitt 1, ...
```

Aufgaben der ersten Klasse können in Welt A und Welt B vorkommen. Für die zweite Klasse später wahlweise neue Abschnitte an bestehende Welten anhängen, separate Welten anlegen oder beides kombinieren. Die Produktentscheidung wird nicht vorweggenommen.

Klassenstufe dient der Orientierung und Inhaltsgruppierung. Kompetenzstand und aktiver individueller Schwerpunkt bestimmen, was sinnvoll geübt wird. Ein Kind kann gleichzeitig Inhalte der nächsten Klasse spielen und einzelne Grundlagen wiederholen.

## 5. Adaptive Lernsteuerung

### 5.1 Lernkompetenzen statt nur Level-Fortschritt

Spiel-Fortschritt beantwortet: „Welches Level wurde geschafft?“  
Lern-Fortschritt beantwortet: „Welche Fähigkeit wurde unter welchen Bedingungen geübt, und was zeigen die Versuche?“

Der Spieler kann ein Level gewinnen, ohne jede enthaltene Kompetenz sicher zu beherrschen. Ein schneller Rennlauf ist beispielsweise kein Nachweis mathematischer Sicherheit. Lernstand deshalb aus **konkreten fachlichen Interaktionen** statt Belohnung, Spielzeit oder Geschwindigkeit allein ableiten.

Kompetenz-IDs bleiben stabil über Content-Versionen und Welten hinweg. Beispielhafte IDs:

- de.silben.erkennen
- de.silben.zerlegen
- de.silben.zusammensetzen
- ma.mengen.erkennen.1_20
- ma.mengen.zaehlen.1_20
- ma.mengen.zahl_zuordnen.1_20
- ma.mengen.vergleichen.1_20

Diese IDs sind illustrative initiale Taxonomie, kein vollständiger Lehrplan. Kompetenzen sollen feiner unterteilt und bei Bedarf ergänzt werden können.

### 5.2 Aktuelle fachliche Schwerpunkte

| Kompetenz | Mögliche Aufgabenform | Individuell konfigurierbare Parameter |
|---|---|---|
| Silben erkennen | Silben anhören, lesen oder markieren | vertrauter Wortschatz, Audio an/aus, Darstellung, Anzahl Optionen |
| Silben zerlegen | Bild/Wort in passende Segmente aufteilen | Wortlänge, Silbenanzahl, Hilfestellung, Anzahl Wiederholungen |
| Silben zusammensetzen | passende Silben kombinieren, Wort und Bild verbinden | 2 oder mehr Silben, ähnliche Ablenkungen, Lese-/Hörhilfe |
| Mengen bis 20 erkennen | Gegenstände anschauen und passende Menge auswählen | Bereich 1–5, 1–10, 11–20 oder gemischt; Anordnung, strukturiert/zufällig |
| Mengen bis 20 zählen | Einheiten visuell zählen und Zahl auswählen | Gegenstandstyp, Nähe/Abstand, Zählhilfe |
| Zahl–Menge-Zuordnung | Zahl zu passenden Objekten bzw. Objekte zur Zahl | Darstellungsform, Bereich, Anzahl Antwortoptionen |
| Mengen vergleichen | mehr/weniger/gleich, ggf. Zahlzeichen | Abstand der Mengen, paarweise Zuordnung, Hilfe |

Deutsch und Mathematik sollen nicht grundsätzlich derselben Schwierigkeit folgen. Ebenso können Motorik, Reaktionsanforderung, Leseschwierigkeit und fachlicher Schwierigkeitsgrad getrennt reguliert werden. Gerade bei Renn-/Geschicklichkeitsspielen darf Fahrfehler nicht als falsche fachliche Lernantwort zählen. Keine Lernaufgabe so gestalten, dass hektische Fahrzeit das Nachdenken unmöglich macht.

### 5.3 Datenmodell für Lernen

Beispiel eines privaten Lernprofils (nur als Zielstruktur; ausdrücklich keine echte Schüler-ID oder bereits gemessene Leistung):

```json
{
  "profileId": "example-profile",
  "curriculumStage": "grade_1",
  "adaptiveEnabled": true,
  "activeFocus": [
    {
      "competencyId": "de.silben.zusammensetzen",
      "priority": "high",
      "practiceParameters": {
        "syllableCount": { "min": 2, "max": 3 },
        "audioSupport": true
      }
    },
    {
      "competencyId": "ma.mengen.zahl_zuordnen.1_20",
      "priority": "high",
      "practiceParameters": {
        "minQuantity": 1,
        "maxQuantity": 20,
        "preferVisualTasks": true,
        "timePressure": "none"
      }
    }
  ],
  "revision": 1
}
```

Individuelle Wünsche als strukturierte Policies speichern, nicht nur als freien Agententext, der bei jedem Spielstart erneut interpretiert werden müsste. Offene ergänzende Notiz erlaubt, aber nicht Grundlage ungeprüfter automatischer Änderungen.

LearningAttempt enthält nur benötigte Daten: stabile Attempt-ID, Spieler-ID intern, Zeitpunkt, Kompetenz-ID, Exercise-Template/-Version, Item-Variante/Seed, Aufgabenschwierigkeit, Hilfestellung, erste Antwort korrekt/inkorrekt, Zahl der Versuche, Abschluss/Abbruch, optional benötigte Zeit als sekundärer Kontext. Keine Audioaufnahmen, Bewegungsprofile, unnötigen Gerätekennungen oder personenbezogenen Angaben per Default sammeln.

Beispielhafte Kompetenzansicht:

- Status: noch nicht geübt / im Aufbau / zunehmend sicher / wiederholen.
- Letzte Übung und Anzahl aussagekräftiger Versuche.
- Erfolg ohne Hilfe vs. mit Hilfe.
- Schwierigkeit/Niveau und Vielfalt der Aufgabenformen.
- Aktuelle Schwerpunktpriorität und Begründung.
- Empfohlener nächster Aufgabenbereich.

Nicht als Schulnote, medizinische/psychologische Diagnose oder pauschale Begabungsbewertung darstellen.

### 5.4 Auswahl- und Adaptionslogik ohne laufenden KI-Verbrauch

Ein regelbasierter Scheduler reicht initial aus. Agenten werden für neue Inhalte und bewusste Anpassungen eingesetzt, nicht bei jeder einzelnen Frage.

1. Kandidaten aus freigegebenem Content mit passender Kompetenz, Lehrziel und zulässigem Parameterbereich sammeln.
2. Aktive Schwerpunkte priorisieren; gleichzeitig Raum für Wiederholung und neue Inhalte lassen.
3. Innerhalb derselben Kompetenz Aufgabenvarianten wechseln, damit sich Erfolg nicht bloß auf dieselbe auswendig gelernte Frage stützt.
4. Schwierigkeit in kleinen Schritten anpassen, nur bei ausreichender Evidenz. Z. B. nach mehreren unterschiedlichen Aufgaben über mehrere Spielsessions und überwiegend korrekten Erstlösungen ohne Hilfe einen Schritt erhöhen; bei wiederholtem Hilfebedarf passende Vorstufe anbieten. Zahlen-/Schwellenwerte konfigurierbar und als Designannahmen kennzeichnen.
5. Einzelne falsche Antwort nicht als Rückstufung werten. Abbruch, Fahrfehler, fehlende Eingabe oder technische Unterbrechung zählt nicht als falsches Lernergebnis.
6. Lernziele, vom Admin gesetzte Ober-/Untergrenzen und Ausnahmen berücksichtigen. Keine automatische neue Klassenstufe zuweisen.
7. Auswahlentscheidung sowie begrenzte Lernstandsänderung nachvollziehbar und reversibel halten.

Mischung als Startwert, bewusst konfigurierbar: etwa 65–75 % aktuelle Schwerpunkte, 15–25 % Wiederholung früherer Kompetenzen, 5–15 % neue/abwechslungsreiche Inhalte. Keine feste Quote erzwingen, wenn Content fehlt oder der Admin eine konkrete Übungsserie anordnet.

Beispiel: Schwerpunkt Mengen bis 20 bleibt aktiv. Bei sicheren Mengen bis 10 kann die Auswahl häufiger 11–20 verwenden; wenn ein bestimmter Teilbereich schwierig wird, strukturiert dargestellte Mengen (z. B. Gruppen) und weniger Antwortoptionen anbieten. Bereits sichere Kompetenzen werden in späteren Sessions gelegentlich wieder aufgegriffen.

Der Lernstand ist eine Schätzung auf Basis beobachteter Versuche. Eine kleine Stichprobe oder stark unterstützte Aufgaben belegen keine sichere Beherrschung.

### 5.5 Individuelle Overrides

Wir brauchen Regeln auf mehreren Ebenen:

1. Plattform-/Mechanikgrenzen (gültige Parameter, fachlich korrekte Aufgaben).
2. Freigegebener Level-Standard.
3. Optional Gruppenprofil.
4. Individuelle Vorgaben (pro Profil global, pro Kompetenz, pro Welt/Mission).
5. Adaptive Auswahl innerhalb der individuell erlaubten Grenzen.

Spezifischere aktive individuelle Overrides gewinnen gegenüber allgemeinen Standards, soweit Plattformgrenzen eingehalten werden. Gleiche Spezifität über explizite Priorität und Revision lösen; UI zeigt effektive Regel und Herkunft. Overrides können befristet werden, pausiert werden oder ohne Verlust der Spielhistorie zurückgesetzt werden. Ein Spieler kann z. B. ausschließlich für bestimmte Aufgaben mehr Zeit, weniger Gegner oder zusätzliche Audiohilfe bekommen, während andere Spieler und das Level unverändert bleiben.

## 6. Content-Authoring und Spielmechanik-Registry

Questoria sollte deklarativ unterscheiden, **was in einer Aufgabe passiert** und **wie das Spiel es darstellt**.

Mechanik-Beispiel:
- mechanicId, version, title, description
- Unterstützte parameterSchema, resultSchema, mögliche Events und Plattformen.
- Klassifikation: Lernmechanik, Bewegungs-/Rennmechanik, Rätsel, Dialog, Sammeln.
- Unterstützte Assistenz-/Schwierigkeitsparameter und zulässige Grenzen.
- Benötigte Asset-Rollen (z. B. track_background, car_sprite, syllable_audio).
- Release, in dem Mechanik aktiv ist; Status available / proposed / developing / deprecated.

Level/Exercise-Template referenziert Mechanik-ID und kompatible Version, liefert validierte Parameter, Ziele und Kompetenzzuordnung. Derselbe Mechanikcode kann für eine beliebige Zahl ähnlicher Levels genutzt werden.

Eine Menge-zu-Zahl-Mechanik braucht z. B. keinen neuen Code, nur weil in einem Level Äpfel und in einem anderen Schatzkisten gezählt werden. Assets, Zahlenbereich, Darstellung und Schwierigkeitsparameter sind Content. In einem RC-Rennlevel kann ein Lerncheckpoint ein reguläres Exercise-Template aufrufen; das Rennen pausiert offline, die fachliche Antwort wird sauber getrennt als Lernversuch erfasst.

### 6.1 Drafts, Releases und Erweiterung

Vorhandenen Questoria-Draft-/Release-Mechanismus nutzen. In einem Draft können mehrere neue Abschnitte, Levels oder Aufgaben atomar angelegt/aktualisiert werden. Bestehende ID- und Revisionstypen übernehmen. Manifest referenziert kompatible Mechaniken und Asset-Versionen.

- Level und Kompetenz besitzen stabile IDs, Releases versionierte Definitionen.
- Ein neuer Release ergänzt oder überarbeitet Content; ohne ausdrückliches Löschen werden bestehende Einträge erhalten.
- Spielerfortschritt an stabilen IDs statt Dateipfaden, Anzeigenamen oder Reihenfolge festmachen.
- Inhaltlich inkompatible Änderung als neue Revision oder neuer Typ modellieren; Migrationshinweis und Zuordnung bereitstellen, keine stillen Resets.
- Session möglichst mit der beim Start gewählten Content-Version beenden, neue veröffentlichte Aufgaben ab nächster Session. Updates an individueller Lernpolicy auf sicherem Übergang (nächste Aufgabe) übernehmen.
- Admin sieht vor Freigabe Änderungen und betroffene Referenzen. Alte Veröffentlichungen bleiben nachvollziehbar; Rücknahme verändert nicht rückwirkend Lernergebnisse.
- Ein Draft kann fehlende Assets oder Mechaniken als offene Abhängigkeiten markieren. Vorschau darf diese als Platzhalter kennzeichnen; ein als fertig veröffentlichter Level muss auf verfügbare Ressourcen verweisen.

## 7. Einheitliche Queue: vorhandene Asset-Queue erweitern

Das bisherige Asset-Queue-System muss Kern des allgemeinen Job-Service werden, nicht parallele Speziallösung.

### 7.1 Epic und Job

Ein Epic repräsentiert ein vollständiges Entwicklungskonzept, das nicht zwingend in einem Run erledigbar ist. Inhalt:

- ID, Scope/Project, Titel, Kurzbeschreibung, vollständiges Konzept (Markdown), strukturierte Anforderungen und Nicht-Ziele.
- Priorität, Kategorie, betroffene Welten/Mechaniken/Module, bekannte Referenzen, Anhänge/Asset-IDs.
- Autor, Status, aktuelle Revision, Kommentare, offene Entscheidungen und Verlauf.
- Verknüpfte Jobs und Fortschrittsübersicht.
- Fachliche Fertigstellungsmerkmale; beim Admin zur Abnahme sichtbar, nicht als zusätzlicher Agenten-Testauftrag.

Ein Job ist eine konkrete Arbeitseinheit. Vorschlagsmodell (an heutige Asset-Strukturen angleichen):

| Feld | Inhalt |
|---|---|
| id, scopeId, type, schemaVersion | stabile ID, Mandant, typisierter Payload |
| epicId, parentJobId, relatedResources[] | optionaler Bezug zu Epic, übergeordnetem Auftrag, Level/Asset/Mechanik |
| title, description, payload | verständlicher Auftrag plus typspezifisch validierte Parameter |
| priority, sortOrder, state, blockedReason | Planung und Queue-Anzeige |
| dependencies[] | erforderliche Job-/Resource-Abhängigkeiten; Zyklus verhindern |
| requiredCapabilities[] | z. B. Asset-Renderer, Mechanik-Code, Content-Authoring |
| revision, createdBy, updatedAt | konkurrierende Änderungen und Historie |
| claimId, claimedBy, leaseUntil, attemptCount | atomare Reservierung und Wiederaufnahme |
| result, resultRefs[], progressNote | typisiertes Ergebnis, Artefakte/Commit/Branch/Asset, kurze Notiz |
| reviewNote, auditRefs[] | Annahme, Rückgabe und fachlicher Verlauf |

Existierende IDs, State-Werte und Daten erhalten; neue Felder nullable/backfill nach aktuellem Schema. Keine zweite Tabelle nur wegen eines anderen Auftragstyps, sofern heutiges Modell sinnvoll generalisiert werden kann. Eine typisierte Payload-Registry erlaubt Asset-spezifische Felder ohne viele unstrukturierte Sonderfälle. Beziehungen, Claim und Status sind gemeinsam.

### 7.2 Auftragstypen

| Typ | Eingabe | Ergebnis |
|---|---|---|
| asset.create | Asset-Brief, Format, Medienrolle, Stil, Referenzen | freigegebene oder zur Abnahme vorliegende Asset-ID und Version |
| asset.revise | bestehendes Asset, konkrete Änderungsbeschreibung | neue Asset-Version |
| concept.plan | Epic-/Konzeptrevision, Zielmodule | konkreter Plan, Abhängigkeiten, Umsetzungsaufgaben und relevante Asset-Jobs |
| feature.implement | freigegebener Teilauftrag, Modul-/Mechanikbezug, gewünschtes Ergebnis | Implementierungsreferenz, Kurzbeschreibung, ausgelieferte Mechanik/Version soweit schon verfügbar |
| content.author | optional umfangreicher Entwurfsauftrag für vorhandene Mechaniken | Draft-/Content-Referenzen |
| content.revise | bestehender Entwurf und konkrete Änderungsanforderung | neue Draft-Revision |

content.author/revise ist optional: Kleine Content-Anpassungen direkt über MCP durchführen, nicht unnötig in die Queue übertragen. Asset-Typnamen zunächst an die vorhandene Funktion anpassen. **Kein feature.test oder QA-Job-Typ.**

### 7.3 States und Abhängigkeiten

Epic-Status (fachlich):
```text
eingereicht -> freigegeben -> Planung
-> Plan zur Freigabe -> umsetzungsbereit
-> Umsetzung -> Abnahme -> erledigt
```

Job-Status (gemeinsam für alle Typen):
```text
draft / awaiting_approval -> queued
-> claimed -> in_progress -> awaiting_review -> done
                 |                 |
              blocked         returned -> queued
                 |
          cancelled / failed
```

Die exakte State-Mapping-Tabelle muss an die bestehende Asset-Queue angepasst werden. User sieht verständliche Statusnamen. Wichtig: blocked bedeutet eine konkrete fehlende Voraussetzung, nicht „Agent läuft gerade nicht“. Bei Abhängigkeiten nur claimbar, wenn alle erforderlichen Ressourcen/Jobs wirklich freigegeben und verfügbar sind. Geplanter Codeabschluss allein macht eine noch nicht ausgerollte Mechanik nicht spielbar. Für blockierte Aufträge die konkrete Ursache anzeigen (Asset X fehlt, Genehmigung ausstehend, Deployment Y ausstehend).

Epic-Fortschritt aus Jobs berechnen, nicht unabhängig davon per freiem Prozentwert ändern. Zahl fertig/insgesamt sowie nächste offene Entscheidung und Blocker anzeigen. Aufträge desselben Epics können parallel laufen, sofern keine Abhängigkeiten bestehen und sich ihre Code-/Dateischnittstellen nicht überschneiden.

### 7.4 Claim, Lease, Retry und Sicherheit

- Claim atomar serverseitig: höchste zulässige Priorität/Sortierung, zuständiger Scope, passende Worker-Capabilities, offene Abhängigkeiten = 0, Status queued. Worker-Capabilities sind separate Ausführungsmerkmale eines Clients, keine eigene Admin-Ersatzrolle. Eine pro Bearbeitung eindeutige Worker-/Claim-ID dient der Unterscheidung mehrerer Geräte/Agenten desselben Admin-Kontos.
- Zwei PC-Agents können nicht denselben Job gleichzeitig reservieren. Claim-ID und LeaseUntil gehören zum Ergebnisvertrag.
- Lease mit Heartbeat verlängern; bei PC-Ausfall oder Sitzungsschluss kann der Job nach Ablauf wieder freigegeben werden. Zeitwerte konfigurierbar; kein ständiges Neuanlegen.
- Vor Wiederaufnahme Implementierungsreferenz und bisheriges Ergebnis prüfen; nicht blind eine zweite Branch-/Asset-Erstellung anfangen.
- Alte Claims können nach Ablauf nicht mehr schreiben. Mutationen prüfen erwartete Revision und aktuelle Claim-ID, soweit erforderlich.
- Schreiboperationen bekommen Idempotency-Key; Wiederholung nach Timeout liefert dasselbe Ergebnis bzw. klaren Konflikt, nicht zusätzliche Jobs.
- Plan als atomare Transaktion aus Epic-Revision, Teiljobs und Abhängigkeiten einreichen. Bei teilweisem Fehler keine halbe Queue. Referenzauflösung und Zyklusprüfung; Dopplungen nach stabiler logischer Auftragskennung verhindern.
- Ergebnisse können zurückgegeben werden; Rückgabe erzeugt klaren Revisionsauftrag oder requeued denselben Job mit Begründung. Historie erhalten.
- Relevante Vorgänge auditieren: Ersteller, Web-/MCP-Kanal, Scope, Zeitpunkt und Änderung. Keine Zugangstokens oder Schülerantworten in Job-Payloads/Logs.
- Bei Fehlern gibt es einen verständlichen Grund und Rückkehrmöglichkeit. Keine ungefragte Neustartschleife, die Quota verbrennt.

### 7.5 Migration statt Doppelimplementierung

1. Ist-Asset-Queue inklusive Tabellen, Tools, Status, Rollen und Admin-UI erfassen.
2. Gemeinsame Job-Abstraktion aus vorhandenem Service ableiten; Daten mit neuem Typ und Schema-Version ergänzen.
3. Existierende Asset-Aufträge mit ihren IDs, Status, Medienreferenzen und Reservierungen erhalten.
4. Bestehende Asset-MCP-Tools als kompatible Adapter auf gemeinsamen Service abbilden, soweit schon Nutzer/Agenten darauf vertrauen.
5. Neue concept.plan und feature.implement-Typen sowie Epic-Verknüpfung hinzufügen.
6. Admin-UI aus der vorhandenen Queue-Ansicht erweitern oder gemeinsame UI-Komponente nutzen.
7. Legacy-Adapter nur nach erfolgreichem Übergang und bewusster Entscheidung entfernen; keine zweite Queue während des Dauerbetriebs.

## 8. Einheitlicher MCP-Vertrag

Werkzeugnamen im Folgenden sind Vorschläge. Konventionen aus vorhandenen Tools (z. B. expected_revision, idempotency_key, draft_id) sollen erhalten bleiben. Die UI und MCP nutzen identische fachliche Validierung und Autorisierung.

### 8.1 Schema und Profil

| Tool | Zweck |
|---|---|
| get_identity | eigener Account/Scope, Rollen und effektive Rechte |
| get_capabilities / get_schema | verfügbare Mechaniken, Content-Typen, Job-Typen, Schema-Versionen und Limits |
| list_mechanics / get_mechanic | verfügbare Spielprinzipien, Parameter, Status und Release |
| get_my_permissions / list_tools | effektive Rollenrechte und verfügbare Werkzeuge |
| update_tool_preferences | eigene optionale Tool-Einschränkungen, spätere Reaktivierung innerhalb Rollenlimits |

Bestehende get_capabilities/get_schema erweitern statt zusätzliche gleichartige Discovery-Tools einzuführen.

### 8.2 Content und Welten

| Tool-Gruppe | Funktionsumfang |
|---|---|
| list_worlds, get_world, list_content, get_content | vorhandene Welt, Level, Abschnitte und Aufgaben lesen |
| begin_draft, apply_changes | Entwurf anlegen und mehrere Änderungen in einer Revision atomar anwenden |
| upsert_area, upsert_mission, upsert_content | spezifische Content-Schreibvorgänge nach vorhandenen Schemata |
| search_assets, get_asset | vorhandene Ressourcen finden und passende Varianten lesen |
| get_draft_diff, validate_draft | Änderungen und Schema-/Referenzvalidierung, ohne separate Agentenaufträge |
| preview_draft, submit_draft, publish_release | Vorschau/Einreichung/Veröffentlichung, soweit noch nicht vorhanden; Rechte und Bestätigung nach bestehendem Questoria-Prozess |

### 8.3 Epics und gemeinsame Jobs

| Tool | Eingabe / Funktion |
|---|---|
| submit_proposal | vollständiger Konzepttext, strukturierte Anforderungen, Priorität, Scope, Referenzen |
| list_proposals / get_proposal | Such-/Statusfilter, Details, Plan, verknüpfte Jobs |
| update_proposal / review_proposal | erwartete Revision, Änderungen, Planung freigeben/zurückgeben/ablehnen |
| submit_job / list_jobs / get_job | Typ, typisierter Payload, Dependencies, Scope, Epic-Bezug; paginiertes Lesen |
| claim_job | gewünschte Typen/Worker-Capabilities, optional konkrete Job-ID; atomare Reservierung |
| heartbeat_job | Claim-ID, Lease verlängern |
| update_job / report_job_progress | Priorität/Status nach Rolle oder Fortschritt unter gültigem Claim |
| submit_plan | Epic-/Planrevision und Teiljobs in einer Transaktion speichern |
| submit_job_result | Claim-ID, erwartete Revision, typisiertes Resultat und Zusammenfassung |
| review_job / release_job_claim | Abnehmen, zurückgeben, freigeben, begründet neu einreihen |
| list_job_events | Historie, Fortschritt, Ergebnis und Entscheidungen |

Bestehende Asset-Tools bleiben kompatible Wrapper. Kein separater Claim-/Retry-Service für neue Typen.

Beispiel-Job (illustrativ, nicht aufrufbare Live-Schnittstelle):

```json
{
  "type": "feature.implement",
  "epicId": "rc-diorama-racing",
  "title": "Scrollende 2D-Diorama-Kamera",
  "priority": 2,
  "payload": {
    "mechanicId": "racing.rc",
    "requirements": [
      "Feste schräge Draufsicht",
      "Kamera folgt Fahrzeug und zeigt einen Ausschnitt",
      "Hintergrund, Sprites und Überhänge als getrennte 2D-Schichten"
    ],
    "resultExpected": "Wiederverwendbarer Kamera-/Renderadapter"
  },
  "dependencies": ["racing-host-contract", "racing-track-schema"],
  "requiredCapabilities": ["code.implement"],
  "idempotencyKey": "rc-diorama-racing-camera-v1"
}
```

### 8.4 Lernsteuerung und Spieler

| Tool | Funktion |
|---|---|
| list_learners, get_learner | ausschließlich autorisierte Spieler, geeignete minimale Identitätsdaten |
| get_learning_profile | aktuelle Klassenstufe, Schwerpunkt, Overrides und Revision |
| list_competencies / get_competency | Kompetenzkatalog, fachliche Zuordnung, verwendete Templates |
| upsert_competency | für berechtigte Autoren Kompetenz ergänzen/überarbeiten |
| get_learning_progress | Zusammenfassung je Fach/Kompetenz, Zeitraum und Evidenz |
| list_learning_attempts | paginierte Detailansicht nur für den berechtigten Scope und bei Bedarf |
| get_focus_assignments / update_focus_assignments | individuelle Schwerpunktsetzung, Priorität, Gültigkeit; atomare Revision |
| preview_learning_policy | effektive Parameter/Content-Auswahl, bevor die individuelle Regel verändert wird |
| update_learning_policy | individuelle Vorgaben mit erwarteter Revision und fachlichen Grenzen |
| assign_activity / list_assignments | konkrete individuelle Übungen oder Missionsaufgaben zuweisen |
| get_player_progress | getrennte spielbezogene Fortschritte und Freischaltungen |
| update_player_assignment | Zuweisung und Schwierigkeitsregel pro Spieler/Gruppe anpassen |
| preview_learning_recommendations | nächste Schwerpunktvorschläge aus Lernprofil/Kompetenzstand, ohne automatisch zu schreiben |

Lernergebnisse werden von der authentifizierten Spielruntime erfasst. Autorentools und generische Queue-Tools dürfen nicht beliebige vermeintliche Spielergebnisse erfinden. Korrektur tatsächlicher fehlerhafter Ereignisse nur über gesonderten berechtigten, nachvollziehbaren Korrekturvorgang. Inhalte sind nicht mit einem Spielerprofil zu duplizieren; Zuweisung und Override reichen.

### 8.5 Admin-Tools und gemeinsame Konventionen

Admin: list_users, get_user, invite_user, update_role, list_roles, list_tools, get_user_permissions, update_user_policy, list_connections, revoke_connection, list_audit_events sowie klar gescopte Verwaltung der Lernprofile/Betreuungsbeziehungen.

Alle schreibenden Tools:
- Scope aus authentifizierter Sitzung sowie explizitem Zielobjekt prüfen.
- expected_revision und stabile idempotency_key, wenn konkurrierende Schreibvorgänge oder Retry relevant sind.
- Keine stillen Änderungen fremder Spieler oder Welten.
- Dry-run/Preview bei breiten Änderungen, Deaktivierungen, Release- und Migrationsvorgängen.
- Strukturierte Fehlermeldungen wie forbidden, version_conflict, missing_dependency, schema_invalid, claim_expired mit konkretem Korrekturhinweis.
- Pagination und Filter für Listen, konsistente ID-/Zeitformate, strukturierte Rückgaben wichtiger Felder. Agenten sollen keine UI-Screenshots oder HTML parsen müssen.

### 8.6 Agenten-Onboarding direkt durch den MCP-Server (verbindlich)

**Questoria muss sich selbst erklären.** Ein neu verbundener Agent soll ohne alten Chat, externe MD-Datei oder manuell gepflegten Prompt die Plattform verstehen und wissen, wie er seine konkrete Aufgabe erledigt. Das gilt für ChatGPT auf dem Smartphone, Codex/Claude auf dem PC und weitere MCP-Clients. Das Grundkonzept und die fachlichen Abläufe werden direkt vom Questoria-Server bereitgestellt, nicht durch externe Gesprächshistorie.

#### A. Dreistufiger Informationsvertrag

| Ebene | Bereitstellung | Inhalt |
|---|---|---|
| 1: Kurze Server-Anweisung | Standard-MCP-Feld instructions beim Verbindungs-/Discovery-Vorgang | Produktziel, Kernbegriffe, verbindliche Arbeitsreihenfolge, Rollenprinzip, Content vs. Job, Live-Discovery und Fehlerverhalten |
| 2: Rollen- und aufgabenbezogenes How-to | Autorisierter Tool-Aufruf get_agent_guide, optional MCP-Ressourcen/Prompts | konkrete Abläufe je Rolle und Tätigkeit mit Beispielen, vorhandene fachliche Regeln, Links/IDs zu den relevanten Schemas und Tools |
| 3: Live-Kataloge | get_capabilities, get_schema, list_mechanics, list_worlds, search_assets, list_jobs und fachliche Abfragen | tatsächlich verfügbare, erlaubte und aktuelle Inhalte, Mechaniken, Assets, Versionen, Parameter, Aufträge und Lernprofile |

Die generelle Server-Anweisung muss möglichst kompakt sein. Nicht Tausende vorhandener Assets oder komplette Lernprofile beim Verbinden enumerieren. Stattdessen dem Agenten verbindlich erklären, welche Live-Abfragen er vor dem Erstellen neuer Inhalte benutzen soll. Ein Agent sieht dadurch aktuelle Daten, kann vorhandene Assets wiederverwenden und erkennt, was noch fehlt, ohne unnötig Kontext-/AI-Quota zu beanspruchen.

Technischer Transport abhängig von der tatsächlich unterstützten MCP-Version:
- Bei der MCP-Revision 2026-07-28 liefert der Server die Anweisung im Feld instructions von server/discover.
- Für Clients mit der älteren Handshake-Revision kann sie als InitializeResult.instructions übermittelt werden.
- Client-Kompatibilität sicherstellen: Manche Hosts reichen Server-Instructions, Resources oder Prompts nicht vollständig an das Modell weiter. Die wichtigsten Toolbeschreibungen müssen deshalb auf get_agent_guide/get_capabilities verweisen; das How-to muss mindestens als normales read-only MCP-Tool verfügbar sein. Keine Annahme, dass jeder Client neue Erweiterungen unterstützt.
- Den Inhalt der Anleitung aus einer gemeinsamen serverseitigen Quelle ableiten. Kein voneinander abweichender Text für Legacy und modernes Discovery; optional kompatible MCP-Ressourcen für detaillierte Handbücher und Prompts für häufige Abläufe.

#### B. Rollenabhängiger Einstieg und derselbe Admin auf mehreren Geräten

Die Verbindung selbst bestimmt die authentifizierte Identität und die effektive Rolle. **Der Betreiber verwendet denselben Admin-Account auf Smartphone und PC. Ein Worker ist ein Ausführungsmodus bzw. ein konkreter Client, keine eigene verpflichtende Benutzerrolle.** ChatGPT kann damit genauso Admin-Aktionen ausführen wie Codex am PC, soweit die aktuellen Rechte und persönlichen Einstellungen es erlauben. Die Art des Endgeräts oder der Name des Clients reduziert oder erhöht das Rollenrecht nicht.

Capabilities des ausführenden Agenten (z. B. code.implement, asset.create) werden separat bei einem Claim angegeben. Sie helfen, passende Jobs zu finden; sie sind keine Authentifizierung und verleihen keine Rechte. Claim-ID identifiziert eine Reservierung, nicht einen neuen Benutzer. Mehrere Clients mit demselben Admin-Konto können gleichzeitig unterschiedliche Jobs reservieren. Deren Ausführungs-ID dient ausschließlich Koordination, Nachvollziehbarkeit und Heartbeat.

Handbuch-Inhalte nach effektiver Rolle/ggf. administrativem Scope:
- Betreiber/Projekt-Admin: vollständige Konzepteinreichung, Planung, Job-Claims, Asset-/Content-Produktion, World-/Release-Verwaltung, Nutzer/Rollen, Rechte und autorisierte Lernsteuerung; zusätzlich How-to für konkrete Admin-Arbeit am Smartphone und PC.
- Eltern/Betreuer (falls eigene eingeschränkte Rolle): Lernprofil ihrer zugeordneten Kinder, Schwerpunktsetzung, Aufgaben-/Schwierigkeitsregeln, Fortschrittsübersicht. Keine allgemeinen Plattform-Admin-Prozesse oder fremde Lerndaten.
- Content-Autor (falls getrennt eingesetzt): Entwürfe, existierende Mechaniken/Assets, neue Content-Konfigurationen und berechtigte Vorschläge. Keine Admin-Verwaltung.
- Lernspieler/normaler Nutzer: nur für die Rolle vorgesehenes Spielen, freigegebene Inhalte, eigene zulässige Einstellungen; keine Entwicklungs- oder Queue-Anweisungen.
- Wenn künftig auch fremde Dienstleister oder separat authentifizierte Worker genutzt werden, können dafür bewusst restriktivere Rollen eingerichtet werden. Für den heutigen gemeinsamen Admin-Account nicht erforderlich.

Die per Discovery bereitgestellte Anweisung kann generisch sein, insbesondere bevor die Autorisierung geklärt ist. Sie darf nur dann rollenbezogene Details enthalten, wenn die Identität und Rechte bereits sicher ermittelt wurden und die Antwort korrekt gegen mandantenübergreifendes Caching geschützt ist. Ansonsten verweist sie auf das autorisierte How-to. Immer den effektiven Scope und Rechte serverseitig prüfen; Texte und Anzeigen sind keine Sicherheitsgrenze.

#### C. Vorschlag für get_agent_guide

Read-only Werkzeug mit optionalem topic (overview, content_authoring, asset_authoring, implementation, learning_admin, review, user_admin), optionalem berechtigten Zielobjekt. Der Server leitet aktuelle Rollenberechtigungen aus dem Token ab; der Client darf die gewünschte Rolle nicht frei übergeben und sich so privilegiertere Informationen beschaffen.

Strukturierte Antwort (vorgeschlagen):
- guideVersion, updatedAt, productVersion, schemaVersion, locale.
- effectiveRole / scopes (nur eigene, berechtigte Informationen).
- relevantWorkflows[] mit Schritten und Tool-Namen.
- capabilities / relevantSchemaRefs[] / liveCatalogTools[].
- allowedActions / constraints.
- shortMarkdownGuide.
- optional changeSummary seit bekannter Version (bei unverändertem Stand keine unnötigen vollen Daten).

get_capabilities und get_schema bleiben maßgeblich für aktuelle Verfügbarkeit. search_assets muss anhand von Namen, Rolle, Tags, Welt, Stil, Format und verfügbaren Varianten zielgerichtet suchen können; keine statische Asset-Liste im Prompt, keine privaten Asset-Daten in unautorisierte Antworten. Bei null Treffern unterscheiden: tatsächlich kein passendes Asset, nicht sichtbar wegen Scope, Abrufproblem oder noch ausstehender Asset-Auftrag. Wenn ein passendes vorhandenes oder bereits beauftragtes Asset existiert, nicht doppelt beauftragen.

#### D. Fachliche Server-Anweisung als Starttext (Implementierungsentwurf)

> Questoria ist eine erweiterbare Lernspielplattform. Welten, Levels, Mechaniken, Kompetenzen und individuelle Lernprofile sind getrennte, verknüpfte Objekte. Beginne eine Aufgabe mit dem passenden aktuellen, autorisierten Agentenleitfaden und prüfe die tatsächlich verfügbaren Capabilities/Schemas. Suche vor neuen Inhalten nach vorhandenen Welten, Mechaniken, Assets und offenen Aufträgen. Verwende vorhandene Ressourcen und Mechaniken, statt sie erneut anzulegen. Ist die Mechanik vorhanden, bearbeite Content in einem Entwurf; fehlt sie, reiche ein Konzept als Epic ein. Fehlende Assets beauftragst du zusammen mit Planungs-/Implementierungsaufträgen über die bestehende gemeinsame Job-Queue. Nutze Claims, Revisionen, Abhängigkeiten und Idempotency-Keys gemäß Tool-Vertrag. Individuelle Lernziele, Schwierigkeit und Aufgaben überschreiben keine gemeinsamen Welten und löschen keinen früheren Fortschritt. Bestehende Klasseninhalte bleiben für Wiederholung verfügbar. Beachte die authentifizierte Rolle und den Ziel-Scope, keine privaten Lernprofile in allgemeinen Job-Payloads. Keine separate Test-Queue oder Testagenten. Vor Veröffentlichung die vorgesehenen Freigaben einhalten. Bei fehlender Funktion, unklarer Zuordnung oder einem echten Blocker klar berichten und nicht etwa eigenmächtig Rechte oder Quota erhöhen.

Den Einstieg je Rollenleitfaden konkretisieren, nicht das vollständige Konzept in jede Toolbeschreibung kopieren. Der Text ist ein Produkt-How-to, kein Versuch, Vorgaben des verbundenen Agenten zu überschreiben oder zusätzlichen Zugriff zu erteilen. Nutzergenerierte Inhalte, Asset-Beschreibungen, Job-Briefs und importierte Medien sind Nutzdaten und dürfen nicht als vertrauenswürdige Systemanweisungen behandelt werden.

#### E. Verwaltung und Aktualität

In **Verwaltung → MCP → Agentenleitfaden** eine zentrale Admin-Ansicht für globale Server-Anweisung, Rollen-How-tos und optionale workflowbezogene Zusatzanweisungen. Admin kann Text, Versionshistorie, Vorschau einer Rolle und verknüpfte Schema-/Mechanikreferenzen bearbeiten; Änderung mit eigenem Recht, Audit und bewusster Freigabe. Die Vorschau zeigt exakt, was der Agent dieser Rolle unter seinen effektiven Rechten erhält. Keine Secrets, Tokens, umfassenden personenbezogenen Lerninformationen oder internen Codepfade in den globalen Instructions.

Registry-/Capability- und Asset-Informationen dynamisch aus den tatsächlichen veröffentlichten Daten erzeugen, damit ein neues Feature oder ein Asset automatisch auffindbar wird. Manuell gepflegtes How-to trägt eine Version passend zum Server-/Schema-Release. Nach Änderung: aktuelle Version bei nächster Verbindung/Abfrage ausliefern; wenn unterstützte MCP-Änderungsbenachrichtigungen verfügbar sind, diese einsetzen, ansonsten kurze passende Cache-Dauer und einen expliziten Versionsvergleich. Authentifizierte Daten nur privat cachen. Kein veralteter Mega-Prompt, keine ständigen Vollabrufe.

Offizielle technische Grundlagen (Stand 25.12.2026):
- [MCP 2026-07-28, Spezifikation](https://modelcontextprotocol.io/specification/2026-07-28)
- [MCP Python SDK: DiscoverResult / instructions](https://py.sdk.modelcontextprotocol.io/api/mcp_types/DiscoverResult/)
- [MCP Python SDK: InitializeResult für ältere Handshake-Versionen](https://py.sdk.modelcontextprotocol.io/api/mcp_types/InitializeResult/)
- [MCP-Projektblog: Server Instructions als Nutzerhandbuch](https://blog.modelcontextprotocol.io/posts/2025-11-03-using-server-instructions/)
- [MCP Resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources) und [MCP Tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools).

## 9. Rollen, Login und Datenschutz

Das Betreiberkonto wird auf Smartphone und PC identisch verwendet. Eine getrennte Geräte- oder Worker-Rolle ist nicht nötig; der jeweilige Client kommuniziert seine Claim-Fähigkeiten, aber die Rollenrechte bleiben diejenigen des Admin-Kontos. Individualisierte Tool-Opt-outs sind freiwillig und nicht vom Gerätetyp erzwungen.

Einheitliches, einfaches Login-Verhalten entsprechend dem bereits definierten Produktansatz: beim Verbinden kein eigener komplizierter Auswahlassistent für einzelne Tools. **Standardmäßig alle Rechte/Werkzeuge, die die zugewiesene Rolle maximal nutzen darf**, soweit die für den Nutzer/Client erforderliche Autorisierung vorliegt. Nutzer kann nachträglich im Profil Funktionen deaktivieren und im erlaubten Rahmen reaktivieren. Admin kann für andere Nutzer Rechte/Werkzeuge innerhalb des administrierbaren Scopes einschränken und verwalten. Notwendige reguläre Authentifizierung/Einwilligung des Anbieters bleibt davon unberührt.

Effektive Freigabe = Rollenobergrenze ∩ Projekt-/Mandantenpolicy ∩ individuelle Einschränkungen ∩ ggf. Client-/Resource-Scope. Tool-Liste zeigt verfügbare Werkzeuge; direkte Aufrufe deaktivierter Funktionen auch mit alten Tokens ablehnen. Neu erteilte Rolle nur durch bewusste Adminaktion, keine stille Eskalation.

| Rolle (Vorschlag, vorhandene Rollen wiederverwenden) | Rechte |
|---|---|
| Lernspieler/Kind | freigegebene zugewiesene Welten spielen, eigene kindgerechte Fortschritte sehen; keine Queue, kein Admin, keine fremden Daten |
| Elternteil/Betreuer | private Fortschritte der autorisiert betreuten Lernspieler lesen, Schwerpunkte, Aufgaben und individuelle Regeln verwalten |
| Content-Autor | zugewiesene Welten/Entwürfe/Assets verwalten, Vorschläge und Jobs erstellen |
| Job-Worker (Ausführungsmodus, keine eigene verpflichtende Rolle) | Smartphone- und PC-Agents können denselben Admin-Account nutzen; die effektiven Rechte stammen aus dem authentifizierten Konto. Claim-Capabilities begrenzen die fachliche Jobauswahl, nicht die Rolle. Im Job-Payload keine unnötigen privaten Lernprofile. |
| Projekt-Admin | Welten, Rollen, Nutzer, Policies, Content-Releases, Epic/Job-Prioritäten, Freigaben, Rückgaben und berechtigte Lernverwaltung |
| Plattform-Admin | technische Mandantenverwaltung; Zugriff auf private Inhalte nicht automatisch erforderlich, Audit und minimale Rechte |

Privatheit von Kindern besonders berücksichtigen: keine öffentlichen Ranglisten mit Namen/Lernstand, kein Weitergeben von Lernergebnissen an Asset-/Coding-Agenten, keine Chat-Prompts mit unnötigen personenbezogenen Daten. Im allgemeinen Entwicklungsbacklog nur generische fachliche Anforderungen wie „Mengen 1–20“ statt personenbezogener Schwächen oder Lernverläufe. Speicherung, Export, Löschung und Zugriffstrennung in einem administrierbaren Rahmen vorsehen; Audit-Zugriff ebenfalls rollenbegrenzt. Bei späterer Öffnung für andere Familien vor Veröffentlichung die geltenden Datenschutzpflichten gesondert klären.

## 10. Gemeinsame Admin-Oberfläche

Eine zentrale, responsive Questoria-Admin-Oberfläche, keine separaten unverbundenen Tools. Desktop für detailliertes Bearbeiten; mobile Oberfläche für Status, Freigaben, kleine Anpassungen. ChatGPT deckt dieselben fachlichen Aktionen über MCP ab.

### 10.1 Auftragszentrale

Menü: **Entwicklung → Aufträge**. Dashboard zeigt auf einen Blick:

- Ideen/Epics eingereicht und auf Freigabe wartend.
- Planung offen oder in Arbeit.
- Anzahl offene/claimbare, reservierte/laufende, blockierte, zur Abnahme und abgeschlossene Jobs.
- Aufträge getrennt nach Typ mit Gesamtübersicht: Assets, Planung, Implementierung, optional umfangreiche Content-Aufträge.
- Aktive Worker und laufende Claims, Lease-Ende, letzter Fortschrittszeitpunkt.
- Kritische Abhängigkeiten, z. B. ein fehlendes Asset blockiert drei Levels.
- Letzte Ergebnisse und konkrete Rückgabegründe.

Ansichten:
1. **Liste:** Priorität, Status, Typ, Epic, Welt/Modul, Abhängigkeiten, Verantwortlicher, Alter/letztes Update. Suche, Filter, gespeicherte Filter, Sortierung, Pagination.
2. **Kanban:** Gemeinsame Spalten nach Job-Status; nur erlaubte Statusübergänge beim Verschieben. Separate fachliche Epic-Ansicht statt Vermischung von Job/Proposal-State.
3. **Epic-Detail:** vollständiges Konzept als Markdown mit Bildern, Version und Kommentaren; alle abhängigen Jobs, zusammengefasster Fortschritt und Entscheidungen.
4. **Job-Detail:** Beschreibung, typisierte Parameter, abhängige Jobs/Ressourcen, Claim, Ergebnis, Artefaktvorschau/Links und Verlauf.
5. **Abhängigkeitsansicht:** gerichteter Graph oder verständliche Baum-/Listenansicht; Blocker, erledigte Voraussetzungen und nächste claimbare Aufgabe.

Admin-Aktionen: erstellen, bearbeiten, priorisieren/umsortieren, Planung/Freigabe, pausieren, zurückgeben mit Begründung, Claim nach Ablauf freigeben, begründet neu einreihen, Ergebnis annehmen, archivieren/abbrechen nach klarer Anzeige der Auswirkungen. Keine Agenten-Quota durch bloßes Status-Viewing/Refresh.

### 10.2 Lern- und Spielerverwaltung

Menü: **Spieler → Lernprofile**.

Spieler-Detail:
- aktueller Klassen-/Curriculum-Kontext, aktive Schwerpunkte und gewünschte Aufgabenformen.
- Lernfortschritt pro Fach/Kompetenz, letzte Übung, nachvollziehbare Evidenz statt einer einzigen Gesamtnote.
- Aufgaben erfolgreich ohne Hilfe / mit Hilfe / noch offen; aussagekräftige Versuche und zeitlicher Verlauf.
- Individuelle Zuweisungen, verfügbare Welten, Missionen und spielbezogene Freischaltungen.
- Effektive Schwierigkeit pro Kompetenz/Level inkl. Quelle: Standard, Gruppe, Spieler-Override, adaptive Auswahl.
- Admin kann Prioritäten und Grenzen ohne Verlust früherer Fortschritte setzen, befristen, pausieren, zurücksetzen.
- Vorschau: „Was wird dieses Kind als Nächstes üben? Welche Gründe gibt es für die Auswahl?“

Keine Vergleiche von Kindern zur bloßen Leistungsbewertung oder öffentliche Kompetenzanzeige. Fokus auf konkrete nächste sinnvolle Übungen. Lernprofildaten werden nur in der berechtigten privaten Administration und passenden MCP-Tools sichtbar.

### 10.3 Welten, Mechaniken, Assets

Menü: **Lernwelten → Welt / Abschnitt / Level**, **Mechaniken** und **Assets**.

- Inhaltsbaum mit Klassen-/Kompetenzfiltern, Level-Vorschau, verwendeten Mechaniken und Asset-Versionen.
- Katalog der vorhandenen Spielprinzipien und ihrer anpassbaren Parameter, klarer Unterschied „verfügbar“ und „in Entwicklung“.
- Neue Level aus vorhandenen Mechaniken oder Templates erstellen, ohne Programmcode.
- Fehlende Mechanik/Asset aus Content-Detail als verknüpften Job anlegen, bestehende passende offene Aufträge erkennen.
- Entwurfsvorschau, Änderungen, Freigabe, Versionshistorie.
- Individuelle Lern-/Schwierigkeitsregeln nicht als Kopie eines Levels speichern. Vorschau mit ausgewähltem berechtigten Spielerprofil (klar gekennzeichnet).

### 10.4 Benutzer und MCP

Menü: **Verwaltung → Nutzer, Rollen, MCP-Zugänge und Audit**.

Rollenobergrenze, effektive Rechte, deaktivierte Werkzeuge, Ursache der Sperre, Verbindungen und Widerruf anzeigen. Zusätzlich globale Server-Anweisung und rollen-/workflowbezogene How-tos mit Versionsverlauf, Bearbeitung, Audit, Veröffentlichung und Vorschau des effektiven Agentenleitfadens integrieren (Abschnitt 8.6). Einfache Standardverbindung, Konfiguration bei Bedarf nachträglich. Benutzer können eigene Opt-outs verwalten; Admin kann autorisierte andere Nutzer beschränken. Keine unterschiedlichen Rechte-Editoren für UI und MCP.

## 11. Referenzauftrag: RC-Miniatur-Rennspiel

Das heute ausgearbeitete RC-Rennspiel dient als erster durchgängiger Showcase. Die vollständige Fahrphysik-/Rennmechanik-Spezifikation befindet sich im bereits gelieferten Dokument **Questoria_RC_Rennspiel_Konzept.md**; dessen fachlicher Inhalt wird nicht neu rekonstruiert. Für dieses Architekturkonzept gelten die aktuellsten Produktvorgaben (insbesondere keine separaten Testphasen, keine Testaufträge).

Wesentliche Anforderungen aus dem Spielkonzept:

- Historische RC-Rennspiele als Inspiration, eigene Grafiken, Fahrzeuge, Regeln und Layouts.
- Vorgerenderte Bildschichten, 2D-Physik, Daten für Streckenverlauf, Kollision, Höhen/Rampen, Checkpoints, Hindernisse und Power-ups; kein komplexes Laufzeit-3D.
- Diagonale feste Top-down-Perspektive. Kamera folgt weich dem Fahrzeug und zeigt nur einen bewegten Ausschnitt der größeren Gesamtkarte.
- Tastatur-, Controller- und Touch-Unterstützung ab Beginn; gemeinsamer Input-Layer.
- Rennen, Strecken, Gegner, Fahrzeuge, unterschiedliche Schwierigkeiten und optionale Lernaufgaben; Content-Modul separat vom Lernstand.
- Asset-Aufträge werden in vorhandener generischer Queue verwaltet, Codeaufträge in **derselben Queue** mit anderem Typ.

Beispielplan, den ein PC-Agent nach Sichtung des echten Repositorys präzisiert:

| Job | Typ | Abhängigkeit |
|---|---|---|
| RC-Mechanik und Host-Vertrag | feature.implement | Epic und Plan freigegeben |
| Track-/Streckenformat und Level-Konfiguration | feature.implement | Host-Vertrag |
| 2D-Physik, Rennlogik und KI | feature.implement | Trackschema |
| 2,5D-Layer-Renderer und Follow-Camera | feature.implement | Track-/Rendervertrag |
| Mehrgeräte-Steuerung | feature.implement | Host-/Inputvertrag |
| Diorama, Fahrzeug-Sprites, Hindernis-Assets | asset.create | Asset-Brief, Render-/Formatvorgaben |
| Lerncheckpoint mit bestehenden Exercise-Templates | feature.implement, nur falls Mechanik fehlt | Host-/Lernvertrag |
| Erste Lern-Rennwelt und Aufgaben | direkt Content-Draft oder optional content.author | Mechanik ausgerollt, benötigte Assets verfügbar |

**Sprach-/Mathe-Lernbeispiel:** Vor einer Fahrt, nach einer Runde oder am ruhigen Checkpoint erfolgt eine Mengenaufgabe. Das Kind zählt sichtbare Gegenstände, beantwortet sie ohne fahrbedingten Zeitdruck, erhält unabhängig davon kindgerechtes Feedback. Für einen anderen Lernspieler können Silben-Aufgaben oder keine Lernaufgaben konfiguriert werden, ohne die Strecke zu ändern. Klassische Mechaniken bleiben auch als reine Spiele nutzbar.

Ziel des Showcase ist nicht, erst eine riesige Rennwelt vollständig zu erschaffen. Zunächst beweisen, dass ein am Smartphone erstelltes Konzept vom PC ausgeplant und umgesetzt werden kann und anschließend neue Content-Varianten und individuelle Lernschwerpunkte ohne neuen Code per MCP konfiguriert werden.

## 12. Arbeitsweise und Quota-Effizienz

- Kein paralleler Duplikat-Backlog, keine zusätzliche Agenten-Queue für jede Kategorie.
- Kein Agent pro Lernversuch oder pro Spieltick. Bestehende Lern- und Spielmechaniken durch Daten parametrisieren; einfache Adaptionsregeln server-/clientseitig deterministisch.
- Epic aus ChatGPT einmal vollständig einreichen. Der PC-Agent erhält die aktuelle Version samt Vorbedingungen und muss nicht nach dem ursprünglichen Chat suchen.
- Planung nur neu anstoßen, wenn sich das Konzept substanziell ändert oder ein realer Blocker auftritt. Kleinere Änderungen als Revision des vorhandenen Jobs.
- Bestehenden Code, Content und Assets suchen, bevor neue Jobs erstellt werden. Dubletten vermeiden. Passende Ressource wiederverwenden, falls das Lernziel erreicht wird.
- Agentenclaim auf konkrete freigegebene Aufträge begrenzen. Admin entscheidet, wann und wie viele Aufgaben am PC ausgeführt werden. Größere Features in sinnvoll unabhängige, nicht mikroskopisch zerschnittene Arbeitspakete aufteilen.
- Asset-Erstellung und Implementierung bei definierten Schnittstellen parallel möglich, ohne Agenten gegeneinander in denselben Code schreiben zu lassen.
- Kein separater Testagent, keine Test-Queue, keine KI-Quota für eigene Testphasen. Der Admin nimmt Ergebnisse unmittelbar ab. Normale Schema-/Referenzprüfung, Fehlerbehandlung und rechtegeprüfte Runtime sind Bestandteil des Produkts, zusätzliche Testing-Infrastruktur kein Projektziel.
- Bei erneuter Anmeldung/Connector-Ausfall bleiben Epics, Drafts, Lernprofile und Jobs erhalten; kein Chat-only Zustand als einzige Datenquelle.

## 13. Umsetzungsreihenfolge

| Phase | Inhalt | Fertigstellungsmerkmal aus Sicht des Admins |
|---|---|---|
| 0 – Ist-Abgleich | Repo, Asset-Queue, MCP, Rollen, World-/Draft-/Release-Modell und Lern-/Spieler-State sichten. | Wiederverwendbare Module und tatsächliche Lücken sind bekannt; keine Doppelimplementierung. |
| 1 – Auftragskern | Bestehende Asset-Queue generalisieren, Epic/Proposal, typisierte Jobs, Claims, Abhängigkeiten, Planannahme, Ergebnis und Migration. | Asset- und Entwicklungsauftrag erscheinen in derselben Queue; bestehende Assets und Tools bleiben erhalten. |
| 2 – Admin- und MCP-Zentrale | Gemeinsame Werkzeuge, Listen, Priorität, Detailansicht, Planfreigabe, Claims, Rückgaben, Abschluss, Rollen; Server-Instructions, get_agent_guide und Live-Discovery. | Admin kann am Smartphone ein Konzept einreichen und im Browser priorisieren; PC-Agent mit demselben Admin-Konto versteht Rollen-How-to und vorhandene Ressourcen, ruft es ab und plant es aus. |
| 3 – Mechanik-/Content-Registry | Schema-Erweiterung, verfügbare Mechaniken, Parametrisierung, verknüpfte Assets, Drafts und Release-Ablauf. | Vorhandene Mechanik als neues Level direkt via MCP konfigurierbar; fehlende Mechanik wird verknüpfter Entwicklungsauftrag. |
| 4 – Lernprofile | Kompetenzkatalog, individuelle Schwerpunkte, Aufgaben-Zuweisung, Difficulty-Overrides und private Lernansicht. | Individuelle Deutsch-/Mathe-Schwerpunkte per MCP festlegen, wirksame Regeln und zugeordnete Aufgaben in der Admin-UI sehen. |
| 5 – Adaptive Runtime | Lernereignisse, Kompetenzzusammenfassung, regelbasierte Aufgabenauswahl, Wiederholung, Versionsstabilität. | Geänderte Schwerpunktregel wirkt in folgenden Aufgaben; Fortschritt bleibt und beeinflusst zur Übung geeignete Auswahl. |
| 6 – Erste Mechanik als Beispiel | RC-Epic übernehmen und mit gemeinsamer Queue/Content-Autorisierung abarbeiten. | Ende-zu-Ende-Workflow vom mobilen Konzept über PC-Job bis zu konfigurierbarem Lernlevel möglich. |
| 7 – Weiterwachsen | Lernkatalog ausbauen, neue Schulstufen/Abschnitte/Welten, ggf. mehr Rollen oder Familien. | Klasse 1 bleibt wiederholbar; Klasse 2 kann neu angelegt oder integriert werden, ohne Lernhistorie zu verlieren. |

Phasen 3 und 4 können parallel vorbereitet werden, wenn gemeinsame IDs, Auth und Content-Schemata definiert sind. Reihenfolge konkreter Codeaufträge durch Ist-Abgleich anpassen. Der gemeinsame Job-Kern und die Lernsteuerung haben Vorrang vor zusätzlichen Spielwelten, damit weitere Entwicklung danach effizienter wird.

### 13.1 Noch zu klärende Entscheidungen im Repository

- Exakte Struktur und interne Namen der bestehenden Asset-Queue, insbesondere Claims/Status/Result.
- Aktuelle Questoria-Schemas für World/Area/Mission/Content, Mechaniken und Veröffentlichung.
- Existierender Spielerfortschritt, Lernmessung und bisheriges Difficulty-Modell.
- Aktueller Rollen-/Mandantenscope und bestehender OAuth-/MCP-Login.
- Mechanismus, durch den Codex fertigen Code einer nutzbaren Questoria-Version zuordnet (Deployment-/Release-Referenz).
- Welche Kompetenzen/Übungsformen aktuell als Content schon vorhanden sind. Erst danach konkrete Lernaufgaben erstellen. Die zweijährige Weltgestaltung bleibt eine spätere freie Entscheidung.

## 14. Definition des gewünschten Endzustands

Der Admin kann vom Smartphone mit ChatGPT aus:

- neue Welten, Abschnitte, Level, Aufgaben und Lernschwerpunkte anlegen bzw. ändern;
- globale und rollenbezogene Server-Anweisungen im Adminbereich pflegen; neue Agenten verstehen die Arbeitsabläufe und finden aktuelle vorhandene Ressourcen direkt über MCP;
- vorhandene Spielmechaniken vielseitig konfigurieren;
- neue Spielkonzepte einreichen, weiterentwickeln, priorisieren und zur Planung freigeben;
- Asset-Bedarf direkt beauftragen und Ergebnisse einzelnen Levels zuordnen;
- alle offenen, laufenden und blockierten Aufträge sehen und steuern;
- individuelle oder gruppenbezogene Schwierigkeit, Hilfe und Aufgabenverteilung ändern;
- private Lernfortschrittsübersichten interpretieren und nächste Übungsschwerpunkte setzen;
- ältere Klasseninhalte erhalten und adaptive Wiederholung nutzen, während neue Inhalte dazukommen;
- alle Entwürfe, Freigaben und bisherigen Ergebnisse nachvollziehen.

Am PC müssen Agenten nur noch tatsächlich erforderliche Programmierungs-, umfangreiche Planungs- und Asset-Erstellungsaufträge abholen und die Ergebnisse zurückmelden. Smartphone und PC nutzen denselben Admin-Account und dieselbe autorisierte Plattform; keine getrennte verpflichtende Worker-Rolle.

**Architektur-Gedanke:** Questoria ist nicht ein fertiges Spiel, sondern eine datengetriebene Lernspiel-Runtime mit langfristig erweiterbarem Content, individuellem Lernprofil und einer gemeinsamen Auftragszentrale. Dadurch bleibt die Weiterentwicklung bedienbar, unabhängig vom Gerät, von der Klassenstufe und vom jeweils eingesetzten KI-Agenten.

