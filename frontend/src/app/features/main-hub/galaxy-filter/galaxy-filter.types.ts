/** Filter der Galaxie. `community` meint die Sichtbarkeit, nicht die Beziehung — eigene und geteilte Community-Welten zählen mit. */
export type GalaxyFilterId = 'all' | 'own' | 'shared' | 'community' | 'operator';

export interface GalaxyFilterOption {
  readonly id: GalaxyFilterId;
  readonly label: string;
}

export const GALAXY_FILTERS: readonly GalaxyFilterOption[] = [
  { id: 'all', label: 'Alle' },
  { id: 'own', label: 'Meine' },
  { id: 'shared', label: 'Geteilt' },
  { id: 'community', label: 'Community' },
  { id: 'operator', label: 'Alle Nutzer' },
];

/** Höchstlänge der Suche, wie im Katalog des Servers. */
export const GALAXY_SEARCH_MAX_LENGTH = 60;
