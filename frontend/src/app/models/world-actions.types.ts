import type { HillConfig } from '../features/events/hill-climb/hill.rules';
import type { SingleGameAction, SingleGameConfig } from '../features/single-game/single-game.types';
import type {
  BaseCommand,
  BaseRule,
  BuildingRule,
  CityCommand,
  IdeaRule,
  ItemRule,
  Requirement,
} from './economy.types';
import type { EventType } from './content.types';
import type { HeroRpgConfig } from '../features/hero-rpg/hero-rpg.types';
import type { SquadConfig, RosterWrite, Purchase } from '../features/events/squad-battle/squad.rules';
import type { StrategyConfig } from '../services/strategy-core/simulation';
import type { BoardConfig } from '../features/events/assembly/assembly.rules';
import { SavegameRun, WorldSave } from './savegame.types';
import type { AssemblyProjectWrite, CityShare, HillGarageWrite, WorldProgress } from './world-progress.types';

/** Genau dieser Speicherschritt eines Laufs. Ein anderer Stand gehört einem anderen Gerät oder Tab. */
export interface RunToken {
  readonly runId: string;
  readonly step: number;
  readonly stepRevision?: string;
}

/** Was ein Aufrufer ändern will. Beträge und Ergebnisse stehen nie darin, sie folgen aus den Regeln. */
export type WorldActionInput =
  | { readonly type:'hero_prepared'; readonly expectedRevision:number; readonly team:readonly string[]; readonly purchases:readonly Purchase[] }
  | {
      readonly type: 'visited';
      readonly releaseId: string;
      readonly episodeId: string | null;
      readonly nodeId: string | null;
      /** Nötig beim Releasewechsel mit angefangenem Lauf: Genau dieser Lauf geht mit oder verfällt. */
      readonly run?: { readonly expected: RunToken; readonly isKept: boolean };
    }
  | { readonly type: 'level_chosen'; readonly difficultyLevel: string | null }
  | { readonly type: 'attempt_started'; readonly episodeId: string }
  | {
      readonly type: 'run_started';
      readonly episodeId: string;
      readonly releaseId: string;
      readonly eventCount: number;
      readonly profileId: number;
      readonly attempt: number;
      readonly runId: string;
      readonly expected: RunToken | null;
      readonly resume: boolean;
      readonly taskSets?: import('../services/personal-task-sets').TaskSetBindings;
      readonly adaptation?: import('../services/learning-adapt').Adaptation;
      readonly gameProfile?: import('../services/learning-adapt').GameProfile;
    }
  | { readonly type: 'variant_used'; readonly eventId: string; readonly poolItemId: string }
  | { readonly type: 'tiles_revealed'; readonly scope: string; readonly tileIds: readonly string[] }
  | {
      readonly type: 'run_saved';
      readonly run: Omit<SavegameRun, 'step'>;
      readonly heroRoster?: RosterWrite;
      readonly hillGarage?: HillGarageWrite;
      readonly assemblyProject?: AssemblyProjectWrite;
      /** Der Lauf, der dabei ersetzt oder fortgeschrieben wird. */
      readonly expected: RunToken | null;
    }
  | { readonly type: 'run_cleared'; readonly expected: RunToken }
  | { readonly type: 'mission_completed'; readonly episodeId: string; readonly run: RunToken }
  /** Reine Belohnungsmission von der Karte aus: ein Zug ohne Lauf, ein angefangenes Level bleibt liegen. */
  | {
      readonly type: 'chest_opened';
      readonly episodeId: string;
      readonly releaseId: string;
      readonly profileId: number;
    }
  | SingleGameAction
  | BaseCommand
  | CityCommand
  | { readonly type: 'repair_item'; readonly itemId: string }
  /** Alte offene Züge dürfen keine vom Aufrufer gewählte Instanz mehr anlegen. */
  | {
      readonly type: 'building_constructed';
      readonly instanceId: string;
      readonly buildingId: string;
    }
  | { readonly type: 'settle' }
  | {
      /** Unbestätigter Komplettstand aus dem früheren Sitzungspuffer. */
      readonly type: 'legacy_state';
      readonly original: unknown;
      /** `null`, wenn das Original nicht lesbar ist. */
      readonly save: WorldSave | null;
      /** Nur auf genau dieser Revision anwendbar, `null` nie. */
      readonly revision: number | null;
    };

export type WorldActionType = WorldActionInput['type'];

export interface WorldAction {
  readonly id: string;
  readonly worldId: string;
  readonly releaseId: string | null;
  readonly generation: string;
  readonly baseRevision: number;
  readonly atMs: number;
  readonly expectedLevel?: number;
  readonly input: WorldActionInput;
}

export type Objective =
  | { readonly type: 'completed' }
  | { readonly type: 'correct'; readonly step: number; readonly round?: number }
  | { readonly type: 'collected_at_least'; readonly id: string; readonly amount: number }
  | { readonly type: 'elapsed_ms_at_most'; readonly ms: number };

export type RewardPackage = Partial<
  Pick<
    WorldProgress,
    'resources' | 'items' | 'blueprints' | 'medals' | 'cards' | 'unlockedAreas' | 'unlockedMissions'
  >
>;

/** Art einer Vergabe im Content. In der Vormerkung heißt ein Paket `package`. */
export type AwardKind = 'card' | 'reward';

/** Freigegebene Auswahl einer Vergabestelle. Karten stehen vor den Paketen. */
export interface AwardChoice {
  readonly card_ids?: readonly string[];
  readonly reward_ids?: readonly string[];
  readonly pick?: 'random' | 'listed';
  readonly exclude_owned?: boolean;
}

/**
 * Was ein Schritt vergibt: eine feste Karte (nackte ID), eine feste Karte oder ein festes Paket,
 * ein Wert des Laufs oder eine Auswahl.
 */
export type AwardSource =
  | string
  | { readonly kind: AwardKind; readonly id: string }
  | { readonly $bind: string; readonly kind?: AwardKind }
  | { readonly choice: AwardChoice };

/** Anzeigename und Bild einer ID, so wie der Katalog sie nennt. */
export interface Label {
  readonly name: string;
  readonly image?: string;
}

/** Anzeigedaten nach Art: `resources`, `items`, `blueprints`, `medals`, `cards`, `rewards`, `buildings`. */
export type Labels = Readonly<Record<string, Readonly<Record<string, Label>>>>;

/** Was ein Kletterlevel höchstens hergibt, über alle Fassungen des Schritts. */
export interface ClimbRule {
  readonly hasGates: boolean;
  /** Höchstmenge je Rohstoff. */
  readonly loot: Readonly<Record<string, number>>;
  /** Rohstoff je Fundstelle, die nur einmal zählt, als „spalte,zeile“. */
  readonly finds: Readonly<Record<string, string>>;
  /** Die Knöpfe des Levels als „spalte,zeile“, auch ohne Rohstoff. Fehlt in älteren Projektionen. */
  readonly buttons?: readonly string[];
}

/** Welche Folge ein Abschluss zeigt. `base` gilt, wo keine eigene Variante steht. */
export type CelebrationKind = 'base' | 'first' | 'record' | 'repeat' | 'area';

/** Das Sammelziel einer Mission, sichtbar schon vor dem Gewinn. */
export interface CollectibleGoal {
  readonly card_id?: string;
  readonly medal_id?: string;
  readonly achievement_key?: string;
}

/** Kleine Szene auf der Ortskarte, offen nach dem ersten Abschluss. Position in Prozent der Kachel. */
export interface Discovery {
  readonly tile_id: string;
  readonly x: number;
  readonly y: number;
  readonly name: string;
  readonly illustration: string;
  readonly animation_id: string;
}

export interface MissionRule {
  readonly eventCount: number;
  /** Nur autorisierte Projekt-Speicherstellen, mit den Regeln für Replay. */
  readonly heroBattles?: Readonly<Record<string, SquadConfig>>;
  readonly assemblyProjects?: Readonly<Record<string, BoardConfig>>;
  readonly strategies?: Readonly<Record<string, StrategyConfig>>;
  readonly hillClimbs?: Readonly<Record<string, HillConfig>>;
  /** Typen der Schritte in Reihenfolge. Ältere Projektionen nennen sie nicht. */
  readonly eventTypes?: readonly EventType[];
  readonly objectives?: readonly Objective[];
  readonly first_clear_reward_ids?: readonly string[];
  readonly repeat_reward_ids?: readonly string[];
  /** Einmalige Zugabe, sobald der Bestwert erstmals zwei bzw. drei Trophäen erreicht. */
  readonly second_trophy_reward_ids?: readonly string[];
  readonly third_trophy_reward_ids?: readonly string[];
  readonly unlocks?: Pick<RewardPackage, 'unlockedAreas' | 'unlockedMissions'>;
  /** Vergabestellen nach Schritt. */
  readonly awards?: Readonly<Record<string, AwardSource>>;
  readonly rewardPresentations?: Readonly<Record<string, 'chest' | 'booster' | 'spotlight'>>;
  /** Kletterlevel nach Schritt. */
  readonly climbs?: Readonly<Record<string, ClimbRule>>;
  /** Wiederholbare Runner-Fundstücke je Schritt: Einzel- und Gesamtobergrenze der authored Strecke. */
  readonly runnerLoot?: Readonly<Record<string, { readonly loot: Readonly<Record<string, number>>; readonly total: number }>>;
  /** `finds`: ein Stern für die Tür, je einer für zwei Knöpfe. Sonst zählen die Aufgaben. */
  readonly star_mode?: 'tasks' | 'finds';
  /** Freiwillige Mission. Keine andere wartet auf sie. */
  readonly optional?: boolean;
  /** Gemischtes Kampagnenprofil: Erzählung ohne Kampf oder Pflichtbegegnung. */
  readonly encounter?: 'story' | 'battle';
  readonly collectible?: CollectibleGoal;
  readonly celebration?: Readonly<Partial<Record<CelebrationKind, string>>>;
  readonly discovery?: Discovery;
  /** Gibt es hier Sterne? Fehlt in älteren Projektionen. */
  readonly isRated?: boolean;
}

/** `true` steht für „von Anfang an offen“. */
export type Gate = true | Requirement;

/** Ersatzausstattung für eine Mission, die ein Profil schon vor der Basis abgeschlossen hat. */
export interface TransitionRule {
  readonly episodeId: string;
  readonly rewardIds: readonly string[];
}

/** Zugänge einer Basiswelt. Kartenreihenfolge und Bedingung sperren gemeinsam, wie im Validator. */
export interface ProgressionRule {
  readonly areas: Readonly<Record<string, Gate>>;
  readonly missions: Readonly<Record<string, Gate>>;
  /** Gebiet je Mission, aus den Kartenknoten. */
  readonly missionAreas: Readonly<Record<string, string>>;
  /** Vorige Mission in der Kette über alle Etappen (`StoryCanon::order`). */
  readonly predecessors: Readonly<Record<string, string>>;
  readonly transitions: readonly TransitionRule[];
}

/** Eine andere Welt desselben Profils auf der gemeinsamen Karte, in Stadtfeldern. */
export interface Neighbour {
  readonly worldId: string;
  readonly share: CityShare;
}

/** Spielregeln eines Releases, soweit Aktionen sie brauchen. */
export interface WorldRules {
  readonly heroRpg?: HeroRpgConfig;
  readonly singleGame?: SingleGameConfig;
  /** Die anderen Welten der Stadt. Fehlt, wo niemand nach ihnen gesehen hat. */
  readonly neighbourhood?: readonly Neighbour[];
  /** Die eigene Welt in der Stadt. Nach der Reihenfolge der Kennungen pausieren Werkstätten. */
  readonly cityWorldId?: string;
  /** Der Stand einer anderen Welt ist nicht lesbar. Dann vergibt und räumt niemand Plätze. */
  readonly hasUnknownNeighbours?: boolean;
  readonly missions?: Readonly<Record<string, MissionRule>>;
  readonly rewards?: Readonly<Record<string, RewardPackage>>;
  readonly labels?: Labels;
  readonly cards?: ReadonlySet<string>;
  readonly base?: BaseRule;
  readonly progression?: ProgressionRule;
  readonly buildings: Readonly<Record<string, BuildingRule>>;
  /** Dinge, die sich flicken lassen. */
  readonly items?: Readonly<Record<string, ItemRule>>;
  /** Baupläne, die sich kaufen lassen. */
  readonly ideas?: Readonly<Record<string, IdeaRule>>;
}

/** Liefert `null`, wenn das Release nicht mehr verfügbar ist. */
export type RulesFor = (releaseId: string | null) => WorldRules | null;

export interface ResourceAmount {
  readonly id: string;
  readonly amount: number;
}

/** Genau die tatsächlich neu gebuchten Nicht-Rohstoff-Belohnungen. Keine neuen Spielregeln. */
export interface EarnedReward {
  readonly kind: 'items' | 'blueprints' | 'medals' | 'cards' | 'unlockedAreas' | 'unlockedMissions';
  readonly id: string;
  readonly name: string;
  readonly amount: number | null;
  readonly image: string | null;
}

/** Was ein Abschluss wirklich gebracht hat, für die Anzeige mit Bild und Zahl. */
export interface Loot {
  /** Ins Lager gebuchte Rohstoffe, samt Zugabe der Stadt. */
  readonly resources: readonly ResourceAmount[];
  /** Was nicht mehr ins Lager passte. */
  readonly overflow: readonly ResourceAmount[];
  /** Der Anteil der Stadt an `resources`. */
  readonly helpers: readonly (ResourceAmount & { readonly buildingId: string })[];
  /** Zeilen zu allem, was kein Rohstoff ist. */
  readonly extras: readonly string[];
  readonly earned?: readonly EarnedReward[];
}

export interface TrophyWin {
  readonly trophy: number;
  readonly rewardIds: readonly string[];
}

export type WorldEffect =
  | {
      readonly type: 'mission_completed';
      readonly episodeId: string;
      readonly stars: number;
      /** Bestwert vor dieser Buchung. */
      readonly previousStars: number;
      /** Erstmals erreichte Trophäen samt der Pakete, die sie gebracht haben. */
      readonly newTrophies: readonly TrophyWin[];
      readonly isFirst: boolean;
      readonly gains: readonly string[];
      readonly loot: Loot;
      readonly newCardIds: readonly string[];
      readonly newMedalIds: readonly string[];
    }
  | { readonly type: 'mission_failed'; readonly reason: string }
  | { readonly type: 'item_repaired'; readonly itemId: string }
  | {
      readonly type: 'transition_granted';
      readonly episodeIds: readonly string[];
      readonly gains: readonly string[];
    }
  | {
      readonly type:
        | 'building_constructed'
        | 'building_upgraded'
        | 'building_moved'
        | 'building_removed'
        | 'building_stored'
        | 'building_placed'
        | 'landmark_restored';
      readonly instanceId: string;
    }
  | { readonly type: 'roads_laid' | 'roads_removed'; readonly cells: readonly string[] }
  | { readonly type: 'production_chosen'; readonly instanceId: string; readonly resourceId: string }
  | { readonly type: 'idea_bought'; readonly blueprintId: string }
  | { readonly type: 'parcel_bought'; readonly parcelId: string }
  | { readonly type: 'buildings_stored'; readonly instanceIds: readonly string[] }
  | {
      readonly type: 'city_rearranged';
      readonly moved: readonly string[];
      readonly stored: readonly string[];
      readonly placed: readonly string[];
    }
  | {
      readonly type: 'collected';
      readonly instanceId: string;
      readonly resourceId: string;
      readonly amount: number;
    };

/** Warum die Stadt einen Zug ablehnt. */
export type CityReason =
  | 'occupied'
  | 'outside'
  | 'closed_district'
  | 'water'
  | 'rock'
  | 'needs_water'
  | 'needs_road'
  | 'needs_residents'
  | 'not_enough'
  | 'storage_full'
  | 'not_unlocked'
  | 'not_adjacent'
  | 'already_restored';

export type RejectReason =
  | CityReason
  /** Kommt nur noch in abgelegten Konflikten aus älteren App-Versionen vor. */
  | 'road_in_use'
  | 'generation'
  | 'history'
  | 'release'
  | 'run'
  | 'funds'
  | 'already_owned'
  | 'bounds'
  | 'requirement'
  | 'limit'
  | 'level'
  | 'invalid'
  | 'unknown'
  | 'dependent'
  | 'legacy'
  | 'unreadable';

export interface Rejection {
  readonly error: RejectReason;
  readonly path: string;
}

export type Reduction =
  { readonly state: WorldSave; readonly effects: readonly WorldEffect[] } | Rejection;

/** `storage`: nicht auf dem Gerät abgelegt, `size`: Grenze erreicht, `closed`: Welt gesperrt oder nicht geladen. */
export type DispatchError = RejectReason | 'storage' | 'size' | 'closed';

export type DispatchResult =
  | { readonly ok: true; readonly save: WorldSave; readonly effects: readonly WorldEffect[] }
  | { readonly ok: false; readonly error: DispatchError; readonly path: string };
