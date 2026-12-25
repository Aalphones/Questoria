import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AccountService, ConnectedApp } from '../../services/account.service';
import { RoundButton } from '../../ui/round-button/round-button';

@Component({
  selector: 'qst-connected-apps',
  imports: [DatePipe, RoundButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account.html',
  styleUrl: './account.scss',
})
export class ConnectedApps {
  private readonly service = inject(AccountService);
  protected readonly apps = signal<ConnectedApp[] | null>(null);
  protected readonly selected = signal<ConnectedApp | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly labels: Record<string, string> = {
    'content:read': 'Inhalte und Entwürfe lesen',
    'draft:write': 'Welten anlegen und Entwürfe ändern',
    'preview:read': 'Vorschauen lesen',
    'assets:write': 'Medien hochladen und importieren',
    'jobs:work': 'Aufträge abholen und abschließen',
    'release:submit': 'Entwürfe zur Prüfung einreichen',
    'release:publish': 'Versionen veröffentlichen',
    'release:rollback': 'Zwischen Versionen wechseln',
    'world:share': 'Welten teilen',
    'world:share:revoke': 'Freigaben widerrufen',
    'community:publish': 'Welten für alle sichtbar oder privat stellen',
    'contribution:create': 'Beiträge zu fremden Welten anlegen',
    'contribution:submit': 'Beiträge einreichen und zurückziehen',
    'contribution:review': 'Beiträge zu eigenen Welten prüfen',
    'contribution:merge': 'Angenommene Beiträge übernehmen',
    'concept:read': 'Spielkonzepte lesen',
    'concept:write': 'Spielkonzepte anlegen und ändern',
    'guide:propose': 'Änderungen an Leitfäden vorschlagen',
    'world:report': 'Welten melden',
    'offline_access': 'Ohne erneute Anmeldung verbunden bleiben',
    'moderation:decide': 'Über Meldungen entscheiden',
  };

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set('');
    try {
      this.apps.set(await firstValueFrom(this.service.apps()));
    } catch {
      this.error.set('Die Verbindungen konnten nicht geladen werden.');
    }
  }

  protected async toggle(app: ConnectedApp, scope: string, input: HTMLInputElement): Promise<void> {
    const enabled = input.checked;
    input.checked = app.scopes.includes(scope);
    if (this.busy()) {
      return;
    }
    this.error.set('');
    this.notice.set('');
    this.busy.set(true);
    try {
      this.apps.set(await firstValueFrom(this.service.setPermission(app.family, scope, enabled)));
      this.notice.set(`${app.client_name} · ${this.labels[scope]} ${enabled ? 'aktiviert' : 'deaktiviert'}.`);
    } catch {
      this.error.set('Änderung nicht bestätigt. Lade die Verbindungen neu.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async disconnect(): Promise<void> {
    const app = this.selected();
    if (!app || this.busy()) {
      return;
    }
    this.error.set('');
    this.notice.set('');
    this.busy.set(true);
    try {
      await firstValueFrom(this.service.disconnect(app.family));
      this.apps.update((apps: ConnectedApp[] | null) =>
        apps?.filter((item) => item.family !== app.family) ?? null,
      );
      this.notice.set(`${app.client_name} wurde getrennt.`);
    } catch {
      this.error.set('Trennen fehlgeschlagen. Lade die Verbindungen neu.');
    } finally {
      this.busy.set(false);
      this.selected.set(null);
    }
  }
}
