import { Economy } from '../../models/content.types';
import { BlockReason, LocalFailure, RejectedMove } from '../../models/save-journal.types';
import { SavegameState } from '../../models/savegame.types';
import { RejectReason } from '../../models/world-actions.types';
import { isSubstantive } from '../../services/world-actions';

export type SaveStatusKind = 'saved' | 'local' | 'conflict' | 'failed';
/** Ortsname je `episode_id`. */
export type MissionNames = ReadonlyMap<string, string>;

export interface MoveText {
  readonly label: string;
  readonly reason: string;
}

export const STATUS_LABELS: Readonly<Record<SaveStatusKind, string>> = {
  saved: 'Gespeichert',
  local: 'Auf diesem Gerät',
  conflict: 'Konflikt ansehen',
  failed: 'Nicht gespeichert',
};

export const FAILURE_TEXTS: Readonly<Record<LocalFailure, string>> = {
  storage:
    'Dieses Gerät konnte den letzten Schritt nicht speichern. Vielleicht ist der Speicher voll oder für diese Seite gesperrt. Lass den Tab geöffnet, schaffe Platz und spiele dann weiter.',
  size: 'Der Spielstand dieser Welt ist zu groß geworden. Der letzte Schritt wurde nicht gespeichert.',
};

export const BLOCK_TEXTS: Readonly<Record<BlockReason, string>> = {
  update_required:
    'Dieser Spielstand braucht eine neuere Version der App. Lade die Seite neu. Bis dahin wird nichts gespeichert.',
  rejected:
    'Der Server hat den Spielstand abgelehnt. Deine offenen Schritte bleiben auf diesem Gerät.',
  release: 'Diese Version der Welt gibt es nicht mehr. Neue Schritte werden nicht gespeichert.',
  unavailable:
    'Diese Welt ist für dich gerade nicht verfügbar. Offene Schritte bleiben auf diesem Gerät.',
};

const REASON_TEXTS: Readonly<Record<RejectReason, string>> = {
  generation: 'Die Welt wurde inzwischen auf Anfang gesetzt.',
  history:
    'Der Verlauf auf dem Server reicht nicht weit genug zurück. Es ist nicht sicher, ob dieser Schritt schon zählt.',
  release: 'Der Schritt gehört zu einer anderen Version der Welt.',
  run: 'Eine andere Mission oder ein anderer Schritt wurde inzwischen gespeichert.',
  funds: 'Dafür ist nicht mehr genug Material da.',
  not_enough: 'Dafür ist nicht mehr genug Material da.',
  already_owned: 'Das gehört dir schon.',
  occupied: 'Dort steht oder läuft inzwischen etwas anderes.',
  outside: 'Dort lässt sich nicht bauen.',
  closed_district: 'Das Viertel ist noch geschlossen.',
  water: 'Auf Wasser lässt sich nicht bauen.',
  rock: 'Auf Felsen lässt sich nicht bauen.',
  needs_water: 'Dem Gebäude fehlt Wasser am Rand.',
  needs_road: 'Dort fehlt die Straße.',
  needs_residents: 'Dafür wohnen zu wenige in der Stadt.',
  storage_full: 'Im Lager ist kein Platz mehr.',
  road_in_use: 'Die Straße wird noch gebraucht.',
  not_unlocked: 'Das ist noch nicht freigeschaltet.',
  not_adjacent: 'Das Land grenzt noch nicht an deine Stadt.',
  already_restored: 'Das Bauwerk steht schon wieder.',
  bounds: 'Das Gebäude passt dort nicht auf das Raster.',
  requirement: 'Eine Voraussetzung oder ein Bauplan fehlt.',
  limit: 'Die höchste Stufe oder Gebäudezahl ist erreicht.',
  level: 'Die Gebäudestufe hat sich inzwischen geändert.',
  invalid: 'Menge, Zeit oder Gebäudestufe ist ungültig.',
  unknown: 'Diese Version der Welt kennt das nicht.',
  dependent: 'Der Schritt baut auf einem anderen auf, der nicht gilt.',
  legacy: 'Der Spielstand auf dem Server ist neuer als dieser alte Zwischenstand.',
  unreadable: 'Dieser alte Zwischenstand lässt sich nicht lesen.',
};

export function formatTime(atMs: number): string {
  return new Date(atMs).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
}

/** Mehrere Schritte derselben Mission mit demselben Grund ergeben eine Zeile. */
export function describeMoves(
  moves: readonly RejectedMove[],
  names: MissionNames,
  economy: Economy | undefined,
): readonly MoveText[] {
  const texts = new Map<string, MoveText>();
  for (const move of moves) {
    if (!isSubstantive(move.action)) continue;
    const text = { label: labelOf(move, names, economy), reason: REASON_TEXTS[move.reason] };
    texts.set(text.label, texts.get(text.label) ?? text);
  }
  return [...texts.values()];
}

function labelOf(
  { action }: RejectedMove,
  names: MissionNames,
  economy: Economy | undefined,
): string {
  const { input } = action;
  const mission = (episodeId: string): string => `Mission „${names.get(episodeId) ?? episodeId}“`;

  switch (input.type) {
    case 'single_game_hill_upgrade':
      return 'Fahrzeug verbessert';
    case 'single_game_strategy_start':
      return 'Strategiepartie beginnen';
    case 'single_game_strategy_checkpoint':
      return 'Strategiepartie sichern';
    case 'single_game_hill_start':
    case 'single_game_hill_checkpoint':
    case 'single_game_hill_finish':
      return 'Bergfahrt gespielt';
    case 'single_game_rally_start':
    case 'single_game_rally_advance':
      return 'Micro-Rallye gespielt';
    case 'single_game_start':
    case 'single_game_move':
      return 'Einzelspiel gespielt';
    case 'single_game_equip':
      return 'Spieloptik ausgewählt';
    case 'single_game_abandon':
      return 'Partie beendet';
    case 'hero_prepared':
      return 'Heldenteam vorbereitet';
    case 'run_saved':
      return `${mission(input.run.episodeId)} gespielt`;
    case 'mission_completed':
      return `${mission(input.episodeId)} abgeschlossen`;
    case 'chest_opened':
      return `Truhe „${names.get(input.episodeId) ?? input.episodeId}“ geöffnet`;
    case 'build':
    case 'building_constructed':
      return `Gebäude „${economy?.building[input.buildingId]?.name ?? input.buildingId}“ gebaut`;
    case 'upgrade':
      return 'Gebäude ausgebaut';
    case 'move_building':
      return 'Gebäude verschoben';
    case 'collect':
      return 'Produktion eingesammelt';
    case 'repair_item':
      return `„${economy?.item[input.itemId]?.name ?? input.itemId}“ geflickt`;
    case 'lay_roads':
      return 'Straße gelegt';
    case 'remove_roads':
      return 'Straße entfernt';
    case 'remove_building':
      return 'Gebäude abgerissen';
    case 'restore_landmark':
      return `„${economy?.building[input.buildingId]?.name ?? input.buildingId}“ aufgebaut`;
    case 'start_order':
      return 'Herstellung gewählt';
    case 'buy_idea':
      return `Idee „${economy?.blueprint[input.blueprintId]?.name ?? input.blueprintId}“ gekauft`;
    case 'buy_parcel':
      return 'Land gekauft';
    case 'legacy_state':
      return 'Älterer Zwischenstand aus diesem Tab';
    default:
      return 'Kleine Änderung';
  }
}

export function describeState(
  state: SavegameState,
  names: MissionNames,
  economy: Economy | undefined,
): readonly string[] {
  const completed = Object.keys(state.progress).length;
  const lines = [completed === 1 ? '1 Mission geschafft' : `${completed} Missionen geschafft`];
  if (state.run !== null) {
    const { episodeId } = state.run;
    lines.push(`Angefangen: Mission „${names.get(episodeId) ?? episodeId}“`);
  }
  for (const [resourceId, amount] of Object.entries(state.worldProgress.resources)) {
    lines.push(`${economy?.resource[resourceId]?.name ?? resourceId}: ${amount}`);
  }
  return lines;
}
