import { PlatformerCamera } from '../events/platformer/camera';
import { Cell, Level, TileKind, tileAt } from '../events/platformer/level';
import {
  BODY_HEIGHT,
  CRITTER_SIZE,
  CritterState,
  FALL_STEPS,
  PlatformerState,
} from '../events/platformer/physics';
import { Dust, Point, ProbeEffects } from './probe-effects';
import { ProbePalette } from './probe-palette';

/** Zusammenhängende feste Fläche in Kacheln — an einem Stück gezeichnet, damit keine Nähte entstehen. */
interface Block {
  readonly column: number;
  readonly row: number;
  readonly width: number;
  height: number;
}

interface Bounds {
  readonly left: number;
  readonly right: number;
}

const FULL_TURN = Math.PI * 2;
const THREAD_RADIUS_PX = 8;
/** Schrittlänge der Beine je gelaufener Kachel. */
const STRIDE = 3.4;

/** Zeichnet das Probestück mit einfachen Formen. Rechnet in Kacheln, Bilder kommen in P4. */
export class ProbeRenderer {
  private readonly blocks: readonly Block[];
  /** Oberkanten, auf denen man steht: feste Kacheln ohne feste Kachel darüber. */
  private readonly roofs: readonly Block[];
  private pixelRatio = 1;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: ProbePalette,
    private readonly level: Level,
    private readonly isMotionReduced: boolean,
  ) {
    const isSolid = (column: number, row: number): boolean =>
      tileAt(level, column, row) === 'solid';

    this.blocks = mergeTiles(level, isSolid);
    this.roofs = mergeTiles(
      level,
      (column: number, row: number) => isSolid(column, row) && !isSolid(column, row - 1),
    );
  }

  setPixelRatio(pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
  }

  /** @param figure Gemittelte Lage der Figur, @param seconds Uhr für kleine Dauerbewegungen. */
  render(
    state: PlatformerState,
    figure: Point,
    critters: readonly CritterState[],
    camera: PlatformerCamera,
    effects: ProbeEffects,
    counter: Point,
    seconds: number,
  ): void {
    const { context } = this;
    const width = camera.viewColumns * camera.tileSize;
    const height = camera.viewRows * camera.tileSize;
    const ambientSeconds = this.isMotionReduced ? 0 : seconds;

    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    this.drawSky(width, height);
    this.drawCity(this.palette.cityFar, camera, 0.2, 0.34, 2.6);
    this.drawCity(this.palette.cityNear, camera, 0.45, 0.2, 3.4);

    context.save();
    this.enterWorld(camera);

    const bounds: Bounds = { left: camera.left - 1, right: camera.left + camera.viewColumns + 1 };

    this.drawBlocks(bounds);
    this.drawThinTiles(bounds);
    this.drawExit(this.level.exit);
    this.drawCheckpoints(state.respawn);
    this.drawPickups(state, ambientSeconds);
    critters.forEach((critter: CritterState) => this.drawCritter(critter, ambientSeconds));
    this.drawDust(effects.visibleDust());
    this.drawFigure(state, figure, effects.stretch);
    context.restore();

    for (const position of effects.threadPositions(counter)) {
      this.drawThread(position.x, position.y, THREAD_RADIUS_PX);
    }
  }

  /** Ab hier zählt eine Einheit eine Kachel. Ganze Gerätepixel verhindern Flimmern beim Laufen. */
  private enterWorld(camera: PlatformerCamera): void {
    const devicePixels = camera.tileSize * this.pixelRatio;

    this.context.setTransform(
      devicePixels,
      0,
      0,
      devicePixels,
      -Math.round(camera.left * devicePixels),
      -Math.round(camera.top * devicePixels),
    );
  }

  private drawSky(width: number, height: number): void {
    const gradient = this.context.createLinearGradient(0, 0, 0, height);

    gradient.addColorStop(0, this.palette.skyTop);
    gradient.addColorStop(1, this.palette.skyBottom);
    this.context.fillStyle = gradient;
    this.context.fillRect(0, 0, width, height);
  }

  /** Eine Reihe ferner Häuser, die sich langsamer bewegt als der Vordergrund. */
  private drawCity(
    color: string,
    camera: PlatformerCamera,
    speed: number,
    skyShare: number,
    houseColumns: number,
  ): void {
    const { context } = this;
    const houseWidth = houseColumns * camera.tileSize;
    const offset = camera.left * speed * camera.tileSize;
    const height = camera.viewRows * camera.tileSize;
    const first = Math.floor(offset / houseWidth);
    const count = Math.ceil((camera.viewColumns * camera.tileSize) / houseWidth) + 1;

    context.fillStyle = color;

    for (let index = first; index <= first + count; index++) {
      const left = Math.floor(index * houseWidth - offset);
      const right = Math.ceil((index + 1) * houseWidth - offset);
      const top = height * (skyShare + 0.24 * variation(index + houseColumns));
      const roof = camera.tileSize * (0.6 + 0.9 * variation(index * 3 + houseColumns));

      context.beginPath();
      context.moveTo(left, height);
      context.lineTo(left, top + roof);
      context.lineTo((left + right) / 2, top);
      context.lineTo(right, top + roof);
      context.lineTo(right, height);
      context.fill();
    }
  }

  private drawBlocks(bounds: Bounds): void {
    const { context, palette } = this;

    for (const block of this.blocks.filter((candidate: Block) => isVisible(candidate, bounds))) {
      context.fillStyle = palette.wall;
      context.fillRect(block.column, block.row, block.width, block.height);
      context.fillStyle = palette.wallWindow;

      for (let row = block.row + 1; row < block.row + block.height; row += 2) {
        for (let column = block.column + 1; column < block.column + block.width - 1; column += 3) {
          context.fillRect(column + 0.2, row + 0.15, 0.6, 0.8);
        }
      }
    }

    context.fillStyle = palette.roof;

    for (const roof of this.roofs.filter((candidate: Block) => isVisible(candidate, bounds))) {
      context.fillRect(roof.column - 0.08, roof.row, roof.width + 0.16, 0.24);
    }
  }

  private drawThinTiles(bounds: Bounds): void {
    const firstColumn = Math.max(Math.floor(bounds.left), 0);
    const lastColumn = Math.min(Math.ceil(bounds.right), this.level.columns - 1);

    for (let row = 0; row < this.level.rows; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        this.drawThinTile(tileAt(this.level, column, row), column, row);
      }
    }
  }

  private drawThinTile(tile: TileKind, column: number, row: number): void {
    const { context, palette } = this;

    if (tile === 'platform') {
      context.fillStyle = palette.board;
      context.fillRect(column, row, 1.01, 0.22);
    } else if (tile === 'gutter') {
      context.fillStyle = palette.gutter;
      context.fillRect(column, row + 0.4, 1.01, 0.6);
    } else if (tile === 'awning') {
      context.fillStyle = palette.awning;
      context.fillRect(column, row, 0.51, 0.34);
      context.fillStyle = palette.awningStripe;
      context.fillRect(column + 0.5, row, 0.51, 0.34);
      context.fillStyle = palette.awning;
      this.fillCircle(column + 0.25, row + 0.34, 0.25);
      context.fillStyle = palette.awningStripe;
      this.fillCircle(column + 0.75, row + 0.34, 0.25);
    }
  }

  private drawExit(cell: Cell): void {
    const { context, palette } = this;

    context.fillStyle = palette.door;
    context.beginPath();
    context.roundRect(cell.column, cell.row - 0.8, 1, 1.8, [0.5, 0.5, 0, 0]);
    context.fill();
    context.fillStyle = palette.lampLit;
    this.fillCircle(cell.column + 0.76, cell.row + 0.2, 0.08);
  }

  private drawCheckpoints(respawn: Cell): void {
    const { context, palette } = this;

    for (const cell of this.level.checkpoints) {
      const centerX = cell.column + 0.5;
      const isLit = cell === respawn;

      context.fillStyle = palette.ink;
      context.fillRect(centerX - 0.05, cell.row - 0.7, 0.1, 1.7);

      if (isLit) {
        context.globalAlpha = 0.25;
        context.fillStyle = palette.lampLit;
        this.fillCircle(centerX, cell.row - 0.8, 0.75);
        context.globalAlpha = 1;
      }

      context.fillStyle = isLit ? palette.lampLit : palette.lamp;
      this.fillCircle(centerX, cell.row - 0.8, 0.28);
    }
  }

  private drawPickups(state: PlatformerState, seconds: number): void {
    const { context, palette } = this;

    for (const cell of this.level.threads) {
      if (!state.takenThreads.has(cell)) {
        const sway = 0.06 * Math.sin(seconds * 3 + cell.column);

        this.drawThread(cell.column + 0.5, cell.row + 0.5 + sway, 0.24);
      }
    }

    for (const cell of this.level.buttons) {
      if (state.takenButtons.has(cell)) {
        continue;
      }

      context.fillStyle = palette.button;
      this.fillCircle(cell.column + 0.5, cell.row + 0.5, 0.36);
      context.fillStyle = palette.ink;

      for (const [offsetX, offsetY] of [
        [-0.1, -0.1],
        [0.1, -0.1],
        [-0.1, 0.1],
        [0.1, 0.1],
      ] as const) {
        this.fillCircle(cell.column + 0.5 + offsetX, cell.row + 0.5 + offsetY, 0.055);
      }
    }
  }

  /** Ein kleines Garnknäuel. */
  private drawThread(centerX: number, centerY: number, radius: number): void {
    const { context, palette } = this;

    context.fillStyle = palette.thread;
    this.fillCircle(centerX, centerY, radius);
    context.strokeStyle = palette.ink;
    context.lineWidth = radius * 0.16;
    context.globalAlpha = 0.45;
    context.beginPath();
    context.arc(centerX - radius * 0.5, centerY, radius * 0.8, -0.9, 0.9);
    context.moveTo(centerX - radius * 0.35, centerY + radius * 0.75);
    context.arc(centerX, centerY + radius * 0.6, radius * 0.75, Math.PI * 1.15, Math.PI * 1.9);
    context.stroke();
    context.globalAlpha = 1;
  }

  /** Ein Papierschnipsel auf zwei Beinen, nach einem Tritt liegt er flach da. */
  private drawCritter(critter: CritterState, seconds: number): void {
    const { context, palette } = this;
    const half = CRITTER_SIZE / 2;

    context.fillStyle = palette.critter;

    if (critter.foldedSteps > 0) {
      context.fillRect(critter.x - 0.45, critter.y - 0.12, 0.9, 0.12);

      return;
    }

    const step = 0.08 * Math.sin(seconds * 14);

    context.strokeStyle = palette.ink;
    context.lineWidth = 0.07;
    context.beginPath();
    context.moveTo(critter.x - 0.12, critter.y - 0.2);
    context.lineTo(critter.x - 0.12 + step, critter.y);
    context.moveTo(critter.x + 0.12, critter.y - 0.2);
    context.lineTo(critter.x + 0.12 - step, critter.y);
    context.stroke();

    context.beginPath();
    context.moveTo(critter.x - half, critter.y - 0.15);
    context.lineTo(critter.x - half * 0.7, critter.y - CRITTER_SIZE);
    context.lineTo(critter.x, critter.y - CRITTER_SIZE * 0.8);
    context.lineTo(critter.x + half * 0.7, critter.y - CRITTER_SIZE);
    context.lineTo(critter.x + half, critter.y - 0.15);
    context.fill();
    context.fillStyle = palette.ink;
    this.fillCircle(critter.x + critter.direction * 0.04 - 0.11, critter.y - 0.38, 0.05);
    this.fillCircle(critter.x + critter.direction * 0.04 + 0.11, critter.y - 0.38, 0.05);
  }

  private drawDust(dust: readonly Dust[]): void {
    const { context } = this;

    context.fillStyle = this.palette.dust;

    for (const { x, y, strength } of dust) {
      context.globalAlpha = strength * 0.7;
      this.fillCircle(x, y, 0.08 + 0.12 * (1 - strength));
    }

    context.globalAlpha = 1;
  }

  private drawFigure(state: PlatformerState, figure: Point, stretch: number): void {
    const size = this.figureSize(state.fallSteps);

    if (size === 0) {
      return;
    }

    const { context } = this;

    context.save();
    context.translate(figure.x, figure.y);
    // Was in der Höhe dazukommt, geht in der Breite ab — die Figur behält ihr Volumen.
    context.scale((state.facing * size) / stretch, size * stretch);
    this.drawLegs(state, figure.x);
    this.drawUpperBody();
    context.restore();
  }

  /** Beim Sturz schrumpft die Figur weg, bei reduzierter Bewegung ist sie sofort weg. */
  private figureSize(fallSteps: number): number {
    if (fallSteps === 0) {
      return 1;
    }

    if (this.isMotionReduced) {
      return 0;
    }

    return Math.max(fallSteps / FALL_STEPS - 0.2, 0);
  }

  private drawLegs(state: PlatformerState, x: number): void {
    const { context } = this;
    let swing = 0.16;

    if (state.isGrounded) {
      swing = 0;

      if (Math.abs(state.velocityX) > 0.5) {
        swing = 0.22 * Math.sin(x * STRIDE);
      }
    }

    context.strokeStyle = this.palette.ink;
    context.lineWidth = 0.15;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-0.1, -0.4);
    context.lineTo(-0.1 - swing, -0.08);
    context.moveTo(0.1, -0.4);
    context.lineTo(0.1 + swing, -0.08);
    context.stroke();
  }

  private drawUpperBody(): void {
    const { context, palette } = this;

    context.fillStyle = palette.coat;
    context.beginPath();
    context.moveTo(-0.2, -0.88);
    context.lineTo(0.2, -0.88);
    context.lineTo(0.34, -0.3);
    context.lineTo(-0.34, -0.3);
    context.fill();

    context.fillStyle = palette.hair;
    this.fillCircle(-0.08, -1.12, 0.31);
    this.fillCircle(-0.32, -1.02, 0.13);
    context.fillStyle = palette.skin;
    this.fillCircle(0.06, -1.06, 0.23);
    context.fillStyle = palette.ink;
    this.fillCircle(0.15, -1.08, 0.04);
    context.fillStyle = palette.hair;
    context.beginPath();
    context.arc(0, -BODY_HEIGHT + 0.27, 0.27, Math.PI, FULL_TURN);
    context.fill();
    context.fillStyle = palette.thread;
    context.fillRect(-0.24, -0.9, 0.46, 0.11);
  }

  private fillCircle(centerX: number, centerY: number, radius: number): void {
    this.context.beginPath();
    this.context.arc(centerX, centerY, radius, 0, FULL_TURN);
    this.context.fill();
  }
}

function isVisible(block: Block, bounds: Bounds): boolean {
  return block.column <= bounds.right && block.column + block.width >= bounds.left;
}

/** Fasst passende Kacheln zu Rechtecken zusammen: erst je Zeile, dann gleiche Breiten untereinander. */
function mergeTiles(
  level: Level,
  matches: (column: number, row: number) => boolean,
): readonly Block[] {
  const blocks: Block[] = [];

  for (let row = 0; row < level.rows; row++) {
    let column = 0;

    while (column < level.columns) {
      const start = column;

      while (column < level.columns && matches(column, row)) {
        column++;
      }

      if (column > start) {
        addRun(blocks, start, row, column - start);
      }

      column++;
    }
  }

  return blocks;
}

function addRun(blocks: Block[], column: number, row: number, width: number): void {
  const above = blocks.find(
    (block: Block) =>
      block.column === column && block.width === width && block.row + block.height === row,
  );

  if (above !== undefined) {
    above.height++;

    return;
  }

  blocks.push({ column, row, width, height: 1 });
}

/** Feste Zahl zwischen 0 und 1 je Haus, damit die Silhouette nicht flackert. */
function variation(index: number): number {
  const value = Math.sin(index * 12.9898) * 43758.5453;

  return value - Math.floor(value);
}
