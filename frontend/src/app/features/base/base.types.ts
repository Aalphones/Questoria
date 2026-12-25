import type { RoadTool } from '../../services/city-view.rules';

/** Was gerade gewählt oder in der Hand ist. Setzen und Versetzen führen den Platz des Umrisses mit. */
export type BaseSelection =
  | { readonly kind: 'none' }
  | { readonly kind: 'building' | 'landmark' | 'district'; readonly id: string }
  | { readonly kind: 'place'; readonly buildingId: string; readonly x: number; readonly y: number }
  | { readonly kind: 'move'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'road'; readonly tool: RoadTool };

export interface BaseMessage {
  /** `moment` feiert etwas Seltenes, etwa ein wieder aufgebautes Wahrzeichen. */
  readonly kind: 'done' | 'error' | 'moment';
  readonly text: string;
}
