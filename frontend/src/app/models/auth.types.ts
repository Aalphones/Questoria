/**
 * Anmeldung und Profile, verbindlich beschrieben im Plan-Kontrakt
 * (`docs/archive/2026-12/2026-12-22_nutzerverwaltung/README.md`).
 */

export interface AuthUser {
  id: number;
  username: string;
  email: string | null;
  is_admin: boolean;
}

export interface PlayerProfile {
  id: number;
  display_name: string;
  avatar: string | null;
  selected_theme: string | null;
  selected_level: string | null;
}

/** Mitgelieferte Bilder unter `data/avatars/`, synchron mit dem ProfileValidator. */
export const AVAILABLE_AVATARS: readonly string[] = [
  'ladybug.png',
  'bloom.png',
  'einhorn.png',
  'gabby.png',
  'avatar_drache.png',
  'avatar_fuchs.png',
  'avatar_eule.png',
  'avatar_katze.png',
  'avatar_roboter.png',
  'avatar_astronautin.png',
  'avatar_pirat.png',
  'avatar_meerjungfrau.png',
];
