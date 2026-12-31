/**
 * Daten dynamischer Missionen, beschrieben in `data/_authoring/JSON_SCHEMA_REFERENCE.md`
 * („Datenpools und dynamische Felder“). Feldnamen wie im Content.
 */

export type ContentKind =
  | 'area'
  | 'mission'
  | 'card'
  | 'resource'
  | 'item'
  | 'medal'
  | 'blueprint'
  | 'building'
  | 'reward';

export type AssetRole =
  | 'answer'
  | 'sprite'
  | 'illustration'
  | 'background'
  | 'prop'
  | 'achievement'
  | 'voice';

export interface ContentReference {
  readonly $content: { readonly kind: ContentKind; readonly id: string };
}

export interface AssetReference {
  readonly $asset: { readonly role: AssetRole; readonly id: string };
}

export interface DataObject {
  readonly [key: string]: DataValue;
}

/** `null` ist ein Wert. Ein fehlendes Feld ist keiner und bricht das Lesen ab. */
export type DataValue =
  | string
  | number
  | boolean
  | null
  | readonly DataValue[]
  | ContentReference
  | AssetReference
  | DataObject;

export interface DataPoolEntry {
  readonly learning_objective?: string;
  readonly stage?: 1 | 2 | 3;
  readonly help_text?: string;
  /** Orientation describes controls/general task; hint supplies academic assistance. */
  readonly help_kind?: 'orientation' | 'hint';
  readonly help_audio_path?: string;
  readonly id: string;
  readonly value: DataValue;
  readonly label?: string;
  readonly tags?: readonly string[];
  /** Vorgabe 1. */
  readonly weight?: number;
  readonly image_asset_id?: string;
  readonly audio_asset_id?: string;
  readonly metadata?: DataObject;
}

export interface DataPool {
  readonly id: string;
  readonly entries: readonly DataPoolEntry[];
}

export type DataType = { readonly nullable?: boolean } & (
  | { readonly type: 'text' | 'number' | 'boolean' }
  | { readonly type: 'content'; readonly kind: ContentKind }
  | { readonly type: 'asset'; readonly role: AssetRole }
  | { readonly type: 'list'; readonly items: DataType; readonly min_items?: number }
  | { readonly type: 'object'; readonly fields: Readonly<Record<string, DataType>> }
);

/** `round` endet mit der Runde, `mission` mit dem Lauf. */
export type DataScope = 'round' | 'mission';

export interface DataOutput {
  readonly scope: DataScope;
  readonly name: string;
  readonly type: DataType;
}

export type DataContext = Readonly<Record<DataScope, DataObject>>;

export interface DrawState {
  readonly cursor: number;
  readonly remaining: readonly string[];
  readonly previous: string;
}

export interface MissionData {
  readonly pendingObjectives?: readonly string[];
  readonly picked?: Readonly<Record<string, readonly string[]>>;
  readonly context: DataContext;
  readonly draws: Readonly<Record<string, DrawState>>;
}

export interface MetadataRule {
  key: string;
  op: 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge';
  value: string | number | boolean;
}

export interface DrawSource {
  pool: string;
  ids?: string[];
  exclude_ids?: string[];
  tags?: string[];
  exclude_tags?: string[];
  all?: MetadataRule[];
  any?: MetadataRule[];
}

export interface GenerateConfig {
  mode: 'random' | 'weighted_random' | 'sequential' | 'shuffle';
  sources: DrawSource[];
  count: number;
  replacement?: boolean;
  avoid_previous?: boolean;
  field?: string;
}
