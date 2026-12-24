import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import type { AuthUser } from '../models/auth.types';

export interface ManagedUser extends AuthUser {
  readonly profile_id: number | null;
  readonly display_name: string;
  readonly avatar: string | null;
  readonly blocked: boolean;
  readonly created_at: string;
  readonly last_login: string | null;
}

interface NewUser {
  username: string;
  password: string;
  display_name?: string;
  email: string | null;
}

export interface ManagedUserPatch {
  username?: string;
  display_name?: string;
  email?: string | null;
  blocked?: boolean;
  avatar?: string;
}

const USERS_URL = '/api/admin/users';

@Injectable({ providedIn: 'root' })
export class UserAdminService {
  private readonly http = inject(HttpClient);

  list(): Observable<ManagedUser[]> {
    return this.http.get<{ users: ManagedUser[] }>(USERS_URL).pipe(map(({ users }) => users));
  }

  create(fields: NewUser): Observable<ManagedUser> {
    return this.http.post<{ user: ManagedUser }>(USERS_URL, fields).pipe(map(({ user }) => user));
  }

  update(id: number, patch: ManagedUserPatch): Observable<ManagedUser> {
    return this.http.patch<{ user: ManagedUser }>(`${USERS_URL}/${id}`, patch).pipe(map(({ user }) => user));
  }

  setPassword(id: number, password: string): Observable<void> {
    return this.http.put<void>(`${USERS_URL}/${id}/password`, { new_password: password });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${USERS_URL}/${id}`);
  }
}

export function userAdminError(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Keine Verbindung. Prüfe dein Netz und versuche es noch einmal.';
    if (error.status === 404) return 'Der Nutzer oder die Nutzerverwaltung ist nicht mehr verfügbar.';
    if (error.status === 409 || error.status === 422) {
      const body: { error?: { message?: unknown } } | null = error.error;
      if (typeof body?.error?.message === 'string') return body.error.message;
    }
  }
  return fallback;
}
