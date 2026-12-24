import { AnswerSigns, SignState } from './answer-sign';
import { BODY_HEIGHT } from './body';
import { Bridge, pointOnBridge } from './bridge';
import { PlatformerCamera } from './camera';
import { ClimbColors } from './climb-colors';
import { CRITTER_SIZE, CritterState } from './critters';
import { Particle, ParticleKind, PlatformerEffects, Point } from './effects';
import { Gate } from './gates';
import { fillButtonHoles, fillCircle, paintBox, paintCrate, paintPower } from './item-art';
import { Box, Cell, Glow, Level, TileKind, isUpdraft, tileAt } from './level';
import { FALL_STEPS, PlatformerState } from './physics';
import { PlatformerFrame, Shake } from './platformer-stage';
import { EMERGE_STEPS, ItemState, PulledThread, isShown } from './powers';
import { isBlowing } from './skills';

/**
 * Zeichnet ein Kletterlevel aus einfachen Formen in den Farben der Welt. Hinter der Fläche liegt
 * das Bühnenbild der Mission, deshalb bleibt die Luft durchsichtig. Alle Maße in Kacheln.
 */

const FULL_TURN = Math.PI * 2;
/** Beruhigt das Bühnenbild, damit sich Kacheln und Funde davon abheben. */
const VEIL = 0.55;
const EDGE_HEIGHT = 0.12;
const PLATFORM_HEIGHT = 0.3;
const AWNING_STRIPES = 4;
const THREAD_RADIUS = 0.24;
const THREAD_RADIUS_PX = 11;
const BRIDGE_SEGMENTS = 28;
/** Schrittlänge der Beine je gelaufener Kachel. */
const STRIDE = 3.4;
const WIND_SPEED = 3;

/** Beschriftung je Tor und Antwort. */
export type AnswerLabels = readonly (readonly string[])[];

interface View {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export class PlatformerRenderer {
  private readonly signs: AnswerSigns;
  private pixelRatio = 1;
  /** Kantenlänge einer Kachel in Gerätepixeln, immer ganzzahlig. */
  private tilePixels = 1;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly colors: ClimbColors,
    private readonly level: Level,
    private readonly labels: AnswerLabels,
    private readonly isMotionReduced: boolean,
  ) {
    this.signs = new AnswerSigns(context, colors);
  }

  resize(camera: PlatformerCamera, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.tilePixels = Math.round(camera.tileSize * pixelRatio);
  }

  /** @param stock Ziel der fliegenden Fäden in CSS-Pixeln. */
  render(
    frame: PlatformerFrame,
    camera: PlatformerCamera,
    effects: PlatformerEffects,
    playedSeconds: number,
    stock: Point,
  ): void {
    const { context, colors, tilePixels } = this;
    const { width, height } = context.canvas;
    const seconds = this.isMotionReduced ? 0 : playedSeconds;
    const view: View = {
      left: Math.floor(camera.left) - 1,
      right: Math.ceil(camera.left + camera.viewColumns) + 1,
      top: Math.floor(camera.top) - 1,
      bottom: Math.ceil(camera.top + camera.viewRows) + 1,
    };

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.globalAlpha = VEIL;
    context.fillStyle = colors.ground;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
    // Ganze Gerätepixel verhindern Flimmern und Nähte beim Laufen.
    context.setTransform(
      tilePixels,
      0,
      0,
      tilePixels,
      -Math.round(camera.left * tilePixels),
      -Math.round(camera.top * tilePixels),
    );
    this.drawWorld(frame, effects, view, seconds);
    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);

    for (const { x, y } of effects.threadPositions(stock)) {
      this.drawThread(x, y, THREAD_RADIUS_PX);
    }
  }

  private drawWorld(
    frame: PlatformerFrame,
    effects: PlatformerEffects,
    view: View,
    seconds: number,
  ): void {
    const { state } = frame;

    this.drawTiles(state, view, seconds);
    this.level.doors.forEach((door: Cell) => this.drawDoor(door));
    this.drawCheckpoints(state.respawn, view);
    this.level.gates.forEach((gate: Gate) => this.drawGate(gate, state, frame.shake, view));
    this.level.glows.forEach((glow: Glow) => this.drawGlow(glow, state.firmGlows.includes(glow)));
    this.drawFinds(state, view, seconds);
    // Items stehen hinter den Kästchen: so steigen sie sichtbar heraus.
    state.items.forEach((item: ItemState) => {
      const hidden = item.emergeSteps / EMERGE_STEPS;

      paintPower(this.context, this.colors, item.power, item.x, item.y + hidden * 0.9);
    });
    this.drawBoxes(state, view, effects);
    state.bridges.forEach((bridge: Bridge) => this.drawBridge(bridge));
    frame.critters.forEach((critter: CritterState) => this.drawCritter(critter, seconds));
    this.drawTrail(effects.visibleTrail());
    this.drawParticles(effects.visibleParticles());
    this.drawFigure(state, frame.figure, effects);
  }

  // ── Kacheln ────────────────────────────────────────────────────────────────

  private drawTiles(state: PlatformerState, view: View, seconds: number): void {
    const lastRow = this.level.rows - 1;

    for (let row = Math.max(view.top, 0); row <= view.bottom; row++) {
      for (let column = view.left; column <= view.right; column++) {
        // Unter dem Level geht der Boden weiter, sonst schwebte es auf hohen Bildschirmen.
        const tile = tileAt(this.level, column, Math.min(row, lastRow));

        this.drawTile(tile, column, row, state.steps, seconds);
      }
    }
  }

  private drawTile(
    tile: TileKind,
    column: number,
    row: number,
    steps: number,
    seconds: number,
  ): void {
    const { context, colors } = this;

    if (tile === 'solid') {
      context.fillStyle = colors.solid;
      context.fillRect(column, row, 1, 1);

      if (row < this.level.rows && row > 0 && tileAt(this.level, column, row - 1) !== 'solid') {
        context.fillStyle = colors.edge;
        context.fillRect(column, row, 1, EDGE_HEIGHT);
      }
    } else if (tile === 'platform') {
      context.fillStyle = colors.line;
      context.fillRect(column, row, 1, PLATFORM_HEIGHT);
      context.fillStyle = colors.edge;
      context.fillRect(column, row, 1, EDGE_HEIGHT);
    } else if (tile === 'awning') {
      this.drawAwning(column, row);
    } else if (tile === 'gutter') {
      this.drawGutter(column, row);
    } else if (isUpdraft(tile)) {
      this.drawUpdraft(column, row, isBlowing(tile, steps), seconds);
    }
  }

  private drawAwning(column: number, row: number): void {
    const { context, colors } = this;
    const width = 1 / AWNING_STRIPES;

    for (let stripe = 0; stripe < AWNING_STRIPES; stripe++) {
      context.fillStyle = stripe % 2 === 0 ? colors.primary : colors.onPrimary;
      context.beginPath();
      context.roundRect(column + stripe * width, row, width, 0.5, [0, 0, width / 2, width / 2]);
      context.fill();
    }
  }

  /** Zacken, weil Rot allein nicht jeder erkennt. */
  private drawGutter(column: number, row: number): void {
    const { context, colors } = this;

    context.fillStyle = colors.danger;
    context.beginPath();
    context.moveTo(column, row + 1);

    for (const x of [0, 0.5]) {
      context.lineTo(column + x + 0.25, row + 0.45);
      context.lineTo(column + x + 0.5, row + 1);
    }

    context.fill();
  }

  private drawUpdraft(column: number, row: number, isOn: boolean, seconds: number): void {
    const { context, colors } = this;
    const lift = isOn ? (seconds * WIND_SPEED + column * 0.7) % 1 : 0.5;

    context.strokeStyle = colors.edge;
    context.globalAlpha = isOn ? 0.6 : 0.2;
    context.lineWidth = 0.07;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(column + 0.25, row + 1.2 - lift);
    context.lineTo(column + 0.5, row + 0.95 - lift);
    context.lineTo(column + 0.75, row + 1.2 - lift);
    context.stroke();
    context.globalAlpha = 1;
  }

  private drawGlow(glow: Glow, isFirm: boolean): void {
    const { context, colors } = this;

    context.fillStyle = colors.treasure;
    context.globalAlpha = isFirm ? 1 : 0.25;
    context.fillRect(glow.column, glow.row, 1, isFirm ? PLATFORM_HEIGHT : EDGE_HEIGHT);
    context.globalAlpha = 1;
  }

  // ── Tür, Haltepunkte, Tore ─────────────────────────────────────────────────

  private drawDoor({ column, row }: Cell): void {
    const { context, colors } = this;

    context.fillStyle = colors.onPrimary;
    context.beginPath();
    context.roundRect(column - 0.16, row - 0.96, 1.32, 1.96, [0.66, 0.66, 0, 0]);
    context.fill();
    context.fillStyle = colors.primary;
    context.beginPath();
    context.roundRect(column, row - 0.8, 1, 1.8, [0.5, 0.5, 0, 0]);
    context.fill();
    context.fillStyle = colors.onPrimary;
    fillCircle(context, column + 0.76, row + 0.2, 0.09);
  }

  /** Eine Fahne, sie weht dort, wo es nach einem Sturz weitergeht. */
  private drawCheckpoints(respawn: Cell, view: View): void {
    const { context, colors } = this;

    for (const cell of this.level.checkpoints) {
      if (!isInView(cell, view)) {
        continue;
      }

      const isActive = cell === respawn;

      context.fillStyle = colors.edge;
      context.fillRect(cell.column + 0.2, cell.row - 0.9, 0.1, 1.9);
      context.fillStyle = isActive ? colors.primary : colors.line;
      context.beginPath();
      context.moveTo(cell.column + 0.3, cell.row - 0.9);
      context.lineTo(cell.column + (isActive ? 1.1 : 0.8), cell.row - 0.6);
      context.lineTo(cell.column + 0.3, cell.row - 0.3);
      context.fill();
    }
  }

  private drawGate(gate: Gate, state: PlatformerState, shake: Shake | null, view: View): void {
    const isOpen = state.openGates.has(gate);

    if (!isOpen) {
      this.drawBarrier(gate, view);
    }

    for (const block of gate.blocks) {
      if (block.right < view.left || block.left > view.right) {
        continue;
      }

      const isShaking = shake?.block === block;
      let signState: SignState = 'open';

      if (isShaking) {
        signState = 'wrong';
      } else if (isOpen && block.answer === gate.correctAnswer) {
        signState = 'correct';
      }

      this.signs.paint(
        block,
        this.labels[gate.index]?.[block.answer] ?? '',
        signState,
        isShaking && !this.isMotionReduced ? shake.share : 0,
        state.answerBlock === block ? state.answerSteps : 0,
      );
    }
  }

  private drawBarrier({ barrierColumn, barrierRow }: Gate, view: View): void {
    const { context, colors } = this;
    // Nach oben hin endet das Level, die Schranke soll aber nicht aufhören.
    const top = Math.min(view.top, 0);
    const height = barrierRow + 1 - top;

    if (barrierColumn < view.left || barrierColumn > view.right) {
      return;
    }

    context.fillStyle = colors.onPrimary;
    context.fillRect(barrierColumn + 0.1, top, 0.8, height);
    context.fillStyle = colors.primary;

    for (const offset of [0.18, 0.43, 0.68]) {
      context.fillRect(barrierColumn + offset, top, 0.14, height);
    }

    // Das Schloss in Augenhöhe sagt ohne Farbe: hier geht es noch nicht weiter.
    context.beginPath();
    context.roundRect(barrierColumn + 0.05, barrierRow - 0.9, 0.9, 0.75, 0.12);
    context.fill();
    context.strokeStyle = colors.primary;
    context.lineWidth = 0.14;
    context.beginPath();
    context.arc(barrierColumn + 0.5, barrierRow - 0.9, 0.26, Math.PI, FULL_TURN);
    context.stroke();
    context.fillStyle = colors.onPrimary;
    fillCircle(context, barrierColumn + 0.5, barrierRow - 0.55, 0.12);
  }

  // ── Funde ──────────────────────────────────────────────────────────────────

  private drawFinds(state: PlatformerState, view: View, seconds: number): void {
    const pulledCells = state.pulledThreads.map((thread: PulledThread) => thread.cell);
    const isWaiting = (cell: Cell, taken: ReadonlySet<Cell>): boolean =>
      !taken.has(cell) && isInView(cell, view);

    for (const { x, y } of state.pulledThreads) {
      this.drawThread(x, y, THREAD_RADIUS);
    }

    for (const cell of this.level.threads) {
      if (isWaiting(cell, state.takenThreads) && !pulledCells.includes(cell)) {
        const sway = 0.06 * Math.sin(seconds * 3 + cell.column);

        this.drawThread(cell.column + 0.5, cell.row + 0.5 + sway, THREAD_RADIUS);
      }
    }

    this.level.buttons
      .filter((cell: Cell) => isWaiting(cell, state.takenButtons))
      .forEach((cell: Cell) => this.drawButton(cell));
    this.level.treasures
      .filter((cell: Cell) => isWaiting(cell, state.takenTreasures))
      .forEach((cell: Cell) => this.drawTreasure(cell));
  }

  /** Ein kleines Knäuel. */
  private drawThread(centerX: number, centerY: number, radius: number): void {
    const { context, colors } = this;

    context.fillStyle = colors.thread;
    fillCircle(context, centerX, centerY, radius);
    context.strokeStyle = colors.ink;
    context.lineWidth = radius * 0.18;
    context.beginPath();
    context.arc(centerX - radius * 0.5, centerY, radius * 0.8, -0.9, 0.9);
    context.moveTo(centerX - radius * 0.35, centerY + radius * 0.75);
    context.arc(centerX, centerY + radius * 0.6, radius * 0.75, Math.PI * 1.15, Math.PI * 1.9);
    context.stroke();
  }

  private drawButton({ column, row }: Cell): void {
    const { context, colors } = this;

    context.fillStyle = colors.primary;
    fillCircle(context, column + 0.5, row + 0.5, 0.36);
    context.strokeStyle = colors.onPrimary;
    context.lineWidth = 0.05;
    context.beginPath();
    context.arc(column + 0.5, row + 0.5, 0.27, 0, FULL_TURN);
    context.stroke();
    context.fillStyle = colors.onPrimary;
    fillButtonHoles(context, column + 0.5, row + 0.5, 0.1, 0.055);
  }

  private drawTreasure({ column, row }: Cell): void {
    const { context, colors } = this;

    context.fillStyle = colors.treasure;
    context.strokeStyle = colors.ink;
    context.lineWidth = 0.06;
    context.lineJoin = 'round';
    context.beginPath();

    for (let corner = 0; corner < 10; corner++) {
      const radius = corner % 2 === 0 ? 0.46 : 0.21;
      const angle = (corner / 10) * FULL_TURN - Math.PI / 2;

      context.lineTo(column + 0.5 + radius * Math.cos(angle), row + 0.5 + radius * Math.sin(angle));
    }

    context.closePath();
    context.fill();
    context.stroke();
  }

  private drawBoxes(state: PlatformerState, view: View, effects: PlatformerEffects): void {
    const { context, colors, level } = this;

    level.boxes
      .filter((box: Box) => isInView(box, view))
      .forEach((box: Box) => {
        const top = box.row - effects.bumpHeight(box);

        paintBox(context, colors, box.column, top, state.openedBoxes.has(box));
      });
    level.crates
      .filter((crate: Cell) => isInView(crate, view) && !state.brokenCrates.has(crate))
      .forEach((crate: Cell) => paintCrate(context, colors, crate.column, crate.row));
  }

  // ── Figuren ────────────────────────────────────────────────────────────────

  private drawBridge(bridge: Bridge): void {
    const { context, colors } = this;

    context.lineCap = 'round';

    for (const [color, width] of [
      [colors.ink, 0.28],
      [colors.thread, 0.16],
    ] as const) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();

      for (let index = 0; index <= BRIDGE_SEGMENTS; index++) {
        const { x, y } = pointOnBridge(bridge, index / BRIDGE_SEGMENTS);

        context.lineTo(x, y + 0.1);
      }

      context.stroke();
    }
  }

  /** Nach einem Tritt liegt er flach da. */
  private drawCritter(critter: CritterState, seconds: number): void {
    const { context, colors } = this;
    const half = CRITTER_SIZE / 2;

    context.fillStyle = colors.critter;

    if (critter.foldedSteps > 0) {
      context.fillRect(critter.x - 0.45, critter.y - 0.12, 0.9, 0.12);

      return;
    }

    const step = 0.08 * Math.sin(seconds * 14);

    context.strokeStyle = colors.edge;
    context.lineWidth = 0.08;
    context.beginPath();
    context.moveTo(critter.x - 0.14, critter.y - 0.2);
    context.lineTo(critter.x - 0.14 + step, critter.y);
    context.moveTo(critter.x + 0.14, critter.y - 0.2);
    context.lineTo(critter.x + 0.14 - step, critter.y);
    context.stroke();
    context.beginPath();
    context.roundRect(critter.x - half, critter.y - CRITTER_SIZE, CRITTER_SIZE, 0.56, 0.2);
    context.fill();
    context.fillStyle = colors.ink;
    fillCircle(context, critter.x + critter.direction * 0.06 - 0.12, critter.y - 0.44, 0.06);
    fillCircle(context, critter.x + critter.direction * 0.06 + 0.12, critter.y - 0.44, 0.06);
  }

  private drawFigure(state: PlatformerState, figure: Point, effects: PlatformerEffects): void {
    const { context, colors } = this;
    const size = this.figureSize(state.fallSteps) * effects.size;

    if (size === 0) {
      return;
    }

    context.save();
    context.translate(figure.x, figure.y);
    // Was in der Höhe dazukommt, geht in der Breite ab: die Figur behält ihr Volumen.
    context.scale((state.facing * size) / effects.stretch, size * effects.stretch);
    context.globalAlpha = state.isBig && !isShown(state.powers, 'giant') ? 0.55 : 1;
    this.drawLegs(state, figure.x);
    context.strokeStyle = colors.onPrimary;
    context.lineWidth = 0.08;
    context.fillStyle = colors.primary;
    context.beginPath();
    context.roundRect(-0.32, -BODY_HEIGHT + 0.5, 0.64, BODY_HEIGHT - 0.75, 0.18);
    context.fill();
    context.stroke();
    context.fillStyle = colors.edge;
    context.beginPath();
    context.arc(0, -BODY_HEIGHT + 0.32, 0.3, 0, FULL_TURN);
    context.fill();
    context.stroke();
    context.fillStyle = colors.ink;
    fillCircle(context, 0.13, -BODY_HEIGHT + 0.29, 0.055);
    context.restore();

    if (state.fallSteps === 0 && isShown(state.powers, 'magnet')) {
      this.drawMagnetField(figure);
    }
  }

  private drawLegs(state: PlatformerState, x: number): void {
    const { context, colors } = this;
    let swing = 0.16;

    if (state.isGrounded) {
      swing = Math.abs(state.velocityX) > 0.5 ? 0.2 * Math.sin(x * STRIDE) : 0;
    }

    context.strokeStyle = colors.edge;
    context.lineWidth = 0.16;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-0.13, -0.35);
    context.lineTo(-0.13 - swing, -0.08);
    context.moveTo(0.13, -0.35);
    context.lineTo(0.13 + swing, -0.08);
    context.stroke();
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

  private drawMagnetField({ x, y }: Point): void {
    const { context, colors } = this;

    context.strokeStyle = colors.magnet;
    context.lineWidth = 0.06;
    context.setLineDash([0.2, 0.2]);
    context.beginPath();
    context.arc(x, y - 0.7, 1.3, 0, FULL_TURN);
    context.stroke();
    context.setLineDash([]);
  }

  // ── Effekte ────────────────────────────────────────────────────────────────

  private drawParticles(particles: readonly Particle[]): void {
    const { context, colors } = this;
    const fills: Readonly<Record<ParticleKind, string>> = {
      dust: colors.edge,
      splinter: colors.crateEdge,
      spark: colors.thread,
    };

    for (const { kind, x, y, strength } of particles) {
      context.fillStyle = fills[kind];
      context.globalAlpha = strength;
      fillCircle(context, x, y, 0.08 + 0.1 * (1 - strength));
    }

    context.globalAlpha = 1;
  }

  /** Der Faden hinter den Flitzeschuhen wird nach hinten dünner. */
  private drawTrail(trail: readonly Point[]): void {
    const { context } = this;

    context.strokeStyle = this.colors.shoes;
    context.lineCap = 'round';

    trail.slice(1).forEach((to: Point, index: number) => {
      const from = trail[index] ?? to;

      context.lineWidth = 0.2 * ((index + 1) / trail.length);
      context.beginPath();
      context.moveTo(from.x, from.y - 0.3);
      context.lineTo(to.x, to.y - 0.3);
      context.stroke();
    });
  }
}

function isInView({ column, row }: Cell, view: View): boolean {
  return column >= view.left - 1 && column <= view.right && row >= view.top && row <= view.bottom;
}
