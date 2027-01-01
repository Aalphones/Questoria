import { inject } from '@angular/core';
import { CanDeactivateFn, Router } from '@angular/router';

export interface GameNavigation {
  /** A hardware/browser Back gets one chance to pause. Explicit exits remain normal navigation. */
  prepareGameNavigation(back:boolean):boolean|Promise<boolean>;
}
export const gameNavigationGuard:CanDeactivateFn<GameNavigation>=(component)=>
  component.prepareGameNavigation(inject(Router).currentNavigation()?.trigger==='popstate');
