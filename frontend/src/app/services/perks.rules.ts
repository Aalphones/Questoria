import type { Perk } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import { cutOffBuildings } from './city.rules';

/**
 * Was die Stadt im Spiel beiträgt, rein und ohne Speicher (ADR-051). Die Stadt verstärkt nur: Kein
 * Level setzt eine Wirkung voraus, und die Levelprüfung rechnet nie damit.
 */

export interface PerkHelp {
  readonly amount: number;
  /** Das Gebäude, das hier am meisten hilft. */
  readonly buildingId: string;
}

export interface BonusHelp extends PerkHelp {
  readonly resourceId: string;
}

export interface CityPerks {
  readonly powerSeconds: PerkHelp | null;
  readonly colorRadius: PerkHelp | null;
  /** Je Rohstoff höchstens einer. */
  readonly bonuses: readonly BonusHelp[];
}

/** Was in einem Kletterlevel überhaupt wirken kann. */
export interface LevelTraits {
  readonly hasPowers: boolean;
  readonly hasColor: boolean;
}

function nameOf(rules: WorldRules, group: string, id: string): string {
  const labels = rules.labels?.[group];

  return labels !== undefined && Object.hasOwn(labels, id) ? labels[id].name : id;
}

function greater<T extends PerkHelp>(known: T | null, next: T): T {
  if (known !== null && known.amount >= next.amount) return known;

  return next;
}

export const NO_PERKS: CityPerks = { powerSeconds: null, colorRadius: null, bonuses: [] };

/** Zählt stehende, angeschlossene Gebäude. Je Art gilt nur der größte Wert. */
export function cityPerks(world: WorldProgress, rules: WorldRules): CityPerks {
  const cutOff = cutOffBuildings(world, rules);
  let powerSeconds: PerkHelp | null = null;
  let colorRadius: PerkHelp | null = null;
  const bonuses = new Map<string, BonusHelp>();
  const standing = world.base.buildings.filter(({ id }: BuildingInstance) => !cutOff.has(id));
  for (const { buildingId, level } of standing) {
    for (const perk of rules.buildings[buildingId]?.levels[level - 1]?.perks ?? []) {
      const help: PerkHelp = { amount: perk.amount, buildingId };
      if (perk.type === 'power_seconds') powerSeconds = greater(powerSeconds, help);
      else if (perk.type === 'color_radius') colorRadius = greater(colorRadius, help);
      else {
        const { resource_id: resourceId } = perk;
        bonuses.set(resourceId, greater(bonuses.get(resourceId) ?? null, { ...help, resourceId }));
      }
    }
  }

  return { powerSeconds, colorRadius, bonuses: [...bonuses.values()] };
}

/** Eine Wirkung in wenigen Worten, für Zettel und Ausbau. */
export function perkText(rules: WorldRules, perk: Perk): string {
  switch (perk.type) {
    case 'power_seconds':
      return `Kräfte halten ${perk.amount} s länger`;
    case 'color_radius':
      return 'Farbe reicht beim Klettern weiter';
    case 'mission_bonus':
      return `+${perk.amount} ${nameOf(rules, 'resources', perk.resource_id)} je Mission`;
  }
}

/** Der Hinweis zu Beginn eines Laufs, ein Satz je helfendem Gebäude. `null`: nichts wirkt hier. */
export function helpText(rules: WorldRules, perks: CityPerks, level: LevelTraits): string | null {
  const helps = new Map<string, string[]>();
  const add = (buildingId: string, help: string): void => {
    helps.set(buildingId, [...(helps.get(buildingId) ?? []), help]);
  };
  if (perks.powerSeconds !== null && level.hasPowers) {
    add(perks.powerSeconds.buildingId, 'Kräfte halten länger');
  }
  if (perks.colorRadius !== null && level.hasColor) {
    add(perks.colorRadius.buildingId, 'die Farbe reicht weiter');
  }
  for (const { buildingId, resourceId, amount } of perks.bonuses) {
    add(buildingId, `am Ende gibt es ${amount} ${nameOf(rules, 'resources', resourceId)} dazu`);
  }
  const sentences = [...helps].map(([buildingId, parts]: [string, string[]]) => {
    const list = parts.join(', ');

    return `„${nameOf(rules, 'buildings', buildingId)}“ hilft: ${list.charAt(0).toUpperCase()}${list.slice(1)}.`;
  });

  return sentences.length === 0 ? null : sentences.join(' ');
}
