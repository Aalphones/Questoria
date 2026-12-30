export type BaseCommand =
  | { readonly type: 'build'; readonly buildingId: string; readonly x: number; readonly y: number }
  | { readonly type: 'upgrade' | 'collect'; readonly id: string }
  | { readonly type: 'move_building'; readonly id: string; readonly x: number; readonly y: number };

/** Züge der Stadt. Felder stehen als „x,y“. */
export type CityPaintCommand =
  | { readonly type: 'city_paint'; readonly mode: 'build'; readonly buildingId: string; readonly spots: readonly { readonly x:number; readonly y:number }[] }
  | { readonly type: 'city_paint'; readonly mode: 'store' | 'remove'; readonly ids: readonly string[] };

export type CityCommand =
  | CityPaintCommand
  | { readonly type: 'lay_roads' | 'remove_roads'; readonly cells: readonly string[] }
  | { readonly type: 'remove_building'; readonly id: string }
  | { readonly type: 'restore_landmark'; readonly buildingId: string }
  | { readonly type: 'start_order'; readonly id: string; readonly recipeId: string }
  | { readonly type: 'buy_idea'; readonly blueprintId: string }
  | { readonly type: 'buy_parcel'; readonly parcelId: string }
  /** Gibt der Welt ihren Platz in der gemeinsamen Stadt oder löst eine Überschneidung auf. */
  | { readonly type: 'join_city' }
  /** Lagert Gebäude ein, die in der gemeinsamen Stadt keinen Platz mehr haben. */
  | { readonly type: 'tidy_city' }
  /** Legt ein Gebäude ins Inventar. */
  | { readonly type: 'store_building'; readonly id: string }
  /** Stellt ein Gebäude aus dem Inventar auf die Karte, ohne Kosten. */
  | { readonly type: 'place_stored'; readonly id: string; readonly x: number; readonly y: number }
  /** Ein ganzer Umbau auf einmal: versetzen, einlagern und aus dem Inventar hinstellen. */
  | {
      readonly type: 'rearrange';
      readonly moves: readonly BuildingSpot[];
      readonly store: readonly string[];
      readonly place: readonly BuildingSpot[];
    };

export interface BuildingSpot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

export type Requirement =
  | { readonly type: 'mission_completed'; readonly episode_id: string }
  | { readonly type: 'base_level_at_least'; readonly level: number }
  | {
      readonly type: 'building_level_at_least';
      readonly building_id: string;
      readonly level: number;
    }
  | { readonly type: 'blueprint_owned'; readonly blueprint_id: string }
  | { readonly type: 'item_owned'; readonly item_id: string }
  | { readonly type: 'all' | 'any'; readonly conditions: readonly Requirement[] };

export interface Recipe {
  readonly resource_id: string;
  readonly units: number;
  readonly period_ms: number;
}

export interface Material {
  readonly resource_id: string;
  readonly amount: number;
}

/** Was ein geflicktes Ding der Figur beim Klettern gibt: gleiten oder Licht. */
export type ItemPower = 'glide' | 'light';

/** Ein Ding, das sich im Atelier flicken lässt. */
export interface ItemRule {
  readonly costs: readonly Material[];
  readonly power?: ItemPower;
}

/** Eine Idee: ein Bauplan, den der Spieler kaufen kann. */
export interface IdeaRule {
  readonly costs: readonly Material[];
  readonly requires?: Requirement;
}

/** Was eine Gebäudestufe im Klettern leichter macht. Kein Level setzt es voraus. */
export type Perk =
  | { readonly type: 'power_seconds'; readonly amount: number }
  | { readonly type: 'color_radius'; readonly amount: number }
  | { readonly type: 'mission_bonus'; readonly resource_id: string; readonly amount: number };

/** Was ein Gebäude fortlaufend herstellt. Bei mehreren Rezepten läuft das gewählte. */
export interface OrderRecipe {
  readonly id: string;
  readonly resource_id: string;
  readonly units: number;
  readonly duration_ms: number;
}

/** Boni eines legendären Gebäudes für seine eigene Welt, in Prozent (ADR-066). */
export interface WorldBonus {
  readonly production_percent?: number;
  readonly storage_percent?: number;
  readonly mission_percent?: number;
}

export interface BuildingLevel {
  readonly world_bonus?: WorldBonus;
  readonly costs: readonly Material[];
  readonly requires?: Requirement;
  /** Wie viele hier wohnen, wie viele hier arbeiten und wie viel Freude das Gebäude macht. */
  readonly residents?: number;
  readonly workers?: number;
  readonly joy?: number;
  readonly recipes?: readonly OrderRecipe[];
  /** Wie viele Durchgänge das Lager des Gebäudes fasst. Ohne Angabe 10. */
  readonly storage_cycles?: number;
  /** Hebt die Herstellung jeder Werkstatt im Umkreis, auch über Weltgrenzen. */
  readonly area?: { readonly radius: number; readonly production_percent: number };
  readonly perks?: readonly Perk[];
  readonly effects: {
    readonly version: 1;
    readonly storage?: readonly Material[];
    readonly production?: Recipe;
  };
}

export interface BuildingRule {
  readonly width: number;
  readonly height: number;
  /** `null`: beliebig oft. */
  readonly max_count: number | null;
  /** Verlangter Bauplan je Stufe. */
  readonly plans?: Readonly<Record<number, string>>;
  /** Steht nur am Straßenrand und arbeitet nur mit Anschluss. */
  readonly needs_road?: boolean;
  readonly needs_water?: boolean;
  readonly style?: string;
  readonly tall?: boolean;
  /** Geschenkt, einmalig und nicht abreißbar. */
  readonly legendary?: boolean;
  readonly levels: readonly BuildingLevel[];
}

/** Ein Rechteck auf dem Raster der Basis. */
export interface CityArea {
  readonly x: number;
  readonly y: number;
  readonly columns: number;
  readonly rows: number;
}

export type GroundKind = 'grass' | 'paved' | 'forest' | 'sand' | 'snow' | 'rock';

export interface DistrictRule extends CityArea {
  readonly id: string;
  readonly requires: true | Requirement;
  /** Mit Preis ist das Viertel Bauland, das der Spieler kauft. */
  readonly costs?: readonly Material[];
  readonly ground?: GroundKind;
}

/** Ein Bauwerk mit festem Platz. Mit `costs` steht dort zuerst eine Ruine. */
export interface LandmarkRule {
  readonly building_id: string;
  readonly x: number;
  readonly y: number;
  readonly costs?: readonly Material[];
  /** Bis dahin ist das Bauwerk noch nicht zu entdecken. */
  readonly requires?: Requirement;
}

/** Vorlage eines Randstücks, Wasser in Feldern ab seiner linken oberen Ecke. */
export interface LandTemplate {
  readonly name: string;
  readonly water?: readonly CityArea[];
}

/** Bauland jenseits des Rasters, Stück für Stück nach rechts und unten. */
export interface ExpansionRule {
  readonly columns: number;
  readonly rows: number;
  readonly costs: readonly Material[];
  /** Aufschlag je schon gekauftem Randstück, höchstens `max_steps` mal. */
  readonly cost_step?: readonly Material[];
  readonly max_steps?: number;
  readonly lands: readonly LandTemplate[];
}

export interface CityRule {
  readonly districts: readonly DistrictRule[];
  readonly water: readonly CityArea[];
  readonly rocks?: readonly CityArea[];
  readonly roads: readonly CityArea[];
  readonly landmarks: readonly LandmarkRule[];
  readonly expansion?: ExpansionRule;
}

export interface BaseRule {
  /** Fehlt bei einer Basis ohne Viertel und Straßen. */
  readonly city?: CityRule;
  /** Gebäude je Art, die der Weg durch die Welt voraussetzt. So viele lassen sich nicht abreißen. */
  readonly requiredBuildings?: Readonly<Record<string, number>>;
  readonly startingResources?: Readonly<Record<string, number>>;
  readonly startingBlueprints?: readonly string[];
  readonly width: number;
  readonly height: number;
  readonly hq: { readonly building_id: string; readonly x: number; readonly y: number };
  readonly capacity: Readonly<Record<string, number>>;
}
