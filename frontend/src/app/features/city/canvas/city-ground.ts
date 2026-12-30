import type { CityArea, GroundKind } from '../../../models/economy.types';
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
const TRANSITION = 0.32;
const TRANSITION_STRIPS = 12;
const GROUND_COLORS: Record<GroundKind, string> = {
  grass: '#8fa864', paved: '#a69d88', forest: '#5e794d', sand: '#cfb783', snow: '#dee7ee', rock: '#8b9093',
};

/** Nur Tönung der gemeinsam benutzten Grastextur, keine zweite Bildfamilie. */
const BIOME_TINTS = {
  forest: { color: '#56714b', shade: 'multiply', lightness: 0.28 },
  sand: { color: '#d4b784', shade: 'screen', lightness: 0.24 },
  snow: { color: '#dce7ed', shade: 'screen', lightness: 0.58 },
  rock: { color: '#93999c', shade: 'multiply', lightness: 0.08 },
} as const;
type Biome = keyof typeof BIOME_TINTS;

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
  biome?: Biome,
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
  if (biome !== undefined) {
    const { color, shade, lightness } = BIOME_TINTS[biome];
    layer.save();
    layer.globalCompositeOperation = 'color';
    layer.fillStyle = color;
    layer.fillRect(0, 0, canvas.width, canvas.height);
    layer.globalCompositeOperation = shade;
    layer.globalAlpha = lightness;
    layer.fillRect(0, 0, canvas.width, canvas.height);
    layer.restore();
  }
  if (closedTone !== null) drainColor(layer, closedTone);
  const pattern = layer.createPattern(canvas, 'repeat');
  const across = wide / canvas.width;
  pattern?.setTransform(new DOMMatrix().scale(across, high === undefined ? across : high / canvas.height));

  return pattern;
}

/**
 * Malt alles, was unter den Gebäuden liegt: Umland, Viertel, Straßen und Wasser. Der Bereich
 * des Rasters kommt aus einem Zwischenspeicher, das Umland zeichnet jedes Bild selbst.
 */
export class CityGroundPainter {
  private readonly open: Brushes;
  private readonly closed: Brushes;
  private outside: Outside | null = null;
  private readonly openBiomes: ReadonlyMap<Biome, CanvasPattern | string>;
  private readonly closedBiomes: ReadonlyMap<Biome, CanvasPattern | string>;

  constructor(palette: CityPalette, images: GroundImages) {
    this.open = brushesOf(palette, images, false);
    this.closed = brushesOf(palette, images, true);
    const biomes = (closed: boolean): Map<Biome, CanvasPattern | string> => {
      const tones = Object.keys(BIOME_TINTS) as Biome[];
      return new Map(tones.map((biome) => [
        biome,
        (images.ground === null ? null : tilePattern(
          { image: images.ground, wide: GROUND_TILE_CELLS },
          palette.groundTone, closed ? palette.closedTone : null, biome,
        )) ?? (closed ? drainedColor(GROUND_COLORS[biome], palette.closedTone) : GROUND_COLORS[biome]),
      ]));
    };
    this.openBiomes = biomes(false);
    this.closedBiomes = biomes(true);
  }

  private groundOf(district: DistrictView): CanvasPattern | string {
    return this.terrainOf(district.ground ?? 'grass', district.isOpen);
  }

  private terrainOf(kind: GroundKind, isOpen: boolean): CanvasPattern | string {
    const brushes = isOpen ? this.open : this.closed;
    if (kind === 'paved') return brushes.road;
    if (kind === 'grass') return brushes.ground;
    return (isOpen ? this.openBiomes : this.closedBiomes).get(kind) ?? brushes.ground;
  }

  /** `closedAgain` malt ein offenes Viertel noch einmal grau, als Ausgangsbild fürs Öffnen. */
  paint(ground: CityGround, closedAgain: readonly string[] = []): GroundLayer {
    const { columns, rows, minX = 0, minY = 0 } = ground;
    const reach = columns - minX + rows - minY + 4 * MARGIN_CELLS;
    const box = {
      x: ((minX - rows - 2 * MARGIN_CELLS) * TILE_WIDTH) / 2,
      y: ((minX + minY) * TILE_HEIGHT) / 2 - MARGIN_CELLS * TILE_HEIGHT,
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
    const { columns, rows, minX = 0, minY = 0 } = ground;
    context.fillStyle = this.closed.ground;
    context.fillRect(
      minX - OUTSIDE_CELLS,
      minY - OUTSIDE_CELLS,
      columns - minX + 2 * OUTSIDE_CELLS,
      rows - minY + 2 * OUTSIDE_CELLS,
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
    const byLayer = [...ground.districts].reverse();
    const districtAt = (cell: Cell) => byLayer.find((district) => contains(district, cell));
    const looks = (district: DistrictView | undefined): Brushes => district?.isOpen ? this.open : this.closed;

    for (const district of ground.districts) {
      const { x, y, columns, rows } = district;
      layer.fillStyle = this.groundOf(district);
      layer.fillRect(x, y, columns + OVERLAP, rows + OVERLAP);
    }
    this.paintTransitions(layer, ground.districts);

    const roads = ground.roads.map((key: string): Cell => parseCell(key) ?? { x: 0, y: 0 });
    const way = new Set(ground.roads);
    const street = (cell: Cell) => ({ ...cell, brushes: looks(districtAt(cell)) });
    const underBuilding = (cell: Cell) => {
      const neighbour = NEIGHBORS.map(({ x, y }) => ({ x: cell.x + x, y: cell.y + y }))
        .find(({ x, y }) => way.has(cellKey(x, y)));
      return { ...cell, brushes: looks(districtAt(neighbour ?? cell)) };
    };
    this.paintHardGround(layer, pavedCells(ground).map(underBuilding), roads.filter((cell) => !isWater(cell)).map(street));

    const bright = brightWater(ground);
    paintWater(layer, {
      areas: ground.water,
      all: [...ground.water, ...outsideWater(ground)],
      brushesAt: ({ x, y }: Cell) => (bright.has(cellKey(x, y)) ? this.open : this.closed),
    });
    this.paintBridges(layer, ground, roads.filter(isWater), (cell) => looks(districtAt(cell)));
    for (const { x, y, columns, rows } of ground.rocks ?? []) {
      layer.fillStyle = this.terrainOf('rock', districtAt({ x, y })?.isOpen ?? false);
      layer.fillRect(x + 0.08, y + 0.08, columns - 0.16, rows - 0.16);
      layer.fillStyle = '#aaa9a1';
      layer.fillRect(x + 0.14, y + 0.14, columns - 0.28, 0.13);
    }
  }

  private paintTransitions(layer: CanvasRenderingContext2D, districts: readonly DistrictView[]): void {
    const open = districts.filter(({ isOpen }) => isOpen);
    for (const one of open) {
      for (const other of open) {
        const fromKind = one.ground ?? 'grass';
        const toKind = other.ground ?? 'grass';
        // Pflastergrenzen bleiben klar, Gras und seine Biome behalten dagegen selbst im
        // Übergang das gemeinsame Bildraster: beide Muster statt einer deckenden Farbfläche.
        if (fromKind === toKind || fromKind === 'paved' || toKind === 'paved') continue;
        const from = this.groundOf(one);
        const to = this.groundOf(other);
        const right = one.x + one.columns;
        const bottom = one.y + one.rows;
        const y = Math.max(one.y, other.y);
        const x = Math.max(one.x, other.x);
        const rows = Math.min(bottom, other.y + other.rows) - y;
        const columns = Math.min(right, other.x + other.columns) - x;
        if (right === other.x && rows > 0) {
          this.blendTerrain(layer, from, to, { x: right - TRANSITION, y, columns: 2 * TRANSITION, rows }, true);
        } else if (bottom === other.y && columns > 0) {
          this.blendTerrain(layer, from, to, { x, y: bottom - TRANSITION, columns, rows: 2 * TRANSITION }, false);
        }
      }
    }
  }

  private blendTerrain(
    layer: CanvasRenderingContext2D,
    from: CanvasPattern | string,
    to: CanvasPattern | string,
    { x, y, columns, rows }: CityArea,
    horizontal: boolean,
  ): void {
    const step = (horizontal ? columns : rows) / TRANSITION_STRIPS;
    layer.save();
    for (let index = 0; index < TRANSITION_STRIPS; index++) {
      const left = horizontal ? x + index * step : x;
      const top = horizontal ? y : y + index * step;
      const width = horizontal ? step + OVERLAP : columns;
      const height = horizontal ? rows : step + OVERLAP;
      layer.globalAlpha = 1;
      layer.fillStyle = from;
      layer.fillRect(left, top, width, height);
      layer.globalAlpha = (index + 0.5) / TRANSITION_STRIPS;
      layer.fillStyle = to;
      layer.fillRect(left, top, width, height);
    }
    layer.restore();
  }

  /**
   * Erst alle Kanten, dann alle Beläge: So wachsen Plätze, Kurven und Kreuzungen von allein zusammen. Grundflächen
   * neben einer Straße bekommen denselben Belag ohne eigene Kante.
   */
  private paintHardGround(
    layer: CanvasRenderingContext2D,
    paved: readonly (Cell & { readonly brushes: Brushes })[],
    roads: readonly (Cell & { readonly brushes: Brushes })[],
  ): void {
    for (const { x, y, brushes } of roads) {
      layer.fillStyle = brushes.roadEdge;
      layer.fillRect(x - ROAD_EDGE, y - ROAD_EDGE, 1 + 2 * ROAD_EDGE, 1 + 2 * ROAD_EDGE);
    }
    for (const { x, y, brushes } of [...paved, ...roads]) {
      layer.fillStyle = brushes.road;
      layer.fillRect(x, y, 1 + OVERLAP, 1 + OVERLAP);
    }
  }

  /** Belag, Stirnseite zum Wasser und Geländer an jeder Kante, an der kein Weg weitergeht. */
  private paintBridges(
    layer: CanvasRenderingContext2D,
    ground: CityGround,
    bridges: readonly Cell[],
    brushesAt: (cell: Cell) => Brushes,
  ): void {
    const roads = new Set(ground.roads);
    const fill = (brush: CanvasPattern | string, x: number, y: number, width: number, height: number): void => {
      layer.fillStyle = brush;
      layer.fillRect(x, y, width, height);
    };
    for (const { x, y } of bridges) {
      const brushes = brushesAt({ x, y });
      fill(brushes.road, x, y, 1 + OVERLAP, 1 + OVERLAP);
      for (const step of NEIGHBORS) {
        if (roads.has(cellKey(x + step.x, y + step.y))) continue;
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
      return ground.districts.some((district: DistrictView) =>
        district.isOpen && (contains(district, cell) || contains(district, { x, y })),
      );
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
function outsideWater({ columns, rows, minX = 0, minY = 0, water }: CityGround): CityArea[] {
  return water.flatMap(({ x, y, columns: width, rows: height }: CityArea): CityArea[] => [
    ...(y === minY ? [{ x, y: minY - OUTSIDE_CELLS, columns: width, rows: OUTSIDE_CELLS }] : []),
    ...(y + height === rows ? [{ x, y: rows, columns: width, rows: OUTSIDE_CELLS }] : []),
    ...(x === minX ? [{ x: minX - OUTSIDE_CELLS, y, columns: OUTSIDE_CELLS, rows: height }] : []),
    ...(x + width === columns ? [{ x: columns, y, columns: OUTSIDE_CELLS, rows: height }] : []),
  ]);
}

/** Straßen der Welt, die am Rasterrand ankommen, als Streifen ins Umland verlängert. */
function outsideWays({ columns, rows, minX = 0, minY = 0, fixedRoads }: CityGround, brushes: Brushes): Stroke[] {
  const roads = new Set(fixedRoads);
  const edges: Stroke[] = [];
  const paved: Stroke[] = [];

  const sides = [
    { length: rows - minY, cellAt: (index: number, depth: number): Cell => ({ x: minX + depth, y: minY + index }) },
    { length: rows - minY, cellAt: (index: number, depth: number): Cell => ({ x: columns - 1 - depth, y: minY + index }) },
    { length: columns - minX, cellAt: (index: number, depth: number): Cell => ({ x: minX + index, y: minY + depth }) },
    { length: columns - minX, cellAt: (index: number, depth: number): Cell => ({ x: minX + index, y: rows - 1 - depth }) },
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
        const area = wayOut(side, first, count, columns, rows, minX, minY);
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
function wayOut(side: number, first: number, count: number, columns: number, rows: number, minX: number, minY: number): CityArea {
  if (side < 2) {
    return { x: side === 0 ? minX - OUTSIDE_CELLS : columns, y: minY + first, columns: OUTSIDE_CELLS, rows: count };
  }
  return { x: minX + first, y: side === 2 ? minY - OUTSIDE_CELLS : rows, columns: count, rows: OUTSIDE_CELLS };
}
