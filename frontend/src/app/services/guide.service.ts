import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import type {
  Guide,
  GuideInput,
  GuideProposal,
  GuideSummary,
  ProposalDecision,
} from '../models/document.types';

const GUIDES_URL = '/api/guides';
const ADMIN_GUIDES_URL = '/api/admin/guides';
const PROPOSALS_URL = '/api/admin/guide-proposals';

@Injectable({ providedIn: 'root' })
export class GuideService {
  private readonly http = inject(HttpClient);

  list(): Observable<GuideSummary[]> {
    return this.http
      .get<{ guides: GuideSummary[] }>(GUIDES_URL)
      .pipe(map(({ guides }: { guides: GuideSummary[] }) => guides));
  }

  get(slug: string): Observable<Guide> {
    return this.unwrap(this.http.get<{ guide: Guide }>(`${GUIDES_URL}/${encodeURIComponent(slug)}`));
  }

  save(slug: string, input: GuideInput): Observable<Guide> {
    return this.unwrap(this.http.put<{ guide: Guide }>(`${ADMIN_GUIDES_URL}/${encodeURIComponent(slug)}`, input));
  }

  archive(slug: string): Observable<void> {
    return this.http.delete<void>(`${ADMIN_GUIDES_URL}/${encodeURIComponent(slug)}`);
  }

  proposals(): Observable<GuideProposal[]> {
    return this.http
      .get<{ proposals: GuideProposal[] }>(PROPOSALS_URL)
      .pipe(map(({ proposals }: { proposals: GuideProposal[] }) => proposals));
  }

  decide(id: string, decision: 'approve' | 'reject', reason: string): Observable<ProposalDecision> {
    return this.http
      .post<{ proposal: ProposalDecision }>(`${PROPOSALS_URL}/${encodeURIComponent(id)}/decision`, { decision, reason })
      .pipe(map(({ proposal }: { proposal: ProposalDecision }) => proposal));
  }

  private unwrap(request: Observable<{ guide: Guide }>): Observable<Guide> {
    return request.pipe(map(({ guide }: { guide: Guide }) => guide));
  }
}
