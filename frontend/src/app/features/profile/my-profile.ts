import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AccountService } from '../../services/account.service';
import { AuthService } from '../../services/auth.service';
import { ContentService } from '../../services/content.service';
import { ProfileService } from '../../services/profile.service';
import { AvatarChoice, AvatarPicker } from '../../ui/avatar-picker/avatar-picker';
import { Hud } from '../../ui/hud/hud';
import { InfoHint } from '../../ui/info-hint/info-hint';
import { ConnectedApps } from '../account/account';

@Component({
  selector: 'qst-my-profile',
  imports: [AvatarPicker, ConnectedApps, Hud, InfoHint, ReactiveFormsModule, RouterLink],
  templateUrl: './my-profile.html',
  styleUrl: './my-profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyProfile {
  private readonly profiles = inject(ProfileService);
  private readonly accounts = inject(AccountService);
  private readonly auth = inject(AuthService);
  private readonly content = inject(ContentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly forms = inject(FormBuilder).nonNullable;

  protected readonly user = this.auth.currentUser;
  protected readonly profile = this.profiles.profile;
  protected readonly avatarUrl = computed(() => {
    const file = this.profile()?.avatar;
    return file ? this.content.avatarUrl(file) : null;
  });
  protected readonly avatarFailed = linkedSignal({
    source: this.avatarUrl,
    computation: () => false,
  });

  protected readonly nameForm = this.forms.group({
    name: [this.profile()?.display_name ?? '', [Validators.required, Validators.maxLength(50)]],
  });
  protected readonly emailForm = this.forms.group({
    email: [this.user()?.email ?? '', [Validators.email, Validators.maxLength(255)]],
    current: ['', Validators.required],
  });
  protected readonly passwordForm = this.forms.group({
    current: ['', Validators.required],
    next: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected readonly nameBusy = signal(false);
  protected readonly avatarBusy = signal(false);
  protected readonly avatarError = signal('');
  protected readonly emailBusy = signal(false);
  protected readonly passwordBusy = signal(false);
  protected readonly nameFeedback = signal<Feedback | null>(null);
  protected readonly avatarNotice = signal('');
  protected readonly emailFeedback = signal<Feedback | null>(null);
  protected readonly passwordFeedback = signal<Feedback | null>(null);

  protected async saveName(): Promise<void> {
    const profile = this.profile();
    const name = this.nameForm.controls.name.value.trim();
    if (!profile || this.nameForm.invalid || this.nameBusy() || this.avatarBusy()) return;
    if (!name) {
      this.nameFeedback.set({ error: true, text: 'Gib einen Anzeigenamen ein.' });
      return;
    }

    this.nameFeedback.set(null);
    this.nameBusy.set(true);
    try {
      const saved = await firstValueFrom(
        this.profiles.update(profile.id, { display_name: name }).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.nameForm.reset({ name: saved.display_name });
      this.nameFeedback.set({ error: false, text: 'Anzeigename gespeichert.' });
    } catch {
      this.nameFeedback.set({ error: true, text: 'Der Anzeigename konnte nicht gespeichert werden. Versuche es noch einmal.' });
    } finally {
      this.nameBusy.set(false);
    }
  }

  protected openAvatar(picker: AvatarPicker): void {
    this.avatarError.set('');
    this.avatarNotice.set('');
    picker.open(this.profile()?.avatar ?? null);
  }

  protected async saveAvatar(picker: AvatarPicker, choice: AvatarChoice): Promise<void> {
    const profile = this.profile();
    if (!profile || this.avatarBusy() || this.nameBusy()) return;

    this.avatarError.set('');
    this.avatarBusy.set(true);
    try {
      const request =
        typeof choice === 'string'
          ? this.profiles.update(profile.id, { avatar: choice })
          : this.profiles.uploadAvatar(profile.id, choice);
      await firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
      picker.close();
      this.avatarNotice.set('Profilbild gespeichert.');
    } catch {
      this.avatarError.set('Das Profilbild konnte nicht gespeichert werden. Versuche es noch einmal.');
    } finally {
      this.avatarBusy.set(false);
    }
  }

  protected async saveEmail(): Promise<void> {
    if (this.emailForm.invalid || this.emailBusy() || this.passwordBusy()) return;
    this.emailFeedback.set(null);
    this.emailBusy.set(true);
    const { email, current } = this.emailForm.getRawValue();
    try {
      const user = await firstValueFrom(
        this.accounts.updateEmail(email.trim() || null, current).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.emailForm.reset({ email: user.email ?? '', current: '' });
      this.emailFeedback.set({ error: false, text: user.email ? 'E-Mail gespeichert.' : 'E-Mail entfernt.' });
    } catch (error) {
      this.emailFeedback.set({ error: true, text: accountError(error, 'E-Mail') });
    } finally {
      this.emailBusy.set(false);
    }
  }

  protected async savePassword(): Promise<void> {
    if (this.passwordForm.invalid || this.passwordBusy() || this.emailBusy()) return;
    this.passwordFeedback.set(null);
    this.passwordBusy.set(true);
    const { current, next } = this.passwordForm.getRawValue();
    try {
      await firstValueFrom(
        this.accounts.updatePassword(current, next).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.passwordForm.reset();
      this.emailForm.controls.current.reset();
      this.passwordFeedback.set({ error: false, text: 'Passwort geändert.' });
    } catch (error) {
      this.passwordFeedback.set({ error: true, text: accountError(error, 'Passwort') });
    } finally {
      this.passwordBusy.set(false);
    }
  }
}

interface Feedback {
  error: boolean;
  text: string;
}

function accountError(error: unknown, field: 'E-Mail' | 'Passwort'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 409 && field === 'E-Mail') return 'Diese E-Mail-Adresse ist schon vergeben.';
    if (error.status === 422) {
      return field === 'E-Mail'
        ? 'Prüfe die E-Mail-Adresse und dein aktuelles Passwort.'
        : 'Prüfe dein aktuelles Passwort. Das neue Passwort braucht mindestens 8 Zeichen.';
    }
  }
  return `${field} konnte nicht geändert werden. Versuche es noch einmal.`;
}
