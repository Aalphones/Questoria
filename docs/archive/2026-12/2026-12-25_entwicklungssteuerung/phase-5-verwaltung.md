# Phase 5 · Verwaltung per MCP

## Kontext

[Kontrakt](README.md#kontrakt) · [ADR-054](../../../decisions/054-drei-rollen-und-alles-per-mcp.md). B/Controllers/{UserAdminController,GuideController,ConceptController}.php, B/OAuth/Connections.php, B/Auth/Audit.php, B/Repositories/UserRepository.php, B/Documents/Documents.php, B/Mcp/{DocumentTools,Registry,Tool}.php, `backend/public/index.php` (alle schreibenden Browser-Routen).

Regel: Werkzeug und Browser-Route rufen dieselbe Fachfunktion. Prüfungen, die heute im Controller stehen, wandern zuerst in eine gemeinsame Klasse (eigener Commit ohne Verhaltensänderung).

## Umsetzung

- [x] Bestandsliste aller schreibenden Browser-Routen gegen die MCP-Werkzeuge, Ergebnis ins Report-Back. Jede Lücke bekommt ein Werkzeug oder steht als Ausnahme drin (Anmelden, Abmelden, Passwörter, Spielstand, eigenes Profilbild-Hochladen).
- [x] Nutzer (`users:manage`): `list_users`, `get_user` (Rolle, abgeschaltete Rechte, wirksame Rechte), `create_user` (ohne Passwort in der Anfrage; der Server setzt ein zufälliges, der Hinweis nennt die Seite „Nutzer“), `update_user` (Name, E-Mail, Rolle, gesperrt, abgeschaltete Rechte), `delete_user` mit `confirm_name`, `list_audit_events`.
- [x] Verbindungen: `list_connections`, `set_connection_permission`, `disconnect_connection`; eigene mit `content:read`, fremde mit `users:manage`. Die Verbindung, die den Aufruf stellt, kann bei sich selbst nur Rechte abschalten, nicht einschalten.
- [x] Leitfäden (`guide:manage`): `save_guide`, `archive_guide` mit `confirm_slug`, `decide_guide_proposal` mit Begründung; `list_guide_proposals` bekommt `all` für den Betreiber.
- [x] Konzepte (`concept:write`, nur Eigentümer): `delete_concept` mit `confirm_title`, `delete_concept_file`.
- [x] Löschende Werkzeuge tragen `destructiveHint` (`Tool::annotations` mit `D`). Jeder Schreibzugriff steht im Protokoll, mit Herkunft MCP.
- [x] Den Kopfkommentar in `DocumentTools` und `GuideController` („Löschen und Freigeben gehen nur im Browser“) an ADR-054 anpassen.

## Abnahmekriterien

- [x] Die Bestandsliste hat keine Lücke ohne Begründung.
- [x] Lokal belegt: Ein Autor bekommt bei jedem Verwaltungswerkzeug eine Ablehnung; ein Betreiberkonto lässt sich per MCP weder sperren noch löschen noch umbenennen.
- [x] `composer lint` ist grün.

## Report-Back

Stand 26.12.2026: umgesetzt, nicht ausgeliefert. 109 Proben gegen das echte Backend mit Wegwerf-MySQL und dem MCP-SDK-Client (Antworten gegen `outputSchema` geprüft) sind grün, PHP-Lint ist grün. MariaDB ungeprüft.

### Bestandsliste der schreibenden Browser-Routen

| Browser-Route | Werkzeug oder Ausnahme |
|---|---|
| `POST /api/admin/users`, `PATCH` und `DELETE /api/admin/users/{id}` | `create_user`, `update_user`, `delete_user` |
| `PUT /api/admin/users/{id}/password` | Ausnahme: Passwort |
| `PATCH` und `DELETE /api/account/apps/{family}` | `set_connection_permission`, `disconnect_connection` |
| `PATCH /api/account` (eigene E-Mail, verlangt das Passwort), `PUT /api/account/password` | Ausnahme: Passwort |
| `POST` und `PUT /api/concepts`, `PUT .../files` | `save_concept`, `add_concept_file` |
| `DELETE /api/concepts/{id}` und `.../files/{fileId}` | `delete_concept`, `delete_concept_file` |
| `PUT` und `DELETE /api/admin/guides/{slug}`, `POST /api/admin/guide-proposals/{id}/decision` | `save_guide`, `archive_guide`, `decide_guide_proposal` |
| `PATCH /api/profiles/{id}` | `update_profile` (Anzeigename, Profilbildwahl); gewählte Welt und Stufe sind Ausnahme: Spielstand |
| `PUT /api/profiles/{id}/avatar` | Ausnahme: eigenes Profilbild-Hochladen |
| Spielstände, Erfolge, Statistik | Ausnahme: Spielstand |
| `POST /api/reports` | `report_world` (vorhanden) |
| `POST /api/draft-preview/{token}/report` | Ausnahme: liefert das laufende Vorschauspiel, gelesen mit `get_preview_report` |
| `POST /api/auth/login`, `logout` | Ausnahme: Anmelden, Abmelden |
| `POST /api/setup/user`, `POST /api/migrate` | Ausnahme: Einrichtung des Servers mit eigenem Token |
| `/oauth/register`, `authorize`, `token`, `revoke` | Ausnahme: Verbindungsprotokoll selbst; Trennen geht über `disconnect_connection` |

### Abweichungen und Grenzen

- Zusätzlich zum Plan: `update_profile`, sonst hätte `PATCH /api/profiles` keine Entsprechung.
- Im Protokoll stehen Verwaltungsschritte (Konten, Verbindungen, Leitfäden, Löschen von Konzepten und Dateien, eigenes Profil), nicht jede Inhaltsänderung wie `save_concept` oder `apply_changes`.
- Eine Verbindung mit nur `content:read` kann bei einer anderen Verbindung desselben Kontos abgeschaltete Rechte wieder einschalten, nur bei sich selbst nicht. Das folgt dem Plan.
- Migration 046 ergänzt `audit_log.source`; ältere Einträge haben keine Herkunft.
