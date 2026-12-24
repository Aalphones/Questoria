import { PlatformerCamera } from '../events/platformer/camera';
import { fillCircle } from '../events/platformer/item-art';
import { SectionId } from './levels';
import { ProbeArt } from './probe-art';
import { transparent } from './probe-house-art';
import { ProbePalette } from './probe-palette';
import { Surface, createSurface, releaseSurface, variation } from './probe-surface';

/**
 * Himmel, ferne Stadt und nahe Dächer. Je weiter weg, desto langsamer und heller. Jede Ebene
 * entsteht einmal auf einer eigenen Fläche und wird danach nur noch verschoben.
 */

/** Anteil der Kamerabewegung, den eine Ebene mitmacht. */
const SKY_SPEED = 0.05;
const FAR_SPEED = 0.2;
const NEAR_SPEED = 0.5;
/** Senkrecht wandern sie nur leicht. */
const SKY_RISE = 0.03;
const FAR_RISE = 0.1;
const NEAR_RISE = 0.22;

/** Nach so vielen Kacheln wiederholt sich eine Häuserreihe. */
const FAR_COLUMNS = 34;
const NEAR_COLUMNS = 40;
/** Der Himmel ist weich, halbe Auflösung sieht man ihm nicht an. */
const SKY_SCALE = 0.5;
/** Anteil der Bildhöhe, den ein Bild der jeweiligen Ebene einnimmt. */
const FAR_IMAGE_SHARE = 1;
const NEAR_IMAGE_SHARE = 0.6;

interface Strip {
  readonly surface: Surface;
  readonly columns: number;
  readonly rows: number;
}

export class ProbeBackdrop {
  private tilePixels = 1;
  private sky: Surface | null = null;
  private far: Strip | null = null;
  private near: Strip | null = null;

  constructor(
    private readonly palette: ProbePalette,
    private readonly levelColumns: number,
    private readonly levelRows: number,
    private readonly isMotionReduced: boolean,
    private readonly art: ProbeArt,
    private readonly section: SectionId,
  ) {}

  resize(camera: PlatformerCamera, tilePixels: number): void {
    this.release();
    this.tilePixels = tilePixels;

    const { viewColumns, viewRows } = camera;

    this.sky = this.createSky(
      viewColumns + this.levelColumns * SKY_SPEED + 1,
      viewRows + this.levelRows * SKY_RISE + 1,
    );
    this.far =
      this.createImageStrip(this.art.image(`far.${this.section}`), viewRows * FAR_IMAGE_SHARE) ??
      this.createStrip(FAR_COLUMNS, viewRows * 0.72, this.paintFarCity);
    this.near =
      this.createImageStrip(this.art.image(`near.${this.section}`), viewRows * NEAR_IMAGE_SHARE) ??
      this.createStrip(NEAR_COLUMNS, viewRows * 0.56, this.paintNearRoofs);
  }

  /** Das Bild und daneben sein Spiegelbild: so wiederholt es sich ohne Naht. */
  private createImageStrip(image: HTMLImageElement | null, rows: number): Strip | null {
    if (image === null) {
      return null;
    }

    const height = Math.ceil(rows * this.tilePixels);
    const width = Math.round((height * image.naturalWidth) / image.naturalHeight);
    const surface = createSurface(width * 2, height);
    const { context } = surface;

    context.drawImage(image, 0, 0, width, height);
    context.translate(width * 2, 0);
    context.scale(-1, 1);
    context.drawImage(image, 0, 0, width, height);

    return { surface, columns: (width * 2) / this.tilePixels, rows: height / this.tilePixels };
  }

  release(): void {
    for (const surface of [this.sky, this.far?.surface, this.near?.surface]) {
      if (surface) {
        releaseSurface(surface);
      }
    }

    this.sky = null;
    this.far = null;
    this.near = null;
  }

  /** Zeichnet in Gerätepixeln. */
  draw(context: CanvasRenderingContext2D, camera: PlatformerCamera): void {
    const left = this.isMotionReduced ? 0 : camera.left;
    // Null am Boden des Levels, größer beim Klettern: dann sinkt die Stadt nach unten weg.
    const climb = this.isMotionReduced
      ? 0
      : Math.max(this.levelRows - camera.viewRows - camera.top, 0);

    if (this.sky !== null) {
      const { canvas } = this.sky;

      context.drawImage(
        canvas,
        -left * SKY_SPEED * this.tilePixels,
        (climb - this.levelRows) * SKY_RISE * this.tilePixels,
        canvas.width / SKY_SCALE,
        canvas.height / SKY_SCALE,
      );
    }

    // Ein Fernbild bringt seinen Himmel mit und bleibt oben: sonst klafft darüber eine Kante.
    const fillsView = this.far !== null && this.far.rows >= camera.viewRows;

    this.drawStrip(context, camera, this.far, left * FAR_SPEED, fillsView ? 0 : climb * FAR_RISE);
    this.drawStrip(context, camera, this.near, left * NEAR_SPEED, climb * NEAR_RISE);
  }

  private drawStrip(
    context: CanvasRenderingContext2D,
    camera: PlatformerCamera,
    strip: Strip | null,
    shift: number,
    drop: number,
  ): void {
    if (strip === null) {
      return;
    }

    const top = Math.round((camera.viewRows - strip.rows + drop) * this.tilePixels);
    const start = -(shift % strip.columns);

    for (let column = start; column < camera.viewColumns; column += strip.columns) {
      context.drawImage(strip.surface.canvas, Math.round(column * this.tilePixels), top);
    }
  }

  private createStrip(
    columns: number,
    rows: number,
    paint: (context: CanvasRenderingContext2D, columns: number, rows: number) => void,
  ): Strip {
    const surface = createSurface(columns * this.tilePixels, rows * this.tilePixels);

    surface.context.scale(this.tilePixels, this.tilePixels);
    paint(surface.context, columns, rows);

    return { surface, columns, rows };
  }

  private createSky(columns: number, rows: number): Surface {
    const { palette } = this;
    const scale = this.tilePixels * SKY_SCALE;
    const surface = createSurface(columns * scale, rows * scale);
    const { context } = surface;
    const light = context.createLinearGradient(0, 0, 0, rows);

    context.scale(scale, scale);
    light.addColorStop(0, palette.skyTop);
    light.addColorStop(0.42, palette.skyMiddle);
    light.addColorStop(0.85, palette.skyBottom);
    context.fillStyle = light;
    context.fillRect(0, 0, columns, rows);

    context.fillStyle = palette.moon;

    for (let index = 0; index < 60; index++) {
      context.globalAlpha = 0.25 + 0.6 * variation(index * 7 + 3);
      fillCircle(
        context,
        variation(index) * columns,
        variation(index + 90) * rows * 0.42,
        0.03 + 0.04 * variation(index + 40),
      );
    }

    context.globalAlpha = 1;
    this.paintMoon(context, columns * 0.62, rows * 0.24, Math.min(rows * 0.12, 1.7));

    for (const [share, height, size] of [
      [0.12, 0.2, 1.5],
      [0.4, 0.36, 1.1],
      [0.68, 0.33, 1.7],
      [0.93, 0.16, 1.2],
    ] as const) {
      this.paintCloud(context, columns * share, rows * height, size);
    }

    return surface;
  }

  private paintMoon(context: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    const { palette } = this;
    const halo = context.createRadialGradient(x, y, radius * 0.8, x, y, radius * 3.2);

    halo.addColorStop(0, transparent(palette.moon, 0.45));
    halo.addColorStop(1, transparent(palette.moon, 0));
    context.fillStyle = halo;
    fillCircle(context, x, y, radius * 3.2);
    context.fillStyle = palette.moon;
    fillCircle(context, x, y, radius);
    context.fillStyle = transparent(palette.cloud, 0.4);

    // Der Mond ist ein Knopf.
    for (const [offsetX, offsetY] of [
      [-0.26, -0.26],
      [0.26, -0.26],
      [-0.26, 0.26],
      [0.26, 0.26],
    ] as const) {
      fillCircle(context, x + offsetX * radius, y + offsetY * radius, radius * 0.13);
    }
  }

  private paintCloud(context: CanvasRenderingContext2D, x: number, y: number, size: number): void {
    context.fillStyle = transparent(this.palette.cloud, 0.45);
    context.beginPath();
    context.roundRect(x - 2.4 * size, y, 4.8 * size, 0.5 * size, 0.25 * size);
    context.roundRect(x - 1.5 * size, y - 0.42 * size, 2.6 * size, 0.6 * size, 0.3 * size);
    context.roundRect(x - 0.4 * size, y + 0.36 * size, 3.4 * size, 0.4 * size, 0.2 * size);
    context.fill();
  }

  /** Blasse Türme und Kuppeln im Dunst. */
  private readonly paintFarCity = (
    context: CanvasRenderingContext2D,
    columns: number,
    rows: number,
  ): void => {
    const { palette } = this;
    let x = 0;

    for (let index = 0; x < columns; index++) {
      // Das letzte Haus endet genau am Rand, damit die Wiederholung keine Lücke hat.
      const planned = 2.2 + 2.4 * variation(index + 11);
      const width = columns - x - planned < 2 ? columns - x : planned;
      const top = rows * (0.32 + 0.3 * variation(index * 5 + 2));

      context.fillStyle = palette.cityFar;
      context.fillRect(x, top, width + 0.03, rows - top);
      this.paintFarTop(context, index, x + width / 2, top, width);
      context.fillStyle = palette.cityFarLight;

      for (let light = 0; light < 5; light++) {
        if (variation(index * 13 + light) > 0.45) {
          context.fillRect(
            x + 0.3 + variation(index + light * 3) * (width - 0.8),
            top + 0.6 + light * 0.75,
            0.2,
            0.32,
          );
        }
      }

      x += width;
    }

    this.paintHaze(context, columns, rows, palette.skyBottom, 0.75);
  };

  private paintFarTop(
    context: CanvasRenderingContext2D,
    index: number,
    centerX: number,
    top: number,
    width: number,
  ): void {
    context.beginPath();

    switch (index % 4) {
      case 0:
        context.moveTo(centerX - width / 2, top + 0.02);
        context.lineTo(centerX, top - width * 0.75);
        context.lineTo(centerX + width / 2, top + 0.02);
        break;
      case 1:
        context.arc(centerX, top + 0.02, width * 0.36, Math.PI, Math.PI * 2);
        context.rect(centerX - 0.05, top - width * 0.36 - 0.8, 0.1, 0.9);
        break;
      case 2:
        context.moveTo(centerX - 0.5, top + 0.02);
        context.lineTo(centerX, top - 2.6);
        context.lineTo(centerX + 0.5, top + 0.02);
        break;
      default:
        context.moveTo(centerX - width / 2, top + 0.02);
        context.lineTo(centerX - width / 2, top - 0.9);
        context.lineTo(centerX + width / 2, top + 0.02);
        break;
    }

    context.fill();
  }

  /** Dunkle Dächer der Nachbarstraße, mit Kaminen, Antennen und einzelnen hellen Fenstern. */
  private readonly paintNearRoofs = (
    context: CanvasRenderingContext2D,
    columns: number,
    rows: number,
  ): void => {
    const { palette } = this;
    let x = 0;

    for (let index = 0; x < columns; index++) {
      const planned = 3.6 + 3 * variation(index + 71);
      const width = columns - x - planned < 3 ? columns - x : planned;
      const top = rows * (0.34 + 0.32 * variation(index * 9 + 4));
      const roof = 0.9 + 1.1 * variation(index + 23);

      context.fillStyle = palette.cityNear;
      context.fillRect(x, top, width + 0.03, rows - top);
      context.beginPath();

      if (index % 3 === 0) {
        context.moveTo(x - 0.2, top + 0.02);
        context.lineTo(x + width * 0.2, top - roof);
        context.lineTo(x + width * 0.8, top - roof);
        context.lineTo(x + width + 0.2, top + 0.02);
      } else {
        const peak = index % 3 === 1 ? 0.5 : 0.3;

        context.moveTo(x - 0.2, top + 0.02);
        context.lineTo(x + width * peak, top - roof * 1.4);
        context.lineTo(x + width + 0.2, top + 0.02);
      }

      context.fill();
      context.fillRect(x + width * 0.68, top - roof - 0.7, 0.45, roof + 0.7);
      context.fillRect(x + width * 0.25, top - roof - 1, 0.07, roof + 1);
      context.fillRect(x + width * 0.25 - 0.3, top - roof - 0.8, 0.67, 0.06);
      context.fillStyle = palette.cityNearLight;

      for (let light = 0; light < 4; light++) {
        if (variation(index * 17 + light * 3) > 0.6) {
          context.fillRect(x + 0.7 + light * (width / 4.6), top + 0.7 + (light % 2), 0.38, 0.55);
        }
      }

      x += width;
    }

    this.paintHaze(context, columns, rows, palette.skyMiddle, 0.55);
  };

  /** Dunst am Fuß einer Ebene, nur auf dem, was schon gezeichnet ist. */
  private paintHaze(
    context: CanvasRenderingContext2D,
    columns: number,
    rows: number,
    color: string,
    strength: number,
  ): void {
    const haze = context.createLinearGradient(0, rows * 0.3, 0, rows);

    haze.addColorStop(0, transparent(color, 0));
    haze.addColorStop(1, transparent(color, strength));
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = haze;
    context.fillRect(0, 0, columns, rows);
    context.globalCompositeOperation = 'source-over';
  }
}
