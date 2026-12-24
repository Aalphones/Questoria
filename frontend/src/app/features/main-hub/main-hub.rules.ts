import { InstalledTheme } from '../../models/content.types';
import { GalaxyFilterId } from './galaxy-filter/galaxy-filter.types';

export interface PlacedTheme {
  readonly theme: InstalledTheme;
  readonly slot: number;
}

/**
 * Jede Welt mit ihrem festen Platz. Eine Welt ohne Platz (nie aktiviert, sollte im Katalog nicht
 * vorkommen) kommt hinter den höchsten vergebenen.
 */
export function placeThemes(themes: readonly InstalledTheme[]): readonly PlacedTheme[] {
  let nextFreeSlot = Math.max(-1, ...themes.map((theme: InstalledTheme) => theme.galaxy_slot ?? -1)) + 1;

  return themes.map((theme: InstalledTheme): PlacedTheme => ({
    theme,
    slot: theme.galaxy_slot ?? nextFreeSlot++,
  }));
}

/** Die Welt, die der Heimat am nächsten liegt. */
export function firstBySlot(placed: readonly PlacedTheme[]): PlacedTheme | null {
  const [first = null] = [...placed].sort((left: PlacedTheme, right: PlacedTheme) => left.slot - right.slot);

  return first;
}

/** `search` kommt bereits getrimmt und kleingeschrieben an. */
export function matchesFilter(theme: InstalledTheme, filter: GalaxyFilterId, search: string): boolean {
  const isInFilter =
    filter === 'all' ||
    (filter === 'community' && theme.visibility === 'community' && !theme.blocked) ||
    (filter !== 'community' && theme.relation === filter);

  return isInFilter && theme.title.toLocaleLowerCase('de').includes(search);
}

export function emptyFilterHint(filter: GalaxyFilterId, search: string): string {
  if (search !== '') {
    return `Keine Welt in dieser Auswahl heißt wie „${search}“.`;
  }

  switch (filter) {
    case 'own':
      return 'Du hast noch keine eigene Welt veröffentlicht.';
    case 'shared':
      return 'Mit dir ist noch keine Welt geteilt.';
    case 'community':
      return 'Noch hat niemand eine Welt für die Community freigegeben.';
    case 'operator':
      return 'Es gibt keine Welten, die nur für Betreiber zusätzlich sichtbar sind.';
    case 'all':
      return 'Für dieses Konto ist noch keine Welt freigegeben.';
  }
}
