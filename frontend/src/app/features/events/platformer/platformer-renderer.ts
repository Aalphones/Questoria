import { TILE_METERS } from './dynamic-profile';
import { sampleWaterYDown } from '../../../services/physics/water-surface';
import { AnswerSigns, SignState } from './answer-sign';
import { Backdrop } from './backdrop';
import { BODY_HEIGHT } from './body';
import { Bridge } from './bridge';
import { PlatformerCamera } from './camera';
import { ClimbColors } from './climb-colors';
import { ClimbLook, TileImageName } from './climb-look';
import { ColorMask } from './color-mask';
import { CritterState } from './critters';
import { Darkness, Light } from './darkness';
import { Particle, ParticleKind, PlatformerEffects, Point } from './effects';
import { FigureArtist } from './figure-art';
import { Gate } from './gates';
import { fillButtonHoles, fillCircle, paintBox, paintCrate, paintPower } from './item-art';
import { Box, Cell, Glow, Level, TileKind, isUpdraft, tileAt } from './level';
import { LookImages } from './look-images';
import { PlatformerState } from './physics';
import { PlatformerFrame, Shake } from './platformer-stage';
import { EMERGE_STEPS, ItemState, PulledThread, isShown } from './powers';
import { PLATFORM_HEIGHT, Scenery } from './scenery';
import { CRITTER_LIGHT_RADIUS, LANTERN_RADIUS, isBlowing } from './skills';
import { Sprite, Sprites, paintSprite } from './sprites';

/**
 * Zeichnet ein Kletterlevel mit den Bildern der Welt. Fehlt ein Bild, steht dort eine einfache
 * Form in den Farben der Welt. Alle Maße in Kacheln.
 */

const FULL_TURN = Math.PI * 2;
/** Beruhigt das Bühnenbild, damit sich Kacheln und Funde davon abheben. */
const VEIL = 0.55;
const FAINT_GLOW_HEIGHT = 0.12;
const THREAD_RADIUS = 0.24;
const THREAD_RADIUS_PX = 11;
/** Bilder dürfen etwas größer sein als die gezeichneten Formen, sie sind detailreicher. */
const THREAD_IMAGE_SCALE = 2.7;
const BUTTON_IMAGE_HEIGHT = 0.8;
const TREASURE_IMAGE_HEIGHT = 0.95;
const DOOR_IMAGE_HEIGHT = 2.2;
const CHECKPOINT_IMAGE_HEIGHT = 1.9;
const WIND_SPEED = 3;
/** So weit sieht die Figur ohne Laterne, und so weit leuchtet, was man finden soll. */
const HERO_LIGHT = 1.8;
const LANTERN_FRINGE = 1.4;
const FIND_LIGHT = 0.8;
const PLACE_LIGHT = 2.2;

/** Beschriftung je Tor und Antwort. */
export type AnswerLabels = readonly (readonly string[])[];

export interface RendererSetup {
  readonly level: Level;
  readonly labels: AnswerLabels;
  readonly colors: ClimbColors;
  readonly look: ClimbLook;
  readonly images: LookImages;
  /** Entzieht Abschnitten die Farbe. `null`, wenn das Level keine Abschnitte nennt. */
  readonly mask: ColorMask | null;
  readonly isMotionReduced: boolean;
  readonly naturalSurfaces?:boolean;
}

interface View {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export class PlatformerRenderer {
  private readonly level: Level;
  private readonly colors: ClimbColors;
  private readonly signs: AnswerSigns;
  private readonly backdrop: Backdrop;
  private readonly foreground:Backdrop;
  private readonly scenery: Scenery;
  private readonly sprites: Sprites;
  private readonly figures: FigureArtist;
  private readonly darkness: Darkness;
  private readonly updrafts: readonly Cell[];
  private pixelRatio = 1;
  /** Kantenlänge einer Kachel in Gerätepixeln, immer ganzzahlig. */
  private tilePixels = 1;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly setup: RendererSetup,
  ) {
    const { level, colors, look, images, isMotionReduced } = setup;

    this.level = level;
    this.colors = colors;
    this.signs = new AnswerSigns(context, colors);
    this.backdrop = new Backdrop(look.layers, images, level.rows, isMotionReduced);
    this.foreground=new Backdrop((look.foreground??[]).map(layer=>layer.url),images,level.rows,isMotionReduced,(look.foreground??[]).map(layer=>layer.heightShare));
    this.scenery = new Scenery(level, look.segments, colors, images, look.tiles,setup.naturalSurfaces,look.terrainChunks);
    this.sprites = new Sprites(images);
    this.figures = new FigureArtist(context, colors, look, images, this.sprites, isMotionReduced);
    this.darkness = new Darkness(level);
    this.updrafts = findUpdrafts(level);
  }

  resize(camera: PlatformerCamera, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.tilePixels = Math.round(camera.tileSize * pixelRatio);
    this.backdrop.resize(this.tilePixels);
    this.foreground.resize(this.tilePixels);
    this.scenery.resize(this.tilePixels);
    this.sprites.resize(this.tilePixels);
  }

  /** Ein Bild ist nach dem Start angekommen. */
  refresh(url: string): void {
    this.scenery.refresh(url);
  }

  release(): void {
    this.backdrop.release();
    this.foreground.release();
    this.scenery.release();
    this.sprites.release();
    this.darkness.release();
  }

  /** @param stock Ziel der fliegenden Fäden in CSS-Pixeln. */
  render(
    frame: PlatformerFrame,
    camera: PlatformerCamera,
    effects: PlatformerEffects,
    playedSeconds: number,
    stock: Point,
  ): void {
    const { context, tilePixels } = this;
    const { width, height } = context.canvas;
    const seconds = this.setup.isMotionReduced ? 0 : playedSeconds;
    // Ganze Gerätepixel verhindern Flimmern und Nähte beim Laufen.
    const left = Math.round(camera.left * tilePixels);
    const top = Math.round(camera.top * tilePixels);
    const view: View = {
      left: Math.floor(camera.left) - 1,
      right: Math.ceil(camera.left + camera.viewColumns) + 1,
      top: Math.floor(camera.top) - 1,
      bottom: Math.ceil(camera.top + camera.viewRows) + 1,
    };

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    this.drawSurroundings(camera, left, top);
    context.setTransform(tilePixels, 0, 0, tilePixels, -left, -top);
    this.drawWorld(frame, effects, view, seconds);
    context.setTransform(1, 0, 0, 1, 0, 0);
    this.foreground.draw(context,camera);
    this.darkness.draw(context, camera, this.lights(frame), width, height);
    context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);

    for (const { x, y } of effects.threadPositions(stock)) {
      this.drawThread(x, y, THREAD_RADIUS_PX);
    }
  }

  /**
   * Ebenen und Szenerie, beides verliert seine Farbe. Ohne Ebenen liegt hinter der Fläche das
   * Bühnenbild der Mission: dann bleibt die Luft durchsichtig und bekommt nur einen Schleier.
   */
  private drawSurroundings(camera: PlatformerCamera, left: number, top: number): void {
    const { context, colors } = this;
    const { images, look, mask } = this.setup;
    const { width, height } = context.canvas;
    const hasLayers = look.layers.some((url: string) => images.image(url) !== null);

    context.fillStyle = colors.ground;

    if (hasLayers) {
      context.fillRect(0, 0, width, height);
      this.backdrop.draw(context, camera);
    }

    this.scenery.draw(context, camera, left, top);
    mask?.draw(context, camera, width, height);

    if (hasLayers) {
      return;
    }

    if (mask !== null) {
      this.scenery.cutOut(context, camera, left, top);
    }

    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = colors.ground;
    context.globalAlpha = VEIL;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  }

  private drawWorld(
    frame: PlatformerFrame,
    effects: PlatformerEffects,
    view: View,
    seconds: number,
  ): void {
    const { state, figure, companion } = frame;

    this.updrafts
      .filter((cell: Cell) => isInView(cell, view))
      .forEach((cell: Cell) => this.drawUpdraft(cell, state.steps, seconds));
    this.level.doors.forEach((door: Cell) => {
      this.context.save();
      if(frame.dynamic&&!frame.dynamic.canExit)this.context.globalAlpha=.5;
      this.drawDoor(door);
      this.context.restore();
    });
    if(frame.dynamic){this.drawDynamic(frame.dynamic);this.drawLinks(frame.dynamic);this.drawWater(frame.dynamic, view);}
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
    state.bridges.forEach((bridge: Bridge) => this.figures.paintBridge(bridge, seconds));
    frame.critters.forEach((critter: CritterState) => this.figures.paintCritter(critter, seconds));
    this.drawTrail(effects.visibleTrail());
    this.drawParticles(effects.visibleParticles());
    for (const wave of effects.visibleWaves()) {
      const { context, colors } = this;
      context.save();
      context.strokeStyle = wave.kind === 'magic' ? colors.treasure : colors.edge;
      context.globalAlpha = (1 - wave.progress) * .85;
      context.lineWidth = .075;
      const radius = .22 + 1.45 * wave.progress;
      context.beginPath();
      context.ellipse(wave.x, wave.y, radius, wave.kind === 'land' ? radius * .22 : radius, 0, 0, FULL_TURN);
      context.stroke();
      context.restore();
    }

    if (companion !== null && state.bridges.length === 0) {
      this.figures.paintCompanion(companion, state.facing, seconds);
    }

    this.figures.paintHero(state, figure, effects, seconds, frame.landing);

    if (state.fallSteps === 0 && isShown(state.powers, 'magnet')) {
      this.drawMagnetField(figure);
    }
  }

  private lights({ state, figure, critters, dynamic }: PlatformerFrame): readonly Light[] {
    const { level } = this;
    const lightAt = ({ column, row }: Cell, radius: number): Light => ({
      x: column + 0.5,
      y: row + 0.5,
      radius,
    });

    return [
      {
        x: figure.x,
        y: figure.y - BODY_HEIGHT / 2,
        radius: state.skills.hasLantern ? LANTERN_RADIUS + LANTERN_FRINGE : HERO_LIGHT,
        ...(dynamic?.swimming ? { readableEdge: true } : {}),
      },
      ...critters
        .filter((critter: CritterState) => critter.carriesLight)
        .map(({ x, y }: CritterState) => ({ x, y: y - 0.4, radius: CRITTER_LIGHT_RADIUS })),
      ...level.doors.map((door: Cell) => lightAt(door, PLACE_LIGHT)),
      ...level.checkpoints.map((cell: Cell) => lightAt(cell, PLACE_LIGHT)),
      ...level.threads
        .filter((cell: Cell) => !state.takenThreads.has(cell))
        .map((cell: Cell) => lightAt(cell, FIND_LIGHT)),
    ];
  }

  // ── Kacheln, die sich ändern ───────────────────────────────────────────────

  private drawUpdraft({ column, row }: Cell, steps: number, seconds: number): void {
    const { context, colors } = this;
    const isOn = isBlowing(tileAt(this.level, column, row), steps);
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

    const height = isFirm ? PLATFORM_HEIGHT : FAINT_GLOW_HEIGHT;
    context.globalAlpha = isFirm ? 1 : 0.25;
    if (!this.setup.images.drawTile(context, this.setup.look.tiles.get('glow'), glow.column, glow.row, 1, height)) {
      context.fillStyle = colors.treasure;
      context.fillRect(glow.column, glow.row, 1, height);
    }
    context.globalAlpha = 1;
  }

  /** Seilstrang, Stab und markierter Anker aus verdichteten Zwischenposen. */
  private drawLinks(frame: NonNullable<PlatformerFrame['dynamic']>): void {
    const { context, colors } = this;
    if (frame.candidate) {
      context.save();
      context.strokeStyle = colors.treasure;
      context.globalAlpha = .5;
      context.lineWidth = .05;
      context.setLineDash([.16, .12]);
      context.beginPath();
      context.arc(frame.candidate.anchor.x, frame.candidate.anchor.y, .26, 0, FULL_TURN);
      context.stroke();
      context.restore();
    }
    if (frame.rope) {
      const { hand, anchor, taut, graphic } = frame.rope;
      context.save();
      context.lineCap = 'round';
      const color = graphic === 'hair' ? '#e8c15a' : graphic === 'yoyo' ? '#4fd1c5' : '#d9d2c4';
      if (taut) {
        context.strokeStyle = color;
        context.globalAlpha = .28;
        context.lineWidth = .16;
        context.beginPath();
        context.moveTo(hand.x, hand.y);
        context.lineTo(anchor.x, anchor.y);
        context.stroke();
      }
      context.globalAlpha = 1;
      context.strokeStyle = color;
      context.lineWidth = taut ? .075 : .055;
      context.beginPath();
      context.moveTo(hand.x, hand.y);
      context.lineTo(anchor.x, anchor.y);
      context.stroke();
      context.fillStyle = color;
      context.beginPath();
      context.arc(anchor.x, anchor.y, .11, 0, FULL_TURN);
      context.fill();
      context.restore();
    }
    for (const staff of frame.staff ?? []) {
      context.save();
      context.lineCap = 'round';
      context.strokeStyle = staff.braced ? '#d8c7a8' : '#e6d3b3';
      context.lineWidth = .09;
      context.beginPath();
      context.moveTo(staff.top.x, staff.top.y);
      context.lineTo(staff.bottom.x, staff.bottom.y);
      context.stroke();
      context.restore();
    }
  }

  /** Flut und Strömung aus derselben Wasserabfrage wie die Bootsfahrt, hier in Kachelachsen. */
  private drawWater(frame: NonNullable<PlatformerFrame['dynamic']>, view: View): void {
    if (!frame.water) return;
    const { context } = this;
    const definition = frame.water.definition;
    const tick = frame.water.tick;
    const left = view.left;
    const right = view.right;
    const bottom = view.bottom;
    context.save();
    context.beginPath();
    context.moveTo(left, bottom);
    const step = Math.max(0.25, (right - left) / 160);
    for (let x = left; x <= right + step; x += step) {
      const sample = sampleWaterYDown(definition, x * TILE_METERS, tick);
      context.lineTo(x, sample.height / TILE_METERS);
    }
    context.lineTo(right + step, bottom);
    context.closePath();
    context.fillStyle = 'rgba(38, 139, 171, .38)';
    context.fill();
    context.beginPath();
    for (let x = left; x <= right + step; x += step) {
      const sample = sampleWaterYDown(definition, x * TILE_METERS, tick);
      const y = sample.height / TILE_METERS;
      if (x === left) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = 'rgba(214, 247, 250, .85)';
    context.lineWidth = .07;
    context.stroke();
    context.restore();
  }

  private drawDynamic(frame: NonNullable<PlatformerFrame['dynamic']>):void {
    const {context,colors}=this;
    const m=TILE_METERS;
    for(const joint of frame.joints){
      context.save();context.strokeStyle=colors.edge;context.lineWidth=.07;
      context.beginPath();context.moveTo(joint.anchorA.x/m,joint.anchorA.y/m);
      for(const guide of joint.guides??[])context.lineTo(guide.x/m,guide.y/m);
      context.lineTo(joint.anchorB.x/m,joint.anchorB.y/m);context.stroke();context.restore();
    }
    for(const {spec,pose,sprite,active,highlighted} of frame.props){
      if(spec.shape.kind==='capsule'||spec.shape.kind==='polyline')continue;
      const w=(spec.shape.kind==='circle'?spec.shape.radius:spec.shape.half.x)/m;
      const h=(spec.shape.kind==='circle'?spec.shape.radius:spec.shape.half.y)/m;
      context.save();context.translate(pose.position.x/m,pose.position.y/m);context.rotate(pose.rotation);
      if(active||highlighted){context.shadowColor=active?colors.treasure:colors.onPrimary;context.shadowBlur=14;}
      if(!this.setup.images.drawTile(context,sprite,-w,-h,2*w,2*h)){
        context.fillStyle=active?colors.treasure:colors.primary;
        context.beginPath();
        if(spec.shape.kind==='circle')context.arc(0,0,w,0,Math.PI*2);else context.roundRect(-w,-h,w*2,h*2,.05);
        context.fill();
      }
      context.restore();
    }
  }

  // ── Tür, Haltepunkte, Tore ─────────────────────────────────────────────────

  private drawDoor({ column, row }: Cell): void {
    const { context, colors } = this;
    const sprite = this.tileSprite('door', DOOR_IMAGE_HEIGHT);

    if (sprite !== null) {
      this.drawHalo(column + 0.5, row - 0.1, 1.5);
      paintSprite(context, sprite, column + 0.5, row + 1);

      return;
    }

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

  /** Eine Fahne, sie weht dort, wo es nach einem Sturz weitergeht. Bilder leuchten stattdessen. */
  private drawCheckpoints(respawn: Cell, view: View): void {
    const { context, colors } = this;
    const sprite = this.tileSprite('checkpoint', CHECKPOINT_IMAGE_HEIGHT);

    for (const cell of this.level.checkpoints) {
      if (!isInView(cell, view)) {
        continue;
      }

      const isActive = cell === respawn;

      if (sprite !== null) {
        if (isActive) {
          this.drawHalo(cell.column + 0.5, cell.row, 1.3);
        }

        context.globalAlpha = isActive ? 1 : 0.7;
        paintSprite(context, sprite, cell.column + 0.5, cell.row + 1);
        context.globalAlpha = 1;

        continue;
      }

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

  private drawHalo(centerX: number, centerY: number, radius: number): void {
    const { context } = this;

    context.fillStyle = this.colors.lampLit;
    context.globalAlpha = 0.16;

    for (const share of [1, 0.75, 0.5]) {
      fillCircle(context, centerX, centerY, radius * share);
    }

    context.globalAlpha = 1;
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
        this.setup.labels[gate.index]?.[block.answer] ?? '',
        signState,
        isShaking && !this.setup.isMotionReduced ? shake.share : 0,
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

  private tileSprite(name: TileImageName, height: number, maximumWidth?: number): Sprite | null {
    return this.sprites.trimmed(this.setup.look.tiles.get(name), height, maximumWidth);
  }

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

  /**
   * Ein kleines Knäuel.
   */
  private drawThread(centerX: number, centerY: number, radius: number): void {
    const { context, colors } = this;
    const sprite = this.tileSprite('thread', THREAD_RADIUS * THREAD_IMAGE_SCALE);

    if (sprite !== null) {
      const scale = radius / THREAD_RADIUS;

      context.drawImage(
        sprite.canvas,
        centerX - (sprite.width * scale) / 2,
        centerY - (sprite.height * scale) / 2,
        sprite.width * scale,
        sprite.height * scale,
      );

      return;
    }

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
    const sprite = this.tileSprite('button', BUTTON_IMAGE_HEIGHT, 1);

    if (sprite !== null) {
      paintSprite(context, sprite, column + 0.5, row + 0.9);

      return;
    }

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
    const sprite = this.tileSprite('treasure', TREASURE_IMAGE_HEIGHT, 1.2);

    if (sprite !== null) {
      this.drawHalo(column + 0.5, row + 0.5, 0.8);
      paintSprite(context, sprite, column + 0.5, row + 0.98);

      return;
    }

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
    const sprite = this.tileSprite('box', 1, 1);

    level.boxes
      .filter((box: Box) => isInView(box, view))
      .forEach((box: Box) => {
        const top = box.row - effects.bumpHeight(box);
        const isOpen = state.openedBoxes.has(box);

        if (sprite === null) {
          paintBox(context, colors, box.column, top, isOpen);
        } else {
          // Leer bleibt es stehen und trägt weiter, nur blass.
          context.globalAlpha = isOpen ? 0.45 : 1;
          paintSprite(context, sprite, box.column + 0.5, top + 1);
          context.globalAlpha = 1;
        }
      });
    level.crates
      .filter((crate: Cell) => isInView(crate, view) && !state.brokenCrates.has(crate))
      .forEach(({ column, row }: Cell) => {
        if (!this.setup.images.drawTile(context, this.setup.look.tiles.get('crate'), column, row, 1, 1)) {
          paintCrate(context, colors, column, row);
        }
      });
  }

  // ── Effekte ────────────────────────────────────────────────────────────────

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

  private drawParticles(particles: readonly Particle[]): void {
    const { context, colors } = this;
    const fills: Readonly<Record<ParticleKind, string>> = {
      dust: colors.edge,
      splinter: colors.crateEdge,
      spark: colors.thread,
      magic: colors.treasure,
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

function findUpdrafts(level: Level): readonly Cell[] {
  return level.tiles.flatMap((tiles: readonly TileKind[], row: number) =>
    tiles.flatMap((tile: TileKind, column: number) => (isUpdraft(tile) ? [{ column, row }] : [])),
  );
}

function isInView({ column, row }: Cell, view: View): boolean {
  return column >= view.left - 1 && column <= view.right && row >= view.top && row <= view.bottom;
}
