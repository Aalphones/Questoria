import { Routes } from '@angular/router';

import { adminGuard } from './routing/admin.guard';
import { authGuard } from './routing/auth.guard';
import { authorGuard } from './routing/author.guard';
import { profileLoadedGuard } from './routing/profile-loaded.guard';
import { unsavedChangesGuard } from './routing/unsaved-changes.guard';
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
    path: 'concepts',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () => import('./features/concepts/concepts').then((module) => module.Concepts),
  },
  {
    path: 'concepts/:id',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { profileOnly: true },
    loadComponent: () => import('./features/concepts/concept/concept').then((module) => module.ConceptPage),
  },
  {
    path: 'guides',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () => import('./features/guides/guides').then((module) => module.Guides),
  },
  {
    path: 'guides/:slug',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    canDeactivate: [unsavedChangesGuard],
    data: { profileOnly: true },
    loadComponent: () => import('./features/guides/guide/guide').then((module) => module.GuidePage),
  },
  {
    path: 'development',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    data: { profileOnly: true, view: 'proposals' },
    loadComponent: () => import('./features/development/development').then((module) => module.Development),
  },
  {
    path: 'development/jobs',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    data: { profileOnly: true, view: 'jobs' },
    loadComponent: () => import('./features/development/development').then((module) => module.Development),
  },
  {
    path: 'development/media',
    canActivate: [adminGuard, profileLoadedGuard],
    data: { profileOnly: true, view: 'media' },
    loadComponent: () => import('./features/development/development').then((module) => module.Development),
  },
  {
    path: 'development/jobs/:id',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () =>
      import('./features/development/job-detail/job-detail').then((module) => module.JobDetail),
  },
  {
    path: 'development/proposals/:id',
    canActivate: [authGuard, authorGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () =>
      import('./features/development/proposal-detail/proposal-detail').then((module) => module.ProposalDetail),
  },
  // Eigener Pfad, damit ein Leitfaden „proposals“ nicht verdeckt würde.
  {
    path: 'guide-proposals',
    canActivate: [adminGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () => import('./features/guides/proposals/proposals').then((module) => module.Proposals),
  },
  {
    path: 'guide-proposals/:proposalId',
    canActivate: [adminGuard, profileLoadedGuard],
    data: { profileOnly: true },
    loadComponent: () =>
      import('./features/guides/proposals/proposal/proposal').then((module) => module.Proposal),
  },
  {
    path: 'spielstand-fehler',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/profile/profile-load-error').then((module) => module.ProfileLoadError),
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
    loadComponent: () => import('./features/chapters/chapters').then((module) => module.Chapters),
  },
  {
    path: 'theme/:themeId/map/:mapId',
    data: { checkRelease: true },
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/map/map').then((module) => module.MapScreen),
  },
  {
    path: 'theme/:themeId/collection',
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/collection/collection').then((module) => module.Collection),
  },
  {
    path: 'theme/:themeId/base',
    data: { checkRelease: true, isBase: true },
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/base/base').then((module) => module.Base),
  },
  {
    path: 'theme/:themeId/atelier',
    data: { checkRelease: true, isBase: true },
    canActivate: [authGuard, profileLoadedGuard],
    resolve: { world: worldConfigResolver },
    loadComponent: () => import('./features/atelier/atelier').then((module) => module.Atelier),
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
