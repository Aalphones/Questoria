import { anchoredOffset } from '../../../services/strategy-core/viewport-geometry';
import type { CityArea } from '../../../models/economy.types';
import type { Cell } from '../../../services/city.rules';

/**
 * Raster und Bild der Stadt, Isometrie zwei zu eins, nur reine Funktionen. Drei Maße: Felder,
 * Weltpunkte (ein Feld ist 64 breit und 32 hoch, Ursprung an der hinteren Ecke von Feld 0,0) und
 * Bildpunkte der Zeichenfläche in CSS-Pixeln.
 */

export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
const HALF_WIDTH = TILE_WIDTH / 2;
const HALF_HEIGHT = TILE_HEIGHT / 2;

const MIN_ZOOM = 0.45;
const MAX_ZOOM = 1.9;
/** Fläche, bei der die Stadt ohne eigenen Zoom in Entwurfsgröße steht. */
const REFERENCE_SIZE = 1100;
const START_ZOOM_MIN = 0.62;
const START_ZOOM_MAX = 1.25;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Weltpunkt in der Bildmitte und Vergrößerung. */
export interface Camera extends Point {
  readonly zoom: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Rasterpunkt (auch zwischen zwei Feldern) zu Weltpunkt. */
export function toWorld(column: number, row: number): Point {
  return { x: (column - row) * HALF_WIDTH, y: (column + row) * HALF_HEIGHT };
}

export function toScreen(camera: Camera, view: Size, world: Point): Point {
  return {
    x: (world.x - camera.x) * camera.zoom + view.width / 2,
    y: (world.y - camera.y) * camera.zoom + view.height / 2,
  };
}

export function fromScreen(camera: Camera, view: Size, screen: Point): Point {
  return {
    x: (screen.x - view.width / 2) / camera.zoom + camera.x,
    y: (screen.y - view.height / 2) / camera.zoom + camera.y,
  };
}

/** Das Feld unter einem Weltpunkt. Es darf außerhalb des Rasters liegen. */
export function cellAt({ x, y }: Point): Cell {
  return {
    x: Math.floor(x / TILE_WIDTH + y / TILE_HEIGHT),
    y: Math.floor(y / TILE_HEIGHT - x / TILE_WIDTH),
  };
}

export function startZoom({ width, height }: Size): number {
  return clamp(Math.max(width, height * 1.4) / REFERENCE_SIZE, START_ZOOM_MIN, START_ZOOM_MAX);
}

/** Hält die Bildmitte über dem Raster, damit niemand die Stadt aus dem Blick schiebt. */
export function clampCamera(
  camera: Camera,
  { columns, rows, minX = 0, minY = 0 }: { columns: number; rows: number; minX?: number; minY?: number },
): Camera {
  const cell = {
    column: clamp(camera.x / TILE_WIDTH + camera.y / TILE_HEIGHT, minX, columns),
    row: clamp(camera.y / TILE_HEIGHT - camera.x / TILE_WIDTH, minY, rows),
  };

  return { ...toWorld(cell.column, cell.row), zoom: clamp(camera.zoom, MIN_ZOOM, MAX_ZOOM) };
}

export function panned(camera: Camera, deltaX: number, deltaY: number): Camera {
  return { ...camera, x: camera.x - deltaX / camera.zoom, y: camera.y - deltaY / camera.zoom };
}

/** Zoomt so, dass der Weltpunkt unter `anchor` stehen bleibt. */
export function zoomed(camera: Camera, view: Size, factor: number, anchor: Point): Camera {
  const zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  // An isometric camera stores the world point at the viewport center;
  // convert to/from the same centered screen-offset math as Strategy.
  const offset = anchoredOffset({x:-camera.x*camera.zoom,y:-camera.y*camera.zoom},
    {x:anchor.x-view.width/2,y:anchor.y-view.height/2},zoom/camera.zoom);
  return {x:-offset.x/zoom,y:-offset.y/zoom,zoom};
}

/** Mitte der Grundfläche als Weltpunkt. */
export function centerOf({ x, y, columns, rows }: CityArea): Point {
  return toWorld(x + columns / 2, y + rows / 2);
}

/** Alle Felder zwischen zwei Feldern, Kante an Kante, ohne das erste. */
export function cellsBetween(from: Cell, to: Cell): Cell[] {
  const cells: Cell[] = [];
  let { x, y } = from;
  while (x !== to.x || y !== to.y) {
    if (Math.abs(to.x - x) >= Math.abs(to.y - y)) x += Math.sign(to.x - x);
    else y += Math.sign(to.y - y);
    cells.push({ x, y });
  }

  return cells;
}
