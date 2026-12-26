import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';

import { apiError, errorStatus } from '../../../services/api-error';
import { RoundButton } from '../../../ui/round-button/round-button';

export interface Decision {
  readonly title: string;
  readonly explanation: string;
  readonly confirmLabel: string;
  readonly isNoteRequired: boolean;
  readonly noteLength: number;
  /** Vorgabe der Priorität; ohne sie gibt es das Feld nicht. */
  readonly priority?: number;
}

export interface DecisionInput {
  readonly note: string;
  readonly priority: number | null;
}

/** Rückfrage vor jeder Entscheidung, mit Notiz. Bleibt offen, wenn der Server ablehnt, damit der Text nicht verloren geht. */
@Component({
  selector: 'qst-decision-dialog',
  imports: [ReactiveFormsModule, RoundButton],
  templateUrl: './decision-dialog.html',
  styleUrl: './decision-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecisionDialog {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly changes = inject(ChangeDetectorRef);
  private send: (input: DecisionInput) => Promise<void> = () => Promise.resolve();
  /** Zählt die Öffnungen: Eine späte Antwort darf den nächsten Dialog nicht schließen. */
  private opening = 0;

  /** Der Stand auf dem Server ist ein anderer als der angezeigte. */
  readonly stale = output<void>();

  protected readonly form = inject(FormBuilder).nonNullable.group({ note: '', priority: 3 });
  protected readonly decision = signal<Decision | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly priorities: readonly number[] = [1, 2, 3, 4, 5];

  ask(decision: Decision, send: (input: DecisionInput) => Promise<void>): void {
    this.opening += 1;
    this.send = send;
    this.decision.set(decision);
    this.busy.set(false);
    this.error.set('');
    this.form.reset({ note: '', priority: decision.priority ?? 3 });
    // Erst zeichnen: Ein noch leerer Dialog nähme selbst den Fokus statt seines ersten Knopfs.
    this.changes.detectChanges();
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async confirm(): Promise<void> {
    const decision = this.decision();
    if (!decision || this.busy()) return;
    const { note, priority } = this.form.getRawValue();
    if (decision.isNoteRequired && !note.trim()) {
      this.error.set('Schreibe eine Notiz dazu.');
      return;
    }

    const opening = this.opening;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.send({ note: note.trim(), priority: decision.priority === undefined ? null : Number(priority) });
      if (opening === this.opening) this.close();
    } catch (error) {
      if (errorStatus(error) === 409) this.stale.emit();
      if (opening === this.opening) {
        this.error.set(apiError(error, 'Das hat nicht geklappt. Versuche es noch einmal.'));
      }
    } finally {
      if (opening === this.opening) this.busy.set(false);
    }
  }
}
