import type { MapEntry, MapNode, NodeKind, WorldConfig } from '../../models/content.types';
import type { ProgressState } from '../../models/game-state.types';
import type { MissionRule, WorldRules } from '../../models/world-actions.types';
import { RewardLine, rewardLines, LevelGoal, levelGoals } from '../../services/level-goals.rules';
import { PathItem, PathLayout, PathLink, PathSpot, pathLayout } from '../../services/path-layout.rules';
import { isOptionalMission } from '../../services/progress.rules';
import { MAX_STARS } from '../../services/star.rules';
import { trophyRewardIds } from '../../services/trophy.rules';
import { EventIcon, levelIcon, specialIcon, specialTitle } from './event-icons';
import type { DiscoveryScene } from './discovery-dialog/discovery-dialog';

/** Maße des Pfads in Vielfachen eines Medaillons: Spaltenabstand, Zeilenabstand, Rand. */
const STEP_X = 3;
const STEP_Y = 1.75;
const PAD = 1.4;
export const PATH_HEIGHT = 3 * STEP_Y;

export type PathNodeKind = NodeKind | 'hint' | 'discovery';

export interface PathNodeView {
  readonly id: string;
  readonly name: string;
  readonly kind: PathNodeKind;
  readonly state: ProgressState;
  readonly episodeId: string | null;
  /** Zweistellig, nur an Hauptmissionen. */
  readonly number: string | null;
  readonly pictureUrl: string | null;
  /** Eigenes Bild nur für den Knoten, sonst gilt `pictureUrl`. */
  readonly iconPictureUrl: string | null;
  readonly icon: EventIcon | null;
  /** Erreichte Trophäen, `null` ohne Wertung. */
  readonly trophies: number | null;
  readonly isMain: boolean;
  /** Mitte des Knotens in Medaillonbreiten: ab linkem Rand und ab der mittleren Zeile. */
  readonly x: number;
  readonly y: number;
  readonly hint: string;
  readonly scene: DiscoveryScene | null;
  readonly label: string;
}

export interface PathView {
  readonly nodes: readonly PathNodeView[];
  readonly lines: readonly string[];
  readonly width: number;
}

/** Ein Ziel mit dem, was es einmalig bringt. */
export interface BannerGoal extends LevelGoal {
  readonly reward: readonly RewardLine[];
}

export interface BannerView {
  readonly id: string;
  readonly episodeId: string;
  readonly name: string;
  readonly number: string | null;
  readonly kindTitle: string;
  readonly icon: EventIcon | null;
  readonly pictureUrl: string | null;
  readonly goals: readonly BannerGoal[];
  readonly reward: readonly RewardLine[];
  readonly repeat: readonly RewardLine[];
  /** Warum der Knopf grau ist. */
  readonly reason: string | null;
  readonly actionText: string;
  readonly isDisabled: boolean;
}

export interface PathInput {
  readonly world: WorldConfig;
  readonly map: MapEntry;
  readonly rules: WorldRules | undefined;
  readonly states: ReadonlyMap<string, ProgressState>;
  readonly isCompleted: (episodeId: string) => boolean;
  readonly starsOf: (episodeId: string) => number;
  readonly assetUrl: (assetId: string) => string;
}

type Draft = Omit<PathNodeView, 'x' | 'y' | 'label'> & { readonly parentId?: string };

const KIND_LABELS: Readonly<Record<PathNodeKind, string>> = {
  level: 'Level',
  special: 'Spezial',
  boss: 'Boss',
  reward: 'Belohnung',
  hint: 'Hinweis',
  discovery: 'Entdeckung',
};

function nodeDraft(input: PathInput, node: MapNode, number: string | null): Draft {
  const { world, rules, states, starsOf, assetUrl } = input;
  const episodeId = node.episode_ref ?? null;
  const mission: MissionRule | undefined = episodeId === null ? undefined : rules?.missions?.[episodeId];
  const kind: PathNodeKind = episodeId === null ? 'hint' : (node.kind ?? 'level');
  const icon = kind === 'special' ? specialIcon(mission?.eventTypes) : levelIcon(mission?.eventTypes);

  return {
    id: node.id,
    name: node.name,
    kind,
    state: states.get(node.id) ?? 'locked',
    episodeId,
    number,
    pictureUrl: node.illustration ? assetUrl(node.illustration) : null,
    iconPictureUrl: node.node_icon_asset_id ? assetUrl(node.node_icon_asset_id) : null,
    icon: kind === 'reward' || kind === 'hint' ? null : icon,
    trophies: episodeId !== null && mission?.isRated === true && kind !== 'reward' ? starsOf(episodeId) : null,
    isMain: episodeId !== null && !isOptionalMission(world, episodeId),
    hint: node.hint_text ?? '',
    scene: null,
  };
}

/** Versteckte Szenen geschaffter Orte hängen als eigener Abzweig an ihrer Mission. */
function discoveryDrafts(input: PathInput, parent: Draft): readonly Draft[] {
  const { world, rules, isCompleted, assetUrl } = input;
  const { episodeId } = parent;
  if (episodeId === null || !isCompleted(episodeId)) return [];
  const discovery = rules?.missions?.[episodeId]?.discovery;
  const sequence = discovery && world.economy?.animation?.[discovery.animation_id];
  if (discovery === undefined || !sequence) return [];

  return [{
    id: `discovery:${episodeId}`,
    name: discovery.name,
    kind: 'discovery',
    state: 'current',
    episodeId: null,
    number: null,
    pictureUrl: assetUrl(discovery.illustration),
    iconPictureUrl: null,
    icon: null,
    trophies: null,
    isMain: false,
    hint: '',
    scene: { name: discovery.name, sequence },
    parentId: parent.id,
  }];
}

function nodeLabel({ name, kind, number, state, trophies }: Draft): string {
  const claimed = kind === 'reward' && state === 'done';

  return [
    number === null ? KIND_LABELS[kind] : `${KIND_LABELS[kind]} ${Number(number)}`,
    name,
    ...(trophies === null ? [] : [`${trophies} von ${MAX_STARS} Trophäen`]),
    ...(state === 'locked' ? ['verschlossen'] : []),
    ...(claimed ? ['abgeholt'] : []),
  ].join(', ');
}

function linePath({ from, to }: PathLink, x: (spot: PathSpot) => number, y: (spot: PathSpot) => number): string {
  const [startX, startY, endX, endY] = [x(from), y(from), x(to), y(to)];
  if (startY === endY) return `M${startX} ${startY}H${endX}`;

  // Wie in der Vorlage: waagerecht aus dem Knoten, schräg hinüber, waagerecht in den nächsten.
  const stub = (endX - startX) * 0.28;
  const corner = stub * 0.4;
  const [bend, turn] = [startX + stub, endX - stub];
  const length = Math.hypot(turn - bend, endY - startY);
  const [stepX, stepY] = [(turn - bend) / length * corner, (endY - startY) / length * corner];

  return [
    `M${startX} ${startY}H${bend - corner}`,
    `Q${bend} ${startY} ${bend + stepX} ${startY + stepY}`,
    `L${turn - stepX} ${endY - stepY}`,
    `Q${turn} ${endY} ${turn + corner} ${endY}H${endX}`,
  ].join('');
}

export function pathView(input: PathInput): PathView {
  let mainCount = 0;
  const drafts = input.map.nodes.flatMap((node: MapNode): Draft[] => {
    const isMain = node.episode_ref !== undefined && !isOptionalMission(input.world, node.episode_ref);
    if (isMain) mainCount += 1;
    const draft = nodeDraft(input, node, isMain ? String(mainCount).padStart(2, '0') : null);

    return [draft, ...discoveryDrafts(input, draft)];
  });
  const layout: PathLayout = pathLayout(
    drafts.map(({ id, isMain, parentId }: Draft): PathItem => ({ id, isMain, ...(parentId ? { parentId } : {}) })),
  );
  const spotX = ({ column }: PathSpot): number => PAD + column * STEP_X;
  const spotY = ({ row }: PathSpot): number => (row - 1) * STEP_Y;
  const nodes = drafts
    .flatMap((draft: Draft): PathNodeView[] => {
      const spot = layout.spots.get(draft.id);

      return spot === undefined ? [] : [{ ...draft, x: spotX(spot), y: spotY(spot), label: nodeLabel(draft) }];
    })
    // Von links nach rechts, so wandern auch die Pfeiltasten.
    .sort((first: PathNodeView, second: PathNodeView) => first.x - second.x || first.y - second.y);

  return {
    nodes,
    lines: layout.links.map((link: PathLink) =>
      linePath(link, spotX, (spot: PathSpot) => spotY(spot) + PATH_HEIGHT / 2)),
    width: 2 * PAD + (layout.columns - 1) * STEP_X,
  };
}

/** Der Knoten, dessen Banner beim Öffnen steht: der nächste Hauptknoten, sonst der letzte geschaffte. */
export function defaultNodeId(nodes: readonly PathNodeView[]): string | null {
  const mains = nodes.filter(({ isMain }: PathNodeView) => isMain);
  const found = mains.find(({ state }: PathNodeView) => state === 'current')
    ?? [...mains].reverse().find(({ state }: PathNodeView) => state === 'done')
    ?? mains[0]
    // Eine Truhe geht über der Karte auf und bekommt nie von selbst ein Banner.
    ?? nodes.find(({ episodeId, kind }: PathNodeView) => episodeId !== null && kind !== 'reward');

  return found?.id ?? null;
}

export function bannerView(input: PathInput, node: PathNodeView, lockReason: string): BannerView | null {
  const { episodeId, kind, state, trophies } = node;
  if (episodeId === null) return null;
  const mission = input.rules?.missions?.[episodeId];
  const isLocked = state === 'locked';
  const isClaimed = kind === 'reward' && state === 'done';
  let actionText = kind === 'reward' ? 'Öffnen' : 'Spielen';
  if (isClaimed) actionText = 'Abgeholt';
  if (isLocked) actionText = 'Gesperrt';

  return {
    id: node.id,
    episodeId,
    name: node.name,
    number: node.number,
    kindTitle: kind === 'special' ? specialTitle(mission?.eventTypes) : KIND_LABELS[kind],
    icon: node.icon,
    pictureUrl: node.pictureUrl,
    goals: trophies === null
      ? []
      : levelGoals(mission?.star_mode, trophies).map((goal: LevelGoal, index: number): BannerGoal => ({
          ...goal,
          reward: rewardLines(
            input.rules,
            index === 0 ? mission?.first_clear_reward_ids : trophyRewardIds(mission, index + 1),
          ),
        })),
    reward: rewardLines(input.rules, mission?.first_clear_reward_ids),
    repeat: kind === 'reward' ? [] : rewardLines(input.rules, mission?.repeat_reward_ids),
    reason: isLocked ? lockReason : null,
    actionText,
    isDisabled: isLocked || isClaimed,
  };
}
