import { PlatformerCamera } from '../events/platformer/camera';
import { Point } from '../events/platformer/effects';
import { Cell } from '../events/platformer/level';
import { DarkArea, Section } from './levels';
import { ProbePalette } from './probe-palette';
import { createSurface } from './probe-surface';

/** Dunkelheit mit Löchern, wo Licht ist. Grob gerechnet, die weichen Ränder macht die Vergrößerung. */

const PIXELS_PER_TILE = 6;
const DARKNESS = 0.95;
/** So weit läuft die Dunkelheit nach außen aus, in Kacheln: sonst steht ein Kasten am Himmel. */
const FEATHER_TILES = 2;
const FEATHER_STEPS = 10;
/** Deckkraft je Lage, damit alle Lagen übereinander `DARKNESS` ergeben. */
const LAYER_ALPHA = 1 - (1 - DARKNESS) ** (1 / FEATHER_STEPS);
/** Abstand, in dem die Laternen des Hofs nacheinander angehen. */
const LAMP_DELAY_SECONDS = 0.35;
const LAMP_GROW_SECONDS = 0.8;
const LAMP_RADIUS = 13;

export interface Light extends Point {
  readonly radius: number;
  /** 1 macht ganz hell, darunter bleibt es dämmrig. */
  readonly strength: number;
}

export class ProbeDarkness {
  private readonly surface = createSurface(1, 1);
  /** Sekunden, seit die erste Laterne angeht, sonst `null`. */
  private lampSeconds: number | null;

  constructor(
    private readonly section: Section,
    private readonly palette: ProbePalette,
    private readonly isMotionReduced: boolean,
    areLampsLit: boolean,
  ) {
    this.lampSeconds = areLampsLit ? Infinity : null;
  }

  get areLampsLit(): boolean {
    return this.lampSeconds !== null;
  }

  lightLamps(): void {
    this.lampSeconds ??= this.isMotionReduced ? Infinity : 0;
  }

  advance(seconds: number): void {
    if (this.lampSeconds === null) {
      return;
    }

    this.lampSeconds += seconds;

    if (this.lampSeconds > this.section.lamps.length * LAMP_DELAY_SECONDS + LAMP_GROW_SECONDS) {
      this.lampSeconds = Infinity;
    }
  }

  /** Helligkeit einer Laterne: 0 aus, 1 an. Die am Ausgang geht zuerst an. */
  lampShare(lamp: Cell): number {
    if (this.lampSeconds === null) {
      return 0;
    }

    const turn = this.section.lamps.length - 1 - this.section.lamps.indexOf(lamp);
    const age = this.lampSeconds - turn * LAMP_DELAY_SECONDS;

    return Math.min(Math.max(age / LAMP_GROW_SECONDS, 0), 1);
  }

  /** Zeichnet über das ganze Bild. @param width, @param height in Gerätepixeln. */
  draw(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    lights: readonly Light[],
    width: number,
    height: number,
  ): void {
    const areas = this.section.darkness.filter((area: DarkArea) => isInView(area, camera));

    if (areas.length === 0 || this.lampSeconds === Infinity) {
      return;
    }

    const { canvas, context: dark } = this.surface;
    const columns = Math.ceil(camera.viewColumns * PIXELS_PER_TILE);
    const rows = Math.ceil(camera.viewRows * PIXELS_PER_TILE);

    if (canvas.width !== columns || canvas.height !== rows) {
      canvas.width = columns;
      canvas.height = rows;
    }

    dark.setTransform(1, 0, 0, 1, 0, 0);
    dark.globalCompositeOperation = 'copy';
    dark.fillStyle = 'transparent';
    dark.fillRect(0, 0, columns, rows);
    dark.setTransform(
      PIXELS_PER_TILE,
      0,
      0,
      PIXELS_PER_TILE,
      -camera.left * PIXELS_PER_TILE,
      -camera.top * PIXELS_PER_TILE,
    );
    dark.globalCompositeOperation = 'source-over';
    dark.fillStyle = this.palette.night;
    dark.globalAlpha = LAYER_ALPHA;

    for (const area of areas) {
      shadeArea(dark, area);
    }

    dark.globalAlpha = 1;
    dark.globalCompositeOperation = 'destination-out';
    [...lights, ...this.lampLights()].forEach((light: Light) => cutLight(dark, light));
    context.drawImage(
      canvas,
      0,
      0,
      camera.viewColumns * PIXELS_PER_TILE,
      camera.viewRows * PIXELS_PER_TILE,
      0,
      0,
      width,
      height,
    );
  }

  private lampLights(): readonly Light[] {
    return this.section.lamps
      .map((lamp: Cell): Light => {
        const share = this.lampShare(lamp);

        return {
          x: lamp.column + 0.5,
          y: lamp.row + 5,
          radius: LAMP_RADIUS * share,
          strength: share,
        };
      })
      .filter((light: Light) => light.radius > 0);
  }
}

/** Lagen von weit außen bis zur Fläche selbst: innen bleibt es voll dunkel. */
function shadeArea(context: CanvasRenderingContext2D, area: DarkArea): void {
  for (let layer = 0; layer < FEATHER_STEPS; layer++) {
    const spread = FEATHER_TILES * (1 - layer / (FEATHER_STEPS - 1));

    context.beginPath();
    context.roundRect(
      area.left - spread,
      area.top - spread,
      area.right - area.left + spread * 2,
      area.bottom - area.top + spread * 2,
      spread,
    );
    context.fill();
  }
}

function isInView(area: DarkArea, camera: PlatformerCamera): boolean {
  return (
    area.left - FEATHER_TILES < camera.left + camera.viewColumns &&
    area.right + FEATHER_TILES > camera.left &&
    area.top - FEATHER_TILES < camera.top + camera.viewRows &&
    area.bottom + FEATHER_TILES > camera.top
  );
}

function cutLight(context: CanvasRenderingContext2D, light: Light): void {
  const { x, y, radius, strength } = light;
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);

  glow.addColorStop(0, '#000');
  glow.addColorStop(0.62, '#000');
  glow.addColorStop(1, 'transparent');
  context.globalAlpha = strength;
  context.fillStyle = glow;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  context.globalAlpha = 1;
}
