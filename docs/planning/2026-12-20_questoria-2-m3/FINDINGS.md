# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [ ] → Phase 2: `SavegameService.restorePending` und `separate` sichern abweichende Komplettstände unter `questoria.save.conflict.` je Konto, Profil und Welt mit individueller Kennung. Auch nach 409 wird bereits getrennt. Beim Journalumzug diese Einträge und den Puffer `questoria.save.v2.` erst nach erfolgreicher Übernahme entfernen. Die frühere Mengenvereinigung ist entfallen.
