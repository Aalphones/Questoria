import type {StrategyCampaign} from '../services/strategy-core/campaign';
import type { HillGarage } from '../features/events/hill-climb/hill.rules';
import type { SingleGameProgress } from '../features/single-game/single-game.types';
import type { Roster } from '../features/events/squad-battle/squad.rules';
import type { CityArea } from './economy.types';

/** `x` und `y` zählen ab dem Ursprung der eigenen Welt. Auf dem Land einer anderen Welt sind sie auch negativ. */
export interface BuildingInstance {
  readonly id: string;
  readonly buildingId: string;
  readonly level: number;
  readonly x: number;
  readonly y: number;
}

/** Stand eines Gebäudes, das herstellt, samt seinem eigenen Lager. */
export interface ProductionState {
  readonly lastSettledAtMs: number;
  readonly remainderMs: number;
  /** Stück im Lager des Gebäudes. Sie gehören erst nach dem Abholen zum Zentrallager. */
  readonly ready: number;
  /** Rohstoff im Lager. Fehlt bei leerem Lager und bei Ständen vor dem Gebäudelager. */
  readonly resourceId?: string;
  /** Gewähltes Rezept, nur bei Gebäuden mit mehreren Arten. */
  readonly recipeId?: string;
}

/** Ein Einzelauftrag aus einem älteren Stand. Er wandert nach seiner Fertigzeit ins Gebäudelager. */
export interface OrderState {
  readonly recipeId: string;
  readonly resourceId: string;
  readonly units: number;
  readonly readyAtMs: number;
}

/** Ein Gebäude, das in seinem Umkreis die Herstellung hebt. */
export interface CityEffectArea {
  readonly rect: CityArea;
  readonly radius: number;
  readonly percent: number;
}

/** Was die anderen Welten von dieser wissen müssen, in Stadtfeldern (ADR-065). */
export interface CityShare {
  readonly land: readonly CityArea[];
  /** Viertel, die noch verschlossen sind. */
  readonly closed: readonly CityArea[];
  readonly water: readonly CityArea[];
  readonly rocks?: readonly CityArea[];
  readonly roads: readonly string[];
  /** Grundflächen von Gebäuden und Ruinen. */
  readonly occupied: readonly CityArea[];
  readonly residents: number;
  readonly jobs: number;
  readonly joy: number;
  readonly areas: readonly CityEffectArea[];
}

/** Der Platz dieser Welt in der gemeinsamen Stadt. */
export interface CityMembership {
  /** Stadtfeld, auf dem Feld 0,0 der Welt liegt. */
  readonly origin: string;
  /** Verlegte Viertel → Versatz in Feldern als „x,y“. */
  readonly shifts?: Readonly<Record<string, string>>;
  readonly share: CityShare;
}

/** Ein bearbeitbarer Entwurf, niemals ein Lagergegenstand. Revisionen werden bei einer Änderung erhöht. */
export interface AssemblyProject {
  readonly revision: number;
  readonly result: string;
  readonly updatedBy: string;
}

export interface AssemblyProjectWrite {
  readonly slot: string;
  readonly expectedRevision: number;
  readonly result: string;
}

export interface HillGarageWrite { readonly garage_id: string; readonly session: string; }

export interface WorldProgress {
  readonly version: 5;
  readonly releaseId: string | null;
  readonly base: { readonly buildings: readonly BuildingInstance[] };
  readonly resources: Readonly<Record<string, number>>;
  readonly items: Readonly<Record<string, number>>;
  readonly production: Readonly<Record<string, ProductionState>>;
  readonly blueprints: readonly string[];
  readonly medals: readonly string[];
  readonly cards: readonly string[];
  /** Spielerbezogene Werkstatt-Projekte je stabiler Autoren-ID. */
  readonly strategyCampaigns?: Readonly<Record<string, StrategyCampaign>>;
  readonly hillGarages?: Readonly<Record<string, HillGarage>>;
  readonly heroRosters?: Readonly<Record<string, Roster>>;
  /** Bestätigt der Abschluss der referenzierten Pflichtmission den Kaderzugang der RPG-Welt. */
  readonly rosterUnlocked?: boolean;
  readonly singleGame?: SingleGameProgress;
  readonly assemblyProjects?: Readonly<Record<string, AssemblyProject>>;
  readonly completedMissions: readonly string[];
  readonly receipts: readonly string[];
  readonly unlockedAreas: readonly string[];
  readonly unlockedMissions: readonly string[];
  /** Straßenfelder der Stadt als „x,y“. */
  readonly roads: readonly string[];
  /** Laufende Aufträge je Gebäude-Instanz. */
  readonly orders: Readonly<Record<string, OrderState>>;
  /** Schon verbuchte Knöpfe und Fundstücke je Mission als „spalte,zeile“. */
  readonly foundButtons: Readonly<Record<string, readonly string[]>>;
  /** Berührte Knöpfe je Mission für Sterne und Erfolge, auch wenn das Lager voll war. */
  readonly touchedButtons?: Readonly<Record<string, readonly string[]>>;
  /** Missionen, in denen ein geschaffter Lauf alle Fäden fand. */
  readonly fullThreadMissions?: readonly string[];
  /** Gekauftes Bauland: Viertel-IDs und Randstücke „land:x:y:spalten:zeilen:vorlage“. */
  readonly parcels?: readonly string[];
  /** Wahrzeichen, das seinen Platz räumen musste → sein Feld als „x,y“. */
  readonly sites?: Readonly<Record<string, string>>;
  /** Eingelagerte Gebäude. Sie zählen zur Höchstzahl, wirken aber nicht. */
  readonly stored?: readonly BuildingInstance[];
  /** Straßenfelder aus dem Content, die der Spieler entfernt hat. */
  readonly removedRoads?: readonly string[];
  /** Fehlt, bis die Welt mit `join_city` ihren Platz in der Stadt bekommt. */
  readonly city?: CityMembership;
}
