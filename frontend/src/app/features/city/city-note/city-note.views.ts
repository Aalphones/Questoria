import type { WorldConfig } from '../../../models/content.types';
import type { WorldRules } from '../../../models/world-actions.types';
import type { WorldProgress } from '../../../models/world-progress.types';
import type { GroundKind } from '../../../models/economy.types';
import {
  buildingName,
  closedDistrictText,
  costViews,
  entryOf,
  openMissionFor,
  rejectionText,
  shortfallText,
  shortfallsOf,
  upgradeOf,
  type BaseSnapshot,
  type Benefit,
  type Blocker,
  type CostView,
  type PlacedView,
} from '../../../services/base-view.rules';
import {
  landmarkView,
  removalOf,
  sourceText,
  type DistrictView,
  type RemovalView,
} from '../../../services/city-view.rules';
import type { MenuTab } from '../../../services/build-menu.rules';
import { overlaps } from '../../../services/city-land.rules';
import { CONTENT_PERCENT, cityTotals, joyPercent } from '../../../services/city-work.rules';
import { canBuyParcel, cityLayout, cityOf, contains, shownLandmarks } from '../../../services/city.rules';
import { productionOf, type ProductionView } from '../../../services/production-view.rules';

/** Der Hauptknopf im Zettel: was entsteht und was es kostet. */
export interface NoteCard {
  readonly action: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly costs: readonly CostView[];
  readonly showsProgress: boolean;
  readonly isReady: boolean;
  /** Das Haus, wie es jetzt aussieht. `null` bei einer Ruine. */
  readonly current: { readonly image: string | undefined } | null;
  /** Was die Stufe dazubringt, getrennt von den Kosten. */
  readonly gains: readonly Benefit[];
  /** Fehlt für die Stufe eine Idee, führt der Knopf dorthin. */
  readonly ideaId: string | null;
  /** Land hat kein Bild, der Knopf zeigt nur Preis und Namen. */
  readonly isLand: boolean;
}

export interface CityNoteView {
  /** Wozu der Zettel gehört. Zwei gleiche Häuser unterscheidet nur das. */
  readonly id: string;
  readonly heading: string;
  readonly text: string;
  readonly audioAssetId: string | undefined;
  readonly facts: string | null;
  /** Was das Bauwerk jetzt bringt, bei einer Ruine nach dem Aufbau. */
  readonly benefits: readonly Benefit[];
  /** Was für den Ausbau noch fehlt. */
  readonly outlook: string | null;
  readonly card: NoteCard | null;
  readonly production: ProductionView | null;
  /** Offenes Level, in dem das fehlende Material liegt. */
  readonly mission: { readonly episodeId: string; readonly name: string } | null;
  readonly opensAtelier: boolean;
  readonly offersMaterials?: boolean;
  /** `null`, wenn sich hier nichts versetzen oder abreißen lässt. */
  readonly removal: RemovalView | null;
  /** Warum das Haus pausiert oder weniger liefert, mit dem Baumenü, das dagegen hilft. */
  readonly remedy: { readonly text: string; readonly label: string; readonly tab: MenuTab } | null;
}

function remedyOf(rules: WorldRules, snapshot: BaseSnapshot, placed: PlacedView): CityNoteView['remedy'] {
  const missing = placed.missingResidents;
  if (missing > 0) {
    const lack = missing === 1 ? 'Ein Bewohner fehlt' : `${missing} Bewohner fehlen`;
    return { text: `${lack}, deshalb pausiert hier alles.`, label: 'Wohnhaus bauen', tab: 'home' };
  }
  if (!placed.isWorkshop || joyPercent(cityTotals(snapshot.world, rules)) >= CONTENT_PERCENT) return null;

  return { text: 'Die Stadt ist unterversorgt, hier entsteht weniger.', label: 'Kultur bauen', tab: 'culture' };
}

function factsOf(rules: WorldRules, snapshot: BaseSnapshot, placed: PlacedView, maxLevel: number): string {
  const { instance, isWorkshop, areaPercent } = placed;
  const facts = [maxLevel > 1 ? `Stufe ${instance.level} von ${maxLevel}` : `Stufe ${instance.level}`];
  if (isWorkshop) facts.push(`Stimmung ${joyPercent(cityTotals(snapshot.world, rules))} %`);
  if (isWorkshop && areaPercent > 0) facts.push(`Umgebung +${areaPercent} %`);

  return facts.join(' · ');
}

const PLAIN_NOTE = {
  remedy: null,
  audioAssetId: undefined,
  facts: null,
  benefits: [],
  outlook: null,
  card: null,
  production: null,
  mission: null,
  opensAtelier: false,
  removal: null,
} as const;

const GROUND_NAMES: Record<GroundKind, string> = {
  grass: 'Wiese', paved: 'Pflaster', forest: 'Waldboden', sand: 'Sand', snow: 'Schnee', rock: 'Felsboden',
};

function blockerText(blocker: Blocker): string {
  return [blocker.text, sourceText(blocker.shortfalls)].filter((part) => part !== null).join(' ');
}

function missionOf(blocker: Blocker | null): CityNoteView['mission'] {
  return blocker === null ? null : (openMissionFor(blocker.shortfalls) ?? null);
}

function fallbackText({ benefits }: PlacedView, opensAtelier: boolean, isHq: boolean): string {
  if (opensAtelier) return 'Hier flickst du, was kaputt ist.';
  if (isHq) return 'Von hier aus wächst deine Stadt.';
  return benefits.length === 0 ? 'Das macht deine Stadt schöner.' : 'Das hilft deiner Stadt.';
}

export function buildingNote(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
  placed: PlacedView,
): CityNoteView {
  const { instance, name, maxLevel, benefits, isCutOff } = placed;
  const entry = entryOf(config.economy?.building, instance.buildingId);
  const upgrade = upgradeOf(config, rules, snapshot, instance);
  const blocker = upgrade?.blocker ?? null;
  const opensAtelier = entry?.opens === 'atelier';
  const isHq = instance.buildingId === rules.base?.hq.building_id;
  const ideaId = blocker?.planId !== undefined && entryOf(rules.ideas, blocker.planId) ? blocker.planId : null;
  const idea = ideaId === null ? undefined : entryOf(rules.ideas, ideaId);
  let outlook = blocker === null ? null : blockerText(blocker);
  if (isCutOff) outlook = 'Hier fehlt eine Straße, deshalb steht alles still. Ziehe eine bis an das Haus.';

  return {
    id: instance.id,
    heading: name,
    text: entry?.description ?? fallbackText(placed, opensAtelier, isHq),
    audioAssetId: entry?.description === undefined ? undefined : entry.description_audio_path,
    facts: factsOf(rules, snapshot, placed, maxLevel),
    benefits,
    outlook,
    remedy: remedyOf(rules, snapshot, placed),
    card:
      upgrade === null
        ? null
        : {
            action: idea ? 'Zur Idee' : (blocker?.label ?? 'Ausbauen'),
            name: `Stufe ${instance.level + 1}`,
            image: upgrade.image,
            costs: idea ? costViews(rules, snapshot.world, idea.costs) : upgrade.costs,
            showsProgress: idea !== undefined || (blocker !== null && blocker.shortfalls.length > 0),
            isReady: blocker === null || idea !== undefined,
            current: { image: placed.image },
            gains: upgrade.gains,
            ideaId,
            isLand: false,
          },
    production: productionOf(config, rules, snapshot, placed),
    mission: missionOf(blocker),
    opensAtelier,
    removal: removalOf(rules, snapshot, instance),
  };
}

/** Eine Ruine oder ein fertiges Wahrzeichen im geschlossenen Viertel. */
export function landmarkNote(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
  thingId: string,
): CityNoteView | null {
  const view = landmarkView(config, rules, snapshot, thingId);
  if (view === null) return null;
  const { name, text, audioAssetId, ruinText, benefits, costs, closedText, blocker, finishedImage } = view;
  if (closedText !== null) return { ...PLAIN_NOTE, id: thingId, heading: name, text: closedText };

  return {
    ...PLAIN_NOTE,
    id: thingId,
    heading: name,
    text,
    audioAssetId,
    facts: ruinText,
    benefits,
    outlook: blocker === null ? null : blockerText(blocker),
    card: {
      action: blocker?.label ?? 'Aufbauen',
      name,
      image: finishedImage,
      costs,
      showsProgress: true,
      isReady: blocker === null,
      current: null,
      gains: [],
      ideaId: null,
      isLand: false,
    },
    mission: missionOf(blocker),
  };
}

/** Was es auf dem Land zu sehen gibt, damit niemand blind kauft. */
function landText(config: WorldConfig, rules: WorldRules, world: WorldProgress, area: DistrictView): string {
  const city = rules.base?.city;
  const ruins = (city === undefined ? [] : shownLandmarks(city, world, rules))
    .filter((landmark) => contains(area, landmark) &&
      !world.base.buildings.some(({ buildingId }) => buildingId === landmark.building_id))
    .map((landmark) => `„${buildingName(config, landmark.building_id)}“`);
  const isAtWater = city !== undefined && cityLayout(city, world, rules).water.some((water) => overlaps(water, area));

  return [
    `${area.columns} mal ${area.rows} Felder.`,
    isAtWater ? 'Es liegt am Wasser.' : '',
    ruins.length > 0 ? `Hier wartet: ${ruins.join(', ')}.` : '',
  ]
    .filter((part) => part !== '')
    .join(' ');
}

/** Bauland mit Preis und Kaufknopf. Gekauft wird nur mit dem Knopf, nie beim Antippen der Fläche. */
function saleNote(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  district: DistrictView,
  heading: string,
): CityNoteView {
  const { base } = rules;
  const price = base && cityLayout(cityOf(base), world, rules).districts.find(({ id }) => id === district.id)?.price;
  const denial = canBuyParcel(world, rules, district.id);
  const shortfalls = shortfallsOf(config, rules, world, price ?? []);
  let blocker: Blocker | null = shortfalls.length > 0 ? { text: shortfallText(shortfalls), shortfalls } : null;
  if (denial !== null) blocker = { text: rejectionText(denial.error), label: 'Geht noch nicht', shortfalls: [] };

  return {
    ...PLAIN_NOTE,
    id: district.id,
    heading,
    text: landText(config, rules, world, district),
    facts: `${config.title} · ${GROUND_NAMES[district.ground ?? 'grass']}${price?.length === 0 ? ' · Kostenlos' : ''}`,
    outlook: blocker === null ? null : blockerText(blocker),
    card: {
      action: blocker?.label ?? (price?.length === 0 ? 'Erschließen' : 'Kaufen'),
      name: 'Dieses Land',
      image: undefined,
      costs: costViews(rules, world, price ?? []),
      showsProgress: true,
      isReady: blocker === null,
      current: null,
      gains: [],
      ideaId: null,
      isLand: true,
    },
    mission: missionOf(blocker),
    offersMaterials: shortfalls.length > 0,
  };
}

export function districtNote(
  config: WorldConfig,
  rules: WorldRules,
  { world }: BaseSnapshot,
  district: DistrictView,
): CityNoteView {
  const heading = district.name === '' ? 'Dieses Viertel' : district.name;
  if (district.isForSale) return saleNote(config, rules, world, district, heading);

  return {
    ...PLAIN_NOTE,
    id: district.id,
    heading,
    facts: `${config.title} · ${GROUND_NAMES[district.ground ?? 'grass']}`,
    text: landText(config, rules, world, district),
    outlook: district.isOpen ? null : closedDistrictText(config, rules, world, [district]),
  };
}
