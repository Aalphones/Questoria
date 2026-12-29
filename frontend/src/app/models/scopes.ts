interface ScopeText {
  readonly label: string;
  /** Kurze Erklärung für das i-Zeichen in der Nutzerverwaltung. */
  readonly hint: string;
}

/** Texte zu den Rechten verbundener Apps. Welche Rechte es gibt und wer sie hat, bestimmt der Server. */
const SCOPE_TEXTS: Readonly<Record<string, ScopeText | undefined>> = {
  'content:read': {
    label: 'Inhalte und Entwürfe lesen',
    hint: 'Ohne dieses Recht sieht eine App keine Welten, Entwürfe, Medien und Leitfäden. Fast alles andere baut darauf auf.',
  },
  'draft:write': {
    label: 'Welten anlegen und Entwürfe ändern',
    hint: 'Eine App legt damit Welten an und baut Gebiete und Missionen. Spieler sehen davon nichts, bis eine Version veröffentlicht ist.',
  },
  'preview:read': {
    label: 'Vorschauen lesen',
    hint: 'Eine App öffnet damit einen Entwurf im Spiel und liest den Bericht dazu.',
  },
  'assets:write': {
    label: 'Medien hochladen und importieren',
    hint: 'Betrifft Bilder, Töne und 3D-Modelle für eigene Entwürfe, auch das Beauftragen neuer Bilder.',
  },
  'jobs:work': {
    label: 'Aufträge abholen und abschließen',
    hint: 'Braucht nur das Hilfsprogramm, das Bilder und Sprache auf dem eigenen Rechner erzeugt.',
  },
  'release:submit': {
    label: 'Entwürfe zur Prüfung einreichen',
    hint: 'Der Server prüft einen fertigen Entwurf vollständig. Veröffentlicht wird dabei noch nichts.',
  },
  'release:publish': {
    label: 'Versionen veröffentlichen',
    hint: 'Eine geprüfte Version wird damit für Spieler sichtbar.',
  },
  'release:rollback': {
    label: 'Zwischen Versionen wechseln',
    hint: 'Holt eine früher veröffentlichte Version einer eigenen Welt zurück.',
  },
  'world:share': {
    label: 'Welten teilen',
    hint: 'Gibt eine eigene Welt für ausgewählte andere Nutzer frei.',
  },
  'world:share:revoke': {
    label: 'Freigaben widerrufen',
    hint: 'Nimmt anderen Nutzern den Zugang zu einer geteilten Welt wieder weg.',
  },
  'community:publish': {
    label: 'Welten für alle sichtbar oder privat stellen',
    hint: 'Zeigt eine eigene Welt allen angemeldeten Nutzern in der Galaxie oder nimmt sie wieder heraus.',
  },
  'contribution:create': {
    label: 'Beiträge zu fremden Welten anlegen',
    hint: 'Geht nur bei Welten, deren Besitzer Beiträge erlaubt.',
  },
  'contribution:submit': {
    label: 'Beiträge einreichen und zurückziehen',
    hint: 'Legt einen fertigen Beitrag dem Besitzer der Welt vor.',
  },
  'contribution:review': {
    label: 'Beiträge zu eigenen Welten prüfen',
    hint: 'Nimmt Beiträge anderer an, lehnt sie ab oder bittet um Änderungen.',
  },
  'contribution:merge': {
    label: 'Angenommene Beiträge übernehmen',
    hint: 'Baut einen angenommenen Beitrag in den Entwurf der eigenen Welt ein.',
  },
  'world:report': {
    label: 'Welten melden',
    hint: 'Meldet dem Betreiber eine Welt, mit der etwas nicht stimmt.',
  },
  'concept:read': {
    label: 'Spielkonzepte lesen',
    hint: 'Betrifft nur verbundene Apps. Im Browser bleiben die eigenen Konzepte lesbar.',
  },
  'concept:write': {
    label: 'Spielkonzepte anlegen und ändern',
    hint: 'Betrifft nur verbundene Apps. Im Browser lassen sich eigene Konzepte weiter bearbeiten.',
  },
  'guide:propose': {
    label: 'Änderungen an Leitfäden vorschlagen',
    hint: 'Ein Vorschlag ändert nichts, bis der Betreiber ihn annimmt.',
  },
  'development:read': {
    label: 'Weiterentwicklung mitlesen',
    hint: 'Zeigt, woran an Questoria gerade gearbeitet wird und was geplant ist.',
  },
  'learning:read': {
    label: 'Lernergebnisse und Aufgabensätze lesen',
    hint: 'Zeigt Ergebnisse des eigenen Profils. Der Betreiber kann Ergebnisse aller Profile lesen.',
  },
  'learning:write': {
    label: 'Aufgabensätze und Lernziele ändern',
    hint: 'Erlaubt der App, Lernziele anzulegen und berechtigte Lernziele zu ändern.',
  },
  'development:propose': {
    label: 'Weiterentwicklung vorschlagen',
    hint: 'Schlägt neue Funktionen für Questoria vor. Umgesetzt werden sie erst nach Freigabe durch den Betreiber.',
  },
  'development:work': {
    label: 'Vorhaben zur Weiterentwicklung bearbeiten',
    hint: 'Holt freigegebene Vorhaben ab und meldet ihren Stand.',
  },
  'development:approve': {
    label: 'Vorhaben freigeben und abnehmen',
    hint: 'Entscheidet, was an Questoria umgesetzt wird.',
  },
  'users:manage': {
    label: 'Nutzer verwalten',
    hint: 'Legt Konten an, ändert, sperrt und löscht sie.',
  },
  'guide:manage': {
    label: 'Leitfäden ändern und Vorschläge entscheiden',
    hint: 'Ändert die gemeinsamen Regeln für alle Autoren.',
  },
  'moderation:decide': {
    label: 'Über Meldungen entscheiden',
    hint: 'Bearbeitet gemeldete Welten und kann sie sperren.',
  },
};

export function scopeLabel(scope: string): string {
  return SCOPE_TEXTS[scope]?.label ?? scope;
}

export function scopeHint(scope: string): string {
  return SCOPE_TEXTS[scope]?.hint ?? '';
}
