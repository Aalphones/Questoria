import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { DraftPreviewService } from '../services/draft-preview.service';

const PREVIEW_PREFIX = /^\/api\/draft-preview\/[^/]+/;

/**
 * Meldet in einer Entwurfsvorschau jeden fehlgeschlagenen Abruf von Inhalten (Welt, Mission, Event)
 * an den Agenten. Die Adresse geht ohne Token hinaus; der Meldeweg selbst ist ausgenommen.
 */
export const draftPreviewInterceptor: HttpInterceptorFn = (req, next) => {
  const preview = inject(DraftPreviewService);

  if (!preview.active() || !PREVIEW_PREFIX.test(req.url) || req.url.endsWith('/report')) {
    return next(req);
  }

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        preview.report('load_failed', `${error.status} ${req.url.replace(PREVIEW_PREFIX, '')}`);
      }

      return throwError(() => error);
    }),
  );
};
