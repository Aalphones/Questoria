# Hero Collector Core — generisches Team-RPG für Questoria

**Stand 24.12.2026 · Konzeptvorschlag zur Freigabe, nicht begonnen.**
**Basis:** Ist-Stand `master`, Engine M3. Keine Änderung des laufenden Plans in [STATE.md](../../../STATE.md). Einordnung in die Roadmap nach dem [Spielausbau](../../archive/2026-12/2026-12-24_spielausbau/README.md) (M3b), der Rahmen, Weltkleid, Kräfte, Stadt und Klang liefert und dieses Konzept nicht enthält. Kein Ersatz für den geplanten frei steuerbaren 3D-Arenakampf M5a.
**Überschneidung:** [Last War als Spielprinzip](../../archive/2026-12/2026-12-22_oberflaeche-neu/FEEDBACK.md#last-war-als-spielprinzip) (vorgemerkt 23.12.2026) beschreibt ebenfalls Helden und Trupp, dort mit automatischem Kampf. Offene Punkte dazu stehen im [Feedback zur Neuplanung](../../archive/2026-12/2026-12-22_oberflaeche-neu/FEEDBACK.md#heldensammeln-als-team-rpg).

## Nachtrag 24.12.2026: Aufladbare Aktionen und Autoplay

Sascha, 24.12.2026: „Hast du auch direkt die aufladbaren aktionen die man manuell oder per autoplay auslösen kann während dem kampf direkt mit vorgesehen?“

Ergänzung zum Konzept: Figuren haben Aktionen, die sich im Kampf aufladen. Der Spieler löst sie selbst aus oder lässt das Autoplay sie auslösen. Beides gehört von Anfang an zum Kampf. Wo die folgenden Abschnitte den automatischen Kampf erst als Ausbau führen (§11, P6), gilt dieser Nachtrag.

Sascha, 24.12.2026: „Denk dran das sind die speziall angriffe der charaktere die von char zu char unterschiedlich sind. dadurch entsteht die team dynamik indem man spezialaktionen hat die synergien bilden“

Die aufladbaren Aktionen sind die Spezialangriffe der Figuren, und jede Figur hat ihren eigenen. Die Teamdynamik entsteht daraus, dass sich Spezialangriffe gegenseitig verstärken, etwa indem einer eine Lage schafft, die ein anderer ausnutzt (Beispiel, noch nicht festgelegt: betäuben, dann mehr Schaden gegen Betäubte). Diese Synergien gehören zum Kern und zum ersten Probestück, nicht erst zum Ausbau (§4, §11 P6).

Die in §6 vorgesehenen Effekte tragen das nur teilweise: Verteidigung senken oder Angriff erhöhen verstärkt fremde Treffer, ein Effekt, der auf einen bestimmten Zustand des Ziels reagiert, fehlt. Die in §5 skizzierte `hero_synergy` ist ein Teambonus nach Eigenschaften der Figuren und deckt das Zusammenspiel der Spezialangriffe nicht ab. Beides ist beim Kampfvertrag zu ergänzen, weiterhin als geschlossene Regeln ohne Creator-Code.

### Vorbild für die Tiefe einer Figur

Sascha, 24.12.2026: „Hier mal ahsoka aus swgoh damit du eine vorstellung bekommst was ich meine. https://swgoh.gg/units/ahsoka-tano/“

Die verlinkte Seite ließ sich nicht abrufen (HTTP 403). Die folgenden Punkte stammen aus einer [älteren Besprechung derselben Figur](https://playerassist.com/swgoh-ahsoka-tano-review/); der heutige Stand im Spiel kann davon abweichen. Übernommen wird nur das Spielprinzip, keine Namen, Texte, Werte oder Bilder.

| Baustein je Figur | Bei Ahsoka | Im Konzept unten |
|---|---|---|
| Grundangriff mit Nebenwirkung | heilt die Figur selbst, bei kritischem Treffer stärker | Grundangriff ohne Abklingzeit vorhanden; kritische Treffer ausgeschlossen (§6) |
| Spezialangriff mit Abklingzeit und Bedingung | 4 Züge; über halbem Leben des Ziels heilt er das ganze Team, darunter trifft er härter | Abklingzeit vorhanden, Wirkung mit Bedingung fehlt |
| Passive Eigenheit | starke Boni, die durch erlittene kritische Treffer einzeln verloren gehen und durch einen ausschaltenden Treffer zurückkommen | Passive erst nach eigener Auslöserregel (§5, §11 P6) |
| Anführerbonus | Verbündete bestimmter Gruppen weichen öfter aus; Ausweichen füllt die eigene Zugleiste | Anführer erst später (§3); Ausweichen und Zugleiste fehlen, die Zugfolge ist je Runde fest (§6) |

Für die Detailplanung offen:

- Entschieden (Sascha, 24.12.2026): Spezialangriffe laden über eine Wartezeit in Zügen wie beim Vorbild, ohne eigene Ladeleiste. Das entspricht den Abklingzeiten in §6.
- Wann eine geladene Aktion ausgelöst werden darf: nur im eigenen Zug der Figur oder jederzeit dazwischen.
- Ob Autoplay nur die Spezialangriffe auslöst oder den ganzen Kampf führt, und ob es je Kampf oder je Figur geschaltet wird.
- Restliche Wartezeit und Autoplay-Schalter gehören in den gespeicherten Kampfstand und in die Testvektoren.

## 1. Ziel und Produktentscheidung

Creator können in jeder Questoria-Welt ein vollständiges Heldensammel-RPG anbieten: Figuren gewinnen, individuell entwickeln, ein Team bilden, taktische Begegnungen gewinnen und mit deren Belohnungen die Geschichte und Basis weiterentwickeln. Das Genre ist die Inspiration; Regeln, Darstellung, Figuren, Texte und Assets sind eigenständig. Kein Nachbau eines bestimmten Spiels.

**Der Spielerloop:** Mission entdecken → Team vorbereiten → Begegnung spielen → Mission abschließen → garantierte Belohnungen erhalten → neue Figuren rekrutieren oder vorhandene verbessern → stärkere und andersartige Begegnungen erreichen.

Die Motivation ist nicht nur steigende Kampfkraft. Neue Figuren eröffnen neue Taktiken, Missionen erzählen die Geschichte dieser Figuren. Basis und Ökonomie bleiben Teil derselben Welt. Die Welt bestimmt, ob sie dieses System überhaupt benutzt. Lernen kann optional in vorausgehenden oder folgenden Events erfolgen; die Kampfrunde wird nicht zwangsweise zum Quiz.

| Questoria liefert | Creator liefert |
|---|---|
| Sammlung, Rekrutierung, Training, Rang, Teamverwaltung | Figuren, Rollen, Namen, Tags, Porträts, Sprites |
| Deterministische taktische Kampfregeln, KI, Darstellung, Ergebnis | Fähigkeiten aus erlaubten Effektbausteinen, Gegner, Begegnungen |
| Kostenprüfung, Belohnung, Spielstand, Wiederaufnahme | Kosten, Wachstumstabellen, Belohnungspakete, Freischaltbedingungen |
| Schemata, Referenzprüfung, Vorschau, Veröffentlichung | Missionen, Gebiete, Story und Bildstil |

**Nicht-Ziel:** Eine weitere App, eine zweite Mission Engine, neue Gameplay-REST-Endpunkte, fremder Spielcode aus Content, globale PvP-Wirtschaft oder ein verpflichtendes Gacha-System. Keine Echtzeitsteuerung im ersten Slice, keine 3D-Pflicht.

## 2. Anschluss an den realen Bestand

| Bestand (gelesener Repo-Stand) | Erweiterung |
|---|---|
| [ADR-004](../../decisions/004-event-engine.md), [AGENTS.md](../../../AGENTS.md), `features/episode/event-type-map.ts` | `squad_battle` als Event mit eigener Komponente und Guard; kein Sonderfall-Switch im Ablauf |
| `models/world-progress.types.ts` / `WorldProgress` | Optionaler versionierter Heldenbestand pro Profil und Welt |
| `services/world-actions.ts`, [ADR-034](../../decisions/034-spielstand-und-konflikte.md) | Heldenaktionen als typisierte, atomare Reducer-Aktionen im vorhandenen Journal |
| `services/catalog.rules.ts`, `WorldRules`, [ADR-037](../../decisions/037-katalog-und-spielerprojektion.md) | Heldenkatalog des gebundenen Releases in reine Regeln überführen; Switch-Kompatibilität erweitern |
| `services/reward.rules.ts`, `mission-result.ts`, [ADR-035](../../decisions/035-missionsergebnis-und-vergabe.md) | Fragmente, Training und Materialien über vorhandene Pakete; typisiertes Kampfergebnis als Missionsziel |
| `features/cards/`, `worldProgress.cards` | Optionaler Link zwischen Figur und Sammelkarte; bestehende Trophäenhalle und Druck bleiben unverändert |
| `features/base/`, `economy.rules.ts`, `progression.rules.ts`, [ADR-036](../../decisions/036-basis-und-produktion.md), [ADR-041](../../decisions/041-erreichbarkeit-und-community-vertrag.md) | Vorhandene Ressourcen, Lager, Gebäudestufen und Missionszugänge; optionales Training an eine bereits gebaute Einrichtung binden |
| `EpisodeRun`, `RunStoreService`, `StepState.interaction` | Kampfsitzung im aktuellen Missionsschritt speichern; vorhandenen Mechanismus erweitern, nicht parallel persistieren |
| [ADR-038](../../decisions/038-datenpools-und-dynamische-felder.md), [ADR-040](../../decisions/040-dynamische-vergaben-und-bildebenen.md) | Spätere freigegebene Begegnungsvariation aus Datenpools; keine Ausdrücke oder Spielstandzugriffe in Bindungen |
| `data/_authoring/schemas/v2/`, `backend/src/Mcp/ContentSchemaCatalog.php` | Neue Schemafassung, Autorenvalidierung, Mechanics Guide und Capability-Angebot erst bei spielbarer Implementierung |

Der derzeitige Client vertrauenswürdiger Einzelspieler ist eine bewusste Grenze: PHP prüft Form, Release, Zugriff und Revision, nicht den Kampf. Das Journal verhindert unbeabsichtigte Doppelbuchungen und Konflikte, nicht Manipulation durch einen veränderten Client. Öffentliche Ranglisten, Handel und kontenübergreifende Wettkämpfe sind damit **nicht** Teil dieses Vertrages.

## 3. Spielgefühl und Bedienung

- Ein Charakter ist eine spielbare Einheit, keine bloße Bildkarte. Sein Steckbrief erklärt Rolle, aktuelle Werte und nächstes erreichbares Upgrade.
- Die Sammlung zeigt bereits gewonnene Figuren und erreichbare unbekannte/gesperrte Figuren nach Weltregeln. Herkunft eines Fragments und Kosten des nächsten Schrittes sind sichtbar.
- Teamaufstellung: 1–5 Einheiten, je Begegnung begrenzbar; der produktive Standard für umfangreiche Kämpfe ist fünf. Ein ursprünglicher Spielslice beginnt mit drei. Frontpositionen beeinflussen das Anvisieren. Keine Pflichtquoten bestimmter Rollen.
- Ein Kampf beginnt mit einer verständlichen Gegnervorschau, Ziel und Team. Der Spieler entscheidet pro eigenem Zug über Fähigkeit und gültiges Ziel. Die KI entscheidet der Reihe nach für Gegner.
- Kampfanzeige: Porträt oder Sprite, Lebenspunkte/Schild, Status mit Text und verbleibender Dauer, Zugfolge, gewählte Figur, zwei bis vier klar beschriftete Aktionen, Wirkungsvorschau, Pause und Abbruch. Erfolg und Niederlage haben verständliche Gründe. Keine Textwand und kein Kampfkraftwert als Ersatz für Taktik.
- Kurze Animationen unterstützen Aktionen, sind nicht die Uhr des Regelkerns. Bedienung und Züge funktionieren auch bei Ton aus, ohne Bilder, mit reduzierter Bewegung, Tastatur, Maus und Touch. Keine Zeitgrenze für Eingaben.
- Nach Niederlage kann der Spieler ohne Gebühr erneut antreten oder abbrechen und Team/Training anpassen. Kein Verlust vorhandener Figuren oder Materialien, keine irreversible Sperre. Standardmäßig volle Gesundheit bei jeder neuen Begegnung, Zustand nur innerhalb deklarierter Gegnerwellen fortführen.

### Rollen

`tank` schützt, `attacker` verursacht Schaden, `healer` heilt, `support` stärkt, `controller` stört. Strategie ergibt sich aus Fähigkeiten und Tags, **nicht** aus hart kodierten Sonderregeln je Rolle. Anführer ist später eine Teamfunktion, keine exklusive Rolle. Bis zu fünf Front-/Hinterplätze (2/3 für volle Formation; für kleinere Teams passende Teilmenge).

## 4. Besitz, Wirtschaft und Progression

Scope: **Profil × Welt**. Zwei Profile teilen keine Bestände, zwei unabhängige Welten keine Figuren, Rechnungen oder Releases. Eine Galaxie-Ansicht darf später zugängliche Sammlungen anzeigen, aber keine Weltbestände zusammenführen. Crossover erfordert eine eigene Entscheidung über Rechte, Medien, IDs, Release-Abhängigkeit, Widerruf und Balancing; nicht heimlich über globale IDs.

| System | MVP-Regel |
|---|---|
| Freischaltung | Startteam deterministisch bei erstmaliger Initialisierung; weitere Figuren gegen feste Anzahl eines zugeordneten Fragment-Items |
| Level | Expliziter Trainingszug gegen vorhandene Ressourcen/Trainings-Items. Level 1 bis 20 im Referenzslice, maximal 60 je Vertrag. Keine separate XP-Währung im MVP |
| Rang | 1 bis 3 im Slice, maximal 5 je Vertrag, mit Fragmentkosten. Steigert Werte, spätere Fähigkeitsfreigabe möglich |
| Seltenheit | Redaktioneller Wert aus bestehender geschlossener Werteliste; nicht dasselbe wie Rang oder Missionssterne |
| Ausrüstung | Nach MVP. Item-Bestand, Slots und belegte Item-Instanz müssen eindeutig sein; keine doppelt angelegte Ausrüstung |
| Fähigkeitstraining | Nach MVP. Expliziter begrenzter Level und Kosten; kein neuer Skill-Tree zur Einführung |
| Synergien | Nach erstem Kampfprototyp: deklarative Bedingungen über Tags oder definierte Figuren, feste begrenzte Effekte. Keine beliebigen Skripte |

Fragmente, Trainingsmittel und ausrüstbare Gegenstände nutzen `item` und `worldProgress.items` samt Mengen, Kosten als vorhandene Ressourcen oder Items. Fragment-Items sind pro Figur eindeutig, dürfen nicht gleichzeitig Material einer anderen Figur sein. Sammelkarten sind mengenlose, bestehende Karten-IDs; optional `card_id` am Helden, ohne automatische Gleichsetzung von Besitz. Ein wiederholt gewonnenes Kartenbild erzeugt nicht automatisch einen Splitter. Garantierte Fragmentpakete steuern diese Schleife.

Keine zweite Währungsliste. Upgrades nennen nur Figur-ID und erwarteten Ausgangslevel/-rang, nicht Kosten oder frei gewählte Werte. Reducer berechnet Kosten aus dem Release, prüft Anforderungen und Kapazitäten (inkl. Abrechnung laufender Produktion vor Ausgaben), bucht alles oder nichts und gibt Quittung/Anzeigeeffekte zurück. Doppelklick und Wiederholung desselben Journalzugs dürfen niemals zweimal belasten. Fehlende Mittel sind sichtbarer Hinweis mit erreichbarer Quelle. Kein Pay-to-win, kein Kauf, kein Zeitdruck und keine kostenpflichtige Ziehung im ersten Vertrag.

Das Schlüsselproblem der Sammlung: Ein Spieler muss vor jedem Pflichtkampf ausreichend Figuren rekrutieren/trainieren können, auch nach verbrauchten Aufwertungsmitteln. Keine Pflichtfigur nur aus einem Zufallspool. Helden können auch über erzählerische Rekrutierungsmissionen gewonnen werden, deren feste Fragmentpakete zum Unlock reichen. Kein eigener Reward-Endpunkt.

## 5. Vorgeschlagener Content-Vertrag

Die Namen und Beispiele unten sind **Designskizzen, noch kein gültiges Schema/MCP-Content**. Als neuen Katalog v3 + passende Mindest-Engineversion entwickeln; bestehende v1/v2-Pakete unverändert lassen. Weltverträge, die neue Typen verwenden, wechseln nur über geprüfte Schema-Migration. Katalogfreigabe und Enginefähigkeit werden zusammen geschaltet (ADR-037); vorhandene Referenzregeln, Assetrollen, Besitzerrechte und Aliasauflösung gelten weiterhin. Objekt-IDs vergibt die Autorenebene, die lesbaren IDs im Beispiel dienen nur dem Verständnis. Stabile IDs nie für eine andere Figur wiederverwenden.

| Vorgeschlagener Typ | Pflichtinhalt |
|---|---|
| `hero_roster` | Regelversion, zugelassene Figuren-IDs, Starter-IDs, Standardteamgröße, begrenzte Rang-/Leveltabellen oder Referenzen, optional Synergien |
| `hero` | Name, Rolle, Tags, Seltenheit, Porträt (illustration), optional Sprite (sprite) und Sammelkarte, Fragment-Item, Freischaltkosten, Startattribute, Level- und Rangwachstum, Fähigkeiten |
| `ability` | Name, kurzer Wirkungstext, Zieltyp, Cooldown, geordnete Effektliste; Aktiv/Passiv erst nach klarer Triggerregel |
| `encounter` | Bezeichnung, Hintergrund, Teamgröße/-filter, Gegnerwellen (Figur-ID + Level/Rang oder explizites Gegnerpreset), Ziel, Rundengrenze |
| `hero_synergy` (Ausbau) | Eindeutige Bedingung, festes Limit, exakt definierter Bonus, Stapelgrenze |
| `squad_battle` (Event) | encounter_id; optional freigegebene Team-/Schwierigkeitsparameter |

Eine Welt aktiviert das Modul mittels optionalem `hero_roster_id`; ohne Feld keine Sammlung, kein Kampfzugang, kein neuer Saveblock. Das Modul darf selbst ohne Basis in privaten Welten funktionieren, Community-Regeln aus ADR-041 gelten unverändert. Die Autorenebene darf eigene Figuren in mehreren Begegnungen referenzieren, nicht fremde Welt-IDs. Gegner dürfen eine eigene Variante einer Figur sein, benutzen denselben Stat-/Skill-Kern, erscheinen aber nicht automatisch in der Sammlung. Für Nichtkampf-Figuren wird kein neuer Animations- oder Dialogvertrag erzwungen.

### Beispiel (inhaltlich zusammenhängender Ausschnitt; übrige Pflicht- und Medienfelder ausgelassen)

```json
{
  "hero": {
    "id": "lumen",
    "name": "Lumen",
    "role": "support",
    "tags": ["expedition", "licht"],
    "fragment_item_id": "lumen_fragments",
    "unlock_fragments": 12,
    "base_stats": { "hp": 90, "attack": 18, "defense": 8, "speed": 11 },
    "growth_per_level": { "hp": 8, "attack": 2, "defense": 1, "speed": 0 },
    "rank_bonus_bp": [0, 1000, 2000],
    "ability_ids": ["light_ray", "guiding_light"]
  },
  "ability": {
    "id": "guiding_light",
    "name": "Wegweiser",
    "target": "one_ally",
    "cooldown_turns": 2,
    "effects": [
      { "type": "shield", "stat": "attack", "multiplier_bp": 15000, "duration": 2 }
    ]
  },
  "encounter": {
    "id": "bridge_guard",
    "team_size": 3,
    "waves": [
      { "enemies": [{ "hero_id": "guard", "level": 1, "rank": 1, "slot": 0 }] }
    ],
    "objective": "defeat_all",
    "max_rounds": 30
  }
}
```

Der Creator verknüpft die neuen Typen im Entwurf über stabile Referenzen. Missionen enthalten z.B. Dialog → Bildsuche → `squad_battle` → Dialog → bestehendes `reward`-Event. Das Kampfziel ist Teil der Missionsregeln, das Belohnungspaket bleibt ein bestehendes Objekt:

```json
{
  "events": [
    { "type": "squad_battle", "config": { "encounter_id": "bridge_guard" } }
  ],
  "objectives": [{ "type": "battle_won", "step": 0 }],
  "repeat_reward_ids": ["bridge_training"]
}
```

Die Beispielpaket-ID verweist auf ein bestehendes Reward-Paket mit Materialien oder Fragmenten. Ein Sieg schreibt nie direkt ins Inventar. Keine geheime Generierung im Browser; alle Daten sind im Release festgelegt oder aus explizit erlaubten Quellen reproduzierbar.

## 6. Kampfkern — verbindlicher Vorschlag für den 2D-MVP

### Spielzustand und Reihenfolge

Ein Kampf ist eine deterministische Zustandsmaschine, keine Animationsfolge:

`configure → team_selection → save_snapshot → awaiting_action → resolve → next_actor / next_wave → won | lost | draw → finish / retry / abandon`.

Beim Start sind Team, Gegner, Level, Rang, berechnete Stats, Fähigkeiten, Begegnungs-ID, gebundenes Release, Engine-/Regelversion und RNG-Seed festgelegt. Kein dynamisches Nachladen anderer Releases. Einheiten besitzen eine eindeutige Kampf-Instanz-ID, Seite, Slot, HP, Schild, Cooldowns und Statusliste. Der Spieler wählt Fähigkeit und Ziel-ID, nie Schaden oder Ergebnis. Lebenspunkte maximal HP, Untergrenze null.

Eine Runde bestimmt eine stabile Zugfolge aller lebenden Einheiten nach effektivem Tempo absteigend; bei Gleichstand feste Reihenfolge Spieler-/Gegnerseite, Slot und Instanz-ID. Ausgeschaltete Einheiten werden übersprungen; Tempoänderungen wirken ab nächster Runde. Jeder erhält höchstens einen regulären Zug pro Runde. Am Ende des eigenen Zuges laufen die eigenen bestehenden Cooldowns und Status entsprechend ihrer Dauer ab; neu angelegte Cooldowns/Effekte werden nicht im selben Zug heruntergezählt. Cooldown 2 sperrt die zwei nächsten eigenen Züge. Betäubung verbraucht einen Zug. Schild wird vor HP abgezogen. Alle Effekte nutzen dieselbe begrenzte Reihenfolge; Tod wird unmittelbar nach einem Effekt geprüft, ausgeschaltete Ziele können im MVP nicht wiederbelebt werden. Beiderseitiger Ausfall und das Rundenziel enden als Unentschieden ohne Vergabe. Neue Welle bringt neue Gegner, HP/Cooldowns/Status lebender Verbündeter bleiben. Nach jeder aufgelösten Aktion wird ein Terminalzustand geprüft.

### Rechenregeln

Nur sichere Ganzzahlen, Prozentwerte in Basispunkten (10.000 = 100 %). Alle Rundungen explizit nach unten; negative Werte und Overflow sind unzulässig. Vorläufiges Balancing, P1/P2 dürfen die Werte gemeinsam revidieren.

- Basisstat am Level L: `base + (L - 1) × growth`, anschließend `floor(stat × (10000 + rank_bonus_bp) / 10000)`.
- Aktivierung temporärer Stat-Boni aus begrenzter Additionssumme der Basispunkte, keine ungegrenzte Multiplikatorkette; Tempo und maximale HP mindestens 1. HP-Änderungseffekte auf Maximalwerte zunächst ausgeschlossen.
- Rohschaden: `floor(attack × multiplier_bp / 10000)`. Effektiver Schaden: `max(1, floor(raw × 100 / (100 + targetDefense)))`. Schild verbrauchen, Rest von HP abziehen. Keine zufälligen kritischen Treffer im MVP.
- Heilung berechnet sich aus dem angegebenen Angriffs- oder festen Zahlenwert, gekappt an max HP. Schild aus Effektwert, Summe gedeckelt an max HP.
- Zielwahl `one_enemy`, `one_ally` (inkl. selbst), `self`, `all_enemies`, `all_allies`. Ziele sind lebend und gehören der vorgeschriebenen Seite an. Standardmäßig zuerst lebende Front; bei leerer Front die Hinterreihe. Flächenangriffe treffen alle gültigen Ziele; Fähigkeit mit späterer gezielter Hinterreihenwirkung braucht einen ausdrücklichen erlaubten Target-Modifier.
- MVP-Effekte: `damage`, `heal`, `shield`, `apply_status` (Angriff hoch/runter, Verteidigung hoch/runter, Betäubung). Status gleichen Typs stapeln nicht; stärkster Wert gilt, gleiche Stärke erneuert Dauer. Für Schaden über Zeit, Provokation, Kontern und passive Trigger erst neue geschlossene Regeln. Kein Creator-Code, keine rekursiven Effektketten.
- Jeder Kämpfer hat einen immer verfügbaren Basisangriff ohne Cooldown; anwendbare Spezialfähigkeiten sind beschränkt. Eingabe ohne gültiges Ziel oder mit aktivem Cooldown wird abgewiesen, ohne Zug oder RNG fortzuschreiben.
- KI des MVP: benutze erlaubte Heilung bei niedrigem HP-Anteil eines Verbündeten (unter 40%), andernfalls erste nach Priorität verfügbare sinnvolle Fähigkeit, ansonsten Basisangriff; Schadensziel mit kleinsten relativen HP unter gültigen Zielen. Stabile Tie-Breaks. KI und späterer Auto-Kampf nutzen exakt dieselben Aktionen wie manuelle Züge.

Grenzen als Startwerte: 1–5 Einheiten je Seite/Welle, 1–3 Wellen, 1–4 aktive Fähigkeiten inkl. Basisangriff je Figur, max. 6 Effekte/Fähigkeit, max. 8 Status/Einheit, 1–6 Züge Dauer/Cooldown, max. 30 Runden je Welle und max. 900 aufgelöste Aktionen insgesamt. Maximalwerte für Attribute, Multiplikatoren, IDs und Kataloggrößen beim Schemaentwurf so setzen und testen, dass alle Zwischenprodukte sichere Ganzzahlen bleiben; Vorschlag Attribute ≤100.000, Multiplikatoren ≤50.000 bp. Der Kern bricht ungültige Contentdaten ab, er repariert sie nicht improvisiert.

### Technische Schnittstelle

Reine Funktionen, keine Angular-Services in der Berechnung, kein DOM, keine Netzaufrufe und keine Wandzeit:

```ts
type BattleCommand = {
  actorId: string;
  abilityId: string;
  targetIds: readonly string[];
};
startBattle(snapshot, seed): BattleState
legalActions(state, rules): readonly BattleCommand[]
applyAction(state, command, rules): BattleTransition | Rejection
chooseAiAction(state, rules): BattleCommand
```

Gleicher Snapshot + Seed + Aktionen + Regelversion ergeben denselben Zustand und dieselben Ausgabeeffekte. Der MVP benötigt Zufall höchstens für später freigegebene Auswahl; RNG-State bzw. Zähler bei Nutzung mit speichern. Keine vollständige Aktionshistorie im Savegame; Debug-Replay als begrenzter Testvektor/Entwicklerwerkzeug. Kampfregeln sind von 2D-/3D-Präsentation getrennt. 3D-Modelle und Animator können später die bereits berechneten Aktionen darstellen.

## 7. Event-/Missionsintegration und Verlustfall

`squad_battle` kapselt Teamwahl, Vorschau, Kampf und dessen Ergebnis; kein zwingender zusätzlicher Eventtyp für Teamwahl. Das Event erhält die aufgelöste Begegnung und eine eng begrenzte read-only Roster-/Regelprojektion, keine direkte Kontrolle über Weltwirtschaft. Teamwahl außerhalb einer Mission ist eine Weltansicht; die Eventwahl ist eine laufbezogene Aufstellung.

- Beim Eintritt berechnet der Kern den Snapshot aus dem lokal gespeicherten Besitz. Die Aufstellung wird vor dem ersten Zug im Lauf gesichert. Teamänderungen außerhalb des Events dürfen die laufende Begegnung nicht rückwirkend ändern.
- `EpisodeRun.eventSeed` bindet Zufall an Lauf, Eventindex und gegebenenfalls Missionsrunde. Kampfrunde und Missions-`round` sind unterschiedliche Dinge.
- Aktuelle `EventOutcome` kennt nur `story`/ `scored`, `StepResult` nur correct/retries/collected. Vertrag um optionalen begrenzten Kampf-Ausgang (`encounterId, outcome, rounds, survivors`) ergänzen und in `recordOutcome` gesichert übernehmen. Ein Sieg ist nicht automatisch eine richtige Lernantwort. Bestehende Sternformel und Aufgaben bleiben unverändert; Kampfleistung getrennt anzeigen.
- `battle_won` als ausdrücklich typisiertes Objective je Schritt und Missionsrunde in `missedGoal` ergänzen. Schema prüft den adressierten Eventtyp und verlangt für verpflichtende Kämpfe ein passendes Ziel im MVP (zunächst keine Kämpfe in frei wiederholten Rundenabschnitten). Optional deklarierte Ausgaben nur über `DataFlow::PRODUCERS` und die vorhandene Output-Whitelist.
- `won`: gespeichertes Terminalergebnis → EventOutcome einmal → normaler nächster Missionsschritt → `mission_completed` prüft Ziele → bestehendes Paketwesen bucht. Erster Erfolg wie bisher über Releasegrenzen einmalig; Wiederholung nur Wiederholungspaket. Standard-Rewards können nicht allein wegen des Betretens einer Kampfansicht vorgemerkt werden.
- `lost` / `draw` bleiben im aktuellen Event, zeigen Retry oder Abbruch. **Kein Event-Finish und kein Nach-Sieg-Dialog bei Niederlage.** Retry stellt denselben Snapshot mit dokumentiertem Seed wieder her (kein kostenloses Neuwürfeln); zum neuen Team frühere Aufstellung explizit zurücksetzen oder Mission abbrechen. Abbruch über vorhandenes `run_cleared` verwirft alle Vormerkungen; kein neuer Abschlusspfad und keine Beute aus verlorenen Kämpfen. Probespiel bleibt flüchtig.
- Bestehendes Debounce/Queued-Verhalten von `EpisodeRun.trackInteraction` reicht für atomare Zugbestätigung nicht ohne Prüfung. Einen generischen, awaitbaren Checkpoint für relevante Interaktionszüge über RunStore und erwarteten RunToken ergänzen. Sichtbare verbindliche Runde erst nach lokaler Speicherung. Animation darf keine weiteren Aktionen zulassen, bevor ihr Zug gesichert wurde. Nach Reload am gespeicherten Zustand ohne erneute Auszahlung/Schaden weiter.

## 8. Persistenz, Journal und Releasewechsel

**Planvorschlag:** Save-Version 4 mit Weltfortschritt 3 (separat von Content-Schema 3); Grund: der aktuelle strikte Decoder akzeptiert v2/v3 und Weltfortschritt v2, PHP verlangt die unterstützte Version. Ältere Clients dürfen einen neuen Block nicht still wegschreiben. Entscheidung in P1 anhand Codec, Validator, Repository, Rollback- und Deploy-Test bestätigen. Leser v2/v3 verlustfrei erhalten, neuer Schreibpfad nur bei unterstützter Version; ggf. v3 für Welten ohne Modul weiter schreiben. Kein Zwangsreset, keine neue DB-Tabelle pro Figur.

```ts
interface HeroProgressV1 {
  version: 1;
  initialized: boolean;
  owned: Readonly<Record<string, {level: number; rank: number}>>;
  teams: Readonly<Record<string, readonly {slot: number; heroId: string}[]>>;
  activeTeamId: string | null;
}
```

`owned` ist die Besitzwahrheit; Fragmentanzahlen liegen ausschließlich in `items`, keine doppelten Konten. Werte, Fähigkeiten, Rollen und Medien sind abgeleitet aus Content, nie kopierte Kataloge im permanenten Spielstand. Starter-Initialisierung atomar mit der ersten Bindung oder einem Journalzug, idempotent pro Weltgeneration und Profil, nicht bei jedem Release. Beispielgrenzen: 200 besessene Figuren, 10 Teams, 5 Slots. Eine Welt darf niedrigere Grenzen nutzen. Ein Reset wechselt Generation und leert auch Heldenstand; im neuen Spiel wird nur das Starterteam erneut angelegt.

Neue WorldActionInput-Züge: `hero_roster_initialized`, `hero_recruited`, `hero_trained`, `hero_ranked_up`, `hero_team_saved`, gegebenenfalls `hero_team_selected`. Leite `HeroRules` wie `WorldRules` aus dem Release ab. IDs, Erwartungswerte, Ressourcen, Voraussetzungen, Teamplätze und Grenzen prüfen; ablehnende Effekte verändern nichts. Aktionen laufen über bestehendes `WorldActions.dispatch`, `reduce/replay` und IndexedDB. Keine direkte Änderung eines Signal-Saves. Bei konkurrierenden Updates prüfe Generation, Release, erwartetes Level/Rang, Teamrevision und RunToken. Fehlende Abhängigkeit ist Konflikt, nie stillschweigende Neubewertung mit fremder Regelversion. Keine Merge-Strategie, die zwei Ausgaben gegen dieselben Fragmente akzeptiert.

Kampf-Checkpoint im laufgebundenen Cursor: Snapshot mit Einheiten/Stats/Fähigkeits-IDs, aktuelle Runde/Welle/Zugfolge/index, HP/Schild/Cooldowns/Status, RNG-State und Terminalstatus; keine Bilddaten, keine Loghistorie. Definitionen aus gebundenem Release rekonstruieren, niemals aus aktiv gewechseltem Katalog. Snapshot/Checkpoint syntaktisch und semantisch prüfen (Wellen-/Slotgrenzen, Phasen, Actor, Werte, IDs, Resultat). Vorgabe für zusätzlichen Block ≤16 KiB, gesamter Missionskontext ≤32 KiB gemäß ADR-038 und kompletter Save ≤262144 UTF-8-Bytes. Worst-Case mit allen Maximalwerten messen, alte Quittungen nur gemäß bestehendem Vertrag kürzen. Überschreitung verweigert Operation mit verständlicher Fehleranzeige, kein ungesicherter Fortschritt.

Releasewechsel: zusätzlich zu `keepsEconomy` eine Besitzprüfung auch für Welten **ohne** Basis (die heutige frühe Rückgabe darf sie nicht umgehen). Behalte Figuren-IDs, Fragment-Items, erreichte Levels/Ränge, genutzte Fähigkeits-IDs und gültige Teams. Kosmetische und zukünftige Balancing-Änderungen sind nach Ende des gebundenen Laufs möglich; bestehende Stufen nicht entfernen, Kosten bereits erreichter Stufen nicht rückwirkend neu berechnen. Entfernte/umgedeutete Inhalte oder reduzierte Caps erfordern expliziten Übergang, sonst kein Wechsel. Lauf und offene Züge verbleiben im alten Release nach ADR-034/037. Erster Bonus bereits abgeschlossener Missionen wird nicht erneut ausgezahlt, daher für erforderliche neue Rekrutierungsquellen bei Altprofilen einmalige geprüfte Ersatzausstattung oder garantiert zugängliche Wiederholungsmission vorsehen. Keine stillen Rückerstattungen oder ID-Recycling.

## 9. Oberfläche und Authoring

**Frontend:** opt-in Roster-Einstieg in der bestehenden Welt-HUD, optional über Basisansicht; eigene Welt-Routen Sammlung, Charakterdetail, Team. Welt-Resolver prüft Zugriff und Modul. Weitere UI nur im bestehenden Vollbild-Bühnenvertrag (ADR-017), Design-Tokens und eigenständige Questoria-Darstellung, responsive ohne Seitenrollen; lange Sammlungen im jeweiligen Panel rollen. Aktive Synergien, Kostenfehlmengen, Fragmentquellen und nächste Mission erklären sich ohne Zahlenfriedhof. Kein Klon-Screen einer Vorlage.

**Vorgeschlagene Zuordnung:**

- `frontend/src/app/models/hero.types.ts`, `battle.types.ts`; bestehende Save-/Action-/Contenttypen erweitert.
- `frontend/src/app/services/hero.rules.ts` für Besitz, Kosten, Teams und Stat-Berechnung; `catalog.rules.ts`, `world-actions.ts`, `savegame-codec.ts`, `mission-result.ts` erweitern.
- `frontend/src/app/features/heroes/` (Liste, Detail, Team), `features/events/squad-battle/` (Event + `battle-core/` als reine Funktionen). `event-type-map.ts`, `content.types.ts`, `episode-run.ts` nur generisch erweitern.
- `backend/src/Validators/SavegameValidator.php`, Save-Repository und Release-Zugriffsversionen: Format, Version, Schutz vor Downgrade, keine neue Kampf-/Upgrade-REST-API.
- `backend/src/Mcp/`, Autoren-Schema-/Referenzvalidatoren und Spielerprojektion (`ContentReader`): neue Typen, Medienrollen und Referenzprüfungen, nur erlaubte Spielfelder ausliefern; keine fremden Asset-/Draft-Links. Gameplay-Logik bleibt Browser.
- `data/_authoring/schemas/v3/` mit Katalog, Schemata, MechanicGuide, Beispielwelt, Upgrade- und MCP-Beispielen; `JSON_SCHEMA_REFERENCE.md`, `README.md`, Welt-Bauprompt, Code-Map, Glossar, Betriebs- und Testdoku im selben Implementierungscommit nachziehen.

MCP-Ablauf: `get_capabilities` → `get_schema` → `begin_draft` → Welt/Assets + `apply_changes` mit local_id, @-Referenzen für Figuren, Fragmente, Fähigkeiten, Begegnungen und Missionen → `validate_draft` full → Vorschau → bestehende Einreichung/Release. Keine capability vor echter Component/Gate-Freigabe. Autor kann ohne Code neue Kämpfe und Helden hinzufügen. Content kann weder JS noch dynamische Stats aus dem System lesen, Werte in Rewards einschleusen oder die Spielerdaten eines anderen Profils adressieren.

### Autoren- und Releaseprüfungen

Blocker mit Pfad und Abhilfe: unbekannte/abgelöste IDs; fremde Assets; unpassende Bildrollen; leere Starteraufstellung; doppelte Fragment-Item-Zuordnung; Team zu klein; nicht eindeutige Slots; fehlender kostenloser Basisangriff; ungültiger Zieltyp/Stat/Effekt; Cooldown-/Dauer-/Bounds-Verletzung; unbekannte Fähigkeit; Kreis in Rekrutierungs-/Upgradevoraussetzungen; Pflichtkampf ohne sicheren erreichbaren Roster; Siegziel zeigt auf falschen Schritt; inkompatibler Wechsel. Keine dynamischen Bindungen in Kampfregeln in v1 des Moduls.

Referenzslice braucht deterministischen wirtschaftlichen Nachweis analog ADR-041: Startteam → erste gewinnbare Mission → garantierte Fragment-/Trainingsquelle vor Pflichtausgaben → erreichbare dritte Mission. Wo der vorhandene `required_path` erweitert werden muss, neue geprüfte Schritte für Rekrutierung/Training/Teamwahl; reine Mengenprüfung ist **kein** Nachweis eines gewinnbaren Kampfes. Für Pflichtbegegnungen Referenzteam und reproduzierbaren legalen Aktionspfad als private Prüfdaten hinterlegen; MVP-Full-Validation prüft Referenzen, Zahlen und erreichbaren Bestand, CI spielt den Kampf im TS-Kern durch und testet aus dem realen Spielerbuild. Vor Community-Freigabe eine verbindliche Regel für den Kampfnachweis entscheiden (z.B. deklarativer begrenzter Mindestnachweis mit Gleichlauf-Tests oder isolierter Validierungsschritt), nicht unbesehen den bestehenden PHP-Basisnachweis als Kampfbeweis ausgeben. Keine parallele PHP-Kampfsimulation im Spielerbetrieb.

## 10. Referenzwelt: Die Laternenexpedition (Originalinhalt)

Eine kurze eigenständige Geschichte in einer Stadt, deren Leuchtfeuer versagen. Das Team sucht Ursachen, befreit Übergänge und repariert die Lichtstation. Drei Starthelden: **Kamm** (Tank, Schild), **Funke** (Angreifer, gezielter Impuls), **Mira** (Heilerin). Später **Lumen** (Support, Schild für Verbündete) und **Tess** (Controller, Verlangsamung im späteren Ausbau bzw. Betäubung im MVP). Gegner: Wachautomat, Nebelsammler, defekte Turmwache. Eigene Porträts und Sprites im einheitlichen Weltstil, keine Lizenzfiguren. Nur eigene oder freigegebene Assets, kein Medienblocker für ersten Regeltest; echter visueller Slice zur Abnahme.

| Mission | Spielfolge | Ausbeute und Motivation |
|---|---|---|
| 1: Dunkles Tor | Dialog → Suche → leichter Kampf 3 gegen 2 → Belohnung | Garantiert 6 Lumen-Fragmente beim ersten Sieg; 3 je Wiederholung; ausreichend Training für Starter |
| 2: Verlorener Weg | Dialog → Kampf gegen drei Gegner mit Schild → Belohnung | Garantiert 6 weitere Lumen-Fragmente, gleiche wiederholbare Quelle möglich; Lumen bei 12 freischalten. Mission muss mit Startteam schaffbar sein |
| 3: Turmwache | Teamvorschau → zwei Wellen → Siegdialog → Paket | Lumen eröffnet andere Taktik; Spieler kann auch mit trainiertem Startteam gewinnen. Garantierte Tess-Fragmente und Basisressource, Wiederholungsquelle frei |

Beispielkosten (keine finalen Balancingwerte): Lumen-Rekrutierung 12 Fragmente, Rang 2 +8, Rang 3 +12; Training Level 1→2 kostet 2 Trainings-Items und 10 vorhandene Weltressource, Mission 1 wiederholt gibt 2 Items +10 Ressource. Passt die Basis-Lagergrenze nicht, Schema/Balancing korrigieren. Kein Energieverbrauch. Bei unkluger Ausgabe sind Quellen weiter erreichbar.

Prototyp zuerst ohne lange Contentproduktion: dieselben Figuren in zwei kleinen Begegnungen, ein Ausgangsteam und ein später anderer Support. Entscheidungsprobe: Sollte der Spieler den angeschlagenen Gegner besiegen oder erst die Heilerin schützen? Sind zwei Teams erkennbar anders, ohne dass eines nur eine höhere Zahl hat? Wenn nicht, Regelkern verbessern, bevor 30 Charaktere entstehen.

## 11. Umsetzung nach Freigabe

Keine Phase ist hier als begonnen oder abgeschlossen markiert. Bestehende Repo-Konvention: direkte Commits auf master; je Phase ein eigenständig prüfbarer Stand, Report-Back und aktualisierte Doku. Die Reihenfolge unten ist ein Vorschlag, kein schon genehmigter Meilenstein.

| Phase | Ergebnis | Gate |
|---|---|---|
| P0 – Probestück | Reiner TS-Kampfkern + kleine isolierte 2D-Bühne, 3 gegen 2, Rollendifferenz, Sieg/Verlust/Retry | echte Spielsitzung mit Touch/Tastatur; interessante Entscheidung beobachtbar; danach Entscheidung weiter/ändern/stoppen |
| P1 – Verträge | ADR-Vorschlag zu Content-/Save-Version, Typen, Bounds, Migration, unveränderliche Releases, Tests | Legacy v1/v2 und Spielstände 2/3 lesen; alter Client kann keinen neuen Stand überschreiben; Deployment-/Rollbackpfad klar |
| P2 – Besitz & Progression | Starter, Fragmente, Rekrutierung, Level, Rang, journalierte Teams, Reducer-API, Sammlung | atomare Kosten, Kapazität, fehlende Mittel, zwei Tabs und Journal-Replay; kein neuer Persistenzweg |
| P3 – Battle Event | Geprüfte Snapshotbildung, Kampf-Checkpoint, UI, Siegziel, Niederlage/Abbruch, bestehende Rewards | Reload jedes Zugtyps einschließlich KI/Ziel/Terminal, keine doppelten Effekte/Buchungen |
| P4 – Authoring | Katalog, Validator, Projektion, MCP-Capability/MechanicGuide, Migration, dokumentierte Beispielmissionskette | Agent baut neue Figur, Fähigkeit, Begegnung und Mission ohne Code; invalides Beispiel blockiert, alte Welten weiter spielbar |
| P5 – Slice & Abnahme | Laternenexpedition visuell fertig, Kosten-Nachweis, zwei sinnvolle Teams, Weltregeln, reale Geräteprüfung und Veröffentlichungsgates | End-to-End; kein Softlock; Zugriffs-/Vorschautest; Gate für aktive Capability |
| P6 – Ausbau | Begrenzte Synergien, Passive, Ausrüstung, Skill-Level, Auto-Kampf, Boss/Wellenvarianten | Mechanik aus bestehenden Effektbausteinen, neue Inhalte ohne Enginecode; einzeln abnehmen |

P5 erst nach Freigabe produktiv ausliefern; kein Deploy im Rahmen dieses Plans. P6 bekommt eigene kleine Pläne nach Ergebnis des Slices. Keine verbindliche Aufwandsschätzung vor P0/P1.

## 12. Finale Abnahmekriterien

- [ ] Creator legt Welt samt neuer Figur, Fragment-Item, Fähigkeit, Begegnung und Mission ausschließlich über MCP an; schemavalidiert und im Spiel nach Freigabe verfügbar.
- [ ] Starter auf leerem Profil einmal; 12 Fragmente → Rekrutierung → Aufwertung → Teamwechsel. Erneuter Unlock, fehlende Mittel und doppelte Teamplätze ohne Zustandseffekt abgewiesen.
- [ ] Sieg in zwei gültigen Teamvarianten möglich; Angriff, Schild, Heilung, Kontrolle und Front-/Hinterposition ändern nachvollziehbar das Ergebnis.
- [ ] Gleicher Snapshot, Seed und Befehle liefern bitgleich normalisierten Zustand und Effektreihenfolge; ungültige Aktion ändert weder Zustand noch Seed. Keine unendliche Heil-/Kontrollschleife.
- [ ] Testvektoren für HP-/Schildgrenzen, Cooldown, Statusdauer, Tempo/Gleichstand, Tod vor späterem Zug, Gegnerwelle, KI, Ziele, Rundengrenze und Overflow.
- [ ] Niederlage/Unentschieden ohne Auszahlung und ohne Fortschritt; Abbruch verwirft vorherige Vormerkungen. Sieg vergibt nur über gespeicherte Missions-Endposition, genau einmal Erstpaket und pro erneutem Erfolg das vorgesehene Wiederholungspaket.
- [ ] Reload vor erstem Zug, nach Spielerzug, nach KI-Zug, nach finalem Zug, vor Abschluss und nach lokalem Abschluss. Speicherung scheitert → keine scheinbare Bestätigung. Zwei Geräte, 409, verdrängter Lauf, fehlendes Release, Reset, Offline-Journal und Replay geprüft.
- [ ] Altprofil ohne Heldenblock, bestehende Karte/Kartenprint, Basiswelt, private Welt ohne Basis, Entwurfsvorschau ohne bleibende Änderung, Profilwechsel, ausgesperrte Welt und inkompatibles Release.
- [ ] Schema-, Medien- und Referenz-Bad-Case, fehlerhafte Effektkette, unerreichbare Startfigur, fehlende Wiederholungsquelle und zu hohe Kosten blockieren die Freigabe oder führen zu explizit dokumentiertem Prüf-Gate, nicht zu kaputtem Content.
- [ ] Save-Limits mit maximalem Roster, Teams und langem Kampf gemessen. 32-KiB-Lauf-/256-KiB-Gesamtvertrag bleibt tragfähig.
- [ ] Touch im Hoch-/Querformat, Tastatur, Maus, reduzierte Bewegung, Ton aus, verständliche Status- und Zielanzeige. Prüfung auf tatsächlichem Telefon/Tablet, nicht nur Desktop-Screenshot.
- [ ] Vorhandene Unit-/Integrationstests für M3, TypeScript-/PHP-Lint und Build grün; vollständiges bestehendes Referenzmissions-/Welt-Fixture ohne Hero-Modul unverändert spielbar.

## 13. Von mir gesetzt / offene Entscheidungen

- **Rundenbasiert, 2D zuerst**, drei Starter im Slice, Teamgrenze fünf; gegenüber Echtzeit geringere UI-/Timingkomplexität und testbare Taktik. Nicht als technische Wahl für jedes zukünftige Spiel festschreiben.
- **Weltlokal**, vorhandene Items/Rewards, vorhandenes Save-Journal und Basis; globaler Besitz ist ein bewusst nicht gewähltes Architekturprojekt.
- **Fragmente deterministisch verdienbar**, keine Energie-/Gacha-Gates. Level über Training statt automatischer Kampf-XP im MVP; später kann XP als deklarative garantierte Vergabe ergänzt werden.
- 🟡 Exakter Content- und Save-Versionsschnitt/Backward-Compatibility muss in P1 bestätigt werden; Schema- und Feldnamen sind Vorschläge.
- 🟡 Der bestehende PHP-Erreichbarkeitsnachweis beweist noch keine Kampfgewinnbarkeit. Referenzpfad, Testvektoren und Freigabe-Gate definieren, bevor Hero-Welten zur Community kommen.
- 🟡 Kampfdauer, Zahlen, Ranggrenzen, Synergie- und Ausrüstungsdesign erst nach dem tatsächlichen P0-Spieltest abschließen.
- 🟡 Globale Sammlung, Echtzeit-Kämpfe, passives Einkommen durch Expedition, Arena/PvP, Gilden/Raids, öffentliche Ranglisten, Handel und Monetarisierung nicht im MVP. PvP bedarf neuer Vertrauensgrenze und eigener Architektur-Freigabe.
- Kein bestehender Fahrplan oder Code wurde durch dieses Konzept geändert.

## Summary

Konzept / vorgeschlagener Core-Vertrag. Keine Implementierung, keine Tests ausgeführt, keine Deployments. Quellenbezug: Repository und oben verlinkte ADRs, gelesene Content-/State-/Reducer-/Event-Schnittstellen.

## Report-Back

Ausführungsbericht folgt je Umsetzungsphase nach Freigabe.
