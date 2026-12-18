import { DOCUMENT } from '@angular/common';
import { Service, computed, inject, signal } from '@angular/core';

import { DraftPreviewService, PREVIEW_PROFILE_ID } from './draft-preview.service';

const ACTIVE_PROFILE_STORAGE_KEY = 'questoria.profile.v1';

/**
 * Hält, was das Kind gerade spielt. In Meilenstein 1 nur die Auswahl aus dem
 * Main-Hub; Fortschritt und Savegame kommen später dazu und leben dann
 * ebenfalls hier, nicht im Content.
 *
 * `activeProfileId` überlebt ein Neuladen der Seite über den Browser-Speicher
 * (Plan Phase 4, AK 5) — geprüft gegen die geladene Profilliste wird der Wert
 * in `ProfileService.ensureLoaded()`, nicht hier: diese Klasse kennt nur den
 * Speicherplatz, nicht den Account.
 */
@Service()
export class GameStateService {
  private readonly sessionStorage = inject(DOCUMENT).defaultView?.sessionStorage;
  private readonly preview = inject(DraftPreviewService);

  readonly activeThemeId = signal<string | null>(null);
  readonly activeDifficultyLevel = signal<string | null>(null);
  readonly activeProfileId = signal<number | null>(this.readStoredProfileId());

  /**
   * Unter diesem Schlüssel liegen Spielstand, Erfolge, Statistik und Laufstart. In einer Entwurfsvorschau
   * ist das nie ein echtes Profil, damit dessen Stand unberührt bleibt.
   */
  readonly playerKey = computed(() =>
    this.preview.active() ? PREVIEW_PROFILE_ID : this.activeProfileId(),
  );

  setActiveProfile(profileId: number): void {
    if (this.activeProfileId() !== profileId) this.reset();
    this.activeProfileId.set(profileId);
    this.sessionStorage?.setItem(ACTIVE_PROFILE_STORAGE_KEY, String(profileId));
  }

  clearActiveProfile(): void {
    this.reset();
    this.activeProfileId.set(null);
    this.sessionStorage?.removeItem(ACTIVE_PROFILE_STORAGE_KEY);
  }

  setActiveTheme(themeId: string): void {
    const isNewTheme = this.activeThemeId() !== themeId;

    this.activeThemeId.set(themeId);

    if (isNewTheme) {
      // Eine neue Welt bringt eigene Lernstufen mit — die alte Auswahl wäre dort ungültig.
      // Der Resolver ruft diese Methode bei jeder Navigation innerhalb derselben Welt
      // erneut auf — ohne die Prüfung würde die Stufenwahl bei jedem Screenwechsel verloren gehen.
      this.activeDifficultyLevel.set(null);
    }
  }

  setActiveDifficultyLevel(levelId: string): void {
    this.activeDifficultyLevel.set(levelId);
  }

  reset(): void {
    this.activeThemeId.set(null);
    this.activeDifficultyLevel.set(null);
  }

  private readStoredProfileId(): number | null {
    const raw = this.sessionStorage?.getItem(ACTIVE_PROFILE_STORAGE_KEY);

    if (raw === null || raw === undefined) {
      return null;
    }

    const parsed = Number(raw);

    return Number.isInteger(parsed) ? parsed : null;
  }
}
