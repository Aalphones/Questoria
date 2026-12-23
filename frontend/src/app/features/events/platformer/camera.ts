import { BODY_HEIGHT } from './body';
import { Level } from './level';

/** So viele Zeilen sind im Querformat zu sehen. */
const VISIBLE_ROWS = 11;
/** So viele Spalten sind im Hochformat mindestens zu sehen. */
const MIN_VISIBLE_COLUMNS = 10;

/** Anteil der Bildbreite, den die Kamera in Laufrichtung vorausschaut. */
const LEAD_SHARE = 0.25;
/** Ruhelage der Figur: so weit unterhalb der Bildmitte stehen ihre Füße. */
const FEET_BELOW_CENTER_SHARE = 0.15;
/** Halbe Höhe des mittleren Drittels, in dem ein Sprung die Kamera nicht bewegt. */
const CALM_ZONE_SHARE = 1 / 6;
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
  private peekX = 0;
  private peekY = 0;
  private peekShare = 0;

  constructor(
    private readonly level: Level,
    private readonly isMotionReduced: boolean,
  ) {}

  /** Linke Kante des Ausschnitts. */
  get left(): number {
    const centerX = this.centerX + (this.peekX - this.centerX) * this.peekShare;

    return clampToLevel(centerX - this.viewColumns / 2, this.viewColumns, this.level.columns);
  }

  /** Obere Kante. Ist das Bild höher als das Level, steht das Level auf der Unterkante. */
  get top(): number {
    if (this.viewRows >= this.level.rows) {
      return this.level.rows - this.viewRows;
    }

    const centerY = this.centerY + (this.peekY - this.centerY) * this.peekShare;

    return clampToLevel(centerY - this.viewRows / 2, this.viewRows, this.level.rows);
  }

  /**
   * Schaut zu einer anderen Stelle hinüber, ohne das Folgen der Figur zu stören.
   * @param share 0 ist bei der Figur, 1 ganz an der Stelle.
   */
  peek(x: number, y: number, share: number): void {
    this.peekX = x;
    this.peekY = y;
    this.peekShare = share;
  }

  /** Eine Kachel ist immer eine ganze Zahl Gerätepixel breit, sonst bleiben Nähte im Bild. */
  resize(width: number, height: number, pixelRatio: number): void {
    const wanted = Math.min(height / VISIBLE_ROWS, width / MIN_VISIBLE_COLUMNS);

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
      this.restingY = this.restingCenter(target);
    } else {
      this.restingY = this.keepInside(this.restingY, target, CALM_ZONE_SHARE);
    }

    this.centerY += (this.restingY - this.centerY) * approach(seconds, FOLLOW_Y_SECONDS);
    this.centerY = this.keepInside(this.centerY, target, OUTER_ZONE_SHARE);
  }

  /** Bei reduzierter Bewegung kein Vorlauf und kein Nachschwingen, nur so viel wie nötig. */
  private followRigidly(target: CameraTarget): void {
    this.centerX = target.x;
    this.centerY = this.keepInside(this.centerY, target, CALM_ZONE_SHARE);
  }

  private fullLead(target: CameraTarget): number {
    if (this.isMotionReduced) {
      return 0;
    }

    return target.facing * this.viewColumns * LEAD_SHARE;
  }

  private restingCenter(target: CameraTarget): number {
    return target.y - this.viewRows * FEET_BELOW_CENTER_SHARE;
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

function clampToLevel(edge: number, viewSize: number, levelSize: number): number {
  return Math.min(Math.max(edge, 0), Math.max(levelSize - viewSize, 0));
}
