import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { JobType } from '../../../models/development.types';
import type { WorkerEvent, WorkerOverview } from '../../../models/worker.types';
import { apiError } from '../../../services/api-error';
import { DevelopmentService } from '../../../services/development.service';
import { JOB_TYPE_LABELS } from '../development.labels';

@Component({
  selector: 'qst-worker-overview',
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './worker-overview.html',
  styleUrl: './worker-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkerOverviewPage implements OnInit {
  private readonly service = inject(DevelopmentService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly data = signal<WorkerOverview | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly live = signal(true);
  protected readonly worker = signal('');
  protected readonly stage = signal('');
  protected readonly job = signal('');
  protected readonly minutes = signal(60);
  protected readonly copyMessage = signal('');
  protected readonly types = JOB_TYPE_LABELS;
  protected readonly typeList = Object.keys(JOB_TYPE_LABELS) as JobType[];
  protected readonly states: Readonly<Record<string, string>> = {
    idle: 'Bereit / kein Auftrag', busy: 'Beschäftigt', rendering: 'Verarbeitung läuft', error: 'Fehler',
    offline: 'Keine aktuelle Meldung', paused: 'Pausiert', unknown: 'Unbekannt',
  };
  protected readonly stages: Readonly<Record<string, string>> = {
    claim_job: 'Übernommen', poll_empty: 'Poll ohne Treffer', heartbeat_job: 'Leihe verlängert',
    complete_job: 'Abgeschlossen', fail_job: 'Fehlgeschlagen', idle: 'Bereit', paused: 'Pausiert',
    render: 'Rendern', postprocess: 'Nachbearbeitung', upload: 'Upload', error: 'Fehler', busy: 'Beschäftigt',
  };
  protected readonly eventList = computed(() => {
    const overview = this.data();
    const since = overview === null ? 0 : Date.parse(overview.measured_at) - this.minutes() * 60000;
    return (overview?.events ?? []).filter((event) =>
      (!this.worker() || event.worker_id === this.worker()) &&
      (!this.stage() || event.stage === this.stage()) &&
      (!this.job() || event.job_id?.includes(this.job())) &&
      Date.parse(event.at) >= since);
  });
  protected readonly availableStages = computed(() => [...new Set((this.data()?.events ?? []).map(event => event.stage))]);

  ngOnInit(): void {
    void this.load();
    const timer = setInterval(() => {
      if (this.live()) void this.load();
    }, 15000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    try {
      this.data.set(await firstValueFrom(this.service.workerStatus().pipe(takeUntilDestroyed(this.destroyRef))));
      this.error.set('');
    } catch (error) {
      this.error.set(apiError(error, 'Der Workerstatus konnte nicht geladen werden.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected queueCount(type: JobType, status: string, references?: boolean): number {
    return (this.data()?.queue ?? [])
      .filter(row => row.type === type && row.status === status && (references === undefined || row.references === references))
      .reduce((count, row) => count + row.count, 0);
  }

  protected audioState(value: string | null | undefined): string {
    return value === 'available' ? 'geprüft verfügbar' : value === 'disabled' ? 'deaktiviert'
      : value === 'audio_profile' ? 'Profil ungültig' : value === 'audio_workflow_unavailable' ? 'Modell, Knoten oder Audiowerkzeuge fehlen' : 'unbekannt';
  }

  protected yesNo(value: boolean | null): string {
    return value === null ? 'unbekannt' : value ? 'ja' : 'nein';
  }

  protected media(type: JobType): boolean {
    return type === 'image' || type === 'speech' || type === 'scene_compile' || type === 'music' || type === 'sfx';
  }

  protected workerLabel(type: readonly JobType[]): string {
    return type.length === 0 ? 'unbekannt' : type.map(item => this.types[item]).join(', ');
  }

  protected duration(started: string): number {
    const now = this.data()?.measured_at;
    return now === undefined ? 0 : Math.max(0, Math.floor((Date.parse(now) - Date.parse(started)) / 1000));
  }

  protected details(event: WorkerEvent): string {
    return [
      event.type ? this.types[event.type] : undefined,
      event.types ? this.workerLabel(event.types) : undefined,
      event.without_references === undefined ? undefined : 'without_references=' + event.without_references,
      event.code, event.result,
      event.model && event.width && event.height ? event.model + ' ' + event.width + '×' + event.height : undefined,
      event.progress === undefined ? undefined : event.progress + '%',
      event.duration_ms === undefined ? undefined : event.duration_ms + ' ms',
    ].filter(Boolean).join(' · ');
  }

  protected async copy(): Promise<void> {
    // Die Diagnose enthält ausschließlich die serverseitig typisierten, bereinigten Ereignisse.
    try {
      await navigator.clipboard.writeText(this.eventList().map(event =>
        [event.at, event.worker_id, event.level, event.stage, event.job_id ?? '', this.details(event)].join(' ')).join('\n'));
      this.copyMessage.set('Diagnose kopiert.');
    } catch {
      this.copyMessage.set('Kopieren nicht möglich. Die angezeigten Zeilen lassen sich auch markieren.');
    }
  }
}
