import { Routes } from '@angular/router';

import { authGuard } from './routing/auth.guard';
import { profileChosenGuard } from './routing/profile-chosen.guard';
import { worldConfigResolver } from './routing/world-config.resolver';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login').then((module) => module.Login),
  },
  {
    path: 'draft-preview/:token',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/draft-preview/draft-preview').then((module) => module.DraftPreviewEntry),
  },
  {
    path: 'account',
    canActivate: [authGuard],
    loadComponent: () => import('./features/account/account').then((module) => module.Account),
  },
  {
    path: 'probe',
    canActivate: [authGuard],
    loadComponent: () => import('./features/probe/probe').then((module) => module.Probe),
  },
  {
    path: 'profiles',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profile/profile').then((module) => module.ProfilePicker),
  },
  {
    path: '',
    canActivate: [authGuard, profileChosenGuard],
    loadComponent: () => import('./features/main-hub/main-hub').then((module) => module.MainHub),
  },
  {
    path: 'theme/:themeId/level',
    canActivate: [authGuard, profileChosenGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () =>
      import('./features/main-hub/level-select/level-select').then((module) => module.LevelSelect),
  },
  {
    path: 'theme/:themeId/timeline',
    data: { checkRelease: true },
    canActivate: [authGuard, profileChosenGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/timeline/timeline').then((module) => module.Timeline),
  },
  {
    path: 'theme/:themeId/map/:mapId',
    data: { checkRelease: true },
    canActivate: [authGuard, profileChosenGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/map/map').then((module) => module.MapScreen),
  },
  {
    path: 'theme/:themeId/base',
    data: { checkRelease: true, isBase: true },
    canActivate: [authGuard, profileChosenGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/base/base').then((module) => module.Base),
  },
  {
    path: 'theme/:themeId/episode/:episodeId',
    canActivate: [authGuard, profileChosenGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () =>
      import('./features/episode/episode').then((module) => module.EpisodeScreen),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
