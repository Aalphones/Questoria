import {
  ApplicationConfig,
  ErrorHandler,
  provideBrowserGlobalErrorListeners,
  isDevMode,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';

import { routes } from './app.routes';
import { draftPreviewInterceptor } from './routing/draft-preview.interceptor';
import { sessionExpiredInterceptor } from './routing/session-expired.interceptor';
import { DraftPreviewErrorHandler } from './services/draft-preview.error-handler';
import { provideServiceWorker } from '@angular/service-worker';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: DraftPreviewErrorHandler },
    provideRouter(routes, withComponentInputBinding(), withRouterConfig({canceledNavigationResolution:'computed'})),
    provideHttpClient(withInterceptors([sessionExpiredInterceptor, draftPreviewInterceptor])),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
