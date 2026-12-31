import { Service, computed, inject } from '@angular/core';

import { RouteSceneService } from './route-scene.service';
import { lookVariables } from './world-look.rules';
import { ContentService } from './content.service';

/**
 * Weltkleid der Route. Die App-Hülle bindet die Werte als CSS-Variablen, dadurch gelten sie für
 * alles darunter und fallen auf Seiten ohne Welt wieder weg.
 */
@Service()
export class WorldLookService {
  private readonly scene = inject(RouteSceneService);
  private readonly content = inject(ContentService);

  readonly variables = computed<Readonly<Record<string, string>>>(() => {
    // Die Stadt trägt Rahmenfarben und -schrift, auch wenn sie in einer Welt steht (ADR-049).
    const isNeutral = this.scene.leaf()?.data['neutralLook'] === true;

    const world=this.scene.world();
    return lookVariables(isNeutral ? null : (world?.look ?? null), world ? id=>this.content.assetUrl(world,id) : undefined);
  });
}
