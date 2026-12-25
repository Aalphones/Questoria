import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { AuthService } from '../services/auth.service';

/** Hält Spieler von Konzepten und Leitfäden fern. Steht hinter `authGuard`, der Abgemeldete zur Anmeldung schickt. */
export const authorGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.restoreSession().pipe(map((user) => user?.role !== 'spieler' || router.createUrlTree(['/'])));
};
