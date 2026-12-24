import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from '../../services/auth.service';
import { PageFrame } from '../../ui/page-frame/page-frame';

@Component({
  selector: 'qst-login',
  imports: [PageFrame, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly formBuilder = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = this.formBuilder.nonNullable.group({
    login: ['', Validators.required],
    password: ['', Validators.required],
  });

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  submit(): void {
    if (this.form.invalid || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    const { login, password } = this.form.getRawValue();

    this.authService
      .login(login.trim(), password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const redirectTo = this.route.snapshot.queryParamMap.get('redirectTo') ?? '/';

          void this.router.navigateByUrl(redirectTo);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          this.errorMessage.set(loginError(error));
        },
      });
  }
}

function loginError(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  switch (status) {
    case 401:
    case 422:
      return 'Name, E-Mail oder Passwort stimmt nicht.';
    case 403:
      return 'Dieses Konto ist gesperrt. Frag den Admin.';
    case 429:
      return 'Zu viele Anmeldeversuche. Versuche es in 15 Minuten erneut.';
    default:
      return 'Die Anmeldung ist gerade nicht möglich. Versuche es noch einmal.';
  }
}
