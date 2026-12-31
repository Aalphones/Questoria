import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, expand, firstValueFrom, map, reduce } from 'rxjs';

import type {
  Job,
  JobAction,
  JobDetail,
  JobInput,
  JobStatus,
  MediaDuplicateReport,
  MediaJob,
  MediaJobAction,
  MediaJobStatus,
  PhonemePreview,
  Page,
  ProposalAction,
  ProposalPage,
  ProposalSummary,
  Waiting,
} from '../models/development.types';

import type { WorkerOverview } from '../models/worker.types';

const PROPOSALS_URL = '/api/development/proposals';
const JOBS_URL = '/api/development/jobs';
const MEDIA_DUPLICATES_URL = '/api/development/media-duplicates';

@Injectable({ providedIn: 'root' })
export class DevelopmentService {
  private readonly http = inject(HttpClient);

  /** Vorschläge, die auf die Entscheidung des Betreibers warten. */
  readonly waitingCount = signal(0);
  /** Reiter der Auftragstafel auf schmalen Schirmen, bleibt beim Hin- und Zurückgehen erhalten. */
  readonly boardColumn = signal<JobStatus | null>(null);

  /** Die Zahl ist nur ein Hinweis: Scheitert der Abruf, bleibt die bisherige stehen. */
  async loadWaiting(): Promise<void> {
    try {
      const { waiting } = await firstValueFrom(this.http.get<{ waiting: Waiting }>('/api/development/waiting'));
      this.waitingCount.set(waiting.proposals_to_decide);
    } catch {
      // Die Seite selbst meldet eine fehlende Verbindung.
    }
  }

  proposals(): Observable<ProposalSummary[]> {
    return this.allPages<ProposalSummary>(PROPOSALS_URL);
  }

  proposal(id: string): Observable<ProposalPage> {
    return this.http.get<ProposalPage>(`${PROPOSALS_URL}/${encodeURIComponent(id)}`);
  }

  decideProposal(id: string, action: ProposalAction, note: string, priority: number | null): Observable<ProposalPage> {
    return this.http.post<ProposalPage>(`${PROPOSALS_URL}/${encodeURIComponent(id)}/decision`, {
      action,
      note,
      priority,
    });
  }

  jobs(): Observable<Job[]> {
    return this.allPages<Job>(JOBS_URL);
  }

  workerStatus(): Observable<WorkerOverview> {
    return this.http.get<WorkerOverview>('/api/development/workers');
  }

  mediaJob(id: string): Observable<MediaJob> {
    return this.http.get<{ job: MediaJob }>(`${JOBS_URL}/${encodeURIComponent(id)}`, { params: { area: 'assets' } })
      .pipe(map(({ job }) => job));
  }

  mediaJobs(status: MediaJobStatus, cursor: string | null): Observable<Page<MediaJob>> {
    const params: Record<string, string> = { area: 'assets', status };
    if (cursor !== null) params['cursor'] = cursor;

    return this.http.get<Page<MediaJob>>(JOBS_URL, { params });
  }

  phonemePreview(id:string):Observable<PhonemePreview>{return this.http.get<PhonemePreview>(`${JOBS_URL}/${encodeURIComponent(id)}/phoneme`);}

  decideMediaJob(id: string, action: MediaJobAction, note: string, sha256?:string): Observable<unknown> {
    const url = `${JOBS_URL}/${encodeURIComponent(id)}/decision`;

    return this.http.post(url, { action, note, ...(sha256?{sha256}:{}) }, { params: { area: 'assets' } });
  }

  inspectMediaDuplicate(asset: string, keep: string): Observable<MediaDuplicateReport> {
    return this.http.get<MediaDuplicateReport>(MEDIA_DUPLICATES_URL, { params: { asset_id: asset, keep_asset_id: keep } });
  }

  removeMediaDuplicate(asset: string, keep: string): Observable<MediaDuplicateReport> {
    return this.http.post<MediaDuplicateReport>(MEDIA_DUPLICATES_URL, {
      asset_id: asset,
      keep_asset_id: keep,
      confirm_asset_id: asset,
    });
  }

  job(id: string): Observable<JobDetail> {
    return this.unwrap(this.http.get<{ job: JobDetail }>(`${JOBS_URL}/${encodeURIComponent(id)}`));
  }

  decideJob(id: string, action: JobAction, note: string): Observable<JobDetail> {
    const url = `${JOBS_URL}/${encodeURIComponent(id)}/decision`;

    return this.unwrap(this.http.post<{ job: JobDetail }>(url, { action, note }));
  }

  createJob(input: JobInput): Observable<void> {
    return this.http.post(JOBS_URL, input).pipe(map(() => undefined));
  }

  private allPages<T>(url: string): Observable<T[]> {
    const page = (cursor: string | null): Observable<Page<T>> => {
      const params: Record<string, string> = cursor === null ? {} : { cursor };

      return this.http.get<Page<T>>(url, { params });
    };

    return page(null).pipe(
      expand((previous: Page<T>) => (previous.next_cursor === null ? EMPTY : page(previous.next_cursor))),
      reduce((items: T[], next: Page<T>) => [...items, ...next.items], []),
    );
  }

  private unwrap(request: Observable<{ job: JobDetail }>): Observable<JobDetail> {
    return request.pipe(map(({ job }: { job: JobDetail }) => job));
  }
}
