import { HttpClient } from '@angular/common/http';
import { Service, inject, signal } from '@angular/core';
import { Observable, Subject, catchError, map, of, shareReplay, tap } from 'rxjs';

import { AuthUser } from '../models/auth.types';
import { ProfileService } from './profile.service';

/**
 * Hält den angemeldeten Benutzer im Speicher — die Sitzung selbst steckt im
 * HttpOnly-Cookie ([ADR-008](../../../../docs/decisions/008-zugang-und-sitzung.md)),
 * hier landet nie ein Token.
 */
@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly profileService = inject(ProfileService);

  private readonly user = signal<AuthUser | null>(null);
  private readonly sessionChanges = new Subject<void>();
  readonly currentUser = this.user.asReadonly();
  readonly sessionChanged$ = this.sessionChanges.asObservable();

  // Merkt sich, ob eine Sitzungsprüfung bereits gelaufen ist (per `GET
  // /api/auth/me`, Login oder Logout) — ohne diese Markierung würde ein
  // gecachtes `restoreSession()`-Ergebnis von vor dem Login/Logout weiter
  // ausgeliefert und der Wächter träfe eine veraltete Entscheidung.
  private sessionChecked = false;

  private restoreSession$: Observable<AuthUser | null> | null = null;

  login(email: string, password: string): Observable<AuthUser> {
    return this.http.post<{ user: AuthUser }>('/api/auth/login', { email, password }).pipe(
      map((response) => response.user),
      tap((user) => {
        this.setUser(user);
        this.sessionChecked = true;
      }),
    );
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', null).pipe(tap(() => this.markSignedOut()));
  }

  /**
   * Von jedem Ort aufrufbar, der eine ungültige Sitzung feststellt — aktuell
   * der `session-expired.interceptor.ts` bei einem `401`. Setzt den Benutzer
   * zurück, ohne einen erneuten `restoreSession()`-Aufruf gegen den Server
   * auszulösen (die Sitzung ist ja bereits nachweislich ungültig).
   */
  markSignedOut(): void {
    this.setUser(null);
    this.sessionChecked = true;
    // Ohne das würde nach einer erneuten Anmeldung mit einem anderen Account
    // noch die Profilliste des vorherigen im Speicher stehen (Plan Phase 4:
    // „beim Anmelden mit einem anderen Account wird der Wert verworfen").
    this.profileService.reset();
  }

  /**
   * Prüft die bestehende Sitzung genau einmal pro Seitenaufruf — der Wächter
   * (`auth.guard.ts`) wartet einmal darauf, bevor er auf `/login` umleitet,
   * sonst wirft ein Neuladen jeden angemeldeten Benutzer raus.
   */
  restoreSession(): Observable<AuthUser | null> {
    if (this.sessionChecked) {
      return of(this.currentUser());
    }

    if (this.restoreSession$ === null) {
      this.restoreSession$ = this.http.get<{ user: AuthUser }>('/api/auth/me').pipe(
        map((response) => response.user),
        tap((user) => this.setUser(user)),
        catchError(() => {
          this.setUser(null);

          return of(null);
        }),
        tap(() => {
          this.sessionChecked = true;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }

    return this.restoreSession$;
  }

  private setUser(user: AuthUser | null): void {
    const accountChanged = this.currentUser()?.id !== user?.id;

    this.user.set(user);
    if (accountChanged) {
      this.sessionChanges.next();
    }
  }
}
