import { PlatformerCamera } from '../events/platformer/camera';
import { fillCircle } from '../events/platformer/item-art';
import { TileKind, tileAt } from '../events/platformer/level';
import { FacadeName } from './assets';
import { Building, House, HouseLook, Section, houseAt } from './levels';
import {
  ART_PIXELS_PER_TILE,
  ProbeArt,
  ROOF_ROWS,
  paintFacadeColumn,
  paintSprite,
} from './probe-art';
import { HouseArtist, Rectangle, transparent } from './probe-house-art';
import { FacadeSlice, HOUSE_COLUMNS, sliceHouses, sliceKey } from './probe-houses';
import { ProbePalette } from './probe-palette';
import { Surface, createSurface, releaseSurface } from './probe-surface';

/** Zusammenhängende Kacheln eines Hauses, an einem Stück gezeichnet, damit keine Nähte entstehen. */
interface Block extends Rectangle {
  readonly house: House;
}

interface Layout {
  /** Rückwände, nur in Abschnitten ohne freien Himmel. */
  readonly backWalls: readonly Block[];
  /** Hohlräume unter festen Kacheln: dort ist man in einem Haus. */
  readonly rooms: readonly Block[];
  readonly walls: readonly Block[];
  /** Oberkanten, auf denen man steht. */
  readonly roofs: readonly Block[];
  readonly boards: readonly Block[];
}

/** Feste Kacheln übereinander in einer Spalte. */
interface Run {
  readonly top: number;
  readonly height: number;
}

/** Breite eines vorab gezeichneten Streifens in Kacheln. */
const SLICE_COLUMNS = 10;
/** Zeichnungen ragen höchstens so weit über ihren Block hinaus. */
const OVERHANG = 9;
/** So viele Streifen neben dem Bild bleiben im Speicher. */
const KEPT_SLICES = 1;
const BACK_WALL_TOP = 4;
const CHIMNEY_COLUMNS = 2;
/** Ab dieser Höhe über dem Dach trägt ein Schornstein das Brett, darunter sind es Stützen. */
const STACK_ROWS = 4;
/** Der Ballon der Turmluke in Kacheln, samt Korb. */
const BALLOON_HEIGHT = 7.1;
/** Anteil der Bildhöhe oberhalb des Korbrands: dort steht man. */
const BALLOON_RIM = 0.854;

/** Die zwei Hausbilder je Bauart. Turm und Hof haben je nur eines. */
const FACADES: Readonly<Record<HouseLook, readonly [FacadeName, FacadeName]>> = {
  bakery: ['facade.bakery', 'facade.bakery.b'],
  draper: ['facade.draper', 'facade.draper.b'],
  theatre: ['facade.theatre', 'facade.theatre.b'],
  merchant: ['facade.merchant', 'facade.merchant.b'],
  atelier: ['facade.atelier', 'facade.atelier.b'],
  belltower: ['facade.tower', 'facade.tower'],
  oldtown: ['facade.tower', 'facade.tower'],
  dyer: ['facade.yard', 'facade.yard'],
  well: ['facade.yard', 'facade.yard'],
  tanner: ['facade.yard', 'facade.yard'],
  steward: ['facade.yard', 'facade.yard'],
};

/** Zahnräder im Glockenturm, zu Paaren, die ineinandergreifen. */
const CLOCKWORK: readonly { readonly x: number; readonly y: number; readonly radius: number }[] = [
  { x: 12.2, y: 31.2, radius: 2.4 },
  { x: 8.6, y: 28.7, radius: 1.6 },
  { x: 8.4, y: 21.6, radius: 2.9 },
  { x: 5.6, y: 18.4, radius: 1.1 },
  { x: 12.4, y: 9.4, radius: 2.1 },
  { x: 6.2, y: 13.2, radius: 1.5 },
];

/**
 * Alles, was sich nie bewegt. Häuser bestehen aus vielen kleinen Strichen, deshalb entstehen
 * sie einmal je Streifen auf eigenen Flächen und kommen danach als fertiges Bild auf den Schirm.
 */
export class ProbeScenery {
  private readonly layout: Layout;
  private readonly facadeSlices: ReadonlyMap<string, FacadeSlice>;
  private readonly slices = new Map<number, Surface>();
  private tilePixels = 1;

  /** @param growth Geflickte Stücke, so groß ist das Dach des Ateliers. */
  constructor(
    private readonly section: Section,
    private readonly palette: ProbePalette,
    private readonly growth: number,
    private readonly art: ProbeArt,
  ) {
    this.layout = createLayout(section);
    this.facadeSlices = sliceHouses({
      columns: section.level.columns,
      rows: section.level.rows,
      isHouse: (column: number, row: number): boolean => this.isRoofTile(column, row),
      areaAt: (column: number): string | undefined => houseAt(section, column)?.name,
    });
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

  /** Zeichnet in Gerätepixeln. @param left, @param top Obere linke Ecke des Bilds im Level. */
  draw(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    left: number,
    top: number,
  ): void {
    const lastIndex = Math.ceil(this.section.level.columns / SLICE_COLUMNS) - 1;
    const first = Math.max(Math.floor(camera.left / SLICE_COLUMNS), 0);
    const last = Math.min(
      Math.floor((camera.left + camera.viewColumns) / SLICE_COLUMNS),
      lastIndex,
    );

    for (let index = first; index <= last; index++) {
      const { canvas } = this.sliceAt(index);

      context.drawImage(canvas, index * SLICE_COLUMNS * this.tilePixels - left, -top);
    }

    this.prepareNeighbour(
      Math.max(first - KEPT_SLICES, 0),
      Math.min(last + KEPT_SLICES, lastIndex),
    );
  }

  /** Höchstens ein Streifen je Bild entsteht auf Vorrat, damit nichts ruckelt. */
  private prepareNeighbour(first: number, last: number): void {
    for (const [index, surface] of this.slices) {
      if (index < first - 1 || index > last + 1) {
        releaseSurface(surface);
        this.slices.delete(index);
      }
    }

    for (let index = first; index <= last; index++) {
      if (!this.slices.has(index)) {
        this.sliceAt(index);

        return;
      }
    }
  }

  private sliceAt(index: number): Surface {
    const existing = this.slices.get(index);

    if (existing !== undefined) {
      return existing;
    }

    const { rows } = this.section.level;
    const surface = createSurface(SLICE_COLUMNS * this.tilePixels, rows * this.tilePixels);
    const left = index * SLICE_COLUMNS;

    surface.context.scale(this.tilePixels, this.tilePixels);
    surface.context.translate(-left, 0);
    this.paint(surface.context, left, left + SLICE_COLUMNS);
    this.slices.set(index, surface);

    return surface;
  }

  private paint(context: CanvasRenderingContext2D, left: number, right: number): void {
    const { layout, section } = this;
    const artist = new HouseArtist(context, this.palette);
    const isNear = (block: Block): boolean =>
      block.left - OVERHANG < right && block.left + block.width + OVERHANG > left;

    for (const wall of layout.backWalls.filter(isNear)) {
      const image = this.facadeOf(wall.house);

      if (image === null) {
        artist.paintBackWall(wall.house.look, wall, wall.house.window);
      } else {
        this.paintShadedFacade(context, image, wall, 0.45);
      }
    }

    // Die Aufbauten sind gezeichnet, zu den Bildern passen sie nicht.
    for (const roof of layout.roofs.filter(isNear)) {
      if (roof.width >= 6 && this.isUnderSky(roof) && !this.isPictured(roof.house)) {
        artist.paintCrown(roof.house.look, roof.left, roof.top, roof.width, this.growth);
      }
    }

    layout.rooms.filter(isNear).forEach((room: Block) => this.paintRoom(context, artist, room));

    if (section.id === 'tower') {
      this.paintClockwork(context, artist);
    }

    layout.boards.filter(isNear).forEach((board: Block) => this.paintBoard(context, artist, board));

    this.paintFacades(context, left, right);

    for (const wall of layout.walls.filter(isNear)) {
      if (this.isChimney(wall)) {
        this.paintChimney(context, artist, wall);
      } else if (!this.isPictured(wall.house)) {
        artist.paintWall(wall.house.look, wall, wall.house.window);
      }
    }

    for (const roof of layout.roofs.filter(isNear)) {
      if (roof.width > CHIMNEY_COLUMNS && !this.isPictured(roof.house)) {
        artist.paintRoof(roof.house.look, roof.left, roof.top, roof.width);
      }
    }

    this.paintSmallTiles(context, left, right);

    if (section.id === 'tower') {
      this.paintBell(context, 7.5, 1);
    }
  }

  private facadeOf(house: House, variant: 0 | 1 = 0): HTMLImageElement | null {
    const names = FACADES[house.look];

    return this.art.image(names[variant]) ?? this.art.image(names[0]);
  }

  /** Ob die ganzen Häuser des Abschnitts alle als Bild da sind. */
  private hasBuildings(): boolean {
    const { buildings } = this.section;

    return (
      buildings.length > 0 &&
      buildings.every((building: Building) => this.art.image(building.image) !== null)
    );
  }

  /** Ob hier ein Bild steht. Sonst wird das Haus gezeichnet. */
  private isPictured(house: House): boolean {
    return this.section.buildings.length > 0 ? this.hasBuildings() : this.facadeOf(house) !== null;
  }

  /** Jedes Haus als Ganzes: sein Bild in voller Breite, vom First bis zum Boden. */
  private paintBuildings(context: CanvasRenderingContext2D, left: number, right: number): void {
    if (!this.hasBuildings()) {
      return;
    }

    for (const building of this.section.buildings) {
      const image = this.art.image(building.image);
      const top = this.runsIn(building.left)[0]?.top;
      const isAway = building.left >= right || building.left + building.width <= left;

      if (image === null || top === undefined || isAway) {
        continue;
      }

      const share = image.naturalWidth / ART_PIXELS_PER_TILE / building.width;
      const height = this.section.level.rows - top;

      for (let local = 0; local < building.width; local++) {
        const column = building.left + local;

        paintFacadeColumn(context, image, column, top, height, local * share, share);
        this.shadeDownwards(context, column, top, height);
      }
    }
  }

  private isHouseTile(column: number, row: number): boolean {
    return tileAt(this.section.level, column, row) === 'solid' && !this.isChimneyTile(column, row);
  }

  /** Die festen Stücke einer Spalte ohne Schornsteine, von oben nach unten. */
  private runsIn(column: number): readonly Run[] {
    const { rows } = this.section.level;
    const runs: Run[] = [];
    let row = 0;

    while (row < rows) {
      const top = row;

      while (row < rows && this.isHouseTile(column, row)) {
        row++;
      }

      if (row > top) {
        runs.push({ top, height: row - top });
      }

      row++;
    }

    return runs;
  }

  /**
   * Das eine Stück einer Spalte, das ein Dach trägt: das oberste, das dicker als eine Kachel ist
   * oder auf dem Boden steht. Alles darunter gehört zu demselben Haus, alles darüber ist Gesims.
   */
  private roofOf(column: number): Run | undefined {
    const { rows } = this.section.level;

    return this.runsIn(column).find((run: Run) => run.height > 1 || run.top + run.height === rows);
  }

  private isRoofTile(column: number, row: number): boolean {
    const roof = this.roofOf(column);

    return roof !== undefined && row >= roof.top && row < roof.top + roof.height;
  }

  /**
   * Häuser mit Bild, Spalte für Spalte: das Dach beginnt an seiner obersten festen Kachel mit dem
   * First. So stimmt die Kante bei jeder Stufe mit der Lauffläche überein.
   */
  private paintFacades(context: CanvasRenderingContext2D, left: number, right: number): void {
    const { buildings, level } = this.section;

    if (buildings.length > 0) {
      this.paintBuildings(context, left, right);

      return;
    }

    for (
      let column = Math.max(left - 1, 0);
      column < Math.min(right + 1, level.columns);
      column++
    ) {
      const house = houseAt(this.section, column);

      if (house === undefined || this.facadeOf(house) === null) {
        continue;
      }

      const roof = this.roofOf(column);

      for (const run of this.runsIn(column)) {
        if (house.look === 'belltower') {
          // Im Glockenturm ist man drinnen: Mauern und Böden aus Stein, keine Dächer.
          this.paintStorey(context, house, column, run);
        } else if (roof === undefined || run.top < roof.top) {
          this.paintLedge(context, column, run);
        } else if (run.top > roof.top) {
          this.paintStorey(context, house, column, run);
        } else {
          this.paintRoofRun(context, house, column, run);
        }
      }
    }
  }

  private paintRoofRun(
    context: CanvasRenderingContext2D,
    house: House,
    column: number,
    { top, height }: Run,
  ): void {
    const slice = this.facadeSlices.get(sliceKey(column, top));
    const image = slice === undefined ? null : this.facadeOf(house, slice.variant);

    if (slice === undefined || image === null) {
      return;
    }

    paintFacadeColumn(context, image, column, top, height, slice.sourceX, slice.sourceWidth);
    this.shadeDownwards(context, column, top, height);
  }

  /** Boden eines Durchgangs: die Wand desselben Hauses geht weiter, oben mit einer Trittkante. */
  private paintStorey(
    context: CanvasRenderingContext2D,
    house: House,
    column: number,
    { top, height }: Run,
  ): void {
    const image = this.facadeOf(house);

    if (image === null) {
      return;
    }

    paintFacadeColumn(
      context,
      image,
      column,
      top,
      height,
      innerColumn(house, column),
      1,
      ROOF_ROWS,
    );
    this.shadeDownwards(context, column, top, height);
    context.fillStyle = this.palette.trimCream;
    context.fillRect(column, top, 1.01, 0.14);
    context.fillStyle = this.palette.trimDark;
    context.fillRect(column, top + 0.14, 1.01, 0.12);
  }

  /** Ein freies Gesims über den Dächern, an seinen Enden auf Stützen. */
  private paintLedge(context: CanvasRenderingContext2D, column: number, { top }: Run): void {
    const { palette } = this;
    const isLedge = (neighbour: number): boolean =>
      this.runsIn(neighbour).some((run: Run) => run.top === top && run.height === 1);

    context.fillStyle = palette.trimDark;

    if (!isLedge(column - 1) || !isLedge(column + 1)) {
      const drop = this.dropBelow({ left: column, top }) ?? this.section.level.rows - top;

      context.fillRect(column + 0.42, top + 0.5, 0.16, drop - 0.5);
    }

    context.fillRect(column, top, 1.01, 0.7);
    context.fillStyle = palette.board;
    context.fillRect(column, top, 1.01, 0.5);
    context.fillStyle = palette.boardLight;
    context.fillRect(column, top, 1.01, 0.14);
  }

  /** Nach unten wird es dunkler: so hebt sich die Dachkante ab, auf der man läuft. */
  private shadeDownwards(
    context: CanvasRenderingContext2D,
    column: number,
    top: number,
    height: number,
  ): void {
    const shade = context.createLinearGradient(0, top, 0, top + height);

    shade.addColorStop(0, transparent(this.palette.ink, 0));
    shade.addColorStop(1, transparent(this.palette.ink, 0.45));
    context.save();
    // Nur auf das Haus selbst: neben seinen Rändern bleibt der Himmel hell.
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = shade;
    context.fillRect(column, top, 1.01, height);
    context.restore();
  }

  /** Fassade im Schatten: Rückwände und das Innere der Häuser. */
  private paintShadedFacade(
    context: CanvasRenderingContext2D,
    image: HTMLImageElement,
    block: Block,
    shade: number,
  ): void {
    for (let column = block.left; column < block.left + block.width; column++) {
      paintFacadeColumn(
        context,
        image,
        column,
        block.top,
        block.height,
        innerColumn(block.house, column),
        1,
        ROOF_ROWS,
      );
    }

    context.fillStyle = transparent(this.palette.room, shade);
    context.fillRect(block.left, block.top, block.width, block.height);
  }

  private paintChimney(
    context: CanvasRenderingContext2D,
    artist: HouseArtist,
    chimney: Rectangle,
  ): void {
    const image = this.art.image('tile.chimney');

    if (image === null) {
      artist.paintChimney(chimney);
    } else {
      // Die Oberkante des Bilds ist die Trittfläche.
      context.drawImage(image, chimney.left, chimney.top, chimney.width, chimney.height);
    }
  }

  private isChimneyTile(column: number, row: number): boolean {
    return this.layout.walls.some(
      (wall: Block) =>
        this.isChimney(wall) &&
        column >= wall.left &&
        column < wall.left + wall.width &&
        row >= wall.top &&
        row < wall.top + wall.height,
    );
  }

  private isUnderSky(roof: Block): boolean {
    const { level } = this.section;

    return !level.tiles
      .slice(0, roof.top)
      .some((row: readonly TileKind[]) =>
        row.slice(roof.left, roof.left + roof.width).includes('solid'),
      );
  }

  private isChimney(wall: Rectangle): boolean {
    return wall.width <= CHIMNEY_COLUMNS && wall.height <= 4;
  }

  /** Das Uhrwerk im Glockenturm steht hinter dem Weg, deshalb liegt es im Schatten. */
  private paintClockwork(context: CanvasRenderingContext2D, artist: HouseArtist): void {
    context.save();
    context.globalAlpha = 0.34;

    for (const { x, y, radius } of CLOCKWORK) {
      artist.paintGear(x, y, radius);
    }

    context.restore();
  }

  private paintRoom(context: CanvasRenderingContext2D, artist: HouseArtist, room: Block): void {
    const { palette } = this;
    const image = this.facadeOf(room.house);

    if (image !== null) {
      this.paintShadedFacade(context, image, room, 0.78);

      return;
    }

    artist.paintRoom(room.house.look, room, room.house.window);
    context.strokeStyle = palette.roomLine;
    context.lineWidth = 0.08;
    context.beginPath();

    // Balken in jeder dritten Spalte, gezählt vom Rand des Levels: so passen Nachbarn zusammen.
    for (let column = Math.ceil(room.left / 3) * 3; column < room.left + room.width; column += 3) {
      context.moveTo(column + 0.5, room.top);
      context.lineTo(column + 0.5, room.top + room.height);
    }

    for (let row = Math.ceil(room.top / 4) * 4; row < room.top + room.height; row += 4) {
      context.moveTo(room.left, row + 0.5);
      context.lineTo(room.left + room.width, row + 0.5);
    }

    context.stroke();
  }

  /** Ein Brett, das nur von oben trägt, mit dem, worauf es liegt. */
  private paintBoard(context: CanvasRenderingContext2D, artist: HouseArtist, board: Block): void {
    const { palette } = this;
    const drop = this.dropBelow(board);
    // Auf den Dächern gibt es nur ein Brett: den Korb unter der Turmluke.
    const balloon = this.section.id === 'roofs' ? this.art.image('prop.balloon') : null;

    if (balloon !== null) {
      const bottom = board.top + BALLOON_HEIGHT * (1 - BALLOON_RIM);

      paintSprite(context, balloon, board.left + board.width / 2, bottom, BALLOON_HEIGHT);

      return;
    }

    if (drop !== null && drop >= STACK_ROWS && board.width <= CHIMNEY_COLUMNS) {
      const stack = {
        left: board.left + 0.25,
        top: board.top,
        width: board.width - 0.5,
        height: drop,
      };

      const image = this.art.image('tile.chimney');

      if (image === null) {
        artist.paintChimney(stack);
      } else {
        paintBrickStack(context, image, stack);
      }

      // Im Schatten: dieser Schornstein steht hinter dem Weg und hält niemanden auf.
      context.fillStyle = transparent(palette.ink, 0.45);
      context.fillRect(stack.left, stack.top + 0.2, stack.width, stack.height - 0.2);
    } else {
      const length = drop ?? this.section.level.rows - board.top;

      context.fillStyle = palette.trimDark;
      context.fillRect(board.left + 0.2, board.top, 0.16, length);
      context.fillRect(board.left + board.width - 0.36, board.top, 0.16, length);
    }

    context.fillStyle = palette.board;
    context.fillRect(board.left - 0.08, board.top, board.width + 0.16, 0.3);
    context.fillStyle = palette.boardLight;
    context.fillRect(board.left - 0.08, board.top, board.width + 0.16, 0.12);
  }

  /** Zeilen bis zur nächsten festen Kachel unter dem Brett, `null` über einer Dachrinne. */
  private dropBelow(board: Pick<Block, 'left' | 'top'>): number | null {
    const { level } = this.section;

    for (let row = board.top + 1; row < level.rows; row++) {
      if (tileAt(level, board.left, row) === 'solid') {
        return row - board.top;
      }
    }

    return null;
  }

  private paintSmallTiles(context: CanvasRenderingContext2D, left: number, right: number): void {
    const { level } = this.section;
    const lastColumn = Math.min(right, level.columns - 1);

    for (let row = 0; row < level.rows; row++) {
      for (let column = Math.max(left - 1, 0); column <= lastColumn; column++) {
        const tile = tileAt(level, column, row);

        if (tile === 'awning') {
          this.paintAwning(context, column, row);
        } else if (tile === 'gutter') {
          this.paintGutter(context, column, row);
        }
      }
    }
  }

  private paintAwning(context: CanvasRenderingContext2D, column: number, row: number): void {
    const { palette } = this;
    const image = this.art.image('tile.awning');

    if (image !== null) {
      paintSprite(context, image, column + 0.5, row + 0.65, 0.65);

      return;
    }

    for (const half of [0, 1]) {
      context.fillStyle = half === 0 ? palette.awning : palette.awningStripe;
      context.fillRect(column + half / 2, row, 0.51, 0.4);
      fillCircle(context, column + half / 2 + 0.25, row + 0.4, 0.25);
    }
  }

  /** Dornen aus alten Nadeln: hier geht es nicht weiter. */
  private paintGutter(context: CanvasRenderingContext2D, column: number, row: number): void {
    const { palette } = this;
    const isTop = tileAt(this.section.level, column, row - 1) !== 'gutter';

    context.fillStyle = palette.gutter;
    context.fillRect(column, isTop ? row + 0.55 : row, 1.01, isTop ? 0.45 : 1);

    if (!isTop) {
      return;
    }

    context.strokeStyle = palette.metal;
    context.lineWidth = 0.06;
    context.lineCap = 'round';
    context.beginPath();

    for (const offset of [0.15, 0.4, 0.65, 0.88]) {
      context.moveTo(column + offset, row + 0.62);
      context.lineTo(column + offset + 0.06, row + 0.3);
    }

    context.stroke();
  }

  private paintBell(context: CanvasRenderingContext2D, x: number, top: number): void {
    const { palette } = this;

    context.fillStyle = palette.trimDark;
    context.fillRect(x - 0.1, top, 0.2, 0.5);
    context.fillStyle = palette.wallOchre;
    context.beginPath();
    context.moveTo(x - 0.4, top + 0.5);
    context.quadraticCurveTo(x - 0.7, top + 1.6, x - 1.1, top + 2.1);
    context.lineTo(x + 1.1, top + 2.1);
    context.quadraticCurveTo(x + 0.7, top + 1.6, x + 0.4, top + 0.5);
    context.fill();
    context.fillStyle = palette.trimDark;
    fillCircle(context, x, top + 2.2, 0.22);
  }
}

/** Ein Schacht beliebiger Höhe aus dem Mauerwerk unter der Kappe des Schornsteinbilds. */
function paintBrickStack(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  { left, top, width, height }: Rectangle,
): void {
  // Ein Band aus der Mitte: dort ist das Mauerwerk gleichmäßig beleuchtet.
  const from = image.naturalHeight * 0.3;
  const source = image.naturalHeight * 0.3;
  const part = (width * source) / image.naturalWidth;

  for (let offset = 0; offset < height; offset += part) {
    const share = Math.min((height - offset) / part, 1);

    context.drawImage(
      image,
      0,
      from,
      image.naturalWidth,
      source * share,
      left,
      top + offset,
      width,
      part * share,
    );
  }
}

/** Spalte des Hausbilds ohne die beiden Randspalten: deren Umriss ließe Streifen offen. */
function innerColumn(house: House, column: number): number {
  return 1 + ((column - house.from) % (HOUSE_COLUMNS - 2));
}

function createLayout(section: Section): Layout {
  const { level } = section;
  const isSolid = (column: number, row: number): boolean => tileAt(level, column, row) === 'solid';
  const hasCeiling = (column: number, row: number): boolean =>
    level.tiles
      .slice(0, row)
      .some((_: readonly TileKind[], above: number) => isSolid(column, above));

  return {
    backWalls: section.houses
      .filter(() => section.id === 'yard')
      .map((house: House): Block => ({
        left: house.from,
        top: BACK_WALL_TOP,
        width: house.to - house.from + 1,
        height: level.rows - BACK_WALL_TOP,
        house,
      })),
    rooms: mergeTiles(
      section,
      (column: number, row: number) => !isSolid(column, row) && hasCeiling(column, row),
    ).filter((room: Block) => room.width > 1),
    walls: mergeTiles(section, isSolid),
    roofs: mergeTiles(
      section,
      (column: number, row: number) => isSolid(column, row) && !isSolid(column, row - 1),
    ),
    boards: mergeTiles(
      section,
      (column: number, row: number) => tileAt(level, column, row) === 'platform',
    ),
  };
}

/** Fasst passende Kacheln eines Hauses zu Rechtecken zusammen: erst je Zeile, dann untereinander. */
function mergeTiles(
  section: Section,
  matches: (column: number, row: number) => boolean,
): readonly Block[] {
  const blocks: (Block & { height: number })[] = [];

  for (let row = 0; row < section.level.rows; row++) {
    for (const house of section.houses) {
      let column = house.from;

      while (column <= house.to) {
        const start = column;

        while (column <= house.to && matches(column, row)) {
          column++;
        }

        if (column > start) {
          addRun(blocks, { left: start, top: row, width: column - start, height: 1, house });
        }

        column++;
      }
    }
  }

  return blocks;
}

function addRun(blocks: (Block & { height: number })[], run: Block): void {
  const above = blocks.find(
    (block: Block) =>
      block.left === run.left && block.width === run.width && block.top + block.height === run.top,
  );

  if (above !== undefined) {
    above.height++;

    return;
  }

  blocks.push({ ...run });
}
