# Strategie-Gesamtpaket – Soll-Ist-Abgleich gegen Konzept v9

Auftrag 30.12.2026: sämtliche fehlenden Solo-Strategie/Management-Funktionen
auf derselben generischen Engine ergänzen, danach technisch integrieren und
gegen den Konzeptstand abgleichen. Solo-only-Klarstellung 12:34: Mehrspieler,
Koop, Online-Lobbys und autoritative Mehrspieler-Infrastruktur entfallen.
Keine eigene fest verdrahtete Kampagne als Ersatz für die Engine.

## Baseline

- d718931: lokale Lager, tatsächlicher Warenfluss, Bevölkerung, Marktverträge,
  Forschung, gemeinsame Raster-/Buchungsregeln, Echtzeitmission, gespeicherte
  Befehle/Replays und Smartphone-Bedienung.
- bb4b2fb: Stadtadapter nutzt denselben Kapazitäts-, Zyklus-, Arbeitskräfte-
  und Kantenanschlusskern; alte Stadtregeln, Speicherung und enthaltene
  Ressourcen unverändert. Bestehende Stadt-/Strategie-Proben grün.
- Szenariomodul: kombinierte Ziele, Zeitfenster, Halten, einfache Ereignisse
  mit Warnung, Sperrung, Verstärkung und Nachschub. Deterministische
  Regelprobe und PHP-Schema/Save bestanden, Labor-Furtwacht.

## Abnahme-Raster (wird beim integrierten Build vervollständigt)

| Konzeptabschnitt | Nachweis/Status |
|---|---|
| Gemeinsamer Solo-Kern, Echtzeit, Runden, Pause, exaktes Replay | Integration & technische Proben ausstehend |
| Wirtschaft, Arbeitskräfte, lokale Produktion, Versorgung, Handel, Logistik, KI | Integration & technische Proben ausstehend |
| Gelände, Übergänge, Bewegung, Mauern, Tore, obere Ebenen, Belagerung | Integration & technische Proben ausstehend |
| Epochen, Fraktionen, Forschung, Modernisierung, Diplomatie, Fog, Helden/Fähigkeiten | Integration & technische Proben ausstehend |
| Freie Solo-Partie, Sandbox, direkte Welt, Szenarien und Kampagne | Integration & technische Proben ausstehend |
| Management: Agenten, Gruppen, Bedürfnisse, Warteschlangen, Tickets, Leistungen, Personal, Disposition, Termine | Integration & technische Proben ausstehend |
| Management: Infrastruktur, Fahrzeuge, Filialen, Innenräume, Montage und Finanzen | Integration & technische Proben ausstehend |
| Gemeinsame Stadtbasis | Gemeinsame Raster, Kapazität, Ledger, Zyklen, Arbeitskräfte, Anschlussregeln; bestehende Stadt-Regression, keine heimliche Migration |
| Vollständiger MCP-Autorenweg, Beispiele, Medienrollen und formatbezogene Validierung | Integration & technische Proben ausstehend |
| Leistung/Skalierung: 128×128/200 Einheiten/4 KI sowie 100/1k/10k Besucher | Keine zugesicherten Grenzen ohne Messung |
| Multiplayer | Explizit gestrichen durch Sascha, Konzept v9 |
