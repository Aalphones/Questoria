import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface ConnectedApp {
  family: string;
  client_name: string;
  client_host: string;
  scopes: string[];
  connected_at: string;
  last_used_at: string | null;
}

const APPS = '/api/account/apps';

@Service()
export class AccountService {
  private readonly http = inject(HttpClient);

  apps(): Observable<ConnectedApp[]> {
    return this.http.get<{ apps: ConnectedApp[] }>(APPS).pipe(map((response) => response.apps));
  }

  disconnect(family: string): Observable<void> {
    return this.http.delete<void>(`${APPS}/${encodeURIComponent(family)}`);
  }
}
