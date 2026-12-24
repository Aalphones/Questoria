# ADR-029 — Auslieferung prüft Sitzung und Zugriff auf Welt und Release

**Datum:** 15.12.2026 · **Status:** angenommen

**Vorgänger:** ergänzt [ADR-008](008-zugang-und-sitzung.md): Login bleibt Pflicht, aber ein gültiges Sitzungs-Cookie allein genügt nicht mehr. Ändert Critical Rule 6 in `AGENTS.md`. Setzt [ADR-028](028-besitz-rechte-und-beitraege.md) (Rechte-Wahrheit in MySQL) und [ADR-030](030-release-schnitt.md) (Releases) voraus. Quelle: Masterplan §§ 3.4 „Community-Zugriff“, 5.6 „Spieler-Auslieferung“.

## Kontext

Seit Meilenstein 4 läuft jede Anfrage unter `/content/` durch `backend/public/content-gate.php`. Die Weiche prüft nur Signatur und Ablauf des Tokens in `qst_session`, bewusst ohne Datenbank, damit eine hakende Datenbank nicht die ganze Optik des Spiels mitnimmt (ADR-008, Nachtrag). Das reichte, solange alle Angemeldeten alles sehen durften. Mit privaten Entwürfen, privaten Releases, gezielten Freigaben und gesperrten Welten (ADR-028) muss die Auslieferung wissen, **welche** Welt in **welchem** Release dieser Account sehen darf.

## Betrachtete Optionen

1. **Weiche unverändert lassen, Schutz nur über schwer erratbare Adressen.** Eine Adresse, die einmal geteilt oder geloggt wurde, öffnet die Datei für jeden Angemeldeten, auch nach Rückzug der Welt. Widerspricht „unbekannter Zugriff wird abgelehnt“. Verworfen.
2. **Signierte, langlebige Datei-Adressen ohne Sitzungsbezug (CDN-Muster).** Schnell und cachebar, aber eine Adresse wäre ohne Login abrufbar und ein Widerruf erst nach Ablauf wirksam. Verworfen (Critical Rule 6: kein Zugang ohne Login).
3. **Jede Katalog-, Content-, Manifest- und Asset-Route prüft Sitzung und Zugriff auf Welt und Release gegen MySQL; im Zweifel ablehnen.** Gewählt.

## Entscheidung

**Zwei Prüfungen, beide Pflicht.** Jede Anfrage auf Weltkatalog, Content-JSON, Release-Manifest und Assets prüft (1) eine gültige Sitzung und (2) dass dieser Account die angefragte Welt im angefragten Release sehen darf: über Besitz, eine Spielfreigabe, die entsprechende Beitragsprüfung, Community-Sichtbarkeit oder das Betreiberrecht nach [ADR-046](046-ein-nutzer-ist-ein-spieler.md). Die Welt und ihr Release müssen in MySQL zusammengehören. Das Betreiberrecht wird bei jeder Anfrage anhand von `OPERATOR_USER_IDS` geprüft und erzeugt keine Freigabe.

**Fail closed.** Kann die Zugriffsfrage nicht beantwortet werden — unbekannte Welt, unbekannter Release, Datenbank nicht erreichbar, fehlender Release-Bezug in der Adresse —, wird abgelehnt, ohne ein Byte Dateiinhalt. Fremde und nicht vorhandene Welten antworten gleich.

**Kein gemeinsamer Zwischenspeicher.** Antworten tragen weiter `Cache-Control: private`; kein öffentliches CDN-Caching. Der Browser-Cache des angemeldeten Geräts bleibt erlaubt. Weil Adressen die Release-ID enthalten (ADR-030), mischt der Cache keine Stände.

**Rückzug** entfernt die Welt für alle. Bei einer **Weltsperre** können Betreiber eine weiterhin aktive veröffentlichte Welt lesen und spielen. Für alle anderen entfällt der Zugriff einschließlich Katalog und Medien. Eine gesonderte Mediensperre bleibt wirksam. Die Betreiberansicht umfasst auch private Veröffentlichungen ohne Freigabe. Das gilt für die Spielersitzung und die lesende MCP-Übersicht. Für Beiträge gelten die bisherigen Zugriffsprüfungen. Bereits geladene Bytes sind nicht rückholbar.

**Entwürfe werden nie über die Spieler-Auslieferung ausgeliefert.** Vorschauen laufen über einen eigenen, kurzlebigen Weg der Autorenebene (Masterplan `preview_draft`, M2).

## Konsequenzen

- **Critical Rule 6 ändert sich:** kein Zugang ohne Login, und eine gültige Sitzung allein öffnet keine Welt. Eine Content-Datei, die ohne passenden Welt- und Release-Zugriff abrufbar ist, ist ein Bug.
- Die Begründung aus ADR-008, die Weiche ohne Datenbank laufen zu lassen, fällt für Content weg: ohne Datenbank gibt es keine Antwort auf die Zugriffsfrage, also auch keine Bilder. Das ist der Preis von fail closed. Ein gelöschter Account kommt damit auch nicht mehr 30 Tage lang an Bilddateien.
- 🟡 **Offen bis M1:** Wie teuer eine Zugriffsprüfung je Bild und Ton auf Strato ist. Falls zu teuer, darf die Entscheidung je Sitzung und Release kurz zwischengespeichert werden (etwa als kurzlebiges signiertes Zugriffs-Ticket); die Lebensdauer begrenzt dann die Verzögerung eines Widerrufs und wird in dieser ADR nachgetragen. Phase 6 von M0 prüft den geschützten Abruf auf Strato.
- Feste Profilbilder unter `data/avatars/` brauchen eine Sitzung. Hochgeladene Profilbilder brauchen zusätzlich die Zuordnung zum eigenen Konto oder das Betreiberrecht.
- **Rückweg:** Die Zugriffsprüfung sitzt an einer Stelle (Weiche bzw. Content-Routen). Lässt man sie weg, fällt das Verhalten auf ADR-008 zurück — zulässig nur, solange alle Accounts alle Welten sehen dürfen, also ohne private Welten und ohne fremde Creator.
