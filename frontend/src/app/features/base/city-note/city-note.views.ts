import type { WorldConfig } from '../../../models/content.types';
import type { WorldRules } from '../../../models/world-actions.types';
import {
  closedDistrictText,
  costViews,
  entryOf,
  openMissionFor,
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
  /** `null`, wenn sich hier nichts versetzen oder abreißen lässt. */
  readonly removal: RemovalView | null;
}

const PLAIN_NOTE = {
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
    facts: maxLevel > 1 ? `Stufe ${instance.level} von ${maxLevel}` : `Stufe ${instance.level}`,
    benefits,
    outlook,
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
    },
    mission: missionOf(blocker),
  };
}

export function districtNote(
  config: WorldConfig,
  rules: WorldRules,
  { world }: BaseSnapshot,
  district: DistrictView,
): CityNoteView {
  return {
    ...PLAIN_NOTE,
    id: district.id,
    heading: district.name === '' ? 'Dieses Viertel' : district.name,
    text: closedDistrictText(config, rules, world, [district]) ?? 'Dieses Viertel ist offen.',
  };
}
