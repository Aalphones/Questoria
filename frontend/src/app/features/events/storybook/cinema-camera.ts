import type { StorybookCameraPoint } from '../../../models/content.types';

const CENTER: StorybookCameraPoint = { x: .5, y: .5, zoom: 1 };
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Cover source plus uniform camera zoom, with focal center clamped against all edges. */
export function cinemaCamera(width: number, height: number, iw: number, ih: number,
  start: StorybookCameraPoint = CENTER, end: StorybookCameraPoint = start, progress = 0) {
  const t = clamp(progress, 0, 1);
  const smooth = t*t*(3-2*t);
  const z = clamp(start.zoom+(end.zoom-start.zoom)*smooth, 1, 3);
  const scale = Math.max(width/Math.max(1, iw), height/Math.max(1, ih))*z;
  const w = Math.max(width, iw*scale), h = Math.max(height, ih*scale);
  const x = clamp(start.x+(end.x-start.x)*smooth, 0, 1);
  const y = clamp(start.y+(end.y-start.y)*smooth, 0, 1);
  return { width:w, height:h, x:clamp(width/2-w*x, width-w, 0), y:clamp(height/2-h*y, height-h, 0) };
}
