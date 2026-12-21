import { ConfirmedSave, JournalEntry, SaveConflict, SavePacket } from '../models/save-journal.types';
import {
  EMPTY_SAVEGAME_STATE,
  SavegameResponse,
  SavegameState,
} from '../models/savegame.types';
import { RulesFor, WorldAction } from '../models/world-actions.types';
import { decodeState, sealState } from './savegame-codec';
import { conflictFrom, replay } from './world-actions';

/** Reine Übergänge eines Journaleintrags. Uhr und Kennungen ausgenommen, kein Zugriff nach außen. */

export function confirmedFrom(row: SavegameResponse): ConfirmedSave {
  return {
    state: decodeState(row.state),
    episodeId: row.episode_id,
    nodeId: row.node_id,
    revision: row.revision,
    updatedAt: row.updated_at,
  };
}

/** Friert den lokalen Stand als Paket ein. Ein offenes Paket bleibt unverändert. */
export function freeze(entry: JournalEntry): JournalEntry {
  const { local, base, actions } = entry;
  // Ein alter Lauf ohne Release wartet auf die Bindung beim Öffnen der Welt.
  const isUnbound = local.state.run !== null && local.state.worldProgress.releaseId === null;
  if (entry.packet !== null || actions.length === 0 || isUnbound) return entry;

  const id = crypto.randomUUID();
  return {
    ...entry,
    packet: {
      id,
      expectedRevision: base.revision,
      actionIds: actions.map((action: WorldAction) => action.id),
      episodeId: local.episodeId,
      nodeId: local.nodeId,
      state: sealState(local.state, base.revision, id),
      isReset: false,
    },
  };
}

/**
 * Leerer Stand mit neuer Generation auf der bestätigten Basis. Stufe, Release, Versuchszähler und
 * zuletzt benutzte Fassungen bleiben, damit die Welt danach neue Aufgaben zieht.
 */
export function freezeReset(entry: JournalEntry): JournalEntry {
  const { base, actions } = entry;
  const id = crypto.randomUUID();
  const { settings, attempts, recentVariants, worldProgress } = entry.local.state;
  const state: SavegameState = {
    ...EMPTY_SAVEGAME_STATE,
    settings,
    attempts,
    recentVariants,
    sync: { ...base.state.sync, generation: crypto.randomUUID() },
    worldProgress: { ...EMPTY_SAVEGAME_STATE.worldProgress, releaseId: worldProgress.releaseId },
  };
  return {
    ...entry,
    packet: {
      id,
      expectedRevision: base.revision,
      actionIds: actions.map((action: WorldAction) => action.id),
      episodeId: null,
      nodeId: null,
      state: sealState(state, base.revision, id),
      isReset: true,
    },
  };
}

/** Antwort auf genau dieses Paket. Hat ein anderer Tab sie schon verarbeitet, bleibt alles stehen. */
export function confirm(
  entry: JournalEntry,
  packetId: string,
  server: ConfirmedSave,
  rules: RulesFor,
): JournalEntry {
  return entry.packet?.id === packetId ? rebase(entry, server, rules, true) : entry;
}

/**
 * Setzt einen frisch gelesenen Serverstand als Basis ein. `knownRevision` ist die Basis vor der
 * Abfrage: Ist das Journal seitdem weiter, war die Antwort veraltet.
 */
export function reconcile(
  entry: JournalEntry,
  server: ConfirmedSave,
  knownRevision: number,
  rules: RulesFor,
): JournalEntry {
  const { base, packet } = entry;
  if (server.revision < base.revision && base.revision > knownRevision) return entry;

  const isProven = continues(base, server);
  if (server.revision === base.revision && isProven) {
    // Das Paket ist nicht angekommen. Ein Zurücksetzen verlangt dann einen neuen Auftrag.
    return packet?.isReset ? { ...entry, packet: null } : entry;
  }

  return rebase(entry, server, rules, isProven);
}

/** Reichen die Belege des Servers lückenlos bis zur Basis zurück und stimmt diese überein? */
function continues(base: ConfirmedSave, server: ConfirmedSave): boolean {
  if (server.revision < base.revision) return false;
  const log = new Map(server.state.sync.packages);
  const recorded = log.get(base.revision);
  const isTrimmed = recorded === undefined && server.revision > base.revision;
  if (!isTrimmed && recorded !== new Map(base.state.sync.packages).get(base.revision)) return false;

  for (let revision = base.revision + 1; revision <= server.revision; revision += 1) {
    if (!log.has(revision)) return false;
  }
  return true;
}

/** Ein Paket gilt als Ganzes oder gar nicht, sein Beleg steht im selben Zustand wie seine Wirkung. */
function rebase(
  entry: JournalEntry,
  server: ConfirmedSave,
  rules: RulesFor,
  isProven: boolean,
): JournalEntry {
  const { packet } = entry;
  const isApplied = server.state.sync.packages.some(([, packageId]) => packageId === packet?.id);
  const sent = new Set(isApplied ? packet?.actionIds : []);
  const open = entry.actions.filter((action: WorldAction) => !sent.has(action.id));
  return withReplay({ ...entry, packet: null }, server, open, rules, isProven);
}

function withReplay(
  entry: JournalEntry,
  base: ConfirmedSave,
  open: readonly WorldAction[],
  rules: RulesFor,
  isProven: boolean,
): JournalEntry {
  const { local, accepted, rejected } = replay(base, open, rules, isProven);
  return {
    ...entry,
    base,
    local,
    actions: accepted,
    conflicts: [...entry.conflicts, ...conflictFrom(rejected)],
  };
}

/** Der Server kennt das Release des Pakets nicht mehr. Nur Züge ohne diese Bindung laufen weiter. */
export function separateRelease(
  entry: JournalEntry,
  packet: SavePacket,
  rules: RulesFor,
): JournalEntry {
  if (entry.packet?.id !== packet.id) return entry;
  const lost = packet.state.worldProgress.releaseId;
  const isBound = ({ releaseId, input }: WorldAction): boolean =>
    releaseId === lost || (input.type === 'visited' && input.releaseId === lost);
  const moves = entry.actions
    .filter(isBound)
    .map((action: WorldAction) => ({
      action,
      reason: 'release' as const,
      path: 'worldProgress.releaseId',
    }));
  const open = entry.actions.filter((action: WorldAction) => !isBound(action));
  return withReplay(
    { ...entry, packet: null, conflicts: [...entry.conflicts, ...conflictFrom(moves)] },
    entry.base,
    open,
    rules,
    true,
  );
}

export function discardConflict(entry: JournalEntry, conflictId: string): JournalEntry {
  const conflicts = entry.conflicts.filter(({ id }: SaveConflict) => id !== conflictId);
  return { ...entry, conflicts };
}
