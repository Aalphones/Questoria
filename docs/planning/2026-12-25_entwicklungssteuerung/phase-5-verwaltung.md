# Phase 5 · Verwaltung per MCP

## Kontext

[Kontrakt](README.md#kontrakt) · [ADR-054](../../decisions/054-drei-rollen-und-alles-per-mcp.md). B/Controllers/{UserAdminController,GuideController,ConceptController}.php, B/OAuth/Connections.php, B/Auth/Audit.php, B/Repositories/UserRepository.php, B/Documents/Documents.php, B/Mcp/{DocumentTools,Registry,Tool}.php, `backend/public/index.php` (alle schreibenden Browser-Routen).

Regel: Werkzeug und Browser-Route rufen dieselbe Fachfunktion. Prüfungen, die heute im Controller stehen, wandern zuerst in eine gemeinsame Klasse (eigener Commit ohne Verhaltensänderung).

## Umsetzung

- [ ] Bestandsliste aller schreibenden Browser-Routen gegen die MCP-Werkzeuge, Ergebnis ins Report-Back. Jede Lücke bekommt ein Werkzeug oder steht als Ausnahme drin (Anmelden, Abmelden, Passwörter, Spielstand, eigenes Profilbild-Hochladen).
- [ ] Nutzer (`users:manage`): `list_users`, `get_user` (Rolle, abgeschaltete Rechte, wirksame Rechte), `create_user` (ohne Passwort in der Anfrage; der Server setzt ein zufälliges, der Hinweis nennt die Seite „Nutzer“), `update_user` (Name, E-Mail, Rolle, gesperrt, abgeschaltete Rechte), `delete_user` mit `confirm_name`, `list_audit_events`.
- [ ] Verbindungen: `list_connections`, `set_connection_permission`, `disconnect_connection`; eigene mit `content:read`, fremde mit `users:manage`. Die Verbindung, die den Aufruf stellt, kann bei sich selbst nur Rechte abschalten, nicht einschalten.
- [ ] Leitfäden (`guide:manage`): `save_guide`, `archive_guide` mit `confirm_slug`, `decide_guide_proposal` mit Begründung; `list_guide_proposals` bekommt `all` für den Betreiber.
- [ ] Konzepte (`concept:write`, nur Eigentümer): `delete_concept` mit `confirm_title`, `delete_concept_file`.
- [ ] Löschende Werkzeuge tragen `destructiveHint` (`Tool::annotations` mit `D`). Jeder Schreibzugriff steht im Protokoll, mit Herkunft MCP.
- [ ] Den Kopfkommentar in `DocumentTools` und `GuideController` („Löschen und Freigeben gehen nur im Browser“) an ADR-054 anpassen.

## Abnahmekriterien

- [ ] Die Bestandsliste hat keine Lücke ohne Begründung.
- [ ] Lokal belegt: Ein Autor bekommt bei jedem Verwaltungswerkzeug eine Ablehnung; ein Betreiberkonto lässt sich per MCP weder sperren noch löschen noch umbenennen.
- [ ] `composer lint` ist grün.

## Report-Back
