/** Eine installierte Welt, so wie die Galaxiekarte sie braucht: Anzeigeform ohne Content-Typen. */
export interface GalaxyWorld {
  readonly id: string;
  readonly name: string;
  /** Aufgelöste Bild-URL des Weltbilds — `null`, solange keines existiert (Platzhalterkugel). */
  readonly coverUrl: string | null;
  /** Kurztext im Namens-Schild, z. B. „Offen · Etappe 2". */
  readonly statusLabel: string;
  /** Zuletzt gespielte Welt — bekommt einen kräftigeren Schein. */
  readonly active: boolean;
}
