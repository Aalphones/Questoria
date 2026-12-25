import { Service, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, Event, NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import { WorldContext } from '../models/content.types';

/** Was die gerade offene Route über Welt und Schauplatz sagt, für alles außerhalb der Screens. */
@Service()
export class RouteSceneService {
  private readonly router = inject(Router);

  /** Die innerste Route nach dem letzten abgeschlossenen Wechsel; davor `null`. */
  readonly leaf = toSignal<ActivatedRouteSnapshot | null, null>(
    this.router.events.pipe(
      filter((event: Event): event is NavigationEnd => event instanceof NavigationEnd),
      map((): ActivatedRouteSnapshot | null => leafOf(this.router.routerState.snapshot.root)),
    ),
    { initialValue: null },
  );

  readonly world = computed<WorldContext | null>(
    () => (this.leaf()?.data['world'] as WorldContext | null | undefined) ?? null,
  );
}

function leafOf(root: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  let route = root;
  while (route.firstChild !== null) {
    route = route.firstChild;
  }

  return route;
}
