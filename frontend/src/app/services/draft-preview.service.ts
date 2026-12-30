import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import type { StrategyProbePlan } from './strategy-core/creator-probe';

const STORAGE_KEY = 'questoria.draft-preview.v1';
const API = '/api/draft-preview';
const REPORT_INTERVAL_MS = 60_000;
/** Kennung, unter der Vorschau-Zustand in den Spiel-Diensten liegt — nie ein echtes Profil. */
export const PREVIEW_PROFILE_ID = 0;

/** Die Vorschau eines Entwurfs, geöffnet über den Link des Agenten (ADR-029). */
export interface DraftPreviewSession {
  readonly token: string;
  readonly world_id: string;
  readonly release_id: string;
  readonly mission_id: string | null;
  readonly expires_at: string;
  readonly strategy_probe?: StrategyProbePlan;
}

interface PreviewInfo {
  world_id: string;
  release_id: string;
  mission_id?: string;
  expires_at: string;
  strategy_probe?: StrategyProbePlan;
}

/**
 * Der Vorschau-Modus: Inhalte kommen vom Vorschauweg des Servers, Spielstand, Erfolge und Statistik
 * bleiben im Speicher. Der Modus gilt pro Browser-Tab und endet mit `end()` oder dem Schließen des Tabs.
 */
@Service()
export class DraftPreviewService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly storage = this.document.defaultView?.sessionStorage;
  private readonly lastSent = new Map<string, number>();
  private watching = false;

  readonly session = signal<DraftPreviewSession | null>(this.read());
  readonly active = computed(() => this.session() !== null);

  constructor() {
    if (this.session() !== null) {
      this.watchMedia();
    }
  }

  start(token: string): Observable<DraftPreviewSession> {
    return this.http.get<PreviewInfo>(`${API}/${encodeURIComponent(token)}`).pipe(
      map((info): DraftPreviewSession => {
        const session: DraftPreviewSession = {
          token,
          world_id: info.world_id,
          release_id: info.release_id,
          mission_id: info.mission_id ?? null,
          expires_at: info.expires_at,
          strategy_probe: info.strategy_probe,
        };
        this.storage?.setItem(STORAGE_KEY, JSON.stringify(session));
        this.session.set(session);
        this.watchMedia();

        return session;
      }),
      tap({
        // Ein abgelaufener oder fremder Link beendet auch eine ältere Vorschau in diesem Tab.
        error: () => {
          this.storage?.removeItem(STORAGE_KEY);
          this.session.set(null);
        },
      }),
    );
  }

  /** Beendet die Vorschau und lädt die App neu, damit kein Vorschau-Zustand im Speicher bleibt. */
  end(): void {
    this.storage?.removeItem(STORAGE_KEY);
    this.document.defaultView?.location.assign('/');
  }

  contentApi(): string {
    return `${API}/${encodeURIComponent(this.requireSession().token)}/themes`;
  }

  mediaUrl(assetId: string): string {
    return `${API}/${encodeURIComponent(this.requireSession().token)}/media/${encodeURIComponent(assetId)}`;
  }

  /** Meldet einen Fehler an den Agenten; je Art und Ziel höchstens einmal pro Minute. */
  report(kind: string, detail: string): void {
    const session = this.session();
    if (session === null) {
      return;
    }
    const key = `${kind}:${detail.slice(0, 120)}`;
    const now = Date.now();
    const previous = this.lastSent.get(key);
    if (previous !== undefined && now - previous < REPORT_INTERVAL_MS) {
      return;
    }
    this.lastSent.set(key, now);
    this.http
      .post<void>(`${API}/${encodeURIComponent(session.token)}/report`, {
        kind,
        detail: detail.slice(0, 500),
      })
      .subscribe({ error: () => undefined });
  }

  private requireSession(): DraftPreviewSession {
    const session = this.session();
    if (session === null) {
      throw new Error('Keine Vorschau geöffnet');
    }

    return session;
  }

  /** Fehlende Bilder und Töne lösen kein Angular-Ereignis aus; `error` bubbelt nicht, wird aber erfasst. */
  private watchMedia(): void {
    if (this.watching) {
      return;
    }
    this.watching = true;
    this.document.addEventListener(
      'error',
      (event) => {
        const target = event.target;
        if (
          target instanceof HTMLImageElement ||
          target instanceof HTMLMediaElement ||
          target instanceof HTMLSourceElement
        ) {
          const source = ('currentSrc' in target && target.currentSrc) || target.src;
          if (source) {
            this.report('media_missing', this.assetOf(source));
          }
        }
      },
      true,
    );
  }

  /** Nur die Medien-ID, nie das Token aus der Adresse. */
  assetOf(url: string): string {
    const match = /\/media\/([^/?#]+)/.exec(url);

    return match?.[1] ?? 'unbekannt';
  }

  private read(): DraftPreviewSession | null {
    const raw = this.storage?.getItem(STORAGE_KEY);
    if (raw === null || raw === undefined) {
      return null;
    }
    try {
      const value = JSON.parse(raw) as Partial<DraftPreviewSession>;
      if (
        typeof value.token === 'string' &&
        typeof value.world_id === 'string' &&
        typeof value.release_id === 'string' &&
        typeof value.expires_at === 'string'
      ) {
        return {
          token: value.token,
          world_id: value.world_id,
          release_id: value.release_id,
          mission_id: typeof value.mission_id === 'string' ? value.mission_id : null,
          expires_at: value.expires_at,
          strategy_probe: value.strategy_probe,
        };
      }
    } catch {
      // Ein beschädigter Eintrag beendet nur die Vorschau.
    }
    this.storage?.removeItem(STORAGE_KEY);

    return null;
  }
}
