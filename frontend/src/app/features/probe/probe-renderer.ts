import { Bridge } from '../events/platformer/bridge';
import { PlatformerCamera } from '../events/platformer/camera';
import { CritterState } from '../events/platformer/critters';
import { Particle, ParticleKind, PlatformerEffects, Point } from '../events/platformer/effects';
import {
  fillButtonHoles,
  fillCircle,
  paintBox,
  paintCrate,
  paintPower,
} from '../events/platformer/item-art';
import { Box, Cell, isUpdraft, tileAt } from '../events/platformer/level';
import { PlatformerState } from '../events/platformer/physics';
import { EMERGE_STEPS, ItemState, PulledThread, isShown } from '../events/platformer/powers';
import { CRITTER_LIGHT_RADIUS, LANTERN_RADIUS, isBlowing } from '../events/platformer/skills';
import { House, Section } from './levels';
import { ProbeArt, paintSprite } from './probe-art';
import { ProbeBackdrop } from './probe-backdrop';
import { ProbeColorMask } from './probe-color-mask';
import { Light, ProbeDarkness } from './probe-darkness';
import { FigureArtist } from './probe-figure-art';
import { ProbeForeground } from './probe-foreground';
import { HouseArtist, transparent } from './probe-house-art';
import { ProbePalette } from './probe-palette';
import { PoseClock, romyPose } from './probe-pose';
import { ProbeScenery } from './probe-scenery';

const FULL_TURN = Math.PI * 2;
const THREAD_RADIUS_PX = 8;
/** Abstand der Windstriche in einem Aufwind, in Kacheln. */
const WIND_SPACING = 1.6;
const WIND_SPEED = 5;
/** Neben der Ateliertür, in der Reihenfolge, in der sie angehen. */
const ATELIER_WINDOWS: readonly Point[] = [
  { x: 125.6, y: 8.5 },
  { x: 128, y: 8.5 },
];

interface Bounds {
  readonly left: number;
  readonly right: number;
}

/** Was ein Bild ausmacht. Lagen sind zwischen den letzten beiden Rechenschritten gemittelt. */
export interface ProbeFrame {
  readonly state: PlatformerState;
  readonly figure: Point;
  readonly critters: readonly CritterState[];
  /** Zwirn fliegt hinterher. */
  readonly companion: Point;
  readonly finishedHouses: ReadonlySet<House>;
  /** Fadenzahl auf dem Bildschirm, in CSS-Pixeln. */
  readonly counter: Point;
  /** Uhr für kleine Dauerbewegungen. */
  readonly seconds: number;
  /** So lange steht Romy schon ohne Eingabe. */
  readonly idleSeconds: number;
  readonly poseSeed: number;
  readonly frameSeconds: number;
  /** Blende zwischen zwei Abschnitten: 0 offen, 1 zu. */
  readonly iris: number;
}

/** Setzt ein Bild aus allen Ebenen zusammen, mit Bildern, wo es sie gibt, sonst mit Formen. */
export class ProbeRenderer {
  private readonly backdrop: ProbeBackdrop;
  private readonly scenery: ProbeScenery;
  private readonly foreground: ProbeForeground | null;
  private readonly houses: HouseArtist;
  private readonly figures: FigureArtist;
  private pixelRatio = 1;
  private tilePixels = 1;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: ProbePalette,
    private readonly section: Section,
    private readonly mask: ProbeColorMask,
    private readonly darkness: ProbeDarkness,
    private readonly isMotionReduced: boolean,
    /** Geflickte Stücke: je eines macht das Atelierhaus größer und heller. */
    private readonly repaired: number,
    private readonly art: ProbeArt,
  ) {
    const { level } = section;

    this.backdrop = new ProbeBackdrop(
      palette,
      level.columns,
      level.rows,
      isMotionReduced,
      art,
      section.id,
    );
    this.scenery = new ProbeScenery(section, palette, repaired, art);
    this.houses = new HouseArtist(context, palette);
    this.figures = new FigureArtist(context, palette, isMotionReduced, art);
    // Im Turm und im dunklen Hof stünde nur etwas im Weg, bei reduzierter Bewegung ebenso.
    this.foreground =
      section.id === 'roofs' && !isMotionReduced ? new ProbeForeground(palette, level, art) : null;
  }

  resize(camera: PlatformerCamera, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.tilePixels = Math.round(camera.tileSize * pixelRatio);
    // Die Streifen entstehen neu: inzwischen können Bilder angekommen sein.
    this.scenery.release();
    this.scenery.resize(this.tilePixels);
    this.backdrop.resize(camera, this.tilePixels);
  }

  release(): void {
    this.scenery.release();
    this.backdrop.release();
  }

  render(frame: ProbeFrame, camera: PlatformerCamera, effects: PlatformerEffects): void {
    const { context } = this;
    const { width, height } = context.canvas;
    const seconds = this.isMotionReduced ? 0 : frame.seconds;
    // Ganze Gerätepixel verhindern Flimmern beim Laufen.
    const left = Math.round(camera.left * this.tilePixels);
    const top = Math.round(camera.top * this.tilePixels);

    context.setTransform(1, 0, 0, 1, 0, 0);
    this.backdrop.draw(context, camera);
    this.scenery.draw(context, camera, left, top);
    this.mask.draw(context, camera, width, height);

    context.setTransform(this.tilePixels, 0, 0, this.tilePixels, -left, -top);
    this.drawWorld(frame, camera, effects, seconds);

    context.setTransform(1, 0, 0, 1, 0, 0);
    this.darkness.draw(context, camera, this.lights(frame), width, height);

    if (this.foreground !== null) {
      context.setTransform(this.tilePixels, 0, 0, this.tilePixels, 0, 0);
      this.foreground.draw(context, camera, frame.frameSeconds);
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    this.drawIris(frame, camera);
    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);

    for (const position of effects.threadPositions(frame.counter)) {
      this.drawThread(position.x, position.y, THREAD_RADIUS_PX);
    }
  }

  /** Alles, was sich ändert oder immer farbig bleibt. Ab hier zählt eine Einheit eine Kachel. */
  private drawWorld(
    frame: ProbeFrame,
    camera: PlatformerCamera,
    effects: PlatformerEffects,
    seconds: number,
  ): void {
    const { state, figure } = frame;
    const bounds: Bounds = { left: camera.left - 1, right: camera.left + camera.viewColumns + 1 };

    this.drawHouseWindows(frame, bounds, seconds);
    this.drawLamps(bounds);
    this.section.level.doors.forEach((door: Cell) => this.drawDoor(door, seconds));
    this.drawCheckpoints(state.respawn, bounds);
    this.drawUpdrafts(state, bounds, seconds);
    this.drawGlows(state, bounds, seconds);
    this.drawPickups(state, bounds, seconds);
    // Items stehen hinter den Kästchen: so steigen sie sichtbar heraus.
    state.items.forEach((item: ItemState) => this.drawItem(item));
    this.drawBoxes(state, bounds, effects);

    state.bridges.forEach((bridge: Bridge) => this.figures.paintBridge(bridge, seconds));

    frame.critters.forEach((critter: CritterState) => this.figures.paintCritter(critter, seconds));
    this.drawTrail(effects.visibleTrail());
    this.drawParticles(effects.visibleParticles());

    if (state.bridges.length === 0 && state.fallSteps === 0) {
      this.figures.paintZwirn(frame.companion, state.facing, seconds);
    }

    const clock: PoseClock = {
      x: figure.x,
      seconds: frame.seconds,
      idleSeconds: frame.idleSeconds,
      seed: frame.poseSeed,
    };

    this.figures.paintRomy(state, figure, romyPose(state, clock, this.isMotionReduced), effects);
    this.drawMagnetField(state, figure, seconds);
  }

  // ── Häuser, Türen, Laternen ────────────────────────────────────────────────

  private drawHouseWindows(frame: ProbeFrame, bounds: Bounds, seconds: number): void {
    for (const house of this.section.houses) {
      if (isBetween(house.window.x, bounds)) {
        this.houses.paintGreetingWindow(house.window, frame.finishedHouses.has(house), seconds);
      }

      if (house.look === 'atelier') {
        ATELIER_WINDOWS.slice(0, this.repaired).forEach((window: Point) =>
          this.houses.paintLitWindow(window),
        );
      }
    }
  }

  private drawDoor(door: Cell, seconds: number): void {
    const { context, palette } = this;
    const { column, row } = door;
    const glow = context.createRadialGradient(column + 0.5, row, 0.3, column + 0.5, row, 2.2);

    glow.addColorStop(0, transparent(palette.lampLit, 0.42 + 0.08 * Math.sin(seconds * 2)));
    glow.addColorStop(1, transparent(palette.lampLit, 0));
    context.fillStyle = glow;
    context.fillRect(column - 1.7, row - 2.2, 4.4, 3.2);
    context.fillStyle = palette.trimCream;
    context.beginPath();
    context.roundRect(column - 0.14, row - 0.95, 1.28, 1.95, [0.64, 0.64, 0, 0]);
    context.fill();
    context.fillStyle = palette.door;
    context.beginPath();
    context.roundRect(column, row - 0.8, 1, 1.8, [0.5, 0.5, 0, 0]);
    context.fill();
    context.fillStyle = palette.doorDark;
    context.fillRect(column + 0.47, row - 0.8, 0.06, 1.8);
    context.fillStyle = palette.lampLit;
    context.beginPath();
    context.arc(column + 0.5, row - 0.28, 0.24, Math.PI, FULL_TURN);
    context.fill();
    fillCircle(context, column + 0.76, row + 0.25, 0.08);
  }

  private drawCheckpoints(respawn: Cell, bounds: Bounds): void {
    const { context, palette } = this;

    for (const cell of this.section.level.checkpoints) {
      const centerX = cell.column + 0.5;
      const isLit = cell === respawn;

      if (!isBetween(centerX, bounds)) {
        continue;
      }

      context.fillStyle = palette.ink;
      context.fillRect(centerX - 0.05, cell.row - 0.7, 0.1, 1.7);
      context.fillRect(centerX - 0.2, cell.row + 0.88, 0.4, 0.12);

      if (isLit) {
        context.fillStyle = transparent(palette.lampLit, 0.25);
        fillCircle(context, centerX, cell.row - 0.8, 0.75);
      }

      context.fillStyle = isLit ? palette.lampLit : palette.lamp;
      fillCircle(context, centerX, cell.row - 0.8, 0.28);
    }
  }

  /** Die Laternen des Hofs hängen an Ketten und gehen am Ende nacheinander an. */
  private drawLamps(bounds: Bounds): void {
    const { context, palette } = this;

    for (const lamp of this.section.lamps) {
      const centerX = lamp.column + 0.5;

      if (!isBetween(centerX, bounds)) {
        continue;
      }

      const share = this.darkness.lampShare(lamp);

      context.fillStyle = palette.ink;
      context.fillRect(centerX - 0.03, lamp.row - 6, 0.06, 6);
      context.fillRect(centerX - 0.3, lamp.row - 0.08, 0.6, 0.12);

      if (share > 0) {
        context.fillStyle = transparent(palette.lampLit, 0.3 * share);
        fillCircle(context, centerX, lamp.row + 0.4, 1.3 * share);
      }

      context.fillStyle = share > 0 ? palette.lampLit : palette.lamp;
      context.beginPath();
      context.roundRect(centerX - 0.24, lamp.row, 0.48, 0.72, 0.16);
      context.fill();
    }
  }

  // ── Kräfte ─────────────────────────────────────────────────────────────────

  /** Aufsteigende Striche. Steht ein wechselnder Aufwind still, bleibt nur ein Hauch. */
  private drawUpdrafts(state: PlatformerState, bounds: Bounds, seconds: number): void {
    const { context, palette } = this;
    const { level } = this.section;
    const firstColumn = Math.max(Math.floor(bounds.left), 0);
    const lastColumn = Math.min(Math.ceil(bounds.right), level.columns - 1);

    context.lineCap = 'round';

    for (let row = 0; row < level.rows; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const tile = tileAt(level, column, row);

        if (!isUpdraft(tile)) {
          continue;
        }

        const isOn = isBlowing(tile, state.steps);
        const speed = isOn ? WIND_SPEED : 0;
        const phase = (row + seconds * speed + column * 0.7) % WIND_SPACING;

        context.fillStyle = transparent(palette.wind, isOn ? 0.17 : 0.05);
        context.fillRect(column, row, 1, 1);

        if (phase < 1) {
          const x = column + 0.3 + 0.4 * ((column * 7) % 2);

          context.strokeStyle = transparent(palette.wind, isOn ? 0.75 : 0.18);
          context.lineWidth = 0.07;
          context.beginPath();
          context.moveTo(x, row + 1 - phase);
          context.quadraticCurveTo(x + 0.12, row + 0.75 - phase, x, row + 0.5 - phase);
          context.stroke();
        }
      }
    }
  }

  /** Leuchtflächen erscheinen im Licht, im Dunkeln bleibt ein kaum sichtbarer Umriss. */
  private drawGlows(state: PlatformerState, bounds: Bounds, seconds: number): void {
    const { context, palette } = this;

    for (const glow of this.section.level.glows) {
      if (!isBetween(glow.column + 0.5, bounds)) {
        continue;
      }

      const color = glow.needsCritterLight ? palette.glass : palette.glow;

      if (state.firmGlows.includes(glow)) {
        const pulse = 0.28 + 0.08 * Math.sin(seconds * 3 + glow.column);

        context.fillStyle = transparent(color, pulse);
        context.fillRect(glow.column, glow.row + 0.3, 1.01, 0.4);
        context.fillStyle = color;
        context.fillRect(glow.column, glow.row, 1.01, 0.3);
        context.fillStyle = palette.trimCream;
        context.fillRect(glow.column, glow.row, 1.01, 0.09);
      } else {
        context.fillStyle = transparent(color, 0.22);
        context.fillRect(glow.column + 0.1, glow.row + 0.04, 0.8, 0.08);
      }
    }
  }

  private lights(frame: ProbeFrame): readonly Light[] {
    const { state, figure, critters } = frame;
    const { level } = this.section;
    const hasLantern = state.skills.hasLantern;
    const finds = [
      ...level.threads.filter((cell: Cell) => !state.takenThreads.has(cell)),
      ...level.buttons.filter((cell: Cell) => !state.takenButtons.has(cell)),
    ];

    return [
      {
        x: figure.x,
        y: figure.y - 0.7,
        radius: hasLantern ? LANTERN_RADIUS + 1.4 : 1.8,
        strength: hasLantern ? 1 : 0.6,
      },
      ...critters
        .filter((critter: CritterState) => critter.carriesLight)
        .map((critter: CritterState): Light => ({
          x: critter.x,
          y: critter.y - 0.5,
          radius: CRITTER_LIGHT_RADIUS + 0.6,
          strength: 0.85,
        })),
      ...level.doors.map((door: Cell): Light => lightAt(door, 1.9, 0.9)),
      ...finds.map((cell: Cell): Light => lightAt(cell, 0.75, 0.75)),
      lightAt(state.respawn, 2.4, 0.8),
    ];
  }

  // ── Funde ──────────────────────────────────────────────────────────────────

  private drawPickups(state: PlatformerState, bounds: Bounds, seconds: number): void {
    const { context, palette } = this;
    const { level } = this.section;
    const pulledCells = state.pulledThreads.map((thread: PulledThread) => thread.cell);

    for (const thread of state.pulledThreads) {
      this.drawThread(thread.x, thread.y, 0.24);
    }

    for (const cell of level.threads) {
      const isWaiting = !state.takenThreads.has(cell) && !pulledCells.includes(cell);

      if (isWaiting && isBetween(cell.column, bounds)) {
        const sway = 0.06 * Math.sin(seconds * 3 + cell.column);

        this.drawThread(cell.column + 0.5, cell.row + 0.5 + sway, 0.24);
      }
    }

    for (const cell of level.buttons) {
      if (state.takenButtons.has(cell)) {
        continue;
      }

      const image = this.art.image('find.button');

      if (image !== null) {
        paintSprite(context, image, cell.column + 0.5, cell.row + 0.9, 0.8);
        continue;
      }

      context.fillStyle = palette.button;
      fillCircle(context, cell.column + 0.5, cell.row + 0.5, 0.36);
      context.strokeStyle = palette.trimCream;
      context.lineWidth = 0.05;
      context.beginPath();
      context.arc(cell.column + 0.5, cell.row + 0.5, 0.27, 0, FULL_TURN);
      context.stroke();
      context.fillStyle = palette.ink;
      fillButtonHoles(context, cell.column + 0.5, cell.row + 0.5, 0.1, 0.055);
    }
  }

  private drawItem(item: ItemState): void {
    const hidden = item.emergeSteps / EMERGE_STEPS;
    const feet = item.y + hidden * 0.9;
    const image = this.art.image(`power.${item.power}`);

    if (image === null) {
      paintPower(this.context, this.palette, item.power, item.x, feet);
    } else {
      paintSprite(this.context, image, item.x, feet, 0.85);
    }
  }

  private drawBoxes(state: PlatformerState, bounds: Bounds, effects: PlatformerEffects): void {
    const { context, palette } = this;
    const { level } = this.section;

    for (const box of level.boxes.filter((cell: Box) => isBetween(cell.column, bounds))) {
      const top = box.row - effects.bumpHeight(box);
      const isOpen = state.openedBoxes.has(box);
      const image = this.art.image(isOpen ? 'tile.boxOpen' : 'tile.box');

      if (image === null) {
        paintBox(context, palette, box.column, top, isOpen);
      } else {
        context.drawImage(image, box.column, top, 1, 1);
      }
    }

    const crateImage = this.art.image('tile.crate');

    for (const cell of level.crates.filter((crate: Cell) => isBetween(crate.column, bounds))) {
      if (state.brokenCrates.has(cell)) {
        continue;
      }

      if (crateImage === null) {
        paintCrate(context, palette, cell.column, cell.row);
      } else {
        context.drawImage(crateImage, cell.column, cell.row, 1, 1);
      }
    }
  }

  /** Ein kleines Garnknäuel. */
  private drawThread(centerX: number, centerY: number, radius: number): void {
    const { context, palette } = this;
    const image = this.art.image('find.thread');

    if (image !== null) {
      // Das Bild darf etwas größer sein als der gezeichnete Ball, es hat einen freien Rand.
      paintSprite(context, image, centerX, centerY + radius * 1.35, radius * 2.7);

      return;
    }

    context.fillStyle = palette.thread;
    fillCircle(context, centerX, centerY, radius);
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

  // ── Effekte ────────────────────────────────────────────────────────────────

  private drawParticles(particles: readonly Particle[]): void {
    const { context, palette } = this;
    const colors: Readonly<Record<ParticleKind, string>> = {
      dust: palette.dust,
      splinter: palette.crate,
      spark: palette.thread,
    };

    for (const { kind, x, y, strength } of particles) {
      context.fillStyle = colors[kind];
      context.globalAlpha = strength;

      if (kind === 'splinter') {
        context.fillRect(x - 0.14, y - 0.06, 0.28, 0.12);
      } else {
        fillCircle(context, x, y, 0.08 + 0.12 * (1 - strength));
      }
    }

    context.globalAlpha = 1;
  }

  /** Der Faden hinter den Flitzeschuhen: er wellt sich und wird nach hinten dünner. */
  private drawTrail(trail: readonly Point[]): void {
    const { context } = this;

    context.strokeStyle = this.palette.shoes;
    context.lineCap = 'round';

    for (let index = 1; index < trail.length; index++) {
      const from = trail[index - 1];
      const to = trail[index];

      if (from !== undefined && to !== undefined) {
        context.lineWidth = 0.2 * (index / trail.length);
        context.beginPath();
        context.moveTo(from.x, from.y - 0.3 + 0.12 * Math.sin(from.x * 3));
        context.lineTo(to.x, to.y - 0.3 + 0.12 * Math.sin(to.x * 3));
        context.stroke();
      }
    }
  }

  /** Ringe laufen auf die Figur zu, solange der Nadelmagnet zieht. */
  private drawMagnetField(state: PlatformerState, figure: Point, seconds: number): void {
    if (state.fallSteps > 0 || !isShown(state.powers, 'magnet')) {
      return;
    }

    const { context } = this;

    context.strokeStyle = this.palette.magnet;
    context.lineWidth = 0.07;

    for (const offset of [0, 0.5]) {
      const progress = 1 - ((seconds * 1.4 + offset) % 1);

      context.globalAlpha = 0.65 * (1 - progress);
      context.beginPath();
      context.arc(figure.x, figure.y - 0.7, 0.7 + 1.5 * progress, 0, FULL_TURN);
      context.stroke();
    }

    context.globalAlpha = 1;
  }

  /** Runde Blende um die Figur, wenn sie durch eine Tür geht. */
  private drawIris(frame: ProbeFrame, camera: PlatformerCamera): void {
    if (frame.iris === 0) {
      return;
    }

    const { context } = this;
    const { width, height } = context.canvas;
    const x = (frame.figure.x - camera.left) * this.tilePixels;
    const y = (frame.figure.y - 0.7 - camera.top) * this.tilePixels;

    context.fillStyle = this.palette.night;
    context.beginPath();
    context.rect(0, 0, width, height);
    context.arc(x, y, Math.hypot(width, height) * (1 - frame.iris), 0, FULL_TURN);
    context.fill('evenodd');
  }
}

function isBetween(x: number, bounds: Bounds): boolean {
  return x > bounds.left - 3 && x < bounds.right + 3;
}

function lightAt(cell: Cell, radius: number, strength: number): Light {
  return { x: cell.column + 0.5, y: cell.row + 0.5, radius, strength };
}
