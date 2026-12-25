import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';

import { scopeHint, scopeLabel } from '../../../models/scopes';
import { InfoHint } from '../../../ui/info-hint/info-hint';

/** Schalter für die Rechte, die verbundene Apps eines Autors nutzen dürfen. */
@Component({
  selector: 'qst-user-scopes',
  imports: [InfoHint],
  templateUrl: './user-scopes.html',
  styleUrl: './user-scopes.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserScopes {
  readonly scopes = input.required<readonly string[]>();
  readonly disabledScopes = input.required<readonly string[]>();
  readonly busy = input(false);
  readonly saved = output<string[]>();

  protected readonly selection = linkedSignal<readonly string[]>(() => this.disabledScopes());
  protected readonly label = scopeLabel;
  protected readonly hint = scopeHint;

  protected toggle(scope: string, isEnabled: boolean): void {
    this.selection.update((selection: readonly string[]) => {
      const others = selection.filter((disabled: string) => disabled !== scope);
      if (isEnabled) return others;
      return [...others, scope];
    });
  }

  protected save(): void {
    this.saved.emit([...this.selection()]);
  }
}
