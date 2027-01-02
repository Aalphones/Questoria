import { BODY_HEIGHT } from './body';
import { Level } from './level';

/** So viele Zeilen sind im Querformat zu sehen. */
const VISIBLE_ROWS = 11;
/** So viele Spalten sind im Hochformat mindestens zu sehen. */
const MIN_VISIBLE_COLUMNS = 10;
/** Portrait zoom keeps the hero readable while retaining a look-ahead lane. */
const PORTRAIT_VISIBLE_COLUMNS = 6;

/** Anteil der Bildbreite, den die Kamera in Laufrichtung vorausschaut. */
const LEAD_SHARE = 0.25;
/** Ruhelage der Figur: so weit unterhalb der Bildmitte stehen ihre Füße. */
const FEET_BELOW_CENTER_SHARE = 0.15;
/** Halbe Höhe des mittleren Drittels, in dem ein Sprung die Kamera nicht bewegt. */
const CALM_ZONE_SHARE = 1 / 6;
/** Ignore grounded contact and short terrain steps; track persistent height changes only. */
const GROUNDED_Y_DEADBAND_SHARE = 0.18;
/** Weiter als das darf die Figur nie aus der Mitte geraten. */
const OUTER_ZONE_SHARE = 0.36;

/** Zeitfestwerte in Sekunden: nach dieser Zeit sind rund zwei Drittel des Wegs geschafft. */
const FOLLOW_X_SECONDS = 0.09;
const FOLLOW_Y_SECONDS = 0.22;
const LEAD_SECONDS = 0.7;

export interface CameraTarget {
  readonly x: number;
  readonly y: number;
  readonly facing: -1 | 1;
  readonly isMoving: boolean;
  readonly isGrounded: boolean;
}

/** Bildausschnitt in Kacheln. Folgt weich und bleibt in den Grenzen des Levels. */
export class PlatformerCamera {
  /** Kantenlänge einer Kachel in CSS-Pixeln. */
  tileSize = 1;
  viewColumns = 1;
  viewRows = 1;

  private centerX = 0;
  private centerY = 0;
  private lead = 0;
  private restingY = 0;
  private portrait = false;
  /** So viele CSS-Pixel am oberen Rand verdecken Frage und Meldungen. */
  coveredTop = 0;

  constructor(
    private readonly level: Level,
    private readonly isMotionReduced: boolean,
  ) {}

  /** Linke Kante des Ausschnitts. */
  get left(): number {
    return clampToLevel(this.centerX - this.viewColumns / 2, this.viewColumns, this.level.columns);
  }

  /** Obere Kante. Ist das Bild höher als das Level, steht das Level auf der Unterkante. */
  get top(): number {
    if (this.viewRows >= this.level.rows) {
      return this.level.rows - this.viewRows;
    }

    // Über den Levelrand hinaus darf die Kamera so weit, wie oben verdeckt ist.
    return clampToLevel(this.centerY - this.viewRows / 2, this.viewRows, this.level.rows, this.coveredTop / this.tileSize);
  }

  /** Eine Kachel ist immer eine ganze Zahl Gerätepixel breit, sonst bleiben Nähte im Bild. */
  resize(width: number, height: number, pixelRatio: number): void {
    this.portrait = height > width;
    const wanted = Math.min(height / VISIBLE_ROWS, width / (this.portrait ? PORTRAIT_VISIBLE_COLUMNS : MIN_VISIBLE_COLUMNS));

    this.tileSize = Math.max(Math.round(wanted * pixelRatio), 1) / pixelRatio;
    this.viewColumns = width / this.tileSize;
    this.viewRows = height / this.tileSize;
  }

  /** Springt ohne Nachlauf auf das Ziel: Start und Rückkehr nach einem Sturz. */
  snap(target: CameraTarget): void {
    this.lead = this.fullLead(target);
    this.centerX = target.x + this.lead;
    this.restingY = this.restingCenter(target);
    this.centerY = this.restingY;
  }

  follow(target: CameraTarget, seconds: number): void {
    if (this.isMotionReduced) {
      this.followRigidly(target);

      return;
    }

    if (target.isMoving) {
      this.lead += (this.fullLead(target) - this.lead) * approach(seconds, LEAD_SECONDS);
    }

    this.centerX += (target.x + this.lead - this.centerX) * approach(seconds, FOLLOW_X_SECONDS);

    if (target.isGrounded) {
      const desired=this.restingCenter(target),band=this.viewRows*GROUNDED_Y_DEADBAND_SHARE;
      const offset=desired-this.restingY;
      if(Math.abs(offset)>band)this.restingY=desired-Math.sign(offset)*band;
    } else {
      this.restingY = this.keepInside(this.restingY, target, CALM_ZONE_SHARE);
    }

    this.centerY += (this.restingY - this.centerY) * approach(seconds, FOLLOW_Y_SECONDS);
    this.centerY = this.keepInside(this.centerY, target, OUTER_ZONE_SHARE);
  }

  /** Bei reduzierter Bewegung kein Nachschwingen; im Hochformat bleibt der statische Sichtvorlauf. */
  private followRigidly(target: CameraTarget): void {
    this.centerX = target.x + this.fullLead(target);
    this.centerY = this.keepInside(this.centerY, target, CALM_ZONE_SHARE);
  }

  private fullLead(target: CameraTarget): number {
    if (this.isMotionReduced && !this.portrait) {
      return 0;
    }

    return target.facing * this.viewColumns * LEAD_SHARE;
  }

  private restingCenter(target: CameraTarget): number {
    // Die Figur ruht in der Mitte des freien Teils, nicht des ganzen Bildes.
    return target.y - this.viewRows * FEET_BELOW_CENTER_SHARE - this.coveredTop / this.tileSize / 2;
  }

  /** Verschiebt die Bildmitte nur so weit, dass die Figur im erlaubten Streifen bleibt. */
  private keepInside(centerY: number, target: CameraTarget, zoneShare: number): number {
    const bodyCenter = target.y - BODY_HEIGHT / 2;
    const reach = this.viewRows * zoneShare;

    return Math.min(Math.max(centerY, bodyCenter - reach), bodyCenter + reach);
  }
}

/** Anteil des Restwegs für diese Bilddauer — unabhängig von der Bildrate gleich schnell. */
function approach(seconds: number, timeConstant: number): number {
  return 1 - Math.exp(-seconds / timeConstant);
}

function clampToLevel(edge: number, viewSize: number, levelSize: number, above = 0): number {
  return Math.min(Math.max(edge, -above), Math.max(levelSize - viewSize, -above));
}
