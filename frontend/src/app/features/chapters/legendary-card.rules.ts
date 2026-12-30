import { benefitValue, type Benefit } from '../../services/base-view.rules';

/** Keep the complete authoring scope for accessibility and detail; shorten just the visible chip. */
export interface LegendaryBonusChip {
  readonly key: string;
  readonly image: string | undefined;
  readonly sign: Benefit['sign'];
  readonly value: string;
  readonly label: string;
  readonly detail: string;
}

const SHORT_LABELS: Readonly<Record<string, string>> = {
  world_production: 'Ertrag',
  world_storage: 'Lager',
  world_mission: 'Mission',
  joy: 'Freude',
  residents: 'Bewohner',
  workers: 'Personal',
  area: 'Umkreis',
  power_seconds: 'Kräfte',
  color_radius: 'Farbe',
  hq: 'Lager',
  atelier: 'Atelier',
};

export function legendaryBonusChips(benefits: readonly Benefit[]): readonly LegendaryBonusChip[] {
  return benefits.map((bonus) => {
    const value = benefitValue(bonus).replace(/\s+%$/, '%');
    const label = SHORT_LABELS[bonus.key] ?? bonus.label;
    return {
      key: bonus.key,
      image: bonus.image,
      sign: bonus.sign,
      value,
      label,
      detail: [value, bonus.label].filter(Boolean).join(' '),
    };
  });
}
