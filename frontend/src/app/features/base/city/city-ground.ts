import type { CityArea } from '../../../models/economy.types';
import type { CityGround, DistrictView } from '../../../services/city-view.rules';
import { cellKey, contains, parseCell, type Cell } from '../../../services/city.rules';
import type { CityPalette } from './city-palette';
import { TILE_HEIGHT, TILE_WIDTH } from './city-projection';
import { createLayer, drainColor } from './city-sprites';
import { SHORE_DEPTH, SHORE_FACE_CELLS, paintWater, type WaterBrushes } from './city-water';

/** So viele Felder deckt ein Kachelbild, unabhängig von seiner Auflösung. */
const GROUND_TILE_CELLS = 4.65;
const ROAD_TILE_CELLS = 2.25;
const WATER_TILE_CELLS = 3.2;
const COPING_TILE_CELLS = 2.1;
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
interface Brushes extends WaterBrushes {
  readonly ground: CanvasPattern | string;
  readonly road: CanvasPattern | string;
  /** Grund unter Bauwerken. `null`: Die Welt hat keinen, die Gebäude stehen auf dem Boden. */
  readonly paving: CanvasPattern | null;
  readonly roadEdge: string;
  readonly bridge: string;
}

interface Stroke extends CityArea {
  readonly brush: CanvasPattern | string;
}

interface Outside {
  readonly of: CityGround;
  readonly water: readonly CityArea[];
  readonly ways: readonly Stroke[];
}

export interface GroundImages {
  readonly ground: HTMLImageElement | null;
  readonly road: HTMLImageElement | null;
  readonly paving: HTMLImageElement | null;
  readonly water: HTMLImageElement | null;
  readonly shore: HTMLImageElement | null;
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

/** Kachelmuster in Feldmaßen, Ursprung an Feld 0,0. Ohne `high` bleibt das Seitenverhältnis. */
function tilePattern(
  { image, wide, high }: { readonly image: HTMLImageElement; readonly wide: number; readonly high?: number },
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
  const across = wide / canvas.width;
  pattern?.setTransform(new DOMMatrix().scale(across, high === undefined ? across : high / canvas.height));

  return pattern;
}

/**
 * Malt alles, was unter den Gebäuden liegt: Umland, Viertel, Pflaster, Straßen und Wasser. Der Bereich
 * des Rasters kommt aus einem Zwischenspeicher, das Umland zeichnet jedes Bild selbst.
 */
export class CityGroundPainter {
  private readonly open: Brushes;
  private readonly closed: Brushes;
  private outside: Outside | null = null;

  constructor(palette: CityPalette, images: GroundImages) {
    this.open = brushesOf(palette, images, false);
    this.closed = brushesOf(palette, images, true);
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
    const { water, ways } = this.outsideOf(ground);
    paintWater(context, { areas: water, all: [...ground.water, ...water], brushesAt: () => this.closed });
    for (const { brush, x, y, columns: width, rows: height } of ways) {
      context.fillStyle = brush;
      context.fillRect(x, y, width, height);
    }
  }

  private outsideOf(ground: CityGround): Outside {
    if (this.outside?.of !== ground) {
      this.outside = { of: ground, water: outsideWater(ground), ways: outsideWays(ground, this.closed) };
    }

    return this.outside;
  }

  private paintInside(layer: CanvasRenderingContext2D, ground: CityGround): void {
    const isWater = (cell: Cell): boolean => ground.water.some((area: CityArea) => contains(area, cell));
    const isOpenLand = (cell: Cell): boolean =>
      ground.districts.some((district: DistrictView) => district.isOpen && contains(district, cell));

    for (const { x, y, columns, rows, isOpen } of ground.districts) {
      layer.fillStyle = isOpen ? this.open.ground : this.closed.ground;
      layer.fillRect(x, y, columns + OVERLAP, rows + OVERLAP);
    }

    const roads = ground.roads.map((key: string): Cell => parseCell(key) ?? { x: 0, y: 0 });
    const onLand = (cells: readonly Cell[]) =>
      cells.map((cell: Cell) => ({ ...cell, brushes: isOpenLand(cell) ? this.open : this.closed }));
    this.paintHardGround(layer, onLand(pavedCells(ground)), onLand(roads.filter((cell: Cell) => !isWater(cell))));

    const bright = brightWater(ground);
    paintWater(layer, {
      areas: ground.water,
      all: [...ground.water, ...outsideWater(ground)],
      brushesAt: ({ x, y }: Cell) => (bright.has(cellKey(x, y)) ? this.open : this.closed),
    });
    this.paintBridges(layer, ground, roads.filter(isWater), bright, isWater);
  }

  /** Erst alle Kanten, dann alle Beläge: So wachsen Plätze, Kurven und Kreuzungen von allein zusammen. */
  private paintHardGround(
    layer: CanvasRenderingContext2D,
    paved: readonly (Cell & { readonly brushes: Brushes })[],
    roads: readonly (Cell & { readonly brushes: Brushes })[],
  ): void {
    const hard = this.open.paving === null ? [] : paved;
    for (const { x, y, brushes } of [...hard, ...roads]) {
      layer.fillStyle = brushes.roadEdge;
      layer.fillRect(x - ROAD_EDGE, y - ROAD_EDGE, 1 + 2 * ROAD_EDGE, 1 + 2 * ROAD_EDGE);
    }
    for (const { x, y, brushes } of hard) {
      layer.fillStyle = brushes.paving ?? brushes.road;
      layer.fillRect(x, y, 1 + OVERLAP, 1 + OVERLAP);
    }
    for (const { x, y, brushes } of roads) {
      layer.fillStyle = brushes.road;
      layer.fillRect(x, y, 1 + OVERLAP, 1 + OVERLAP);
    }
  }

  /** Belag, Stirnseite zum Wasser und Geländer an jeder Kante, an der kein Weg weitergeht. */
  private paintBridges(
    layer: CanvasRenderingContext2D,
    ground: CityGround,
    bridges: readonly Cell[],
    bright: ReadonlySet<string>,
    isWater: (cell: Cell) => boolean,
  ): void {
    const roads = new Set(ground.roads);
    const isOpenWater = (x: number, y: number): boolean => isWater({ x, y }) && !roads.has(cellKey(x, y));
    const fill = (brush: CanvasPattern | string, x: number, y: number, width: number, height: number): void => {
      layer.fillStyle = brush;
      layer.fillRect(x, y, width, height);
    };
    for (const { x, y } of bridges) {
      const brushes = bright.has(cellKey(x, y)) ? this.open : this.closed;
      fill(brushes.road, x, y, 1 + OVERLAP, 1 + OVERLAP);
      for (const step of NEIGHBORS) {
        if (!isOpenWater(x + step.x, y + step.y)) continue;
        if (step.x + step.y > 0) paintBridgeFace(layer, { x, y }, step.x > 0, brushes);
        if (step.x === 0) fill(brushes.bridge, x, step.y < 0 ? y - 0.02 : y + 0.9, 1 + OVERLAP, 0.12);
        else fill(brushes.bridge, step.x < 0 ? x - 0.02 : x + 0.9, y, 0.12, 1 + OVERLAP);
      }
    }
  }
}

function paintBridgeFace(layer: CanvasRenderingContext2D, { x, y }: Cell, isRight: boolean, brushes: Brushes): void {
  layer.save();
  if (isRight) layer.transform(0, 1, 1, 1, x + 1, y);
  else layer.transform(1, 0, 1, 1, x, y + 1);
  layer.fillStyle = brushes.wall;
  layer.fillRect(0, 0, 1, SHORE_DEPTH / 2);
  layer.globalAlpha = 0.4;
  layer.fillStyle = brushes.shade;
  layer.fillRect(0, 0, 1, SHORE_DEPTH / 2);
  layer.fillRect(0, SHORE_DEPTH / 2, 1, 0.16);
  layer.restore();
}

function brushesOf(palette: CityPalette, images: GroundImages, isClosed: boolean): Brushes {
  const closedTone = isClosed ? palette.closedTone : null;
  const color = (value: string): string => (isClosed ? drainedColor(value, palette.closedTone) : value);
  const tile = (image: HTMLImageElement | null, wide: number, high?: number, tone: string | null = null) =>
    image === null ? null : tilePattern({ image, wide, high }, tone, closedTone);

  return {
    ground: tile(images.ground, GROUND_TILE_CELLS, undefined, palette.groundTone) ?? color(palette.ground),
    road: tile(images.road, ROAD_TILE_CELLS) ?? color(palette.road),
    paving: tile(images.paving, ROAD_TILE_CELLS),
    roadEdge: color(palette.roadEdge),
    water: tile(images.water, WATER_TILE_CELLS) ?? color(palette.water),
    wall: tile(images.shore, SHORE_FACE_CELLS, SHORE_DEPTH) ?? color(palette.shore),
    coping: tile(images.shore, COPING_TILE_CELLS) ?? color(palette.shore),
    shade: color(palette.waterShade),
    glint: color(palette.waterGlint),
    bridge: color(palette.bridge),
  };
}

/** Jedes Feld unter einem Bauwerk, einmal. */
function pavedCells({ paved }: CityGround): Cell[] {
  return paved.flatMap(({ x, y, columns, rows }: CityArea) =>
    Array.from({ length: columns * rows }, (_: unknown, index: number): Cell => ({
      x: x + (index % columns),
      y: y + Math.floor(index / columns),
    })),
  );
}

/** Die Wasserfelder, quer über das Wasser ein offenes Viertel liegt. Nur sie sind farbig. */
export function brightWater(ground: CityGround): ReadonlySet<string> {
  const isWater = (cell: Cell): boolean => ground.water.some((area: CityArea) => contains(area, cell));
  const seesOpenLand = (cell: Cell): boolean =>
    NEIGHBORS.some((step: Cell) => {
      let { x, y } = cell;
      while (isWater({ x, y })) {
        x += step.x;
        y += step.y;
      }
      return ground.districts.some((district: DistrictView) => district.isOpen && contains(district, { x, y }));
    });
  const bright = new Set<string>();
  for (const { x, y, columns, rows } of ground.water) {
    for (let column = x; column < x + columns; column++) {
      for (let row = y; row < y + rows; row++) {
        if (seesOpenLand({ x: column, y: row })) bright.add(cellKey(column, row));
      }
    }
  }

  return bright;
}

/** Wasser, das am Rasterrand ankommt, läuft ins Umland weiter. */
function outsideWater({ columns, rows, water }: CityGround): CityArea[] {
  return water.flatMap(({ x, y, columns: width, rows: height }: CityArea): CityArea[] => [
    ...(y === 0 ? [{ x, y: -OUTSIDE_CELLS, columns: width, rows: OUTSIDE_CELLS }] : []),
    ...(y + height === rows ? [{ x, y: rows, columns: width, rows: OUTSIDE_CELLS }] : []),
    ...(x === 0 ? [{ x: -OUTSIDE_CELLS, y, columns: OUTSIDE_CELLS, rows: height }] : []),
    ...(x + width === columns ? [{ x: columns, y, columns: OUTSIDE_CELLS, rows: height }] : []),
  ]);
}

/** Straßen der Welt, die am Rasterrand ankommen, als Streifen ins Umland verlängert. */
function outsideWays({ columns, rows, fixedRoads }: CityGround, brushes: Brushes): Stroke[] {
  const roads = new Set(fixedRoads);
  const edges: Stroke[] = [];
  const paved: Stroke[] = [];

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

  return [...edges, ...paved];
}

/** Seiten in der Reihenfolge links, rechts, hinten, vorn. */
function wayOut(side: number, first: number, count: number, columns: number, rows: number): CityArea {
  if (side < 2) {
    return { x: side === 0 ? -OUTSIDE_CELLS : columns, y: first, columns: OUTSIDE_CELLS, rows: count };
  }
  return { x: first, y: side === 2 ? -OUTSIDE_CELLS : rows, columns: count, rows: OUTSIDE_CELLS };
}
