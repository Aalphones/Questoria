import { CanDeactivateFn } from '@angular/router';

export interface UnsavedChanges {
  /** `true`, wenn nichts verloren geht, sonst die Antwort auf die Rückfrage. */
  canLeave(): boolean | Promise<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<UnsavedChanges> = (component: UnsavedChanges) =>
  component.canLeave();
