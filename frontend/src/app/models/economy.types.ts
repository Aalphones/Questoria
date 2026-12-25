export type BaseCommand =
  | { readonly type: 'build'; readonly buildingId: string; readonly x: number; readonly y: number }
  | { readonly type: 'upgrade' | 'collect'; readonly id: string }
  | { readonly type: 'move_building'; readonly id: string; readonly x: number; readonly y: number };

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

export interface BuildingLevel {
  readonly costs: readonly Material[];
  readonly requires?: Requirement;
  readonly effects: {
    readonly version: 1;
    readonly storage?: readonly Material[];
    readonly production?: Recipe;
  };
}

export interface BuildingRule {
  readonly width: number;
  readonly height: number;
  readonly max_count: number;
  readonly blueprint_id?: string;
  readonly levels: readonly BuildingLevel[];
}

export interface BaseRule {
  readonly startingResources?: Readonly<Record<string, number>>;
  readonly startingBlueprints?: readonly string[];
  readonly width: number;
  readonly height: number;
  readonly hq: { readonly building_id: string; readonly x: number; readonly y: number };
  readonly capacity: Readonly<Record<string, number>>;
}
