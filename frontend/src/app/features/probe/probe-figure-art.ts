import { BODY_HEIGHT } from '../events/platformer/body';
import { Bridge, pointOnBridge } from '../events/platformer/bridge';
import { CRITTER_SIZE, CritterState } from '../events/platformer/critters';
import { PowerKind } from '../events/platformer/level';
import { FALL_STEPS, PlatformerState } from '../events/platformer/physics';
import { ProbeArt, paintSprite } from './probe-art';
import { Point, ProbeEffects } from './probe-effects';
import { transparent } from './probe-house-art';
import { fillCircle } from './probe-item-art';
import { ProbePalette } from './probe-palette';
import { RomyFrame, RomyPose } from './probe-pose';

/** Romy, Zwirn und die Schnittlinge, als Bild oder als einfache Form. Alle Maße in Kacheln. */

const FULL_TURN = Math.PI * 2;
/** So hoch steht Romy als Bild, Haare eingerechnet. Die Trefferfläche bleibt kleiner. */
const ROMY_IMAGE_HEIGHT = 1.85;
const ZWIRN_IMAGE_HEIGHT = 0.8;
const CRITTER_IMAGE_HEIGHT = 0.85;
/** Schrittlänge der Beine je gelaufener Kachel. */
const STRIDE = 3.4;
/** So lange vor dem Ende blinkt eine Wirkung. */
const ENDING_STEPS = 120;
const BLINK_STEPS = 8;
const BRIDGE_SEGMENTS = 28;

/** Ist eine Wirkung gerade zu sehen? Kurz vor dem Ende blinkt sie. */
export function isShown(state: PlatformerState, power: PowerKind): boolean {
  const rest = state.powers[power];

  return rest > ENDING_STEPS || Math.floor(rest / BLINK_STEPS) % 2 === 1;
}

export class FigureArtist {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly palette: ProbePalette,
    private readonly isMotionReduced: boolean,
    private readonly art: ProbeArt,
  ) {}

  /** @param figure Gemittelte Lage zwischen zwei Rechenschritten. */
  paintRomy(state: PlatformerState, figure: Point, pose: RomyPose, effects: ProbeEffects): void {
    const size = this.romySize(state.fallSteps) * effects.size;
    const stretch = effects.stretch * pose.stretch;

    if (size === 0) {
      return;
    }

    const { context } = this;

    context.save();
    context.translate(figure.x, figure.y + pose.lift * size);
    // Was in der Höhe dazukommt, geht in der Breite ab — die Figur behält ihr Volumen.
    context.scale((state.facing * size) / stretch, size * stretch);
    context.rotate(pose.tilt);
    // Mit dem Riesenknopf blinkt sie, kurz bevor sie wieder schrumpft.
    context.globalAlpha = state.isBig && !isShown(state, 'giant') ? 0.55 : 1;

    if (state.isGliding) {
      this.paintUmbrella();
    }

    if (!this.paintRomyImage(pose.frame)) {
      this.paintLegs(state, figure.x);
      this.paintUpperBody(state, pose.frame === 'blink');
    }

    if (state.skills.hasLantern) {
      this.paintLantern(state);
    }

    context.restore();
  }

  /**
   * Alle Bilder von Romy haben denselben Maßstab wie das Standbild, sitzend ist sie also kleiner.
   * Fehlt eine Haltung, gilt das Standbild.
   */
  private paintRomyImage(frame: RomyFrame): boolean {
    const stand = this.art.image('romy.stand');

    if (stand === null) {
      return false;
    }

    const image = this.art.image(`romy.${frame}`) ?? stand;
    const height = (ROMY_IMAGE_HEIGHT * image.naturalHeight) / stand.naturalHeight;

    paintSprite(this.context, image, 0, 0, height);

    return true;
  }

  /** Ein kleiner Garndrache mit zwei ungleichen Knopfaugen, er fliegt hinter Romy her. */
  paintZwirn(position: Point, facing: -1 | 1, seconds: number): void {
    const { context, palette } = this;
    const flap = 0.12 * Math.sin(seconds * 9);

    context.save();
    context.translate(position.x, position.y + 0.06 * Math.sin(seconds * 3));
    context.scale(facing, 1);

    const image = this.art.image('zwirn');

    if (image !== null) {
      paintSprite(context, image, 0, ZWIRN_IMAGE_HEIGHT / 2, ZWIRN_IMAGE_HEIGHT);
      context.restore();

      return;
    }

    context.strokeStyle = palette.yarn;
    context.lineCap = 'round';
    context.lineWidth = 0.1;
    context.beginPath();
    context.moveTo(-0.16, 0.08);
    context.bezierCurveTo(-0.5, 0.3, -0.55, -0.12, -0.78, 0.1);
    context.stroke();

    context.fillStyle = palette.thread;
    context.beginPath();
    context.moveTo(-0.12, -0.06);
    context.quadraticCurveTo(-0.38, -0.42 - flap, -0.44, -0.12 - flap);
    context.quadraticCurveTo(-0.28, -0.1, -0.06, 0.08);
    context.fill();

    context.fillStyle = palette.yarn;
    fillCircle(context, 0, 0, 0.24);
    fillCircle(context, 0.2, -0.05, 0.13);
    context.strokeStyle = transparent(palette.ink, 0.35);
    context.lineWidth = 0.035;
    context.beginPath();
    context.arc(-0.08, 0.02, 0.17, -1, 1.2);
    context.moveTo(0.02, 0.2);
    context.arc(0, 0.1, 0.15, 1.2, 3.3);
    context.stroke();

    context.fillStyle = palette.trimCream;
    fillCircle(context, 0.02, -0.13, 0.09);
    fillCircle(context, 0.2, -0.13, 0.065);
    context.fillStyle = palette.ink;
    fillCircle(context, 0.04, -0.13, 0.035);
    fillCircle(context, 0.215, -0.13, 0.03);
    context.restore();
  }

  /** Zwirn hat sich als Faden gespannt, der Kopf wartet am Ende. */
  paintBridge(bridge: Bridge, seconds: number): void {
    const { context, palette } = this;

    for (const [color, width, shift] of [
      [palette.yarn, 0.2, 0],
      [palette.thread, 0.07, 0.03],
    ] as const) {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.lineCap = 'round';
      context.beginPath();

      for (let index = 0; index <= BRIDGE_SEGMENTS; index++) {
        const { x, y } = pointOnBridge(bridge, index / BRIDGE_SEGMENTS);

        context.lineTo(x, y + 0.1 + shift);
      }

      context.stroke();
    }

    const direction = bridge.direction === 1 ? -1 : 1;

    this.paintZwirn({ x: bridge.to.x, y: bridge.to.y - 0.35 }, direction, seconds);
  }

  /** Ein Papierschnipsel auf zwei Beinen, nach einem Tritt liegt er flach da. */
  paintCritter(critter: CritterState, seconds: number): void {
    const { context, palette } = this;
    const half = CRITTER_SIZE / 2;
    const image = this.art.image('critter');

    if (image !== null) {
      const isFolded = critter.foldedSteps > 0;

      context.save();
      context.translate(critter.x, critter.y);
      // Zusammengefaltet liegt derselbe Schnittling flach am Boden.
      context.scale(critter.direction, isFolded ? 0.18 : 1);
      context.rotate(isFolded ? 0 : 0.08 * Math.sin(seconds * 14));
      paintSprite(context, image, 0, 0, CRITTER_IMAGE_HEIGHT);
      context.restore();

      if (critter.carriesLight) {
        this.paintCandle(critter.x, critter.y - (isFolded ? 0.2 : CRITTER_IMAGE_HEIGHT + 0.1));
      }

      return;
    }

    context.fillStyle = palette.critter;

    if (critter.foldedSteps > 0) {
      context.fillRect(critter.x - 0.45, critter.y - 0.12, 0.9, 0.12);

      if (critter.carriesLight) {
        this.paintCandle(critter.x, critter.y - 0.2);
      }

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
    fillCircle(context, critter.x + critter.direction * 0.04 - 0.11, critter.y - 0.38, 0.05);
    fillCircle(context, critter.x + critter.direction * 0.04 + 0.11, critter.y - 0.38, 0.05);

    if (critter.carriesLight) {
      this.paintCandle(critter.x, critter.y - CRITTER_SIZE - 0.12);
    }
  }

  /** Sein Licht hat die Farbe des Dunkelglases, das es fest macht. */
  private paintCandle(x: number, y: number): void {
    const { context, palette } = this;

    context.fillStyle = transparent(palette.glass, 0.3);
    fillCircle(context, x, y, 0.42);
    context.fillStyle = palette.glass;
    fillCircle(context, x, y, 0.17);
  }

  /** Beim Sturz schrumpft die Figur weg, bei reduzierter Bewegung ist sie sofort weg. */
  private romySize(fallSteps: number): number {
    if (fallSteps === 0) {
      return 1;
    }

    if (this.isMotionReduced) {
      return 0;
    }

    return Math.max(fallSteps / FALL_STEPS - 0.2, 0);
  }

  /** Geflickt und ein wenig schief. */
  private paintUmbrella(): void {
    const { context, palette } = this;

    context.save();
    context.translate(0.18, -0.9);
    context.rotate(0.07);
    context.strokeStyle = palette.trimDark;
    context.lineWidth = 0.07;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, -1.25);
    context.stroke();

    context.fillStyle = palette.umbrella;
    context.beginPath();
    context.moveTo(-1.05, -0.9);
    context.quadraticCurveTo(-0.85, -1.75, 0, -1.8);
    context.quadraticCurveTo(0.85, -1.75, 1.05, -0.9);

    for (const x of [0.52, 0, -0.52, -1.05]) {
      context.quadraticCurveTo(x + 0.26, -1.08, x, -0.9);
    }

    context.fill();
    context.fillStyle = palette.umbrellaPatch;
    context.beginPath();
    context.roundRect(0.18, -1.52, 0.42, 0.34, 0.06);
    context.fill();
    context.strokeStyle = palette.trimCream;
    context.lineWidth = 0.035;
    context.setLineDash([0.08, 0.06]);
    context.strokeRect(0.22, -1.48, 0.34, 0.26);
    context.setLineDash([]);
    context.restore();
  }

  private paintLantern(state: PlatformerState): void {
    const { context, palette } = this;
    const swing = state.isGrounded ? 0.05 * Math.sin(state.x * STRIDE) : 0.08;
    const x = 0.36 + swing;

    context.fillStyle = transparent(palette.lampLit, 0.35);
    fillCircle(context, x, -0.42, 0.34);
    context.strokeStyle = palette.ink;
    context.lineWidth = 0.05;
    context.beginPath();
    context.arc(x, -0.6, 0.09, Math.PI, FULL_TURN);
    context.stroke();
    context.fillStyle = palette.ink;
    context.fillRect(x - 0.13, -0.6, 0.26, 0.07);
    context.fillRect(x - 0.13, -0.3, 0.26, 0.07);
    context.fillStyle = palette.lampLit;
    context.fillRect(x - 0.1, -0.54, 0.2, 0.25);
  }

  private paintLegs(state: PlatformerState, x: number): void {
    const { context, palette } = this;
    let swing = 0.16;

    if (state.isGrounded) {
      swing = 0;

      if (Math.abs(state.velocityX) > 0.5) {
        swing = 0.22 * Math.sin(x * STRIDE);
      }
    }

    context.strokeStyle = palette.ink;
    context.lineWidth = 0.15;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-0.1, -0.4);
    context.lineTo(-0.1 - swing, -0.08);
    context.moveTo(0.1, -0.4);
    context.lineTo(0.1 + swing, -0.08);
    context.stroke();

    context.fillStyle = isShown(state, 'shoes') ? palette.shoes : palette.metal;

    for (const footX of [-0.1 - swing, 0.1 + swing]) {
      context.beginPath();
      context.roundRect(footX - 0.1, -0.16, 0.28, 0.16, 0.07);
      context.fill();
    }
  }

  private paintUpperBody(state: PlatformerState, isBlinking: boolean): void {
    const { context, palette } = this;

    context.fillStyle = palette.coat;
    context.beginPath();
    context.moveTo(-0.2, -0.88);
    context.lineTo(0.2, -0.88);
    context.lineTo(0.34, -0.3);
    context.lineTo(-0.34, -0.3);
    context.fill();

    // Der Arm schwingt gegen die Beine, im Sprung zeigt er nach oben.
    const armSwing = state.isGrounded ? 0.16 * Math.sin(state.x * STRIDE) : 0.22;
    const handY = state.isGrounded ? -0.46 : -0.92;

    context.strokeStyle = palette.sleeve;
    context.lineWidth = 0.15;
    context.beginPath();
    context.moveTo(0, -0.76);
    context.lineTo(armSwing, handY);
    context.stroke();

    context.fillStyle = palette.hair;
    fillCircle(context, -0.08, -1.12, 0.31);
    fillCircle(context, -0.32, -1.02, 0.13);
    context.fillStyle = palette.skin;
    fillCircle(context, 0.06, -1.06, 0.23);
    context.fillStyle = palette.ink;

    if (isBlinking) {
      context.fillRect(0.1, -1.09, 0.1, 0.02);
    } else {
      fillCircle(context, 0.15, -1.08, 0.04);
    }

    context.fillStyle = palette.hair;
    context.beginPath();
    context.arc(0, -BODY_HEIGHT + 0.27, 0.27, Math.PI, FULL_TURN);
    context.fill();
    context.fillStyle = palette.scarf;
    context.fillRect(-0.24, -0.9, 0.46, 0.11);
  }
}
