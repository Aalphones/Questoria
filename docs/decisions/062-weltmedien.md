# ADR-062 · Weltmedien

## Entscheidung

Autoren und Betreiber können über MCP mit `assets:write` Medien zu einer veröffentlichten Welt hinzufügen, die sie spielen dürfen. Betreiber können das für jede aktive, ungesperrte Welt. Reine Spielerkonten haben gemäß ADR-054 keinen MCP-Zugang. Das Kontingent belastet das auftraggebende oder hochladende Konto. Ein Betreiber-Worker übernimmt Bilder und Sprachaufnahmen kontenübergreifend, Gebäude baut er weiter für das eigene Konto.

Spielberechtigte Nutzer können Weltmedien über eine spielbare Release-Adresse abrufen. Das Backend prüft Welt, Release, Medienstatus und Dateihash. Die Aufnahme ins Release-Manifest ist optional. Der Weltbesitzer darf Weltmedien in Entwürfen und Releases verwenden. Hochladende und Betreiber können ein Weltmedium sperren. Der Sperrvorgang wirkt auch bei Medien im Release-Manifest.

## Alternative

Medien je Spielerprofil hätten getrennte Zugriffs- und Auslieferungsregeln erfordert. Die gemeinsame Ablage stellt Medien für alle bereit, die die Welt bereits spielen dürfen.
