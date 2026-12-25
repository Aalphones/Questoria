import { Service, computed, inject } from '@angular/core';

import { RouteSceneService } from './route-scene.service';
import { lookVariables } from './world-look.rules';

/**
 * Weltkleid der Route. Die App-Hülle bindet die Werte als CSS-Variablen, dadurch gelten sie für
 * alles darunter und fallen auf Seiten ohne Welt wieder weg.
 */
@Service()
export class WorldLookService {
  private readonly scene = inject(RouteSceneService);

  readonly variables = computed<Readonly<Record<string, string>>>(() =>
    lookVariables(this.scene.world()?.look ?? null),
  );
}
