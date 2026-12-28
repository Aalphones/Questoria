# Feiern und Easter Eggs: Posen, Requisiten, Schlussbilder

Grundlage ist die [Belohnungstabelle](README.md#belohnungen-und-versteckte-szenen). Phase 2 liefert alle Romy-Posen (Spalte „Romy“ und die zwei Jubel unten), Phase 3 die übrigen Figuren, die Requisiten und die fertigen Folgen.

## Format

- Jedes Einzelbild 1024 × 1024, freigestellt, Rolle `sprite`. Alle Bilder einer Folge haben denselben Maßstab, dieselbe Fußlinie und denselben Ausschnitt.
- Eine Feier dauert höchstens 3 s, eine Entdeckung höchstens 6 s. Je Bild 80 bis 3000 ms, je Folge höchstens 24 Bilder. Das Geräusch einer Feier bleibt unter 2 s.
- Das Schlussbild ist das letzte Bild der Folge und wird als `still_asset_id` gesetzt. Es muss ohne die Bilder davor verständlich sein.
- Vorlagen sind die freigestellten Figuren unter `data/themes/nachtatelier/sprites/<figur>/`, Ausgang immer `<figur>_neutral.png` oder `<figur>_happy.png`. Romys Kleidung nach [Figuren](figuren.md).
- Feiern hängen an `celebration.first` der Mission. `area` bleibt leer, sonst verdrängt es die Feier der Mission.

## Acht Feiern

| Mission | Romy (Phase 2) | Andere Figuren | Requisiten | Schlussbild |
|---|---|---|---|---|
| 1 Der gesprungene Fingerhut | auf den Zehenspitzen, Arme ausgebreitet; Hüpfer angezogen und gelandet | Zwirn: läuft um ihre Füße, liegt als Garnschlinge um die Schuhe, Hüpfer im Gleichschritt | loser Garnfaden | beide gelandet, Faden als Schleife um Romys Sneaker |
| 2 Waschgang Grau | Drehung mit ausgestreckten Armen, 4 Richtungen; lachend mit Blasenkrone | Tilda: dieselbe Drehung, 4 Richtungen, lachend. Schaum: Backen voll, pustet | zwei Seifenblasenkrönchen, lose Blasen | Romy und Tilda Schulter an Schulter mit Krönchen, Schaum davor |
| 3 Takt im Dunkeln | Klatschen offen und geschlossen, Kopf wippt | Elian: drei Tanzschritte (Ausfallschritt, Drehung, Arm hoch). Tock: Ohren links, rechts, beide hoch | zwei blasse Echo-Umrisse von Elian | Elian mit Arm oben, Romy klatschend, Tock mit hochgestellten Ohren |
| 4 Rückenwind | am offenen Schirm hängend, 4 Drehstellungen, Landung | Jaro: Verbeugung in zwei Stufen. Knurps: schläft, Kegel über den Augen | geflickter Schirm, Windstriche | Romy steht mit Schirm, Jaro tief verbeugt, Knurps schläft unverändert |
| 5 Vier gegen Grau | Arm seitlich ausgestreckt, hält den Faden | Tilda, Elian, Jaro: je dieselbe Geste, happy | leuchtende Naht in drei Längen | vier nebeneinander, die Naht verbindet alle Hände |
| Gasse der Bäcker | zwei Tanzschritte, Hände an den Hüften | Zwirn: gestreckt, eingerollt, zur Brezel gebogen | keine | Romy lachend neben der Zwirn-Brezel |
| Kanalufer | dreht den Schirm um, setzt ihn als Boot ab, schiebt an | Zwirn: steigt ein, sitzt, rudert mit dem Schwanz links und rechts | umgedrehter Schirm, Wasserlinie mit zwei Wellen | Zwirn im Schirmboot, Romy winkt |
| Uhrturm | Tanzschritt mit Schlusspose | Tock: greift den Minutenzeiger, schiebt, nickt zufrieden | Zifferblatt mit beweglichem Zeiger | Zeiger auf der vollen Stunde, Tock mit verschränkten Armen |

## Zwei Jubel (Romy, Phase 2)

| Anlass | Posen | Requisite | Schlussbild |
|---|---|---|---|
| neue Bestleistung (`record`) | Fingerhut antippen, auf dem Finger kreiseln lassen, fangen | Fingerhut mit Goldnaht | Romy zeigt den Fingerhut |
| Wiederholung (`repeat`) | kurzer Gruß, Hand hoch | keine | Hand am Kopf, Lächeln |

## Vier Easter Eggs

| Nach Mission | Motiv am Kapitelpfad | Bildfolge | Requisiten | Schlussbild |
|---|---|---|---|---|
| 1 | lose Garnschlaufe am Werkstattfenster | Zwirn zieht am Faden; Bauch in zwei Stufen kleiner; stoppt und schaut; strickt | Faden, zwei Stricknadeln, viel zu großer Pullover | Zwirn versinkt bis zur Nase im Pullover |
| 2 | einzelne Socke am Waschsalon | Schaum schüttelt den Kopf links, rechts; Blase steigt; zweite Socke darin; Schaum setzt sich darauf | rot-weiß geringelte Socke zweimal, große Blase | Schaum sitzt auf der Blase mit der Socke |
| 3 | Taktstock am Bühnenvorhang | Tock hebt den Stab; Fenster gehen an, eines bleibt dunkel; spät an; Tock läuft hin und stellt es vor | Taktstock, Hauswand mit sechs Fenstern, kleiner Zeiger am letzten Fenster | alle Fenster hell, Tock nickt daneben |
| 4 | winziger Leitkegel auf dem Dach | Knurps hebt den Kegel; kleinerer Kegel darunter; setzt beide auf; schläft | zwei kleine Leitkegel, Dachkante | Knurps schläft mit zwei Kegeln übereinander |

Die Motive am Kapitelpfad sind die in Spalte 2 genannten Gegenstände allein, ohne Figur, damit sie die Pointe nicht verraten. Die vorhandenen Bilder zeigen Knurps schon mit Leitkegel und Schaum mit der geringelten Socke. Beide Requisiten werden daraus übernommen.

## Romys Bilder

Fertig unter `data/themes/nachtatelier/sprites/romy/jubel/`, je 1024 × 1024, freigestellt, Fußlinie der Schlussbilder bei Zeile 983. Das letzte Bild ist die ruhige Schlusspose, auch bei reduzierter Bewegung. Die Dauer gilt je Bild und stammt aus der Vorführung, die Sascha übernommen hat. Schirm, Fingerhut und Goldfaden sind schon im Bild.

| Folge | Bilder `romy_…` | Dauer in ms |
|---|---|---|
| 1 Der gesprungene Fingerhut | `fingerhut_1` bis `_3` | 300 |
| 2 Waschgang Grau | `waschgang_1` bis `_5` | 170 |
| 3 Takt im Dunkeln | `takt_1` bis `_4` | 260 |
| 4 Rückenwind | `rueckenwind_1` bis `_6` | 230 |
| 5 Vier gegen Grau | `faden_1`, `_2` | 700 |
| Gasse der Bäcker | `baeckergasse_1` bis `_3` | 420 |
| Kanalufer | `kanalufer_1` bis `_4` | 650 |
| Uhrturm | `uhrturm_1` bis `_3` | 420 |
| neue Bestleistung | `rekord_1` bis `_6` | 280 |
| Wiederholung | `gruss_1` bis `_3` | 260 |

Der Goldfaden läuft absichtlich aus dem Bild, dort setzt die nächste Figur an. `romy_gleitet_schirm` zeigt Romy unter dem geflickten Schirm und gehört zu keiner Folge.
