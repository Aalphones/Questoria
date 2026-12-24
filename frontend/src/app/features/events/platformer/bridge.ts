import { shapeFor, isFree } from './body';
import { Cell } from './level';
import { Terrain } from './terrain';

/** Ein gespannter Faden von Halt zu Halt, auf dem man über jedes Hindernis hinweggeht. */

const ARCH_STEP = 0.5;
const MAX_ARCH = 8;
const DEFAULT_ARCH = 1.5;
const SAMPLES = 40;

export interface BridgePoint {
  readonly x: number;
  readonly y: number;
}

export interface Bridge {
  readonly from: BridgePoint;
  readonly to: BridgePoint;
  /** Laufrichtung vom Anfang zum Ende. */
  readonly direction: -1 | 1;
  /** So hoch wölbt sich die Mitte über die gerade Linie. */
  readonly arch: number;
}

export const NO_BRIDGES: readonly Bridge[] = [];

/** Die Figur auf einer Brücke, `progress` ist der Anteil des Wegs. */
export interface BridgeRide {
  readonly bridge: Bridge;
  readonly progress: number;
}

/** Eine Kette von Halt zu Halt, jede Brücke beginnt, wo die vorige endet. */
export function spanBridges(terrain: Terrain, stops: readonly Cell[]): readonly Bridge[] {
  return stops
    .slice(1)
    .map((goal: Cell, index: number) => spanBridge(terrain, stops[index] ?? goal, goal));
}

export function isBridgeTo({ to }: Bridge, cell: Cell): boolean {
  const goal = feetOn(cell);

  return to.x === goal.x && to.y === goal.y;
}

/** Der flachste Bogen, der an keiner Wand hängen bleibt. Gibt es keinen, führt er hindurch. */
function spanBridge(terrain: Terrain, start: Cell, goal: Cell): Bridge {
  const from = feetOn(start);
  const to = feetOn(goal);
  const direction = to.x < from.x ? -1 : 1;

  for (let arch = 0; arch <= MAX_ARCH; arch += ARCH_STEP) {
    const bridge: Bridge = { from, to, direction, arch };

    if (isClear(terrain, bridge)) {
      return bridge;
    }
  }

  return { from, to, direction, arch: DEFAULT_ARCH };
}

export function pointOnBridge(bridge: Bridge, progress: number): BridgePoint {
  const { from, to, arch } = bridge;

  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress - 4 * arch * progress * (1 - progress),
  };
}

export function bridgeLength({ from, to }: Bridge): number {
  return Math.max(Math.hypot(to.x - from.x, to.y - from.y), 1);
}

function feetOn(cell: Cell): BridgePoint {
  return { x: cell.column + 0.5, y: cell.row + 1 };
}

function isClear(terrain: Terrain, bridge: Bridge): boolean {
  for (let sample = 1; sample < SAMPLES; sample++) {
    const { x, y } = pointOnBridge(bridge, sample / SAMPLES);

    if (!isFree(terrain, x, y, shapeFor(false))) {
      return false;
    }
  }

  return true;
}
