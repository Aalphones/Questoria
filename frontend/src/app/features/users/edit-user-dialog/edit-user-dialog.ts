import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector,
  afterNextRender, computed, inject, input, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Observable } from 'rxjs';

import { ROLE_HINT, ROLE_LABELS } from '../../../models/auth.types';
import type { AssignableRole } from '../../../models/auth.types';
import { AuthService } from '../../../services/auth.service';
import { ContentService } from '../../../services/content.service';
import { UserAdminService, userAdminError } from '../../../services/user-admin.service';
import type { ManagedUser, ManagedUserPatch } from '../../../services/user-admin.service';
import { AvatarPicker } from '../../../ui/avatar-picker/avatar-picker';
import type { AvatarChoice } from '../../../ui/avatar-picker/avatar-picker';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { InfoHint } from '../../../ui/info-hint/info-hint';
import { RoundButton } from '../../../ui/round-button/round-button';
import { UserScopes } from '../user-scopes/user-scopes';

type EditAction = 'profile' | 'scopes' | 'password' | 'block' | 'delete';

@Component({
  selector: 'qst-edit-user-dialog',
  imports: [AvatarPicker, ImageSlot, InfoHint, ReactiveFormsModule, RoundButton, RouterLink, UserScopes],
  templateUrl: './edit-user-dialog.html',
  styleUrl: './edit-user-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditUserDialog {
  private readonly admin = inject(UserAdminService);
  private readonly auth = inject(AuthService);
  private readonly content = inject(ContentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly forms = inject(FormBuilder).nonNullable;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  readonly authorScopes = input.required<readonly string[]>();
  readonly updated = output<ManagedUser>();
  readonly deleted = output<ManagedUser>();

  protected readonly user = signal<ManagedUser | null>(null);
  protected readonly action = signal<EditAction>('profile');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly deleteConflict = signal(false);
  protected readonly avatarUrl = computed(() => {
    const file = this.user()?.avatar;
    return file ? this.content.avatarUrl(file) : null;
  });
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly roleHint = ROLE_HINT;
  protected readonly ownAccount = computed(() => this.user()?.id === this.auth.currentUser()?.id);

  protected readonly form = this.forms.group({
    displayName: ['', [Validators.required, Validators.maxLength(50)]],
    username: [''],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    role: this.forms.control<AssignableRole>('spieler'),
  });
  protected readonly password = this.forms.control('', [Validators.required, Validators.minLength(8)]);
  protected readonly confirmation = signal('');

  open(user: ManagedUser): void {
    this.user.set(user);
    this.resetForm(user);
    this.setAction('profile');
    this.dialog().nativeElement.showModal();
  }

  private resetForm(user: ManagedUser): void {
    this.form.reset({
      displayName: user.display_name, username: user.username, email: user.email ?? '',
      ...(user.role === 'betreiber' ? {} : { role: user.role }),
    });
  }

  protected setAction(action: EditAction): void {
    this.action.set(action);
    this.error.set('');
    this.notice.set('');
    this.deleteConflict.set(false);
    this.password.reset();
    this.confirmation.set('');
    afterNextRender(() => this.heading().nativeElement.focus(), { injector: this.injector });
  }

  protected cancel(event: Event): void {
    if (this.busy() || this.action() !== 'profile') {
      event.preventDefault();
      if (!this.busy()) this.setAction('profile');
    }
  }

  protected clear(): void {
    this.user.set(null);
    this.password.reset();
    this.confirmation.set('');
  }

  protected openAvatar(picker: AvatarPicker, user: ManagedUser): void {
    this.error.set('');
    this.notice.set('');
    picker.open(user.avatar);
  }

  protected async saveAvatar(picker: AvatarPicker, choice: AvatarChoice): Promise<void> {
    const user = this.user();
    if (!user || typeof choice !== 'string') return;
    await this.run(this.admin.update(user.id, { avatar: choice }), (saved) => {
      this.user.set(saved);
      this.updated.emit(saved);
      picker.close();
      this.notice.set('Profilbild gespeichert.');
    });
  }

  protected async save(user: ManagedUser): Promise<void> {
    const { displayName, username, email, role } = this.form.getRawValue();
    if (!user.is_admin && username !== user.username && username.length < 2) {
      this.error.set('Gib einen Anmeldenamen mit 2 bis 50 Zeichen ein.');
      return;
    }
    if (this.form.controls.displayName.invalid || this.form.controls.email.invalid || !displayName.trim()) {
      this.error.set('Gib einen Anzeigenamen ein und prüfe die E-Mail-Adresse.');
      return;
    }
    const patch: ManagedUserPatch = {};
    if (displayName.trim() !== user.display_name) patch.display_name = displayName.trim();
    if (!user.is_admin && username !== user.username) patch.username = username;
    if ((email.trim() || null) !== user.email) patch.email = email.trim() || null;
    if (!user.is_admin && role !== user.role) patch.role = role;
    if (Object.keys(patch).length === 0) {
      this.error.set('');
      this.notice.set('Keine Änderungen zum Speichern.');
      return;
    }
    await this.run(this.admin.update(user.id, patch), (saved) => {
      this.user.set(saved);
      this.updated.emit(saved);
      this.resetForm(saved);
      this.notice.set('Änderungen gespeichert.');
    });
  }

  protected async saveScopes(user: ManagedUser, disabled: string[]): Promise<void> {
    await this.run(this.admin.update(user.id, { disabled_scopes: disabled }), (saved) => {
      this.user.set(saved);
      this.updated.emit(saved);
      this.setAction('profile');
      this.notice.set('Rechte gespeichert.');
    });
  }

  protected async setPassword(user: ManagedUser): Promise<void> {
    if (this.ownAccount()) return;
    if (this.password.invalid) {
      this.error.set('Das Passwort braucht mindestens 8 Zeichen.');
      return;
    }
    await this.run(this.admin.setPassword(user.id, this.password.value), () => {
      this.setAction('profile');
      this.notice.set('Neues Passwort gesetzt.');
    });
  }

  protected async toggleBlock(user: ManagedUser): Promise<void> {
    if (user.is_admin) return;
    await this.run(this.admin.update(user.id, { blocked: !user.blocked }), (saved) => {
      this.user.set(saved);
      this.updated.emit(saved);
      this.setAction('profile');
      this.notice.set(saved.blocked ? 'Nutzer gesperrt.' : 'Nutzer entsperrt.');
    });
  }

  protected async deleteUser(user: ManagedUser): Promise<void> {
    if (user.is_admin || this.confirmation() !== user.username) return;
    await this.run(this.admin.delete(user.id), () => {
      this.dialog().nativeElement.close();
      this.deleted.emit(user);
    });
  }

  private async run<T>(request: Observable<T>, onSuccess: (value: T) => void): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    this.deleteConflict.set(false);
    try {
      onSuccess(await firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef))));
    } catch (error) {
      this.deleteConflict.set(this.action() === 'delete' && error instanceof HttpErrorResponse && error.status === 409);
      this.error.set(userAdminError(error, 'Die Änderung konnte nicht gespeichert werden. Versuche es noch einmal.'));
    } finally {
      this.busy.set(false);
    }
  }
}
