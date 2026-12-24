import { GalaxyCamera } from './galaxy-camera';

/** Die Heimatwelt (Welt 0) sitzt im Ursprung der Galaxie (E5). */
export const HOME_POSITION = { x: 0, y: 0 } as const;

/** Die Heimatwelt gilt als „außerhalb des Bildes“, wenn ihr Mittelpunkt näher als das am Rand liegt. */
const OFFSCREEN_MARGIN_PX = 40;

export function isHomeOffscreen(camera: GalaxyCamera): boolean {
  const homeX = camera.screenX(HOME_POSITION.x);
  const homeY = camera.screenY(HOME_POSITION.y);

  return (
    homeX < OFFSCREEN_MARGIN_PX ||
    homeX > camera.width - OFFSCREEN_MARGIN_PX ||
    homeY < OFFSCREEN_MARGIN_PX ||
    homeY > camera.height - OFFSCREEN_MARGIN_PX
  );
}
