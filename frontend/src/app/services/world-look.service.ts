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

  readonly variables = computed<Readonly<Record<string, string>>>(() => {
    // Die Stadt trägt Rahmenfarben und -schrift, auch wenn sie in einer Welt steht (ADR-049).
    const isNeutral = this.scene.leaf()?.data['neutralLook'] === true;

    return lookVariables(isNeutral ? null : (this.scene.world()?.look ?? null));
  });
}
