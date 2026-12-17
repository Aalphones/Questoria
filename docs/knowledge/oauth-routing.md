# OAuth-Routing auf Strato

Am 17.12.2026 zeigte der Browser bei der Discovery die Profilauswahl. Ohne Browser lieferte der Stand c5c2457 für beide Discovery-Adressen und POST /mcp eine HTML-Fehlerseite von Apache mit 404. /account lieferte eine Strato-Hinweisseite. /api/account/apps antwortete ohne Sitzung mit JSON und 401. Die öffentliche .htaccess stimmte mit dem Build überein.

Die Weiterleitung auf die Profilwahl war keine HTTP-Weiterleitung des Servers. Bei einem älteren Service Worker kann Angular die Navigation übernehmen. Zum Trennen beider Fälle die Adresse in PowerShell mit `curl.exe -i https://questoria.info/.well-known/oauth-authorization-server` direkt abfragen. Erwartet werden HTTP 200, JSON und der Aussteller https://questoria.info.

Die Korrektur verwendet relative Rewrite-Ziele wie die API-Brücke. Die Wirkung auf Strato ist noch offen. Nach dem Frontend-Deploy zusätzlich `curl.exe -i -X POST https://questoria.info/mcp` prüfen. Ohne Token muss JSON mit 401 zurückkommen. Erst wenn die direkte Antwort stimmt und der Browser weiterhin die Profilwahl zeigt, den Service Worker durch ein frisches privates Fenster ausschließen.
