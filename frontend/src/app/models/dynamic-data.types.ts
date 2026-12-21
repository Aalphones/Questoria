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
