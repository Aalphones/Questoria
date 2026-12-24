import { Service, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, Event, NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { WorldContext, WorldLook } from '../models/content.types';
import { lookVariables } from './world-look.rules';

/**
 * Weltkleid der Route. Die App-Hülle bindet die Werte als CSS-Variablen, dadurch gelten sie für
 * alles darunter und fallen auf Seiten ohne Welt wieder weg.
 */
@Service()
export class WorldLookService {
  private readonly router = inject(Router);

  private readonly look = toSignal<WorldLook | null, null>(
    this.router.events.pipe(
      filter((event: Event): event is NavigationEnd => event instanceof NavigationEnd),
      map((): WorldLook | null => lookOf(this.router.routerState.snapshot.root)),
    ),
    { initialValue: null },
  );

  readonly variables = computed<Readonly<Record<string, string>>>(() => lookVariables(this.look()));
}

function lookOf(root: ActivatedRouteSnapshot): WorldLook | null {
  let route = root;
  while (route.firstChild !== null) {
    route = route.firstChild;
  }
  const world = route.data['world'] as WorldContext | null | undefined;

  return world?.look ?? null;
}
