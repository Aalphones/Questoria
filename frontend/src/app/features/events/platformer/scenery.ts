import { PlatformerCamera } from './camera';
import { ClimbColors } from './climb-colors';
import { ClimbLook, ClimbSegment, STATIC_TILES, StaticTile, TerrainChunk } from './climb-look';
import { Level, tileAt } from './level';
import { LookImages } from './look-images';
import { House, Masonry, Rectangle, mergeTiles, readMasonry } from './masonry';
import { paintTerrain, terrainArtwork, type TerrainArtwork } from './terrain-art';
import { Surface, createSurface, releaseSurface } from './surface';

/** Breite eines vorab gezeichneten Streifens in Kacheln. */
const SLICE_COLUMNS = 10;
/** So viele Streifen neben dem Bild entstehen auf Vorrat. */
const SPARE_SLICES = 1;
const EDGE_HEIGHT = 0.12;
export const PLATFORM_HEIGHT = 0.3;
/** Höhere Stützen sähen aus wie Gitter vor dem Himmel. */
const MAX_SUPPORT_ROWS = 4;
const AWNING_STRIPES = 4;
/** Zeichnungen ragen höchstens so weit über ihr Rechteck hinaus. */
const OVERHANG = 1;
/** Etwas größer als nötig, sonst bliebe am Rand ein Saum aus halb durchsichtigen Bildpunkten. */
const FACADE_BLEED = 1.02;
/** Schatten am Fuß eines Hauses und in seinen Durchgängen. */
const FOOT_SHADE = 'rgb(0 0 0 / 42%)';
const ROOM_SHADE = 'rgb(0 0 0 / 70%)';

/**
 * Alles, was sich nie bewegt: Fassaden, Kacheln, Bretter, Markisen und Rinnen. Es entsteht einmal
 * je Streifen auf einer eigenen Fläche und kommt danach als fertiges Bild auf den Schirm.
 */
export class Scenery {
  private readonly masonry: Masonry;
  private readonly boards: readonly Rectangle[];
  private readonly terrain:readonly TerrainArtwork[];
  private readonly slices = new Map<number, Surface>();
  private tilePixels = 1;

  constructor(
    private readonly level: Level,
    private readonly segments: readonly ClimbSegment[],
    private readonly colors: ClimbColors,
    private readonly images: LookImages,
    private readonly tiles: ClimbLook['tiles'],
    private readonly naturalSurfaces=false,
    chunks:readonly TerrainChunk[]=[],
  ) {
    this.masonry = readMasonry(level, segments);
    this.terrain=naturalSurfaces?terrainArtwork(level,chunks,tiles):[];
    this.boards = mergeTiles(
      level.rows,
      { from: 0, to: level.columns - 1 },
      (column: number, row: number) => tileAt(level, column, row) === 'platform',
    );
  }

  /** @param tilePixels Kantenlänge einer Kachel in Gerätepixeln, ganzzahlig. */
  resize(tilePixels: number): void {
    if (tilePixels !== this.tilePixels) {
      this.release();
      this.tilePixels = tilePixels;
    }
  }

  release(): void {
    this.slices.forEach(releaseSurface);
    this.slices.clear();
  }

  /** Verspätete Kachelbilder betreffen alle Streifen, Fassaden nur ihren Abschnitt. */
  refresh(url: string): void {
    if (this.terrain.some(chunk=>chunk.url===url)||STATIC_TILES.some((name: StaticTile) => this.tiles.get(name) === url)) {
      this.release();
      return;
    }
    for (const { from, to } of this.segments.filter(
      ({ facadeUrl }: ClimbSegment) => facadeUrl === url,
    )) {
      this.dropSlices(
        (index: number) =>
          index >= Math.floor(from / SLICE_COLUMNS) && index <= Math.floor(to / SLICE_COLUMNS),
      );
    }
  }

  /** Zeichnet in Gerätepixeln. @param left, @param top Obere linke Ecke des Bilds im Level. */
  draw(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    left: number,
    top: number,
  ): void {
    const [first, last] = visibleSlices(camera);

    for (let index = first; index <= last; index++) {
      context.drawImage(this.sliceAt(index).canvas, this.sliceLeft(index) - left, -top);
    }

    this.prepareNeighbour(first, last);
  }

  /** Behält vom ganzen Bild nur, was Szenerie ist. So bleibt die Luft durchsichtig. */
  cutOut(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    left: number,
    top: number,
  ): void {
    const [first, last] = visibleSlices(camera);

    for (let index = first; index <= last; index++) {
      const { canvas } = this.sliceAt(index);
      const sliceLeft = this.sliceLeft(index) - left;

      context.save();
      context.beginPath();
      context.rect(sliceLeft, 0, canvas.width, context.canvas.height);
      context.clip();
      context.globalCompositeOperation = 'destination-in';
      context.drawImage(canvas, sliceLeft, -top);
      context.restore();
    }
  }

  private sliceLeft(index: number): number {
    return index * SLICE_COLUMNS * this.tilePixels;
  }

  /** Höchstens ein Streifen je Bild entsteht auf Vorrat, damit nichts ruckelt. */
  private prepareNeighbour(first: number, last: number): void {
    const lastOfLevel = Math.ceil(this.level.columns / SLICE_COLUMNS) - 1;

    this.dropSlices(
      (index: number) => index < first - SPARE_SLICES - 1 || index > last + SPARE_SLICES + 1,
    );

    for (const index of [last + SPARE_SLICES, first - SPARE_SLICES]) {
      if (index >= 0 && index <= lastOfLevel && !this.slices.has(index)) {
        this.sliceAt(index);

        return;
      }
    }
  }

  private dropSlices(isObsolete: (index: number) => boolean): void {
    for (const [index, surface] of this.slices) {
      if (isObsolete(index)) {
        releaseSurface(surface);
        this.slices.delete(index);
      }
    }
  }

  private sliceAt(index: number): Surface {
    const existing = this.slices.get(index);

    if (existing !== undefined) {
      return existing;
    }

    const surface = createSurface(
      SLICE_COLUMNS * this.tilePixels,
      this.level.rows * this.tilePixels,
    );
    const left = index * SLICE_COLUMNS;

    surface.context.imageSmoothingQuality = 'high';
    surface.context.scale(this.tilePixels, this.tilePixels);
    surface.context.translate(-left, 0);
    this.paint(surface.context, left, left + SLICE_COLUMNS);
    this.slices.set(index, surface);

    return surface;
  }

  private paint(context: CanvasRenderingContext2D, left: number, right: number): void {
    const { houses, chimneys, blocks } = this.masonry;
    const isNear = (area: Rectangle): boolean =>
      area.left - OVERHANG < right && area.left + area.width + OVERHANG > left;

    if(this.naturalSurfaces){
      for(const chunk of this.terrain)if(isNear(chunk.bounds))paintTerrain(context,chunk,this.images,this.colors.solid);
    }else{
    this.boards.filter(isNear).forEach((board: Rectangle) => this.paintBoard(context, board));
    chimneys.filter(isNear).forEach((chimney: Rectangle) => this.paintChimney(context, chimney));
    houses
      .filter(({ bounds }: House) => isNear(bounds))
      .forEach((house: House) => this.paintHouse(context, house));
    blocks.filter(isNear).forEach((block: Rectangle) => this.paintBlock(context, block));
    }
    this.paintSmallTiles(context, left, right);

    if (right > this.level.columns) {
      // Auf sehr breiten Bildschirmen endet das Level im Bild, dort steht eine Wand.
      context.fillStyle = this.colors.solid;
      context.fillRect(this.level.columns, 0, right - this.level.columns, this.level.rows);
    }
  }

  // ── Häuser ─────────────────────────────────────────────────────────────────

  private paintHouse(context: CanvasRenderingContext2D, house: House): void {
    const image = this.images.image(house.segment.facadeUrl);

    this.paintFacade(context, house, house.rooms, image);
    this.fillPainted(context, house.rooms, ROOM_SHADE);
    this.paintFacade(context, house, house.walls, image);
    this.paintFootShade(context, house);
    this.paintTreads(context, house, image !== null);
  }

  /** Unverzerrt und oben verankert: die Dachkante des Bilds liegt auf der höchsten Kachel. */
  private paintFacade(
    context: CanvasRenderingContext2D,
    { bounds }: House,
    areas: readonly Rectangle[],
    image: HTMLImageElement | null,
  ): void {
    if (areas.length === 0) {
      return;
    }

    context.save();
    clipTo(context, areas);

    if (image === null) {
      this.paintPlainWall(context, bounds);
    } else {
      const outline = this.images.outlineOf(image);
      const scale =
        FACADE_BLEED * Math.max(bounds.width / outline.width, bounds.height / outline.height);
      const middle = outline.left + outline.width / 2;

      context.drawImage(
        image,
        bounds.left + bounds.width / 2 - middle * scale,
        bounds.top - outline.top * scale,
        image.naturalWidth * scale,
        image.naturalHeight * scale,
      );
    }

    context.restore();
  }

  private paintPlainWall(
    context: CanvasRenderingContext2D,
    { left, top, width, height }: Rectangle,
  ): void {
    const { colors } = this;

    context.fillStyle = colors.solid;
    context.fillRect(left, top, width, height);
    context.fillStyle = colors.line;

    for (let row = top + 2; row < top + height - 1; row += 3) {
      for (let column = left + 1; column < left + width - 1; column += 2) {
        context.beginPath();
        context.roundRect(column + 0.25, row, 0.5, 0.9, [0.25, 0.25, 0, 0]);
        context.fill();
      }
    }
  }

  /** Nach unten wird es dunkler: so hebt sich die Dachkante ab, auf der man läuft. */
  private paintFootShade(context: CanvasRenderingContext2D, { bounds, walls }: House): void {
    const shade = context.createLinearGradient(0, bounds.top, 0, bounds.top + bounds.height);

    shade.addColorStop(0, 'rgb(0 0 0 / 0%)');
    shade.addColorStop(1, FOOT_SHADE);
    this.fillPainted(context, walls, shade);
  }

  /** Nur auf schon Gezeichnetes: neben dem Umriss einer Fassade bleibt der Himmel hell. */
  private fillPainted(
    context: CanvasRenderingContext2D,
    areas: readonly Rectangle[],
    fill: string | CanvasGradient,
  ): void {
    context.save();
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = fill;
    areas.forEach(({ left, top, width, height }: Rectangle) =>
      context.fillRect(left, top, width, height),
    );
    context.restore();
  }

  /**
   * Die Kante, auf der man steht. Am Dach eines Fassadenbilds liegt sie dahinter: hat das Bild dort
   * Lücken oder Schrägen, steht die Figur trotzdem auf etwas.
   */
  private paintTreads(
    context: CanvasRenderingContext2D,
    { bounds, treads }: House,
    hasImage: boolean,
  ): void {
    context.save();

    for (const { left, top, width } of treads) {
      if (this.paintTiles(context, 'solid', left, top, width, PLATFORM_HEIGHT)) continue;
      const isRoof = hasImage && top === bounds.top;

      context.fillStyle = isRoof ? this.colors.line : this.colors.edge;
      context.globalCompositeOperation = isRoof ? 'destination-over' : 'source-over';
      context.fillRect(left, top, width, EDGE_HEIGHT);
    }

    context.restore();
  }

  private paintTiles(
    context: CanvasRenderingContext2D,
    name: StaticTile,
    left: number,
    top: number,
    width: number,
    height: number,
  ): boolean {
    const url = this.tiles.get(name);
    if (!this.images.image(url)) return false;
    if(this.naturalSurfaces)return this.images.drawStrip(context,url,left,top,width,height);
    for (let x = left; x < left + width; x++) {
      this.images.drawTile(context, url, x, top, 1, height);
    }
    return true;
  }

  private paintChimney(
    context: CanvasRenderingContext2D,
    { left, top, width, height }: Rectangle,
  ): void {
    if (this.images.drawTile(context, this.tiles.get('chimney'), left, top, width, height)) return;
    const { colors } = this;

    context.fillStyle = colors.solid;
    context.fillRect(left, top, width, height);
    context.fillStyle = colors.line;

    for (let row = 1; row < height * 2; row++) {
      context.fillRect(left, top + row / 2, width, 0.05);
      context.fillRect(left + (row % 2 === 0 ? 0.25 : 0.65) * width, top + row / 2, 0.05, 0.5);
    }

    context.fillStyle = colors.edge;
    context.fillRect(left, top, width, 0.25);
  }

  /** Ein fester Block ohne Haus, oben mit Trittkante. */
  private paintBlock(
    context: CanvasRenderingContext2D,
    { left, top, width, height }: Rectangle,
  ): void {
    const { colors, level } = this;
    if (this.paintTiles(context, 'solid', left, top, width, height)) return;

    context.fillStyle = colors.solid;
    context.fillRect(left, top, width, height);
    context.fillStyle = colors.edge;

    for (let column = left; column < left + width; column++) {
      if (top > 0 && tileAt(level, column, top - 1) !== 'solid') {
        context.fillRect(column, top, 1, EDGE_HEIGHT);
      }
    }
  }

  // ── Kacheln ────────────────────────────────────────────────────────────────

  /** Ein Brett, das nur von oben trägt. Zwischen Häusern steht es auf Stützen. */
  private paintBoard(context: CanvasRenderingContext2D, { left, top, width }: Rectangle): void {
    if (this.paintTiles(context, 'platform', left, top, width, PLATFORM_HEIGHT)) return;
    const { colors } = this;
    const support = this.supportBelow(left, top);

    if (this.segments.length > 0 && support !== null) {
      context.fillStyle = colors.line;
      context.fillRect(left + 0.2, top, 0.14, support - top);
      context.fillRect(left + width - 0.34, top, 0.14, support - top);
    }

    context.fillStyle = colors.line;
    context.fillRect(left, top, width, PLATFORM_HEIGHT);
    context.fillStyle = colors.edge;
    context.fillRect(left, top, width, EDGE_HEIGHT);
  }

  /** Zeile der nächsten festen Kachel darunter, `null` über einer Rinne und hoch in der Luft. */
  private supportBelow(column: number, fromRow: number): number | null {
    const lastRow = Math.min(fromRow + MAX_SUPPORT_ROWS, this.level.rows - 1);

    for (let row = fromRow + 1; row <= lastRow; row++) {
      if (tileAt(this.level, column, row) === 'solid') {
        return row;
      }
    }

    return null;
  }

  private paintSmallTiles(context: CanvasRenderingContext2D, left: number, right: number): void {
    const lastColumn = Math.min(right, this.level.columns - 1);

    for (let row = 0; row < this.level.rows; row++) {
      for (let column = Math.max(left - 1, 0); column <= lastColumn; column++) {
        const tile = tileAt(this.level, column, row);

        if (tile === 'awning') {
          this.paintAwning(context, column, row);
        } else if (tile === 'gutter') {
          this.paintGutter(context, column, row);
        }
      }
    }
  }

  private paintAwning(context: CanvasRenderingContext2D, column: number, row: number): void {
    const { colors } = this;
    const width = 1 / AWNING_STRIPES;

    for (let stripe = 0; stripe < AWNING_STRIPES; stripe++) {
      context.fillStyle = stripe % 2 === 0 ? colors.primary : colors.onPrimary;
      context.beginPath();
      context.roundRect(column + stripe * width, row, width, 0.5, [0, 0, width / 2, width / 2]);
      context.fill();
    }
  }

  /** Zacken, weil Rot allein nicht jeder erkennt. */
  private paintGutter(context: CanvasRenderingContext2D, column: number, row: number): void {
    if (this.images.drawTile(context, this.tiles.get('gutter'), column, row, 1, 1)) return;
    const isTop = tileAt(this.level, column, row - 1) !== 'gutter';

    context.fillStyle = this.colors.danger;

    if (!isTop) {
      context.fillRect(column, row, 1, 1);

      return;
    }

    context.beginPath();
    context.moveTo(column, row + 1);

    for (const x of [0, 0.5]) {
      context.lineTo(column + x + 0.25, row + 0.45);
      context.lineTo(column + x + 0.5, row + 1);
    }

    context.fill();
  }
}

function visibleSlices({ left, viewColumns }: PlatformerCamera): readonly [number, number] {
  return [
    Math.max(Math.floor(left / SLICE_COLUMNS), 0),
    Math.floor((left + viewColumns) / SLICE_COLUMNS),
  ];
}

function clipTo(context: CanvasRenderingContext2D, areas: readonly Rectangle[]): void {
  context.beginPath();
  areas.forEach(({ left, top, width, height }: Rectangle) =>
    context.rect(left, top, width, height),
  );
  context.clip();
}
