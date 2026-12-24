import { HttpClient } from '@angular/common/http';
import { Service, inject, signal } from '@angular/core';
import { Observable, Subject, finalize, map, of, shareReplay, takeUntil, tap } from 'rxjs';

import { PlayerProfile } from '../models/auth.types';
import { GameStateService } from './game-state.service';

type ProfilePatch = Partial<
  Pick<PlayerProfile, 'display_name' | 'avatar' | 'selected_theme' | 'selected_level'>
>;

/** Lädt das Profil des angemeldeten Kontos, bevor dessen Spielstand geöffnet wird. */
@Service()
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly gameState = inject(GameStateService);
  private readonly current = signal<PlayerProfile | null>(null);
  private readonly reset$ = new Subject<void>();

  readonly profile = this.current.asReadonly();

  private load$: Observable<PlayerProfile> | null = null;

  ensureLoaded(): Observable<PlayerProfile> {
    const profile = this.profile();
    if (profile !== null) {
      return of(profile);
    }

    if (this.load$ === null) {
      this.load$ = this.http.get<{ profiles: PlayerProfile[] }>('/api/profiles').pipe(
        takeUntil(this.reset$),
        map(({ profiles }) => {
          const [profile] = profiles;
          if (!profile || profiles.length !== 1) {
            throw new Error('Das Spielprofil fehlt.');
          }
          return profile;
        }),
        tap((profile) => {
          this.gameState.setActiveProfile(profile.id);
          this.current.set(profile);
        }),
        finalize(() => (this.load$ = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }

    return this.load$;
  }

  update(profileId: number, patch: ProfilePatch): Observable<PlayerProfile> {
    return this.applyUpdate(
      this.http.patch<{ profile: PlayerProfile }>(`/api/profiles/${profileId}`, patch),
    );
  }

  uploadAvatar(profileId: number, png: Blob): Observable<PlayerProfile> {
    return this.applyUpdate(
      this.http.put<{ profile: PlayerProfile }>(`/api/profiles/${profileId}/avatar`, png),
    );
  }

  refreshIdentity(profileId: number, identity: Pick<PlayerProfile, 'display_name' | 'avatar'>): void {
    const profile = this.profile();
    if (profile?.id === profileId) this.current.set({ ...profile, ...identity });
  }

  reset(): void {
    this.reset$.next();
    this.current.set(null);
    this.load$ = null;
    this.gameState.clearActiveProfile();
  }

  private applyUpdate(request: Observable<{ profile: PlayerProfile }>): Observable<PlayerProfile> {
    return request.pipe(
      takeUntil(this.reset$),
      map(({ profile }) => profile),
      tap((profile) => this.current.set(profile)),
    );
  }
}
