import type { WorldConfig } from '../../../models/content.types';
import type { WorldRules } from '../../../models/world-actions.types';
import {
  closedDistrictText,
  entryOf,
  openMissionFor,
  upgradeOf,
  type BaseSnapshot,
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

/** Der Hauptknopf im Zettel: was entsteht und was es kostet. */
export interface NoteCard {
  readonly action: string;
  readonly name: string;
  readonly image: string | undefined;
  readonly costs: readonly CostView[];
  readonly showsProgress: boolean;
  readonly isReady: boolean;
}

export interface CityNoteView {
  /** Wozu der Zettel gehört. Zwei gleiche Häuser unterscheidet nur das. */
  readonly id: string;
  readonly heading: string;
  readonly text: string;
  readonly audioAssetId: string | undefined;
  readonly facts: string | null;
  /** Was nach dem Ausbau gilt oder was dafür noch fehlt. */
  readonly outlook: string | null;
  readonly card: NoteCard | null;
  /** Offenes Level, in dem das fehlende Material liegt. */
  readonly mission: { readonly episodeId: string; readonly name: string } | null;
  readonly opensAtelier: boolean;
  /** `null`, wenn sich hier nichts versetzen oder abreißen lässt. */
  readonly removal: RemovalView | null;
}

const PLAIN_NOTE = {
  audioAssetId: undefined,
  facts: null,
  outlook: null,
  card: null,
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

function fallbackText({ yieldText }: PlacedView, opensAtelier: boolean, isHq: boolean): string {
  if (opensAtelier) return 'Hier flickst du, was kaputt ist.';
  if (isHq) return 'Von hier aus wächst deine Stadt.';
  return yieldText === null ? 'Das macht deine Stadt schöner.' : 'Das hilft deiner Stadt.';
}

export function buildingNote(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
  placed: PlacedView,
): CityNoteView {
  const { instance, name, maxLevel, yieldText, isCutOff } = placed;
  const entry = entryOf(config.economy?.building, instance.buildingId);
  const upgrade = upgradeOf(config, rules, snapshot, instance);
  const blocker = upgrade?.blocker ?? null;
  const opensAtelier = entry?.opens === 'atelier';
  const isHq = instance.buildingId === rules.base?.hq.building_id;
  const level = maxLevel > 1 ? `Stufe ${instance.level} von ${maxLevel}` : `Stufe ${instance.level}`;
  const nextYield = upgrade?.nextYieldText ?? null;
  let outlook = nextYield === null ? null : `Danach: ${nextYield}`;
  if (blocker !== null) outlook = blockerText(blocker);
  if (isCutOff) outlook = 'Hier fehlt eine Straße, deshalb steht alles still. Ziehe eine bis an das Haus.';

  return {
    id: instance.id,
    heading: name,
    text: entry?.description ?? fallbackText(placed, opensAtelier, isHq),
    audioAssetId: entry?.description === undefined ? undefined : entry.description_audio_path,
    facts: yieldText === null ? level : `${level} · ${yieldText}`,
    outlook,
    card:
      upgrade === null
        ? null
        : {
            action: blocker?.label ?? 'Ausbauen',
            name: `Stufe ${instance.level + 1}`,
            image: upgrade.image,
            costs: upgrade.costs,
            showsProgress: blocker !== null && blocker.shortfalls.length > 0,
            isReady: blocker === null,
          },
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
  const { name, text, yieldText, costs, closedText, blocker, finishedImage } = view;
  if (closedText !== null) return { ...PLAIN_NOTE, id: thingId, heading: name, text: closedText };

  return {
    ...PLAIN_NOTE,
    id: thingId,
    heading: name,
    text,
    facts: yieldText,
    outlook: blocker === null ? null : blockerText(blocker),
    card: {
      action: blocker?.label ?? 'Aufbauen',
      name,
      image: finishedImage,
      costs,
      showsProgress: true,
      isReady: blocker === null,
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
