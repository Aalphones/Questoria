import { MirroredSavegame, WorldSave } from '../models/savegame.types';
import { WorldActionInput } from '../models/world-actions.types';
import { decodeState, isReleaseBound } from './savegame-codec';

/**
 * Übernahme der Sitzungspuffer aus der Zeit vor dem Journal. Kann entfallen, sobald kein Tab von
 * damals mehr offen sein kann.
 */
const PENDING_PREFIX = 'questoria.save.v2.';
const CONFLICT_PREFIX = 'questoria.save.conflict.';

export interface LegacySave {
  readonly id: string;
  readonly world: string;
  readonly input: Extract<WorldActionInput, { type: 'legacy_state' }>;
}

export interface LegacyBuffer {
  readonly storageKey: string;
  readonly saves: readonly LegacySave[];
}

/** `upgraded` nennt Welten, deren Serverstand schon neuer ist als das alte Pufferformat. */
export function readLegacyBuffers(
  storage: Storage,
  account: number,
  profile: number,
  upgraded: ReadonlySet<string>,
): readonly LegacyBuffer[] {
  const scope = JSON.stringify([account, profile]);
  const buffers: LegacyBuffer[] = [];
  const pending = storage.getItem(PENDING_PREFIX + scope);

  if (pending !== null) {
    const worlds: unknown = JSON.parse(pending);
    if (typeof worlds !== 'object' || worlds === null || Array.isArray(worlds)) {
      throw new Error('Alter Sitzungspuffer ist nicht lesbar.');
    }
    buffers.push({
      storageKey: PENDING_PREFIX + scope,
      saves: Object.entries(worlds).map(([world, original]: [string, unknown]) => ({
        id: `legacy:${stamp(original)}`,
        world,
        input: legacyInput(original, !upgraded.has(world) || isCurrentFormat(original)),
      })),
    });
  }

  for (const storageKey of Object.keys(storage)) {
    const conflict = conflictKey(storageKey);
    if (conflict?.scope !== scope) continue;
    const original: unknown = parse(storage.getItem(storageKey));
    buffers.push({
      storageKey,
      saves: [{ id: conflict.id, world: conflict.world, input: legacyInput(original, false) }],
    });
  }

  return buffers;
}

/** Aufbau: Präfix, JSON aus Bereich und Welt, Punkt, Kennung. */
function conflictKey(storageKey: string): { scope: string; world: string; id: string } | null {
  if (!storageKey.startsWith(CONFLICT_PREFIX)) return null;
  const split = storageKey.lastIndexOf('.');
  const key = parse(storageKey.slice(CONFLICT_PREFIX.length, split));
  if (!Array.isArray(key)) return null;
  const [scope, world]: unknown[] = key;
  return typeof scope === 'string' && typeof world === 'string'
    ? { scope, world, id: storageKey.slice(split + 1) }
    : null;
}

function legacyInput(original: unknown, isAdoptable: boolean): LegacySave['input'] {
  const { save, revision } = readMirrored(original);
  return { type: 'legacy_state', original, save, revision: isAdoptable ? revision : null };
}

function readMirrored(value: unknown): { save: WorldSave | null; revision: number | null } {
  const { episodeId, nodeId, revision, state } = (value ?? {}) as Partial<MirroredSavegame>;
  const isPosition = (position: unknown): position is string | null =>
    position === null || typeof position === 'string';
  if (!isPosition(episodeId) || !isPosition(nodeId) || !Number.isSafeInteger(revision)) {
    return { save: null, revision: null };
  }
  try {
    return { save: { episodeId, nodeId, state: decodeState(state, true) }, revision: revision ?? null };
  } catch {
    return { save: null, revision: null };
  }
}

function isCurrentFormat(original: unknown): boolean {
  return isReleaseBound((original as Partial<MirroredSavegame> | null)?.state);
}

function stamp(original: unknown): string {
  return String((original as Partial<MirroredSavegame> | null)?.updatedAt);
}

function parse(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? 'null');
  } catch {
    return raw;
  }
}
