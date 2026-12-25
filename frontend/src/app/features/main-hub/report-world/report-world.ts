import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { InstalledTheme } from '../../../models/content.types';
import { ReportService } from '../../../services/report.service';
import { RoundButton } from '../../../ui/round-button/round-button';

@Component({
  selector: 'qst-report-world',
  imports: [RoundButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './report-world.html',
  styleUrl: './report-world.scss',
})
export class ReportWorld {
  readonly world = input.required<InstalledTheme>();
  private readonly reports = inject(ReportService);
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal('');
  protected readonly help = signal(false);

  protected open(dialog: HTMLDialogElement, form: HTMLFormElement): void {
    form.reset();
    this.error.set('');
    this.sent.set(false);
    this.help.set(false);
    dialog.showModal();
  }

  protected async send(category: string, reason: string): Promise<void> {
    if (this.sending() || this.sent()) {
      return;
    }
    if (!category || !reason.trim()) {
      this.error.set('Wähle eine Kategorie und beschreibe den Grund.');
      return;
    }
    this.sending.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.reports.send(this.world(), category, reason.trim()));
      this.sent.set(true);
    } catch (error: unknown) {
      this.error.set(reportError(error));
    } finally {
      this.sending.set(false);
    }
  }
}

function reportError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 429) {
      return 'Du hast heute schon fünf Meldungen gesendet. Versuche es morgen erneut.';
    }
    if (error.status === 404) {
      return 'Diese Welt ist nicht mehr verfügbar. Lade die Planetenkarte neu.';
    }
  }
  return 'Die Meldung konnte nicht gesendet werden. Versuche es später erneut.';
}
