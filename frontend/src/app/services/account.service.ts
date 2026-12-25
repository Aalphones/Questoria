import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, map, takeUntil, tap } from 'rxjs';

import { AuthUser } from '../models/auth.types';
import { AuthService } from './auth.service';

export interface ConnectedApp {
  family: string;
  client_name: string;
  client_host: string;
  scopes: string[];
  granted: string[];
  available: string[];
  connected_at: string;
  last_used_at: string | null;
}

const ACCOUNT = '/api/account';
const APPS = `${ACCOUNT}/apps`;

@Service()
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  updateEmail(email: string | null, currentPassword: string): Observable<AuthUser> {
    return this.http
      .patch<{ user: AuthUser }>(ACCOUNT, { email, current_password: currentPassword })
      .pipe(
        takeUntil(this.auth.sessionChanged$),
        map(({ user }) => user),
        tap((user) => this.auth.refreshUser(user)),
      );
  }

  updatePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http
      .put<void>(`${ACCOUNT}/password`, {
        current_password: currentPassword,
        new_password: newPassword,
      })
      .pipe(takeUntil(this.auth.sessionChanged$));
  }

  apps(): Observable<ConnectedApp[]> {
    return this.http.get<{ apps: ConnectedApp[] }>(APPS).pipe(
      takeUntil(this.auth.sessionChanged$),
      map(({ apps }) => apps),
    );
  }

  setPermission(family: string, scope: string, enabled: boolean): Observable<ConnectedApp[]> {
    return this.http
      .patch<{ apps: ConnectedApp[] }>(`${APPS}/${encodeURIComponent(family)}`, { scope, enabled })
      .pipe(
        takeUntil(this.auth.sessionChanged$),
        map(({ apps }) => apps),
      );
  }

  disconnect(family: string): Observable<void> {
    return this.http
      .delete<void>(`${APPS}/${encodeURIComponent(family)}`)
      .pipe(takeUntil(this.auth.sessionChanged$));
  }
}
