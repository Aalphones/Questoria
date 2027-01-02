import type { Vec2 } from './physics-types';

/**
 * Gemeinsame Wasseroberfläche für Land (Flut) und Boot (Wellen, Strömung).
 * Kanonische Achsen: y nach oben, wie in der Physik und beim Hill-Climb-Rig.
 * Wer y nach unten führt (Kletterlevel), rechnet über `sampleWaterYDown` ausdrücklich um.
 */
export interface WaterWaveShare {
  readonly amplitude: number;
  readonly wavelength: number;
  readonly direction: number;
  readonly period: number;
  readonly phase?: number;
}

export interface WaterWaveTrain {
  readonly id: string;
  readonly physical: boolean;
  readonly baseline: number;
  readonly shares: readonly WaterWaveShare[];
}

export interface WaterLevelPoint {
  readonly tick: number;
  readonly height: number;
}

export interface WaterFlowSection {
  readonly id: string;
  readonly from_x: number;
  readonly to_x: number;
  readonly vx: number;
  readonly vy?: number;
}

export interface WaterDefinition {
  readonly baseline: number;
  readonly level?: readonly WaterLevelPoint[];
  readonly waves?: readonly WaterWaveTrain[];
  readonly flows?: readonly WaterFlowSection[];
}

export interface WaterSample {
  /** Wasserhöhe in der kanonischen y-nach-oben-Achse. */
  readonly height: number;
  readonly verticalVelocity: number;
  readonly flow: Vec2;
  /** Einheitsnormale der Oberfläche, y nach oben. */
  readonly normal: Vec2;
  /** ID des wirksamen physischen Wellenzugs, null bei ruhender Fläche. */
  readonly trainId: string | null;
  /** Höchste rein dekorative Oberfläche, ohne Kraftwirkung. */
  readonly decorativeHeight: number | null;
}

export interface WaterSampleYDown {
  readonly height: number;
  readonly verticalVelocity: number;
  readonly flow: Vec2;
  readonly normal: Vec2;
  readonly trainId: string | null;
  readonly decorativeHeight: number | null;
}

const TICKS_PER_SECOND = 60;

function levelAt(definition: WaterDefinition, tick: number): { height: number; velocity: number } {
  const points = definition.level;
  if (!points || points.length === 0) return { height: 0, velocity: 0 };
  const first = points[0];
  if (!first) return { height: 0, velocity: 0 };
  if (tick <= first.tick) return { height: first.height, velocity: 0 };
  const last = points[points.length - 1];
  if (!last) return { height: first.height, velocity: 0 };
  if (tick >= last.tick) return { height: last.height, velocity: 0 };
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    if (!previous || !current || tick > current.tick) continue;
    const span = current.tick - previous.tick;
    if (span <= 0) return { height: current.height, velocity: 0 };
    const share = (tick - previous.tick) / span;
    return {
      height: previous.height + (current.height - previous.height) * share,
      velocity: (current.height - previous.height) / span,
    };
  }
  return { height: last.height, velocity: 0 };
}

interface TrainOpportunity {
  readonly height: number;
  readonly slope: number;
  readonly verticalVelocity: number;
}

function trainAt(train: WaterWaveTrain, base: number, x: number, tick: number): TrainOpportunity {
  let height = train.baseline + base;
  let slope = 0;
  let verticalVelocity = 0;
  for (const share of train.shares) {
    const angular = 2 * Math.PI * (share.direction * x / share.wavelength - tick / (TICKS_PER_SECOND * share.period)) + (share.phase ?? 0);
    const sine = Math.sin(angular);
    const cosine = Math.cos(angular);
    height += share.amplitude * sine;
    slope += share.amplitude * cosine * (2 * Math.PI * share.direction / share.wavelength);
    verticalVelocity -= share.amplitude * cosine * (2 * Math.PI / (TICKS_PER_SECOND * share.period));
  }
  return { height, slope, verticalVelocity };
}

function flowAt(definition: WaterDefinition, x: number): Vec2 {
  for (const section of definition.flows ?? []) {
    if (x >= section.from_x && x <= section.to_x) return { x: section.vx, y: section.vy ?? 0 };
  }
  return { x: 0, y: 0 };
}

function normalFromSlope(slope: number): Vec2 {
  const length = Math.hypot(-slope, 1);
  return { x: -slope / length, y: 1 / length };
}

/**
 * Liefert die wirksame Oberfläche an Position x zum Tick. Höchste physische Welle gewinnt,
 * Gleichstand entscheidet die stabile Zug-ID. Dekoration wird nur ausgewiesen, nie zur Kraft.
 */
export function sampleWater(definition: WaterDefinition, x: number, tick: number): WaterSample {
  const level = levelAt(definition, tick);
  let chosen: (TrainOpportunity & { id: string }) | null = null;
  let decorativeHeight: number | null = null;
  for (const train of definition.waves ?? []) {
    const opportunity = trainAt(train, definition.baseline + level.height, x, tick);
    if (!train.physical) {
      decorativeHeight = decorativeHeight === null ? opportunity.height : Math.max(decorativeHeight, opportunity.height);
      continue;
    }
    if (chosen === null || opportunity.height > chosen.height + 1e-9
      || (Math.abs(opportunity.height - chosen.height) <= 1e-9 && train.id < chosen.id)) {
      chosen = { id: train.id, ...opportunity };
    }
  }
  const flow = flowAt(definition, x);
  if (chosen === null) {
    return {
      height: definition.baseline + level.height,
      verticalVelocity: level.velocity,
      flow,
      normal: { x: 0, y: 1 },
      trainId: null,
      decorativeHeight,
    };
  }
  return {
    height: chosen.height,
    verticalVelocity: chosen.verticalVelocity + level.velocity,
    flow,
    normal: normalFromSlope(chosen.slope),
    trainId: chosen.id,
    decorativeHeight,
  };
}

/** Dieselbe Abfrage in der Bildschirmachse y nach unten (Kletterlevel, Canvas). */
export function sampleWaterYDown(definition: WaterDefinition, x: number, tick: number): WaterSampleYDown {
  const sample = sampleWater(definition, x, tick);
  return {
    height: -sample.height,
    verticalVelocity: -sample.verticalVelocity,
    flow: { x: sample.flow.x, y: -sample.flow.y },
    normal: { x: sample.normal.x, y: -sample.normal.y },
    trainId: sample.trainId,
    decorativeHeight: sample.decorativeHeight === null ? null : -sample.decorativeHeight,
  };
}

/** Wie tief ein Punkt unter der Oberfläche liegt, in Metern, nie negativ. y nach oben. */
export function submergedDepth(point: Vec2, surface: WaterSample): number {
  return Math.max(0, surface.height - point.y);
}
