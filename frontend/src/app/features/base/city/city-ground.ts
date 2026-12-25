import type { CityArea } from '../../../models/economy.types';
import type { CityGround, DistrictView } from '../../../services/city-view.rules';
import { cellKey, contains, parseCell, type Cell } from '../../../services/city.rules';
import type { CityPalette } from './city-palette';
import { TILE_HEIGHT, TILE_WIDTH } from './city-projection';
import { createLayer, drainColor } from './city-sprites';

/** So viele Felder deckt ein Kachelbild, unabhängig von seiner Auflösung. */
const GROUND_TILE_CELLS = 4.65;
const ROAD_TILE_CELLS = 2.25;
const MAX_TILE_PIXELS = 1024;

/** Umland im Zwischenspeicher, damit dessen Kante nie über die Stadt läuft. */
const MARGIN_CELLS = 1;
/** So weit laufen Wasser und Straßen über das Raster hinaus. Mehr zeigt kein Bildschirm. */
const OUTSIDE_CELLS = 96;
const MAX_LAYER_PIXELS = 8_000_000;
const MAX_LAYER_SCALE = 2;
/** Breitere Straßenflächen am Rand sind Plätze und laufen nicht ins Umland weiter. */
const MAX_WAY_OUT_WIDTH = 2;

const ROAD_EDGE = 0.06;
/** Benachbarte Felder überlappen, sonst blitzt zwischen ihnen der Untergrund durch. */
const OVERLAP = 0.01;

const NEIGHBORS: readonly Cell[] = [
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
];

/** Füllungen eines Zustands, farbig oder grau. */
interface Brushes {
  readonly ground: CanvasPattern | string;
  readonly road: CanvasPattern | string;
  readonly roadEdge: string;
  readonly water: string;
  readonly waterShade: string;
  readonly shore: string;
  readonly bridge: string;
}

interface Stroke extends CityArea {
  readonly brush: CanvasPattern | string;
}

export interface GroundImages {
  readonly ground: HTMLImageElement | null;
  readonly road: HTMLImageElement | null;
}

/** Fertig gemalter Boden. `box` ist sein Platz in Weltpunkten. */
export interface GroundLayer {
  readonly canvas: HTMLCanvasElement;
  readonly box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

function drainedColor(color: string, tone: string): string {
  const layer = createLayer(1, 1);
  layer.fillStyle = color;
  layer.fillRect(0, 0, 1, 1);
  drainColor(layer, tone);
  const [red, green, blue] = layer.getImageData(0, 0, 1, 1).data;

  return `rgb(${red} ${green} ${blue})`;
}

/** Kachelmuster in Feldmaßen, Ursprung an Feld 0,0. */
function tilePattern(
  { image, cells }: { readonly image: HTMLImageElement; readonly cells: number },
  groundTone: string | null,
  closedTone: string | null,
): CanvasPattern | null {
  const scale = Math.min(1, MAX_TILE_PIXELS / image.naturalWidth);
  const layer = createLayer(image.naturalWidth * scale, image.naturalHeight * scale);
  const { canvas } = layer;
  layer.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (groundTone !== null) {
    layer.globalCompositeOperation = 'multiply';
    layer.fillStyle = groundTone;
    layer.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (closedTone !== null) drainColor(layer, closedTone);
  const pattern = layer.createPattern(canvas, 'repeat');
  pattern?.setTransform(new DOMMatrix().scale(cells / canvas.width));

  return pattern;
}

/**
 * Malt alles, was unter den Gebäuden liegt: Umland, Wasser, Viertel und Straßen. Der Bereich des
 * Rasters kommt aus einem Zwischenspeicher, das Umland zeichnet jedes Bild selbst.
 */
export class CityGroundPainter {
  private readonly open: Brushes;
  private readonly closed: Brushes;
  private readonly glint: string;

  constructor(palette: CityPalette, images: GroundImages) {
    this.open = brushesOf(palette, images, false);
    this.closed = brushesOf(palette, images, true);
    this.glint = palette.waterGlint;
  }

  /** `closedAgain` malt ein offenes Viertel noch einmal grau, als Ausgangsbild fürs Öffnen. */
  paint(ground: CityGround, closedAgain: readonly string[] = []): GroundLayer {
    const { columns, rows } = ground;
    const reach = columns + rows + 4 * MARGIN_CELLS;
    const box = {
      x: (-(rows + 2 * MARGIN_CELLS) * TILE_WIDTH) / 2,
      y: -MARGIN_CELLS * TILE_HEIGHT,
      width: (reach * TILE_WIDTH) / 2,
      height: (reach * TILE_HEIGHT) / 2,
    };
    const scale = Math.min(MAX_LAYER_SCALE, Math.sqrt(MAX_LAYER_PIXELS / (box.width * box.height)));
    const layer = createLayer(box.width * scale, box.height * scale);
    layer.setTransform(
      (TILE_WIDTH / 2) * scale,
      (TILE_HEIGHT / 2) * scale,
      (-TILE_WIDTH / 2) * scale,
      (TILE_HEIGHT / 2) * scale,
      -box.x * scale,
      -box.y * scale,
    );

    const districts = ground.districts.map((district: DistrictView) =>
      closedAgain.includes(district.id) ? { ...district, isOpen: false } : district,
    );
    this.paintOutside(layer, ground);
    this.paintInside(layer, { ...ground, districts });

    return { canvas: layer.canvas, box };
  }

  /** Umland in Feldmaßen: graues Land bis zum Bildrand, darin Wasser und Straßen der Welt. */
  paintOutside(context: CanvasRenderingContext2D, ground: CityGround): void {
    const { columns, rows } = ground;
    context.fillStyle = this.closed.ground;
    context.fillRect(
      -OUTSIDE_CELLS,
      -OUTSIDE_CELLS,
      columns + 2 * OUTSIDE_CELLS,
      rows + 2 * OUTSIDE_CELLS,
    );
    for (const { brush, x, y, columns: width, rows: height } of this.outsideOf(ground)) {
      context.fillStyle = brush;
      context.fillRect(x, y, width, height);
    }
  }

  private outside: { readonly of: CityGround; readonly strokes: readonly Stroke[] } | null = null;

  private outsideOf(ground: CityGround): readonly Stroke[] {
    if (this.outside?.of !== ground) this.outside = { of: ground, strokes: outsideStrokes(ground, this.closed) };

    return this.outside.strokes;
  }

  private paintInside(layer: CanvasRenderingContext2D, ground: CityGround): void {
    const isWater = (cell: Cell): boolean => ground.water.some((area: CityArea) => contains(area, cell));
    const fill = (brush: CanvasPattern | string, x: number, y: number, width: number, height: number): void => {
      layer.fillStyle = brush;
      layer.fillRect(x, y, width, height);
    };

    for (const { x, y, columns, rows, isOpen } of ground.districts) {
      const { ground: brush } = isOpen ? this.open : this.closed;
      fill(brush, x, y, columns + OVERLAP, rows + OVERLAP);
    }

    const waterCells = ground.water.flatMap(({ x, y, columns, rows }: CityArea) =>
      Array.from({ length: columns * rows }, (_: unknown, index: number): Cell => ({
        x: x + (index % columns),
        y: y + Math.floor(index / columns),
      })),
    );
    const brushesAt = (cell: Cell): Brushes => (isBrightWater(ground, cell, isWater) ? this.open : this.closed);
    for (const cell of waterCells) {
      fill(brushesAt(cell).water, cell.x, cell.y, 1 + OVERLAP, 1 + OVERLAP);
    }
    for (const cell of waterCells) this.paintShore(fill, ground, cell, brushesAt(cell), isWater);
    layer.strokeStyle = this.glint;
    layer.lineWidth = 0.05;
    for (const { x, y } of waterCells) {
      if ((x * 7 + y * 5) % 6 !== 0) continue;
      layer.beginPath();
      layer.moveTo(x + 0.2, y + 0.45);
      layer.lineTo(x + 0.8, y + 0.55);
      layer.stroke();
    }

    this.paintRoads(fill, ground, isWater);
  }

  /** Ufer an jeder Kante zum Land. Die hinteren Kanten werfen Schatten aufs Wasser. */
  private paintShore(
    fill: (brush: string, x: number, y: number, width: number, height: number) => void,
    { columns, rows }: CityGround,
    { x, y }: Cell,
    { waterShade, shore }: Brushes,
    isWater: (cell: Cell) => boolean,
  ): void {
    const isLand = (column: number, row: number): boolean =>
      column >= 0 && row >= 0 && column < columns && row < rows && !isWater({ x: column, y: row });
    if (isLand(x - 1, y)) {
      fill(waterShade, x, y, 0.35, 1 + OVERLAP);
      fill(shore, x - 0.14, y, 0.16, 1 + OVERLAP);
    }
    if (isLand(x, y - 1)) {
      fill(waterShade, x, y, 1 + OVERLAP, 0.35);
      fill(shore, x, y - 0.14, 1 + OVERLAP, 0.16);
    }
    if (isLand(x + 1, y)) fill(shore, x + 0.95, y, 0.12, 1 + OVERLAP);
    if (isLand(x, y + 1)) fill(shore, x, y + 0.95, 1 + OVERLAP, 0.12);
  }

  /** Erst alle Kanten, dann alle Beläge: So wachsen Kurven und Kreuzungen von allein zusammen. */
  private paintRoads(
    fill: (brush: CanvasPattern | string, x: number, y: number, width: number, height: number) => void,
    ground: CityGround,
    isWater: (cell: Cell) => boolean,
  ): void {
    const roads = new Set(ground.roads);
    const cells = ground.roads.map((key: string) => {
      const cell = parseCell(key) ?? { x: 0, y: 0 };
      const isOpen = isWater(cell)
        ? isBrightWater(ground, cell, isWater)
        : ground.districts.some((district: DistrictView) => district.isOpen && contains(district, cell));

      return { ...cell, brushes: isOpen ? this.open : this.closed };
    });
    for (const { x, y, brushes } of cells) {
      fill(brushes.roadEdge, x - ROAD_EDGE, y - ROAD_EDGE, 1 + 2 * ROAD_EDGE, 1 + 2 * ROAD_EDGE);
    }
    for (const { x, y, brushes } of cells) fill(brushes.road, x, y, 1 + OVERLAP, 1 + OVERLAP);
    for (const { x, y, brushes } of cells) {
      if (!isWater({ x, y })) continue;
      for (const step of NEIGHBORS) {
        const next = { x: x + step.x, y: y + step.y };
        if (!isWater(next) || roads.has(cellKey(next.x, next.y))) continue;
        if (step.x === 0) fill(brushes.bridge, x, step.y < 0 ? y - 0.1 : y + 1, 1 + OVERLAP, 0.12);
        else fill(brushes.bridge, step.x < 0 ? x - 0.1 : x + 1, y, 0.12, 1 + OVERLAP);
      }
    }
  }
}

function brushesOf(palette: CityPalette, images: GroundImages, isClosed: boolean): Brushes {
  const closedTone = isClosed ? palette.closedTone : null;
  const color = (value: string): string => (isClosed ? drainedColor(value, palette.closedTone) : value);
  const tile = (image: HTMLImageElement | null, cells: number, tone: string | null): CanvasPattern | null =>
    image === null ? null : tilePattern({ image, cells }, tone, closedTone);

  return {
    ground: tile(images.ground, GROUND_TILE_CELLS, palette.groundTone) ?? color(palette.ground),
    road: tile(images.road, ROAD_TILE_CELLS, null) ?? color(palette.road),
    roadEdge: color(palette.roadEdge),
    water: color(palette.water),
    waterShade: color(palette.waterShade),
    shore: color(palette.shore),
    bridge: color(palette.bridge),
  };
}

/** Wasser ist farbig, wo quer über das Wasser ein offenes Viertel liegt. */
function isBrightWater(ground: CityGround, cell: Cell, isWater: (cell: Cell) => boolean): boolean {
  return NEIGHBORS.some((step: Cell) => {
    let { x, y } = cell;
    while (isWater({ x, y })) {
      x += step.x;
      y += step.y;
    }
    return ground.districts.some((district: DistrictView) => district.isOpen && contains(district, { x, y }));
  });
}

/** Wasser und Straßen, die am Rasterrand ankommen, als Streifen ins Umland verlängert. */
function outsideStrokes(ground: CityGround, brushes: Brushes): Stroke[] {
  const { columns, rows, water } = ground;
  const roads = new Set(ground.fixedRoads);
  const flooded: Stroke[] = [];
  const edges: Stroke[] = [];
  const paved: Stroke[] = [];

  for (const { x, y, columns: width, rows: height } of water) {
    const add = (area: CityArea): number => flooded.push({ ...area, brush: brushes.water });
    if (y === 0) add({ x, y: -OUTSIDE_CELLS, columns: width, rows: OUTSIDE_CELLS });
    if (y + height === rows) add({ x, y: rows, columns: width, rows: OUTSIDE_CELLS });
    if (x === 0) add({ x: -OUTSIDE_CELLS, y, columns: OUTSIDE_CELLS, rows: height });
    if (x + width === columns) add({ x: columns, y, columns: OUTSIDE_CELLS, rows: height });
  }

  const sides = [
    { length: rows, cellAt: (index: number, depth: number): Cell => ({ x: depth, y: index }) },
    { length: rows, cellAt: (index: number, depth: number): Cell => ({ x: columns - 1 - depth, y: index }) },
    { length: columns, cellAt: (index: number, depth: number): Cell => ({ x: index, y: depth }) },
    { length: columns, cellAt: (index: number, depth: number): Cell => ({ x: index, y: rows - 1 - depth }) },
  ];
  sides.forEach(({ length, cellAt }, side: number) => {
    const reachesIn = (index: number): boolean =>
      [0, 1].every((depth: number) => {
        const { x, y } = cellAt(index, depth);
        return roads.has(cellKey(x, y));
      });
    let first = 0;
    for (let index = 0; index <= length; index++) {
      if (index < length && reachesIn(index)) continue;
      const count = index - first;
      if (count > 0 && count <= MAX_WAY_OUT_WIDTH) {
        const area = wayOut(side, first, count, columns, rows);
        paved.push({ ...area, brush: brushes.road });
        edges.push({
          x: area.x - (side < 2 ? 0 : ROAD_EDGE),
          y: area.y - (side < 2 ? ROAD_EDGE : 0),
          columns: area.columns + (side < 2 ? 0 : 2 * ROAD_EDGE),
          rows: area.rows + (side < 2 ? 2 * ROAD_EDGE : 0),
          brush: brushes.roadEdge,
        });
      }
      first = index + 1;
    }
  });

  return [...flooded, ...edges, ...paved];
}

/** Seiten in der Reihenfolge links, rechts, hinten, vorn. */
function wayOut(side: number, first: number, count: number, columns: number, rows: number): CityArea {
  if (side < 2) {
    return { x: side === 0 ? -OUTSIDE_CELLS : columns, y: first, columns: OUTSIDE_CELLS, rows: count };
  }
  return { x: first, y: side === 2 ? -OUTSIDE_CELLS : rows, columns: count, rows: OUTSIDE_CELLS };
}
