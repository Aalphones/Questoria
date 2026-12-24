import { Routes } from '@angular/router';

import { adminGuard } from './routing/admin.guard';
import { authGuard } from './routing/auth.guard';
import { profileLoadedGuard } from './routing/profile-loaded.guard';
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
    pathMatch: 'full',
    redirectTo: 'profile',
  },
  {
    path: 'profile',
    canActivate: [authGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () => import('./features/profile/my-profile').then((module) => module.MyProfile),
  },
  {
    path: 'users',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/users/users').then((module) => module.Users),
  },
  {
    path: 'spielstand-fehler',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profile/profile-load-error').then((module) => module.ProfileLoadError),
  },
  {
    path: 'probe',
    canActivate: [authGuard],
    loadComponent: () => import('./features/probe/probe').then((module) => module.Probe),
  },
  {
    path: 'profiles',
    pathMatch: 'full',
    redirectTo: '',
  },
  {
    path: '',
    canActivate: [authGuard, profileLoadedGuard],
    loadComponent: () => import('./features/main-hub/main-hub').then((module) => module.MainHub),
  },
  {
    path: 'theme/:themeId/level',
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () =>
      import('./features/main-hub/level-select/level-select').then((module) => module.LevelSelect),
  },
  {
    path: 'theme/:themeId/timeline',
    data: { checkRelease: true },
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/timeline/timeline').then((module) => module.Timeline),
  },
  {
    path: 'theme/:themeId/map/:mapId',
    data: { checkRelease: true },
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/map/map').then((module) => module.MapScreen),
  },
  {
    path: 'theme/:themeId/base',
    data: { checkRelease: true, isBase: true },
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/base/base').then((module) => module.Base),
  },
  {
    path: 'theme/:themeId/episode/:episodeId',
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () =>
      import('./features/episode/episode').then((module) => module.EpisodeScreen),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
