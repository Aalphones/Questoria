import { BODY_HEIGHT } from './body';
import { Bridge, pointOnBridge } from './bridge';
import { ClimbColors } from './climb-colors';
import { ClimbLook } from './climb-look';
import { CRITTER_SIZE, CritterState } from './critters';
import { PlatformerEffects, Point } from './effects';
import { fillCircle } from './item-art';
import { LookImages } from './look-images';
import { FALL_STEPS, PlatformerState } from './physics';
import { HeroFrames, HeroPose, heroPose } from './pose';
import { isShown } from './powers';
import { Sprites, paintSprite } from './sprites';

/** Spielfigur, Begleiter und Schnittlinge, als Bild oder als einfache Form. Alle Maße in Kacheln. */

const FULL_TURN = Math.PI * 2;
/** So hoch steht die Figur als Bild, Haare eingerechnet. Die Trefferfläche bleibt kleiner. */
const HERO_IMAGE_HEIGHT = 1.85;
const COMPANION_HEIGHT = 0.8;
const CRITTER_IMAGE_HEIGHT = 0.85;
/** Schrittlänge der Beine je gelaufener Kachel. */
const STRIDE = 3.4;
const BRIDGE_SEGMENTS = 28;

export class FigureArtist {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly colors: ClimbColors,
    private readonly look: ClimbLook,
    private readonly images: LookImages,
    private readonly sprites: Sprites,
    private readonly isMotionReduced: boolean,
  ) {}

  /** @param figure Gemittelte Lage zwischen zwei Rechenschritten. */
  paintHero(
    state: PlatformerState,
    figure: Point,
    effects: PlatformerEffects,
    seconds: number,
    landing = false,
  ): void {
    const { context } = this;
    const size = this.heroSize(state.fallSteps) * effects.size;

    if (size === 0) {
      return;
    }

    const standing = this.standingImage();
    const { stride, jump, landing: landingUrl } = this.look.hero;
    const frames: HeroFrames = {
      runCount: this.runImages().length,
      stride,
      hasJump: this.images.image(jump) !== null,
      hasLanding: this.images.image(landingUrl ?? null) !== null,
    };
    let pose = heroPose(state, frames, figure.x, seconds, this.isMotionReduced, landing);

    if (standing === null) {
      // Die gezeichnete Form bewegt ihre Beine selbst.
      pose = { ...pose, stretch: 1, lift: 0, tilt: 0 };
    }

    const physicalStretch = pose.frame === 'landing' && standing !== null ? 1 : standing === null ? effects.stretch : 1 + (effects.stretch - 1) * 0.25;
    const stretch = physicalStretch * pose.stretch;

    context.save();
    context.translate(figure.x, figure.y + pose.lift * size);
    // Was in der Höhe dazukommt, geht in der Breite ab: die Figur behält ihr Volumen.
    context.scale((state.facing * size) / stretch, size * stretch);
    context.rotate(pose.tilt);
    // Mit dem Riesenknopf blinkt sie, kurz bevor sie wieder schrumpft.
    context.globalAlpha = state.isBig && !isShown(state.powers, 'giant') ? 0.55 : 1;

    if (state.isGliding) {
      this.paintUmbrella();
    }

    if (standing === null) {
      this.paintLegs(state, figure.x);
      this.paintUpperBody(state, figure.x);
    } else {
      this.paintHeroImage(standing, pose);
    }

    if (state.skills.hasLantern) {
      this.paintLantern(state);
    }

    context.restore();
  }

  /** Schwebt neben der Figur. Ohne Bild ist er ein kleines Knäuel mit Augen. */
  paintCompanion(position: Point, facing: -1 | 1, seconds: number): void {
    const { context, colors } = this;
    const sprite = this.sprites.trimmed(this.look.companion, COMPANION_HEIGHT);

    context.save();
    context.translate(position.x, position.y + 0.06 * Math.sin(seconds * 3));
    context.scale(facing, 1);

    if (sprite !== null) {
      paintSprite(context, sprite, 0, COMPANION_HEIGHT / 2);
      context.restore();

      return;
    }

    context.strokeStyle = colors.thread;
    context.lineCap = 'round';
    context.lineWidth = 0.1;
    context.beginPath();
    context.moveTo(-0.16, 0.08);
    context.bezierCurveTo(-0.5, 0.3, -0.55, -0.12, -0.78, 0.1);
    context.stroke();
    context.fillStyle = colors.thread;
    fillCircle(context, 0, 0, 0.26);
    context.fillStyle = colors.ink;
    fillCircle(context, 0.02, -0.06, 0.05);
    fillCircle(context, 0.17, -0.06, 0.04);
    context.restore();
  }

  /** Der Begleiter hat sich als Faden gespannt, sein Kopf wartet am Ende. */
  paintBridge(bridge: Bridge, seconds: number): void {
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

    if (this.look.companion !== null) {
      const { x, y } = bridge.to;

      this.paintCompanion({ x, y: y - 0.35 }, bridge.direction === 1 ? -1 : 1, seconds);
    }
  }

  /** Nach einem Tritt liegt er flach da. */
  paintCritter(critter: CritterState, seconds: number): void {
    const { context } = this;
    const sprite = this.sprites.trimmed(this.look.tiles.get('critter'), CRITTER_IMAGE_HEIGHT);
    const height = sprite?.height ?? CRITTER_SIZE;
    const isFolded = critter.foldedSteps > 0;

    if (sprite === null) {
      this.paintCritterShape(critter, seconds);
    } else {
      context.save();
      context.translate(critter.x, critter.y);
      context.scale(critter.direction, isFolded ? 0.18 : 1);
      context.rotate(isFolded ? 0 : 0.08 * Math.sin(seconds * 14));
      paintSprite(context, sprite, 0, 0);
      context.restore();
    }

    if (critter.carriesLight) {
      this.paintCandle(critter.x, critter.y - (isFolded ? 0.2 : height + 0.1));
    }
  }

  /** Fehlt das Standbild, gibt das erste andere Bild den Maßstab vor. */
  private standingImage(): HTMLImageElement | null {
    const { idle, jump } = this.look.hero;

    return this.images.image(idle) ?? this.runImages()[0] ?? this.images.image(jump);
  }

  private runImages(): readonly HTMLImageElement[] {
    return this.look.hero.run
      .map((url: string) => this.images.image(url))
      .filter((image: HTMLImageElement | null): image is HTMLImageElement => image !== null);
  }

  /** Alle Bilder haben den Maßstab und die Fußlinie des Standbilds, sonst zuckte die Figur. */
  private paintHeroImage(standing: HTMLImageElement, { frame, runIndex }: HeroPose): void {
    const { hero } = this.look;
    const outline = this.images.outlineOf(standing);
    const scale = HERO_IMAGE_HEIGHT / outline.height;

    let image = standing;

    if (frame === 'run') {
      image = this.runImages()[runIndex] ?? standing;
    } else if (frame === 'jump') {
      image = this.images.image(hero.jump) ?? standing;
    } else if (frame === 'landing') {
      image = this.images.image(hero.landing ?? null) ?? standing;
    }

    // Gleiche relative Auflösung, unterschiedliche transparente Ränder:
    // jeder Frame steht auf seiner realen Fußlinie. Das verhindert Bildsprünge
    // bei neu geschnittenen Lauf-/Sprungbildern.
    const resolution = standing.naturalHeight / image.naturalHeight;
    paintSprite(this.context, this.sprites.anchored(image, scale * resolution), 0, 0);
  }

  private paintLegs(state: PlatformerState, x: number): void {
    const { context, colors } = this;
    const running = state.isGrounded && Math.abs(state.velocityX) > 0.5;
    const cycle = x * STRIDE * state.facing;
    for (const sign of [-1, 1]) {
      const phase = cycle + (sign > 0 ? Math.PI : 0);
      const swing = running ? 0.23 * Math.sin(phase) : state.isGrounded ? 0 : sign * 0.19;
      const lift = running ? Math.max(0, Math.cos(phase)) * 0.14 : state.isGrounded ? 0 : sign > 0 ? 0.15 : 0.05;
      context.strokeStyle = sign > 0 ? colors.edge : colors.ink;
      context.lineWidth = 0.14;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(sign * 0.13, -0.42);
      context.lineTo(sign * 0.13 + swing * 0.45, -0.25 - lift * 0.4);
      context.lineTo(sign * 0.13 + swing, -0.09 - lift);
      context.stroke();
      context.fillStyle = colors.edge;
      context.beginPath();
      context.ellipse(sign * 0.13 + swing + 0.05, -0.07 - lift, 0.13, 0.075, 0, 0, FULL_TURN);
      context.fill();
    }
  }

  private paintUpperBody(state: PlatformerState, x: number): void {
    const { context, colors } = this;
    const running = state.isGrounded && Math.abs(state.velocityX) > 0.5;
    const arm = running ? 0.22 * Math.sin(x * STRIDE * state.facing) : state.isGrounded ? 0 : -0.24;
    context.strokeStyle = colors.onPrimary;
    context.lineWidth = 0.08;
    context.fillStyle = colors.primary;
    context.beginPath();
    context.roundRect(-0.32, -BODY_HEIGHT + 0.5, 0.64, BODY_HEIGHT - 0.75, 0.18);
    context.fill();
    context.stroke();
    context.strokeStyle = colors.edge;
    context.lineWidth = 0.14;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(0.27, -BODY_HEIGHT + 0.64);
    context.lineTo(0.32 - arm, -BODY_HEIGHT + 0.93);
    context.lineTo(0.34 - arm * 1.5, -BODY_HEIGHT + 1.06);
    context.stroke();
    context.fillStyle = colors.edge;
    context.beginPath();
    context.arc(0, -BODY_HEIGHT + 0.32, 0.3, 0, FULL_TURN);
    context.fill();
    context.stroke();
    context.fillStyle = colors.ink;
    fillCircle(context, 0.13, -BODY_HEIGHT + 0.29, 0.055);
  }

  private paintUmbrella(): void {
    const { context, colors } = this;
    const authored = this.sprites.trimmed(this.look.umbrella, 2.0, 2.3);
    if (authored) {
      paintSprite(context, authored, .18, -.82);
      return;
    }

    context.save();
    context.translate(0.18, -0.9);
    context.rotate(0.07);
    context.strokeStyle = colors.edge;
    context.lineWidth = 0.07;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(0, -1.25);
    context.stroke();
    context.fillStyle = colors.primary;
    context.strokeStyle = colors.onPrimary;
    context.beginPath();
    context.moveTo(-1.05, -0.9);
    context.quadraticCurveTo(-0.85, -1.75, 0, -1.8);
    context.quadraticCurveTo(0.85, -1.75, 1.05, -0.9);

    for (const x of [0.52, 0, -0.52, -1.05]) {
      context.quadraticCurveTo(x + 0.26, -1.08, x, -0.9);
    }

    context.fill();
    context.stroke();
    context.restore();
  }

  private paintLantern(state: PlatformerState): void {
    const { context, colors } = this;
    const swing = state.isGrounded ? 0.05 * Math.sin(state.x * STRIDE) : 0.08;
    const x = 0.36 + swing;

    context.fillStyle = colors.lampLit;
    context.globalAlpha *= 0.35;
    fillCircle(context, x, -0.42, 0.34);
    context.globalAlpha /= 0.35;
    const authored = this.sprites.trimmed(this.look.lantern, .55, .4);
    if (authored) {
      paintSprite(context, authored, x, -.25);
      return;
    }
    context.strokeStyle = colors.ink;
    context.lineWidth = 0.05;
    context.beginPath();
    context.arc(x, -0.6, 0.09, Math.PI, FULL_TURN);
    context.stroke();
    context.fillStyle = colors.ink;
    context.fillRect(x - 0.13, -0.6, 0.26, 0.07);
    context.fillRect(x - 0.13, -0.3, 0.26, 0.07);
    context.fillStyle = colors.lampLit;
    context.fillRect(x - 0.1, -0.54, 0.2, 0.25);
  }

  private paintCritterShape(critter: CritterState, seconds: number): void {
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

  private paintCandle(x: number, y: number): void {
    const { context, colors } = this;

    context.fillStyle = colors.lampLit;
    context.globalAlpha = 0.3;
    fillCircle(context, x, y, 0.42);
    context.globalAlpha = 1;
    fillCircle(context, x, y, 0.17);
  }

  /** Beim Sturz schrumpft die Figur weg, bei reduzierter Bewegung ist sie sofort weg. */
  private heroSize(fallSteps: number): number {
    if (fallSteps === 0) {
      return 1;
    }

    if (this.isMotionReduced) {
      return 0;
    }

    return Math.max(fallSteps / FALL_STEPS - 0.2, 0);
  }
}
