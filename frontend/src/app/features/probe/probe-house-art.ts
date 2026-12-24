import { fillCircle } from '../events/platformer/item-art';
import { HouseLook } from './levels';
import { ColorName, ProbePalette } from './probe-palette';
import { variation } from './probe-surface';

/** Handschrift der Häuser: Wand, Dach, Fenster und Aufbauten. Alle Maße in Kacheln. */

type Facing = 'plaster' | 'brick' | 'timber' | 'stone' | 'plank';
type WindowShape = 'cross' | 'arch' | 'round' | 'shutter' | 'lattice' | 'tall';
type RoofPattern = 'scallop' | 'plank' | 'slate';
/** Was hinter der Dachkante aufragt. */
type Crown = 'gable' | 'stepGable' | 'dormers' | 'turret' | 'sawtooth' | 'none';

interface LookSpec {
  readonly wall: ColorName;
  readonly roof: ColorName;
  readonly trim: ColorName;
  readonly facing: Facing;
  readonly window: WindowShape;
  readonly pattern: RoofPattern;
  readonly crown: Crown;
  readonly hasBay: boolean;
  /** Neigung der Schornsteine, negativ nach links. */
  readonly lean: number;
}

export const LOOKS: Readonly<Record<HouseLook, LookSpec>> = {
  bakery: {
    wall: 'wallOchre',
    roof: 'roofRed',
    trim: 'trimCream',
    facing: 'plaster',
    window: 'arch',
    pattern: 'scallop',
    crown: 'gable',
    hasBay: true,
    lean: 0.22,
  },
  draper: {
    wall: 'wallPetrol',
    roof: 'roofPlum',
    trim: 'trimCream',
    facing: 'plank',
    window: 'shutter',
    pattern: 'slate',
    crown: 'dormers',
    hasBay: false,
    lean: -0.18,
  },
  theatre: {
    wall: 'wallBrick',
    roof: 'roofPetrol',
    trim: 'trimCream',
    facing: 'brick',
    window: 'round',
    pattern: 'scallop',
    crown: 'stepGable',
    hasBay: false,
    lean: 0.14,
  },
  merchant: {
    wall: 'wallSand',
    roof: 'roofBrown',
    trim: 'trimDark',
    facing: 'timber',
    window: 'lattice',
    pattern: 'plank',
    crown: 'turret',
    hasBay: true,
    lean: -0.26,
  },
  atelier: {
    wall: 'wallPlum',
    roof: 'roofMoss',
    trim: 'trimCream',
    facing: 'plaster',
    window: 'cross',
    pattern: 'scallop',
    crown: 'sawtooth',
    hasBay: false,
    lean: 0.3,
  },
  belltower: {
    wall: 'wallStone',
    roof: 'roofPetrol',
    trim: 'trimCream',
    facing: 'stone',
    window: 'tall',
    pattern: 'slate',
    crown: 'none',
    hasBay: false,
    lean: 0,
  },
  oldtown: {
    wall: 'wallRust',
    roof: 'roofSlate',
    trim: 'trimCream',
    facing: 'timber',
    window: 'cross',
    pattern: 'slate',
    crown: 'gable',
    hasBay: false,
    lean: -0.2,
  },
  dyer: {
    wall: 'wallPetrol',
    roof: 'roofRed',
    trim: 'trimCream',
    facing: 'plank',
    window: 'arch',
    pattern: 'plank',
    crown: 'none',
    hasBay: false,
    lean: 0.2,
  },
  well: {
    wall: 'wallRust',
    roof: 'roofMoss',
    trim: 'trimDark',
    facing: 'brick',
    window: 'cross',
    pattern: 'scallop',
    crown: 'none',
    hasBay: false,
    lean: -0.15,
  },
  tanner: {
    wall: 'wallSage',
    roof: 'roofBrown',
    trim: 'trimCream',
    facing: 'timber',
    window: 'shutter',
    pattern: 'slate',
    crown: 'none',
    hasBay: false,
    lean: 0.25,
  },
  steward: {
    wall: 'wallPlum',
    roof: 'roofPetrol',
    trim: 'trimCream',
    facing: 'stone',
    window: 'tall',
    pattern: 'scallop',
    crown: 'none',
    hasBay: false,
    lean: 0,
  },
};

/** Fenster stehen in diesem Raster an der Wand. */
const WINDOW_SPACING_X = 2.7;
const WINDOW_SPACING_Y = 2.5;
const ROOF_HEIGHT = 0.95;
const EAVES = 0.22;

export interface Rectangle {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface Center {
  readonly x: number;
  readonly y: number;
}

export class HouseArtist {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: ProbePalette,
  ) {}

  /** @param free Hier bleibt die Wand leer, dort kommt später das Fenster mit der winkenden Figur hin. */
  paintWall(look: HouseLook, wall: Rectangle, free: Center): void {
    const { context, palette } = this;
    const spec = LOOKS[look];

    context.fillStyle = palette[spec.wall];
    context.fillRect(wall.left, wall.top, wall.width, wall.height);
    this.paintFacing(spec, wall);

    // Nach unten wird es dunkler: so hebt sich die Dachkante ab, auf der man läuft.
    const shade = context.createLinearGradient(0, wall.top, 0, wall.top + wall.height);

    shade.addColorStop(0, transparent(palette.ink, 0));
    shade.addColorStop(1, transparent(palette.ink, 0.5));
    context.fillStyle = shade;
    context.fillRect(wall.left, wall.top, wall.width, wall.height);

    this.paintWindows(spec, wall, free);
  }

  /** Ein schmaler Block ist ein Schornstein, auf den man steigen kann. */
  paintChimney(chimney: Rectangle): void {
    const { context, palette } = this;

    context.fillStyle = palette.brick;
    context.fillRect(chimney.left, chimney.top, chimney.width, chimney.height);
    this.paintBricks(chimney, palette.brickDark, 0.8);
    context.fillStyle = palette.trimCream;
    context.fillRect(chimney.left - 0.1, chimney.top, chimney.width + 0.2, 0.2);
    context.fillStyle = palette.brickDark;
    context.fillRect(chimney.left - 0.06, chimney.top + 0.2, chimney.width + 0.12, 0.14);
  }

  /** Das Dach unter der Lauffläche: Ziegel, Überstand und eine helle Kante. */
  paintRoof(look: HouseLook, left: number, top: number, width: number): void {
    const { context, palette } = this;
    const { roof, pattern } = LOOKS[look];

    context.fillStyle = palette[roof];
    context.beginPath();
    context.moveTo(left - 0.04, top);
    context.lineTo(left + width + 0.04, top);
    context.lineTo(left + width + EAVES, top + ROOF_HEIGHT);
    context.lineTo(left - EAVES, top + ROOF_HEIGHT);
    context.fill();

    context.save();
    context.clip();
    this.paintRoofPattern(pattern, left - EAVES, top, width + 2 * EAVES);
    context.restore();

    context.fillStyle = transparent(palette.ink, 0.35);
    context.fillRect(left - EAVES, top + ROOF_HEIGHT, width + 2 * EAVES, 0.1);
    context.fillStyle = palette.trimCream;
    context.fillRect(left - 0.1, top, width + 0.2, 0.13);
  }

  /**
   * Aufbauten hinter der Dachkante. Sie sind gedämpft, damit niemand darauf springen will.
   *
   * @param growth Geflickte Stücke: so viel größer wird das Glasdach des Ateliers.
   */
  paintCrown(look: HouseLook, left: number, top: number, width: number, growth = 0): void {
    const spec = LOOKS[look];
    const { context } = this;

    context.save();

    switch (spec.crown) {
      case 'gable':
        this.paintGable(spec, left + width * 0.52, top, Math.min(width * 0.62, 7.5), 3.6);
        this.paintLeaningStack(left + width * 0.14, top, 2.3, spec.lean);
        this.paintLeaningStack(left + width * 0.9, top, 1.5, -spec.lean);
        break;
      case 'stepGable':
        this.paintStepGable(spec, left + width * 0.6, top, Math.min(width * 0.5, 7));
        this.paintLeaningStack(left + width * 0.22, top, 1.9, spec.lean);
        break;
      case 'dormers':
        for (const share of [0.2, 0.48, 0.82]) {
          this.paintDormer(spec, left + width * share, top, share === 0.48 ? 1.9 : 1.4);
        }

        this.paintLeaningStack(left + width * 0.65, top, 2.5, spec.lean);
        break;
      case 'turret':
        this.paintTurret(spec, left + width * 0.78, top);
        this.paintLeaningStack(left + width * 0.3, top, 1.7, spec.lean);
        break;
      case 'sawtooth':
        this.paintSawtooth(
          spec,
          left + width * (0.2 - 0.1 * growth),
          top,
          width * (0.6 + 0.2 * growth),
          growth,
        );
        this.paintLeaningStack(left + width * 0.92, top, 2.1, spec.lean);
        break;
      case 'none':
        break;
    }

    context.restore();
  }

  /** Eine Rückwand mit Giebel für Höfe: sie steht hinter dem Weg. */
  paintBackWall(look: HouseLook, wall: Rectangle, free: Center): void {
    const { context, palette } = this;
    const spec = LOOKS[look];
    const peak = wall.top - 2.2;

    context.fillStyle = palette[spec.roof];
    context.beginPath();
    context.moveTo(wall.left - 0.3, wall.top + 0.2);
    context.lineTo(wall.left + wall.width * 0.18, peak);
    context.lineTo(wall.left + wall.width * 0.82, peak);
    context.lineTo(wall.left + wall.width + 0.3, wall.top + 0.2);
    context.fill();
    this.paintLeaningStack(wall.left + wall.width * 0.3, peak + 0.1, 1.4, spec.lean);
    this.paintDormer(spec, wall.left + wall.width * 0.62, wall.top - 0.2, 1.7);
    this.paintWall(look, wall, free);
    context.fillStyle = transparent(palette.ink, 0.38);
    context.fillRect(wall.left, wall.top, wall.width, wall.height);
  }

  /** Ein Raum im Haus: dieselbe Wand wie außen, im Schatten. Davor hebt sich der Weg ab. */
  paintRoom(look: HouseLook, room: Rectangle, free: Center): void {
    const { context, palette } = this;
    const spec = LOOKS[look];

    context.fillStyle = palette[spec.wall];
    context.fillRect(room.left, room.top, room.width, room.height);
    this.paintFacing(spec, room);
    this.paintWindows(spec, room, free);
    context.fillStyle = transparent(palette.room, 0.72);
    context.fillRect(room.left, room.top, room.width, room.height);
  }

  /** Zahnrad eines stehengebliebenen Uhrwerks um die Achse bei `x` und `y`. */
  paintGear(x: number, y: number, radius: number): void {
    const { context, palette } = this;
    const teeth = Math.round(radius * 7);

    context.save();
    context.translate(x, y);
    context.fillStyle = palette.wallOchre;

    for (let index = 0; index < teeth; index++) {
      context.rotate((Math.PI * 2) / teeth);
      context.fillRect(-0.16, -radius - 0.22, 0.32, 0.5);
    }

    context.strokeStyle = palette.wallOchre;
    context.lineWidth = radius * 0.24;
    context.beginPath();
    context.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
    context.stroke();
    context.lineWidth = 0.22;
    context.beginPath();

    for (let index = 0; index < 3; index++) {
      const angle = (index * Math.PI) / 3;

      context.moveTo(-Math.cos(angle) * radius * 0.8, -Math.sin(angle) * radius * 0.8);
      context.lineTo(Math.cos(angle) * radius * 0.8, Math.sin(angle) * radius * 0.8);
    }

    context.stroke();
    fillCircle(context, 0, 0, radius * 0.22);
    context.restore();
  }

  /** Fenster eines Hauses, dunkel oder erleuchtet mit einer winkenden Figur. */
  paintGreetingWindow(center: Center, isLit: boolean, seconds: number): void {
    const { context, palette } = this;
    const { x, y } = center;

    if (isLit) {
      const halo = context.createRadialGradient(x, y, 0.4, x, y, 2.6);

      halo.addColorStop(0, transparent(palette.lampLit, 0.55));
      halo.addColorStop(1, transparent(palette.lampLit, 0));
      context.fillStyle = halo;
      context.fillRect(x - 2.6, y - 2.6, 5.2, 5.2);
    }

    context.fillStyle = palette.trimCream;
    context.beginPath();
    context.roundRect(x - 0.95, y - 1.05, 1.9, 2.05, [0.95, 0.95, 0.1, 0.1]);
    context.fill();
    context.fillStyle = isLit ? palette.lampLit : palette.windowDark;
    context.beginPath();
    context.roundRect(x - 0.78, y - 0.88, 1.56, 1.76, [0.78, 0.78, 0, 0]);
    context.fill();

    if (isLit) {
      this.paintWaver(x, y + 0.88, seconds);
    }

    context.fillStyle = palette.trimCream;
    context.fillRect(x - 1.1, y + 0.88, 2.2, 0.18);
  }

  /** Ein erleuchtetes Fenster ohne Figur, für jedes im Atelier geflickte Stück. */
  paintLitWindow(center: Center): void {
    const { context, palette } = this;
    const { x, y } = center;
    const halo = context.createRadialGradient(x, y, 0.3, x, y, 1.7);

    halo.addColorStop(0, transparent(palette.lampLit, 0.5));
    halo.addColorStop(1, transparent(palette.lampLit, 0));
    context.fillStyle = halo;
    context.fillRect(x - 1.7, y - 1.7, 3.4, 3.4);
    context.fillStyle = palette.trimCream;
    context.fillRect(x - 0.56, y - 0.66, 1.12, 1.32);
    context.fillStyle = palette.lampLit;
    context.fillRect(x - 0.46, y - 0.56, 0.92, 1.12);
    context.fillStyle = palette.trimCream;
    context.fillRect(x - 0.04, y - 0.56, 0.08, 1.12);
  }

  private paintWaver(x: number, feetY: number, seconds: number): void {
    const { context, palette } = this;
    const wave = 0.5 * Math.sin(seconds * 6);

    context.fillStyle = palette.ink;
    context.strokeStyle = palette.ink;
    context.lineCap = 'round';
    context.lineWidth = 0.15;
    fillCircle(context, x - 0.08, feetY - 0.92, 0.25);
    context.beginPath();
    context.roundRect(x - 0.4, feetY - 0.68, 0.64, 0.68, [0.3, 0.3, 0, 0]);
    context.fill();
    context.beginPath();
    context.moveTo(x + 0.16, feetY - 0.5);
    context.lineTo(x + 0.38 + 0.16 * wave, feetY - 1.05);
    context.stroke();
  }

  // ── Wand ───────────────────────────────────────────────────────────────────

  private paintFacing(spec: LookSpec, wall: Rectangle): void {
    const { palette } = this;

    switch (spec.facing) {
      case 'brick':
        this.paintBricks(wall, palette.ink, 0.22);
        break;
      case 'stone':
        this.paintStones(wall);
        break;
      case 'timber':
        this.paintTimber(wall);
        break;
      case 'plank':
        this.paintPlanks(wall);
        break;
      case 'plaster':
        this.paintPlaster(wall);
        break;
    }
  }

  private paintBricks(wall: Rectangle, color: string, alpha: number): void {
    const { context } = this;

    context.fillStyle = color;
    context.globalAlpha = alpha;

    for (let row = 0; row < wall.height * 3; row++) {
      const shift = row % 2 === 0 ? 0 : 0.35;

      for (let offset = shift; offset < wall.width - 0.2; offset += 0.7) {
        // Nur manche Steine: das wirkt gezeichnet statt gekachelt.
        if (variation(row * 31 + offset * 17 + wall.left) > 0.45) {
          const width = Math.min(0.5, wall.width - offset - 0.05);

          context.fillRect(wall.left + offset + 0.05, wall.top + row / 3 + 0.05, width, 0.2);
        }
      }
    }

    context.globalAlpha = 1;
  }

  private paintStones(wall: Rectangle): void {
    const { context, palette } = this;

    context.strokeStyle = palette.ink;
    context.lineWidth = 0.05;
    context.globalAlpha = 0.28;
    context.beginPath();

    for (let row = 0; row < wall.height; row++) {
      let offset = variation(row + wall.left) * 0.8;

      context.moveTo(wall.left, wall.top + row);
      context.lineTo(wall.left + wall.width, wall.top + row);

      while (offset < wall.width) {
        context.moveTo(wall.left + offset, wall.top + row);
        context.lineTo(wall.left + offset, Math.min(wall.top + row + 1, wall.top + wall.height));
        offset += 1.1 + variation(row * 7 + offset) * 0.9;
      }
    }

    context.stroke();
    context.globalAlpha = 1;
  }

  private paintTimber(wall: Rectangle): void {
    if (wall.width < 3) {
      return;
    }

    const { context, palette } = this;
    const count = Math.max(Math.round(wall.width / WINDOW_SPACING_X), 1);
    const spacing = wall.width / count;

    context.strokeStyle = palette.trimDark;
    context.lineWidth = 0.17;
    context.beginPath();

    for (let index = 0; index <= count; index++) {
      const x = wall.left + index * spacing;

      context.moveTo(x, wall.top);
      context.lineTo(x, wall.top + wall.height);

      if (index < count && index % 2 === 0) {
        context.moveTo(x, wall.top + 1);
        context.lineTo(x + spacing * 0.3, wall.top + WINDOW_SPACING_Y + 0.4);
      } else if (index < count) {
        context.moveTo(x + spacing, wall.top + 1);
        context.lineTo(x + spacing * 0.7, wall.top + WINDOW_SPACING_Y + 0.4);
      }
    }

    for (let y = wall.top + 1; y < wall.top + wall.height; y += WINDOW_SPACING_Y) {
      context.moveTo(wall.left, y);
      context.lineTo(wall.left + wall.width, y);
    }

    context.stroke();
  }

  private paintPlanks(wall: Rectangle): void {
    const { context, palette } = this;

    context.strokeStyle = palette.ink;
    context.lineWidth = 0.045;
    context.globalAlpha = 0.3;
    context.beginPath();

    for (let offset = 0.45; offset < wall.width; offset += 0.45) {
      context.moveTo(wall.left + offset, wall.top);
      context.lineTo(wall.left + offset, wall.top + wall.height);
    }

    context.stroke();
    context.globalAlpha = 1;
  }

  /** Abgeplatzter Putz, darunter schauen Ziegel hervor. */
  private paintPlaster(wall: Rectangle): void {
    const { context, palette } = this;

    for (let index = 0; index < wall.width / 5; index++) {
      const x = wall.left + (index + 0.2 + variation(index + wall.left) * 0.6) * 5;
      const y = wall.top + 1.4 + variation(index * 3 + 1) * Math.max(wall.height - 2.6, 0);

      if (x + 0.9 < wall.left + wall.width && y + 0.7 < wall.top + wall.height) {
        context.save();
        context.beginPath();
        context.ellipse(x, y, 0.8, 0.42, 0.2, 0, Math.PI * 2);
        context.fillStyle = palette.brick;
        context.fill();
        context.clip();
        this.paintBricks(
          { left: x - 0.9, top: y - 0.5, width: 1.8, height: 1 },
          palette.brickDark,
          0.7,
        );
        context.restore();
      }
    }
  }

  // ── Fenster ────────────────────────────────────────────────────────────────

  private paintWindows(spec: LookSpec, wall: Rectangle, free: Center): void {
    if (wall.width < 3 || wall.height < 3) {
      return;
    }

    const count = Math.floor((wall.width - 0.8) / WINDOW_SPACING_X);
    const margin = (wall.width - count * WINDOW_SPACING_X) / 2;

    for (let y = wall.top + 2.35; y < wall.top + wall.height - 0.7; y += WINDOW_SPACING_Y) {
      for (let index = 0; index < count; index++) {
        const x = wall.left + margin + (index + 0.5) * WINDOW_SPACING_X;
        const isFree = Math.abs(x - free.x) < 2 && Math.abs(y - free.y) < 2.2;

        if (!isFree) {
          const isBay = spec.hasBay && index % 3 === 1 && y < wall.top + 3;

          this.paintWindow(spec, x, y, isBay);
        }
      }
    }
  }

  private paintWindow(spec: LookSpec, x: number, y: number, isBay: boolean): void {
    if (isBay) {
      this.paintBay(spec, x, y);

      return;
    }

    const { context, palette } = this;
    const trim = palette[spec.trim];

    context.fillStyle = trim;
    context.beginPath();
    outlineWindow(context, spec.window, x, y, 0.1);
    context.fill();
    context.fillStyle = palette.windowDark;
    context.beginPath();
    outlineWindow(context, spec.window, x, y, 0);
    context.fill();
    this.paintBars(spec.window, x, y, trim);
    this.paintSill(spec, x, y);
  }

  private paintBars(shape: WindowShape, x: number, y: number, color: string): void {
    const { context } = this;

    context.strokeStyle = color;
    context.lineWidth = 0.07;
    context.beginPath();

    if (shape === 'lattice') {
      for (const offset of [-0.35, 0, 0.35]) {
        context.moveTo(x + offset - 0.2, y - 0.5);
        context.lineTo(x + offset + 0.2, y + 0.5);
        context.moveTo(x + offset + 0.2, y - 0.5);
        context.lineTo(x + offset - 0.2, y + 0.5);
      }
    } else {
      context.moveTo(x, y - 0.55);
      context.lineTo(x, y + 0.55);
      context.moveTo(x - (shape === 'tall' ? 0.26 : 0.44), y - 0.02);
      context.lineTo(x + (shape === 'tall' ? 0.26 : 0.44), y - 0.02);
    }

    context.stroke();
  }

  private paintSill(spec: LookSpec, x: number, y: number): void {
    const { context, palette } = this;

    if (spec.window === 'round') {
      return;
    }

    context.fillStyle = palette[spec.trim];
    context.fillRect(x - 0.62, y + 0.56, 1.24, 0.12);

    if (spec.window === 'shutter') {
      context.fillStyle = palette[spec.roof];
      context.fillRect(x - 0.92, y - 0.58, 0.36, 1.14);
      context.fillRect(x + 0.56, y - 0.58, 0.36, 1.14);
    }

    // Blumenkästen, aber nicht an jedem Fenster.
    if (variation(x * 5 + y) > 0.55) {
      context.fillStyle = palette.wallSage;

      for (const offset of [-0.4, -0.15, 0.12, 0.38]) {
        fillCircle(context, x + offset, y + 0.5, 0.17);
      }

      context.fillStyle = palette.button;
      fillCircle(context, x - 0.25, y + 0.42, 0.09);
      fillCircle(context, x + 0.26, y + 0.4, 0.09);
    }
  }

  /** Ein Erker: er steht vor der Wand und hat ein eigenes Dach. */
  private paintBay(spec: LookSpec, x: number, y: number): void {
    const { context, palette } = this;

    context.fillStyle = transparent(palette.ink, 0.3);
    context.fillRect(x - 1.1, y - 0.8, 2.4, 1.9);
    context.fillStyle = palette[spec.wall];
    context.fillRect(x - 1.15, y - 0.8, 2.3, 1.75);
    context.fillStyle = palette[spec.roof];
    context.beginPath();
    context.moveTo(x - 1.35, y - 0.75);
    context.lineTo(x - 0.8, y - 1.3);
    context.lineTo(x + 0.8, y - 1.3);
    context.lineTo(x + 1.35, y - 0.75);
    context.fill();
    context.beginPath();
    context.moveTo(x - 1.15, y + 0.95);
    context.lineTo(x + 1.15, y + 0.95);
    context.lineTo(x + 0.5, y + 1.35);
    context.lineTo(x - 0.5, y + 1.35);
    context.fill();

    for (const offset of [-0.62, 0.02, 0.66]) {
      context.fillStyle = palette[spec.trim];
      context.fillRect(x + offset - 0.31, y - 0.6, 0.58, 1.25);
      context.fillStyle = palette.windowDark;
      context.fillRect(x + offset - 0.24, y - 0.53, 0.44, 1.11);
    }
  }

  // ── Dach und Aufbauten ─────────────────────────────────────────────────────

  private paintRoofPattern(pattern: RoofPattern, left: number, top: number, width: number): void {
    const { context, palette } = this;

    context.strokeStyle = palette.ink;
    context.lineWidth = 0.06;
    context.globalAlpha = 0.4;
    context.beginPath();

    for (let row = 0; row < 3; row++) {
      const y = top + 0.2 + row * 0.28;
      const shift = row % 2 === 0 ? 0 : 0.25;

      if (pattern === 'plank') {
        context.moveTo(left, y + 0.1);
        context.lineTo(left + width, y + 0.1);
        continue;
      }

      for (let offset = -shift; offset < width; offset += 0.5) {
        if (pattern === 'scallop') {
          context.moveTo(left + offset + 0.5, y);
          context.arc(left + offset + 0.25, y, 0.25, 0, Math.PI);
        } else {
          context.rect(left + offset, y - 0.14, 0.5, 0.28);
        }
      }
    }

    context.stroke();
    context.globalAlpha = 1;
  }

  private fillBehind(color: string): void {
    const { context, palette } = this;

    context.fillStyle = color;
    context.fill();
    context.fillStyle = transparent(palette.ink, 0.34);
    context.fill();
  }

  private paintGable(
    spec: LookSpec,
    centerX: number,
    baseY: number,
    width: number,
    height: number,
  ): void {
    const { context, palette } = this;
    const half = width / 2;

    context.beginPath();
    context.moveTo(centerX - half - 0.3, baseY);
    context.lineTo(centerX - 0.3, baseY - height);
    context.lineTo(centerX + 0.3, baseY - height);
    context.lineTo(centerX + half + 0.3, baseY);
    this.fillBehind(palette[spec.roof]);
    context.beginPath();
    context.moveTo(centerX - half + 0.4, baseY);
    context.lineTo(centerX, baseY - height + 0.75);
    context.lineTo(centerX + half - 0.4, baseY);
    this.fillBehind(palette[spec.wall]);
    this.paintBackWindow(centerX, baseY - height * 0.36, 0.5);
  }

  private paintStepGable(spec: LookSpec, centerX: number, baseY: number, width: number): void {
    const { context, palette } = this;
    const steps = 4;
    const stepWidth = width / 2 / steps;

    context.beginPath();
    context.moveTo(centerX - width / 2, baseY);

    for (let step = 1; step <= steps; step++) {
      context.lineTo(centerX - width / 2 + (step - 1) * stepWidth, baseY - step * 0.9);
      context.lineTo(centerX - width / 2 + step * stepWidth, baseY - step * 0.9);
    }

    for (let step = steps; step >= 1; step--) {
      context.lineTo(centerX + width / 2 - step * stepWidth, baseY - step * 0.9);
      context.lineTo(centerX + width / 2 - (step - 1) * stepWidth, baseY - step * 0.9);
    }

    context.lineTo(centerX + width / 2, baseY);
    this.fillBehind(palette[spec.wall]);
    this.paintBackWindow(centerX, baseY - 2.3, 0.62);
    this.paintBackWindow(centerX - 1.3, baseY - 0.9, 0.36);
    this.paintBackWindow(centerX + 1.3, baseY - 0.9, 0.36);
  }

  private paintDormer(spec: LookSpec, centerX: number, baseY: number, height: number): void {
    const { context, palette } = this;

    context.beginPath();
    context.rect(centerX - 0.7, baseY - height, 1.4, height);
    this.fillBehind(palette[spec.wall]);
    context.beginPath();
    context.moveTo(centerX - 1.05, baseY - height + 0.1);
    context.lineTo(centerX, baseY - height - 0.85);
    context.lineTo(centerX + 1.05, baseY - height + 0.1);
    this.fillBehind(palette[spec.roof]);
    this.paintBackWindow(centerX, baseY - height * 0.55, 0.38);
  }

  private paintTurret(spec: LookSpec, centerX: number, baseY: number): void {
    const { context, palette } = this;

    context.beginPath();
    context.rect(centerX - 1.1, baseY - 3.4, 2.2, 3.4);
    this.fillBehind(palette[spec.wall]);
    context.beginPath();
    context.moveTo(centerX - 1.5, baseY - 3.3);
    context.quadraticCurveTo(centerX - 0.35, baseY - 4.4, centerX, baseY - 6.2);
    context.quadraticCurveTo(centerX + 0.35, baseY - 4.4, centerX + 1.5, baseY - 3.3);
    this.fillBehind(palette[spec.roof]);
    this.paintBackWindow(centerX, baseY - 2, 0.45);
  }

  /** Glasdach wie auf einem Künstleratelier. */
  private paintSawtooth(
    spec: LookSpec,
    left: number,
    baseY: number,
    width: number,
    growth: number,
  ): void {
    const { context, palette } = this;
    const count = Math.max(Math.round(width / 2.4), 1);
    const tooth = width / count;
    const height = 1.9 + 0.8 * growth;

    for (let index = 0; index < count; index++) {
      const x = left + index * tooth;

      context.beginPath();
      context.moveTo(x, baseY);
      context.lineTo(x + tooth * 0.25, baseY - height);
      context.lineTo(x + tooth, baseY - 0.4);
      context.lineTo(x + tooth, baseY);
      this.fillBehind(palette[spec.roof]);
      context.fillStyle = transparent(palette.lampLit, 0.4);
      context.beginPath();
      context.moveTo(x + 0.16, baseY - 0.3);
      context.lineTo(x + tooth * 0.25, baseY - height + 0.35);
      context.lineTo(x + tooth * 0.4, baseY - height + 0.55);
      context.lineTo(x + tooth * 0.34, baseY - 0.3);
      context.fill();
    }
  }

  private paintLeaningStack(x: number, baseY: number, height: number, lean: number): void {
    const { context, palette } = this;

    context.beginPath();
    context.moveTo(x - 0.4, baseY);
    context.lineTo(x - 0.34 + lean, baseY - height);
    context.lineTo(x + 0.34 + lean, baseY - height);
    context.lineTo(x + 0.4, baseY);
    this.fillBehind(palette.brick);
    context.beginPath();
    context.rect(x - 0.48 + lean, baseY - height - 0.16, 0.96, 0.24);
    this.fillBehind(palette.trimCream);
    context.beginPath();
    context.rect(x - 0.16 + lean, baseY - height - 0.55, 0.32, 0.4);
    this.fillBehind(palette.brickDark);
  }

  private paintBackWindow(x: number, y: number, radius: number): void {
    const { context, palette } = this;

    context.fillStyle = transparent(palette.trimCream, 0.55);
    fillCircle(context, x, y, radius + 0.1);
    context.fillStyle = palette.windowDark;
    fillCircle(context, x, y, radius);
  }
}

/** @param grow So viel größer als das Glas, für den Rahmen. */
function outlineWindow(
  context: CanvasRenderingContext2D,
  shape: WindowShape,
  x: number,
  y: number,
  grow: number,
): void {
  const half = (shape === 'tall' ? 0.28 : 0.46) + grow;
  const height = 1.1 + 2 * grow;
  const top = y - 0.55 - grow;

  if (shape === 'round') {
    context.arc(x, y, 0.56 + grow, 0, Math.PI * 2);
  } else if (shape === 'arch' || shape === 'tall') {
    context.roundRect(x - half, top, half * 2, height, [half, half, 0, 0]);
  } else {
    context.rect(x - half, top, half * 2, height);
  }
}

/** Mischt eine Farbe der Palette (`#rrggbb`) mit Durchsichtigkeit. */
export function transparent(color: string, alpha: number): string {
  const share = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0');

  return `${color}${share}`;
}
