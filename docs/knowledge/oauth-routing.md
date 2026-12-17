# OAuth-Routing auf Strato

Am 17.12.2026 zeigte der Browser bei der Discovery die Profilauswahl. Ohne Browser lieferte der Stand c5c2457 für beide Discovery-Adressen und POST /mcp eine HTML-Fehlerseite von Apache mit 404. /account lieferte eine Strato-Hinweisseite. /api/account/apps antwortete ohne Sitzung mit JSON und 401. Die öffentliche .htaccess stimmte mit dem Build überein.

Die Weiterleitung auf die Profilwahl war keine HTTP-Weiterleitung des Servers. Bei einem älteren Service Worker kann Angular die Navigation übernehmen. Zum Trennen beider Fälle die Adresse in PowerShell mit `curl.exe -i https://questoria.info/.well-known/oauth-authorization-server` direkt abfragen. Erwartet werden HTTP 200, JSON und der Aussteller https://questoria.info.

Die Korrektur verwendet relative Rewrite-Ziele wie die API-Brücke. Nach dem Deploy am 17.12.2026 lieferten beide Discovery-Adressen auf Strato JSON mit HTTP 200, POST /mcp ohne Token JSON mit HTTP 401 und /account die Questoria-Seite mit HTTP 200. Wenn die direkte Antwort stimmt und der Browser weiterhin die Profilwahl zeigt, den Service Worker durch ein frisches privates Fenster ausschließen.
