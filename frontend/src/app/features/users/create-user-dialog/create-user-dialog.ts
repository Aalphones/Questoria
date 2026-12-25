import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector,
  afterNextRender, inject, output, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ROLE_HINT, ROLE_LABELS } from '../../../models/auth.types';
import type { AssignableRole } from '../../../models/auth.types';
import { UserAdminService, userAdminError } from '../../../services/user-admin.service';
import type { ManagedUser } from '../../../services/user-admin.service';
import { InfoHint } from '../../../ui/info-hint/info-hint';
import { RoundButton } from '../../../ui/round-button/round-button';
import { suggestPassword } from './suggest-password';

interface LoginDetails {
  readonly username: string;
  readonly password: string;
}

@Component({
  selector: 'qst-create-user-dialog',
  imports: [InfoHint, ReactiveFormsModule, RoundButton],
  templateUrl: './create-user-dialog.html',
  styleUrl: './create-user-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateUserDialog {
  private readonly admin = inject(UserAdminService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly forms = inject(FormBuilder).nonNullable;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  readonly created = output<ManagedUser>();

  protected readonly form = this.forms.group({
    username: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    displayName: ['', Validators.maxLength(50)],
    email: ['', [Validators.email, Validators.maxLength(255)]],
    role: this.forms.control<AssignableRole>('spieler'),
  });
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly roleHint = ROLE_HINT;
  protected readonly busy = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly error = signal('');
  protected readonly copyStatus = signal('');
  protected readonly details = signal<LoginDetails | null>(null);
  protected readonly loginUrl = new URL('/login', this.document.baseURI).href;

  open(): void {
    this.clear();
    this.dialog().nativeElement.showModal();
  }

  private clear(): void {
    this.form.reset();
    this.details.set(null);
    this.showPassword.set(false);
    this.error.set('');
    this.copyStatus.set('');
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected close(): void {
    if (this.busy()) return;
    this.clear();
    this.dialog().nativeElement.close();
  }

  protected suggest(): void {
    this.form.controls.password.setValue(suggestPassword());
    this.showPassword.set(true);
  }

  protected async create(): Promise<void> {
    if (this.busy() || this.details()) return;
    const { username, password, displayName, email, role } = this.form.getRawValue();
    if (this.form.controls.username.invalid) {
      this.error.set('Gib einen Anmeldenamen mit 2 bis 50 Zeichen ein.');
      return;
    }
    if (this.form.controls.password.invalid) {
      this.error.set('Das Passwort braucht mindestens 8 Zeichen.');
      return;
    }
    if (this.form.invalid) {
      this.error.set('Prüfe den Anzeigenamen und die E-Mail-Adresse.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const user = await firstValueFrom(this.admin.create({
        username, password, role, email: email.trim() || null,
        ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
      }).pipe(takeUntilDestroyed(this.destroyRef)));
      this.form.reset();
      this.details.set({ username: user.username, password });
      this.created.emit(user);
      afterNextRender(() => this.heading().nativeElement.focus(), { injector: this.injector });
    } catch (error) {
      this.error.set(userAdminError(error, 'Der Nutzer konnte nicht angelegt werden. Versuche es noch einmal.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy(details: LoginDetails): Promise<void> {
    try {
      const clipboard = this.document.defaultView?.navigator.clipboard;
      if (!clipboard) throw new Error('Zwischenablage nicht verfügbar.');
      await clipboard.writeText(
        `Adresse: ${this.loginUrl}\nAnmeldename: ${details.username}\nPasswort: ${details.password}`,
      );
      if (this.details() === details) this.copyStatus.set('Zugangsdaten kopiert.');
    } catch {
      if (this.details() === details) this.copyStatus.set('Kopieren per Knopf fehlgeschlagen. Markiere und kopiere die Zugangsdaten direkt.');
    }
  }
}
