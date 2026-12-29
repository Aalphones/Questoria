import type { Cell } from '../../services/city.rules';
import type { RoadTool } from '../../services/city-view.rules';

/** Was in der Stadt gerade gewählt oder in der Hand ist. */
export type CitySelection =
  | { readonly kind: 'none' }
  | { readonly kind: 'building' | 'landmark' | 'district'; readonly id: string }
  | ({ readonly kind: 'place'; readonly buildingId: string } & Cell)
  | ({ readonly kind: 'move'; readonly id: string } & Cell)
  /** Ein Gebäude aus dem Inventar in der Hand. */
  | ({ readonly kind: 'unstore'; readonly id: string } & Cell)
  | { readonly kind: 'road'; readonly tool: RoadTool }
  /** Das Info-Fenster zu einem Gebäude des Baumenüs. */
  | { readonly kind: 'info'; readonly buildingId: string }
  /** Ein vorgeschlagener Weg an ein Haus, noch nicht gebaut. */
  | { readonly kind: 'proposal'; readonly fromId: string; readonly cells: readonly Cell[] };

export const NOTHING: CitySelection = { kind: 'none' };

export interface CityMessage {
  readonly kind: 'done' | 'error' | 'moment';
  readonly text: string;
}
