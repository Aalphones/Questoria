export type IslandBadge =
  | { readonly kind: 'new' }
  | { readonly kind: 'progress'; readonly percent: number }
  | { readonly kind: 'locked' }
  | { readonly kind: 'none' };

export interface FieldWorld {
  readonly id: string;
  readonly slot: number;
  /** Zugänglicher Name samt Zustand; sichtbar steht kein Schild unter der Insel. */
  readonly label: string;
  readonly imageUrl: string | null;
  readonly badge: IslandBadge;
}
