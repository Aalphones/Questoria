import type { Frame, Meta, Vec } from './renderer.ts';
import { overview } from './camera.ts';

export class Iso {
  center: Vec = [0, 0, 0];
  width = 36;
  buildings: Vec[] = [];
  ghost: Frame['ghost'] = null;
  private occupied = new Set<string>();
  private grid: Meta['iso'];

  constructor(grid: Meta['iso']) {
    this.grid = grid;
    for (const cell of grid.blocked_cells) this.occupied.add(cell.join());
  }

  camera() {
    return overview([...this.center], this.width);
  }

  zoom(factor: number): void {
    this.width = Math.max(10, Math.min(36, this.width * factor));
  }

  pan(dx: number, dy: number): void {
    const scale = this.width / innerWidth / Math.SQRT2;
    this.center[0] -= scale * (dx + dy * Math.sqrt(3));
    this.center[2] += scale * (dx - dy * Math.sqrt(3));
  }

  point(hit: Vec | null, place = false): void {
    if (!hit) {
      this.ghost = null;
      return;
    }
    const { cell_m: size, origin, ghost, cols, rows } = this.grid;
    const [w, h] = ghost.footprint_cells;
    const col = Math.round((hit[0] - origin[0]) / size - w / 2);
    const row = Math.round((hit[2] - origin[2]) / size - h / 2);
    const cells: string[] = [];
    for (let x = col; x < col + w; x++)
      for (let z = row; z < row + h; z++) cells.push([x, z].join());
    const valid =
      col >= 0 &&
      row >= 0 &&
      col + w <= cols &&
      row + h <= rows &&
      this.buildings.length < 10 &&
      cells.every((cell) => !this.occupied.has(cell));
    const position: Vec = [
      origin[0] + (col + w / 2) * size,
      origin[1],
      origin[2] + (row + h / 2) * size,
    ];
    if (place && valid) {
      this.buildings.push(position);
      for (const cell of cells) this.occupied.add(cell);
    }
    this.ghost = place && valid ? null : { position, valid };
  }

  tour(t: number): void {
    this.center = [6 * Math.sin(t / 4), 0, 6 * Math.cos(t / 4)];
    this.width = 23 + 13 * Math.cos(t / 3);
    this.point([10 * Math.sin(t), 0, 10 * Math.cos(t)]);
  }
}
