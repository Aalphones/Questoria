import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import type { OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';

import { ROLE_LABELS } from '../../models/auth.types';
import { AuthService } from '../../services/auth.service';
import { ContentService } from '../../services/content.service';
import { ProfileService } from '../../services/profile.service';
import { UserAdminService, userAdminError } from '../../services/user-admin.service';
import type { ManagedUser } from '../../services/user-admin.service';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { PageFrame } from '../../ui/page-frame/page-frame';
import { CreateUserDialog } from './create-user-dialog/create-user-dialog';
import { EditUserDialog } from './edit-user-dialog/edit-user-dialog';
import { LearningSheet } from './learning-sheet/learning-sheet';

@Component({
  selector: 'qst-users',
  imports: [CreateUserDialog, DatePipe, EditUserDialog, ImageSlot, LearningSheet, PageFrame],
  templateUrl: './users.html',
  styleUrl: './users.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Users implements OnInit {
  private readonly admin = inject(UserAdminService);
  private readonly auth = inject(AuthService);
  private readonly content = inject(ContentService);
  private readonly profiles = inject(ProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly createButton = viewChild.required<ElementRef<HTMLButtonElement>>('createButton');

  protected readonly accounts = signal<ManagedUser[]>([]);
  protected readonly authorScopes = signal<readonly string[]>([]);
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const { users, author_scopes } = await firstValueFrom(this.admin.list().pipe(takeUntilDestroyed(this.destroyRef)));
      this.accounts.set(users);
      this.authorScopes.set(author_scopes);
    } catch (error) {
      this.error.set(userAdminError(error, 'Die Nutzer konnten nicht geladen werden. Versuche es noch einmal.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected avatarUrl(user: ManagedUser): string | null {
    return user.avatar ? this.content.avatarUrl(user.avatar) : null;
  }

  protected update(user: ManagedUser): void {
    this.accounts.update((accounts: ManagedUser[]) =>
      [...accounts.filter((account: ManagedUser) => account.id !== user.id), user]
        .sort((left: ManagedUser, right: ManagedUser) => left.username.localeCompare(right.username, 'de')),
    );
    if (user.id === this.auth.currentUser()?.id) {
      const { id, username, email, is_admin, role, profile_id, display_name, avatar } = user;
      this.auth.refreshUser({ id, username, email, is_admin, role });
      if (profile_id !== null) this.profiles.refreshIdentity(profile_id, { display_name, avatar });
    }
  }

  protected remove(user: ManagedUser): void {
    this.accounts.update((accounts: ManagedUser[]) => accounts.filter((account: ManagedUser) => account.id !== user.id));
    this.notice.set(`${user.username} wurde gelöscht.`);
    this.createButton().nativeElement.focus();
  }
}
