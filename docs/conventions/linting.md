# Linting Conventions — Questoria

`tools/check.ps1` prüft PHP-Syntax, PHP-Stil, Angular-Lint und Build in einem Lauf (rund 45 Sekunden) und installiert den PHP-Fixer nach, den `deploy.cmd` entfernt. Der Verwalter startet das Skript vor jeder Fertigmeldung einer Umsetzung (`.verwalter/stationen.json`) und lehnt sie bei Fehlern ab.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/check.ps1
```

## Frontend (`frontend/`)

| Tool | Zweck |
|---|---|
| ESLint (Angular ESLint config) | TS/HTML-Lint |
| Prettier | Formatierung |

```bash
npm run lint
npm run format
```

## Backend (`backend/`)

| Tool | Zweck |
|---|---|
| `friendsofphp/php-cs-fixer` | Code-Style (`@PSR12` + Projekt-Regeln, siehe `docs/conventions/php.md`) |

```bash
composer lint          # --dry-run --diff
composer lint:fix       # ohne --dry-run
```

## Content (`data/themes/`)

Kein klassischer Linter — die Schema-Checkliste in
`data/_authoring/JSON_SCHEMA_REFERENCE.md` Abschnitt 6 übernimmt diese Rolle
manuell, bis eine Validierungs-Engine existiert (bewusst außerhalb MVP-Scope,
siehe `docs/PROJECT.md`).

## Critical Rules

1. **Lint läuft vor jedem Commit, nicht danach** — CI ist das Netz, nicht der Ersatz für den lokalen Lauf.
