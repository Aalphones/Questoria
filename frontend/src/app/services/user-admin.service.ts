import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import type { AssignableRole, AuthUser } from '../models/auth.types';
import { apiError, errorStatus } from './api-error';
import type { Objective, Stage } from './learning-adapt';

export interface ManagedUser extends AuthUser {
  readonly profile_id: number | null;
  readonly display_name: string;
  readonly avatar: string | null;
  readonly blocked: boolean;
  /** Rechte, die verbundene Apps dieses Kontos nicht nutzen dürfen. */
  readonly disabled_scopes: readonly string[];
  readonly created_at: string;
  readonly last_login: string | null;
}

export interface UserList {
  readonly users: ManagedUser[];
  /** Alle Rechte der Rolle Autor. Nur sie lassen sich je Konto abschalten. */
  readonly author_scopes: readonly string[];
}

export type LearningRule = Stage | 'auto';

/** Ein Lernziel mit seinem weltübergreifenden Stand für ein Profil. */
export interface LearningObjective extends Objective {
  readonly title: string | null;
}

export interface LearningState {
  readonly objectives: readonly LearningObjective[];
  readonly game_rule?: LearningRule;
}

interface NewUser {
  username: string;
  password: string;
  display_name?: string;
  email: string | null;
  role: AssignableRole;
}

export interface ManagedUserPatch {
  username?: string;
  display_name?: string;
  email?: string | null;
  blocked?: boolean;
  avatar?: string;
  role?: AssignableRole;
  disabled_scopes?: string[];
}

const USERS_URL = '/api/admin/users';

@Injectable({ providedIn: 'root' })
export class UserAdminService {
  private readonly http = inject(HttpClient);

  list(): Observable<UserList> {
    return this.http.get<UserList>(USERS_URL);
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

  learningState(profileId: number): Observable<LearningState> {
    return this.http.get<LearningState>(`/api/admin/profiles/${profileId}/learning-state`);
  }

  setGameRule(profileId:number, rule:LearningRule): Observable<LearningRule> {
    return this.http.put<{game_rule:LearningRule}>(`/api/admin/profiles/${profileId}/learning-game-rule`,{rule})
      .pipe(map(({game_rule})=>game_rule));
  }

  setLearningRule(profileId: number, objectiveId: string, rule: LearningRule): Observable<LearningRule> {
    return this.http.put<{ rule: LearningRule }>(
      `/api/admin/profiles/${profileId}/learning-rules/${encodeURIComponent(objectiveId)}`, { rule },
    ).pipe(map(({ rule: saved }) => saved));
  }
}

export function userAdminError(error: unknown, fallback: string): string {
  if (errorStatus(error) === 404) return 'Der Nutzer oder die Nutzerverwaltung ist nicht mehr verfügbar.';
  return apiError(error, fallback);
}
