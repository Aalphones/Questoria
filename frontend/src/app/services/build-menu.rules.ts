import type { IconName } from '../ui/icon/icon-paths';
import type { WorldConfig } from '../models/content.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import type { WorldRules } from '../models/world-actions.types';
import { entryOf, groupOf, type BuildOption, type BuildingGroup } from './base-view.rules';
import { sourceText } from './city-view.rules';

export type MenuTab = 'all' | 'road' | BuildingGroup;

export interface MenuTabView {
  readonly id: MenuTab;
  readonly label: string;
  readonly icon: IconName;
}

export const MENU_TABS: readonly MenuTabView[] = [
  { id: 'all', label: 'Alle', icon: 'list' },
  { id: 'home', label: 'Wohnen', icon: 'home' },
  { id: 'workshop', label: 'Arbeit', icon: 'hammer' },
  { id: 'road', label: 'Wege', icon: 'road' },
  { id: 'culture', label: 'Kultur', icon: 'joy' },
  { id: 'decor', label: 'Natur', icon: 'eye' },
  { id: 'other', label: 'Besonders', icon: 'city' },
];

/** Alles, was das Info-Fenster zu einem Eintrag des Baumenüs zeigt. */
export interface BuildInfo {
  readonly option: BuildOption;
  readonly text: string | null;
  readonly audioAssetId: string | undefined;
  readonly levels: number;
  readonly count: number;
  readonly reason: string | null;
}

/** Wie viele davon der Spieler hat, gebaute und eingelagerte. */
export function ownedCount(world: WorldProgress, buildingId: string): number {
  return [...world.base.buildings, ...(world.stored ?? [])].filter(
    (building: BuildingInstance) => building.buildingId === buildingId,
  ).length;
}

/** Das Zeichen auf der Karte, das ohne Worte sagt, woran es hängt. */
export function stateIcon({ blocker }: BuildOption): IconName | null {
  if (blocker === null) return null;
  if (blocker.label === undefined) return 'box';
  if (blocker.label === 'Steht schon') return 'check';
  return blocker.label === 'Bewohner fehlen' ? 'person' : 'lock';
}

export function menuOptions(
  options: readonly BuildOption[],
  tab: MenuTab,
  query: string,
  isOnlyBuildable: boolean,
  worldName: string,
): readonly BuildOption[] {
  const needle = query.trim().toLocaleLowerCase('de');
  return options.filter(
    (option: BuildOption) =>
      (tab === 'all' || groupOf(option.category) === tab) &&
      (!isOnlyBuildable || option.blocker === null) &&
      `${option.name} ${worldName}`.toLocaleLowerCase('de').includes(needle),
  );
}

export function buildInfo(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  option: BuildOption,
): BuildInfo {
  const entry = entryOf(config.economy?.building, option.buildingId);
  const blocker = option.blocker;
  return {
    option,
    text: entry?.description ?? null,
    audioAssetId: entry?.description === undefined ? undefined : entry.description_audio_path,
    levels: rules.buildings[option.buildingId]?.levels.length ?? 1,
    count: ownedCount(world, option.buildingId),
    reason:
      blocker === null
        ? null
        : [blocker.text, sourceText(blocker.shortfalls)]
            .filter((part: string | null) => part !== null)
            .join(' '),
  };
}
