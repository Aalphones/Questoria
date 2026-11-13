import { GalaxyCamera } from './galaxy-camera';

/** Die Heimatwelt (Welt 0) sitzt im Ursprung der Galaxie (E5). */
export const HOME_POSITION = { x: 0, y: 0 } as const;

/** Ab dieser Entfernung (Weltpixel) zeigt das Panel „Entfernung zur Heimat". */
export const HOME_DISTANCE_PANEL_MIN = 300;

/** Die Heimatwelt gilt als „außerhalb des Bildes", wenn ihr Mittelpunkt näher als das am Rand liegt. */
const OFFSCREEN_MARGIN_PX = 40;

/** Abstand des Heimat-Knopfs vom Bildrand: waagerecht und senkrecht, in Pixeln. */
const BUTTON_INSET_X_PX = 80;
const BUTTON_INSET_Y_PX = 70;

export interface HomeIndicator {
  readonly isOffscreen: boolean;
  /** Mittelpunkt des Knopfs auf der Zeichenfläche. */
  readonly x: number;
  readonly y: number;
  /** Richtung zur Heimatwelt, Bogenmaß — 0 zeigt nach rechts. */
  readonly angle: number;
}

/** Entfernung der Bildmitte zur Heimatwelt, in Weltpixeln. */
export function distanceToHome(camera: GalaxyCamera): number {
  return Math.hypot(camera.x - HOME_POSITION.x, camera.y - HOME_POSITION.y);
}

/**
 * Wo der Heimat-Knopf sitzt: auf dem Strahl von der Bildmitte zur Heimatwelt,
 * dort, wo er die um den Knopf verkleinerte Fläche verlässt — so zeigt sein
 * Pfeil immer genau auf die Welt.
 */
export function homeIndicatorFor(camera: GalaxyCamera): HomeIndicator {
  const homeX = camera.screenX(HOME_POSITION.x);
  const homeY = camera.screenY(HOME_POSITION.y);
  const isOffscreen =
    homeX < OFFSCREEN_MARGIN_PX ||
    homeX > camera.width - OFFSCREEN_MARGIN_PX ||
    homeY < OFFSCREEN_MARGIN_PX ||
    homeY > camera.height - OFFSCREEN_MARGIN_PX;

  const centerX = camera.width / 2;
  const centerY = camera.height / 2;
  const angle = Math.atan2(homeY - centerY, homeX - centerX);
  const reachX = Math.max(0, centerX - BUTTON_INSET_X_PX);
  const reachY = Math.max(0, centerY - BUTTON_INSET_Y_PX);
  const scale = 1 / Math.max(Math.abs(Math.cos(angle)) / reachX, Math.abs(Math.sin(angle)) / reachY);

  return {
    isOffscreen,
    x: centerX + Math.cos(angle) * scale,
    y: centerY + Math.sin(angle) * scale,
    angle,
  };
}
