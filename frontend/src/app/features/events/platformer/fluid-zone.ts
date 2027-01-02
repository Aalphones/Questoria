import type { Vec2 } from '../../../services/physics/physics-types';
import { sampleWaterYDown, type WaterDefinition } from '../../../services/physics/water-surface';

/**
 * Flut-, Strömungs- und Auftriebsanteil für das Kletterlevel (y nach unten).
 * Die Oberfläche kommt aus derselben `water-surface`-Abfrage wie die Bootsfahrt; hier wird
 * ausdrücklich in die Bildschirmachse umgerechnet.
 */
export interface SwimmerSettings {
  readonly surface_band: number;
  readonly stroke_speed: number;
  readonly climb_out_speed: number;
}

export interface FloaterSettings {
  readonly body: string;
  readonly mass: number;
  readonly linear_drag: number;
  readonly buoyancy_factor: number;
}

export interface FluidProfile {
  readonly water: WaterDefinition;
  readonly swimmer?: SwimmerSettings;
  readonly floaters?: readonly FloaterSettings[];
}

export interface FluidSample {
  readonly height: number;
  readonly verticalVelocity: number;
  readonly flow: Vec2;
  readonly normal: Vec2;
  readonly trainId: string | null;
  readonly decorativeHeight: number | null;
}

const TICKS_PER_SECOND = 60;
const GRAVITY_Y_DOWN = 22;
const MAX_IMPULSE = 180;

export function isSwimmerProfile(fluid: FluidProfile | undefined): boolean {
  return fluid?.swimmer !== undefined;
}

/** Anteil eines Quaders (Mitte y, halbe Höhe) unter der Oberfläche, y nach unten. */
export function submergedShareBox(centerY: number, halfHeight: number, surfaceYDown: number): number {
  if (halfHeight <= 0) return 0;
  const top = centerY - halfHeight;
  const bottom = centerY + halfHeight;
  if (surfaceYDown <= top) return 1;
  if (surfaceYDown >= bottom) return 0;
  return (bottom - surfaceYDown) / (bottom - top);
}

/** Anteil eines Kreises, Näherung über die gleiche Höhenprojektion. */
export function submergedShareCircle(centerY: number, radius: number, surfaceYDown: number): number {
  return submergedShareBox(centerY, radius, surfaceYDown);
}

/** Wechselt die Figur am Oberflächenband zum Schwimmen? */
export function entersSwimming(feetY: number, surfaceYDown: number, band: number): boolean {
  return surfaceYDown < feetY - 0.12 && feetY - surfaceYDown <= band + 0.9;
}

/** Beim Heraussteigen an einer festen Kante oder wenn das Wasser endet. */
export function leavesSwimming(feetY: number, surfaceYDown: number, band: number, onSolidGround: boolean): boolean {
  if (onSolidGround && surfaceYDown > feetY - 0.12) return true;
  return surfaceYDown > feetY + band;
}

export class FluidZone {
  constructor(readonly profile: FluidProfile) {}

  /** Oberflächenabfrage in Metern, y nach unten (dieselbe Achse wie die Levelgeometrie). */
  sample(xMeters: number, tick: number): FluidSample {
    return sampleWaterYDown(this.profile.water, xMeters, tick);
  }

  /** Oberflächenhöhe in Kacheln für Zeichnung und Schwimmergrenze. */
  surfaceTiles(xTiles: number, tick: number, tileMeters: number): number {
    return this.sample(xTiles * tileMeters, tick).height / tileMeters;
  }

  /** Gedämpfte Auftriebs- und Widerstandskraft für ein schwimmendes Holz oder Objekt. */
  floaterImpulse(settings: FloaterSettings, center: Vec2, half: Vec2, velocity: Vec2, tick: number): { impulse: Vec2; share: number } {
    const surface = this.sample(center.x, tick);
    const share = submergedShareBox(center.y, half.y, surface.height);
    if (share <= 0) return { impulse: { x: 0, y: 0 }, share };
    const dt = 1 / TICKS_PER_SECOND;
    const relative: Vec2 = { x: velocity.x - surface.flow.x, y: velocity.y - surface.flow.y };
    const buoyancy = share * GRAVITY_Y_DOWN * settings.buoyancy_factor;
    const damping = settings.linear_drag * share;
    const deltaV: Vec2 = {
      x: -relative.x * damping * dt,
      y: (-buoyancy - relative.y * damping) * dt,
    };
    let impulse: Vec2 = { x: settings.mass * deltaV.x, y: settings.mass * deltaV.y };
    const magnitude = Math.hypot(impulse.x, impulse.y);
    if (magnitude > MAX_IMPULSE) {
      const factor = MAX_IMPULSE / magnitude;
      impulse = { x: impulse.x * factor, y: impulse.y * factor };
    }
    return { impulse, share };
  }
}

/** Ruhige Bereiche stoppen die Bedrohungsuhr; außerhalb läuft sie mit einem Tick weiter. */
export function advanceThreatClock(clock: number, tickAdvanced: boolean): number {
  return tickAdvanced ? clock + 1 : clock;
}

/** Schwierigkeit ändert nur den Vorlauf, nicht die Physik. */
export function scaledWarningTicks(baseTicks: number, difficulty: 'forgiving' | 'balanced' | 'challenging'): number {
  const factor = difficulty === 'forgiving' ? 1.5 : difficulty === 'challenging' ? 0.7 : 1;
  return Math.max(1, Math.round(baseTicks * factor));
}
