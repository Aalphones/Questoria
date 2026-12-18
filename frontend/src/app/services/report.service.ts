import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { Observable } from 'rxjs';

import type { WorldRelease } from '../models/content.types';

@Service()
export class ReportService {
  private readonly http = inject(HttpClient);

  send(world: WorldRelease, category: string, reason: string): Observable<void> {
    return this.http.post<void>('/api/reports', {
      world_id: world.world_id,
      release_id: world.release_id,
      category,
      reason,
    });
  }
}
