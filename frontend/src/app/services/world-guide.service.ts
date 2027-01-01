import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface WorldGuideVersion {
  readonly revision: number;
  readonly author_account_id: string | null;
  readonly author_name?: string | null;
  readonly source: 'browser' | 'mcp' | null;
  readonly created_at: string | null;
}
export interface WorldGuide extends WorldGuideVersion {
  readonly world_id: string;
  readonly current_revision: number;
  readonly purpose: string;
  readonly rules: string;
  readonly can_edit: boolean;
  readonly versions: readonly WorldGuideVersion[];
}
export interface WorldGuideSummary {
  readonly world_id: string;
  readonly title: string;
  readonly status: 'reserved' | 'active';
  readonly art_style: string | null;
  readonly style_source: 'draft' | 'release' | 'none';
  readonly revision: number;
  readonly can_edit: boolean;
}
export interface WorldGuidePayload {
  readonly world: WorldGuideSummary;
  readonly guide: WorldGuide;
}
export interface WorldGuideInput {
  readonly expected_revision: number;
  readonly purpose: string;
  readonly rules: string;
  readonly idempotency_key: string;
}
export interface WorldGuideList {
  readonly items: readonly WorldGuideSummary[];
  readonly next_cursor: string | null;
}
const URL = '/api/authoring/world-guides';
@Injectable({providedIn:'root'})
export class WorldGuideService {
  private readonly http = inject(HttpClient);
  list(cursor?:string):Observable<WorldGuideList> {
    return this.http.get<WorldGuideList>(URL,cursor?{params:{cursor}}:{});
  }
  get(world:string,revision?:number):Observable<WorldGuidePayload> {
    return this.http.get<WorldGuidePayload>(`${URL}/${encodeURIComponent(world)}${revision===undefined?'':`/versions/${revision}`}`);
  }
  save(world:string,input:WorldGuideInput):Observable<WorldGuidePayload> {
    return this.http.put<WorldGuidePayload>(`${URL}/${encodeURIComponent(world)}`,input);
  }
}
