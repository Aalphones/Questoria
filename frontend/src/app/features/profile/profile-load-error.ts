import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, PRIMARY_OUTLET, Router, RouterLink, UrlTree } from '@angular/router';

import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'qst-profile-load-error',
  imports: [RouterLink],
  template: `
    <section aria-labelledby="profile-load-title">
      <h1 id="profile-load-title">Dein Spielstand konnte nicht geladen werden</h1>
      <a [routerLink]="retry" [replaceUrl]="true">Noch einmal versuchen</a>
      <button type="button" [disabled]="busy()" (click)="logout()">
        {{ busy() ? 'Wird abgemeldet …' : 'Abmelden' }}
      </button>
      @if (error()) {
        <p role="alert">Abmelden fehlgeschlagen. Versuche es noch einmal.</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      overflow: auto;
      padding: var(--space-6) var(--space-4);
    }

    section {
      max-inline-size: var(--size-profile-inline);
      margin-inline: auto;
      padding: var(--space-6);
      border-radius: var(--radius-card);
      background: var(--color-surface);
    }

    h1 { font-size: var(--font-size-title); }

    a, button {
      display: inline-flex;
      align-items: center;
      min-block-size: var(--size-touch-target);
      margin: var(--space-2);
      padding-inline: var(--space-3);
      border: var(--border-width-placeholder) solid var(--color-divider);
      border-radius: var(--radius-pill);
      background: var(--color-bg);
      color: var(--color-text);
      font: inherit;
      cursor: pointer;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileLoadError {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly retry = this.retryUrl();
  protected readonly busy = signal(false);
  protected readonly error = signal(false);

  protected logout(): void {
    this.busy.set(true);
    this.error.set(false);
    this.auth.logout().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => void this.router.navigateByUrl('/login', { replaceUrl: true }),
      error: () => {
        this.busy.set(false);
        this.error.set(true);
      },
    });
  }

  private retryUrl(): UrlTree {
    const path = this.route.snapshot.queryParamMap.get('retry') ?? '/';
    const target = this.router.parseUrl(path);
    return path.startsWith('/') &&
      target.root.children[PRIMARY_OUTLET]?.segments[0]?.path !== 'spielstand-fehler'
      ? target
      : this.router.parseUrl('/');
  }
}
