import type { SpriteBase, WorldConfig } from '../models/content.types';
import type { CityArea, GroundKind, LandmarkRule } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { BuildingInstance, WorldProgress } from '../models/world-progress.types';
import {
  buildingImage,
  buildingName,
  buildingSpriteBase,
  closedDistrictText,
  costViews,
  entryOf,
  groupOf,
  labelOf,
  rejectionText,
  shortfallText,
  shortfallsOf,
  benefitsOf,
  type BaseSnapshot,
  type Benefit,
  type Blocker,
  type BuildingGroup,
  type CostView,
  type PlacedView,
  type Shortfall,
} from './base-view.rules';
import {
  canLayRoad,
  canRemove,
  canRemoveRoad,
  canRestore,
  canStore,
  cellKey,
  cityLayout,
  cityOf,
  contains,
  freeResidents,
  landmarkOf,
  refundOf,
  shownLandmarks,
  siteOf,
  type Cell,
  type CityLayout,
  type District,
} from './city.rules';
import { cityTotals, happyJoy, joyPercent, CONTENT_PERCENT, HAPPY_PERCENT, LOW_PERCENT } from './city-work.rules';

/** Was die gemalte Stadt zeigt und sagt, rein und ohne Speicher. Was erlaubt ist, entscheidet `city.rules`. */

export interface DistrictView extends CityArea {
  readonly id: string;
  readonly name: string;
  readonly isOpen: boolean;
  /** Bauland, das der Spieler noch kaufen kann. */
  readonly isForSale: boolean;
  readonly ground?: GroundKind;
  readonly worldId?: string;
  readonly isUnavailable?: boolean;
}

/** Vier gemeinsam gewählte, kachelbare Materialien der Stadt. */
export interface CitySurfaceFamily {
  readonly groundImage: string | undefined;
  readonly roadImage: string | undefined;
  readonly waterImage: string | undefined;
  readonly shoreImage: string | undefined;
}

/** Alles, was unter den Gebäuden liegt. Ändert sich selten und wird deshalb getrennt gezeichnet. */
export interface CityGround extends CitySurfaceFamily {
  readonly columns: number;
  readonly rows: number;
  readonly minX?: number;
  readonly minY?: number;
  readonly rocks?: readonly CityArea[];
  /** Stadtweit geordnete Ersatzfamilien, nie ein eigener Belag pro Viertel. */
  readonly surfaceFamilies?: readonly CitySurfaceFamily[];
  readonly waterDetails: readonly WaterDetail[];
  /** Grundflächen neben einer Straße. Unter ihnen läuft deren Belag weiter. */
  readonly paved: readonly CityArea[];
  readonly districts: readonly DistrictView[];
  readonly water: readonly CityArea[];
  readonly roads: readonly string[];
  /** Straßen der Welt. Am Rand laufen sie ins Umland weiter. */
  readonly fixedRoads: readonly string[];
}

/** Kleines freigestelltes Bild, das auf oder im Wasser lebt. */
export interface WaterDetail {
  readonly image: string;
  /** Breite in Feldern. */
  readonly cells: number;
  /** Eines je so viele Wasserfelder. */
  readonly every: number;
  readonly motion: 'float' | 'swim' | 'still';
}

/** Ein Bauwerk auf dem Boden. */
export interface CityThing {
  /** Instanz im Spielstand oder `landmark:<gebäude>` für ein Wahrzeichen, das noch nicht dazugehört. */
  readonly id: string;
  readonly isLandmark: boolean;
  readonly name: string;
  readonly image: string | undefined;
  /** Wo die Grundfläche im Bild liegt. Ohne Angabe füllt das Bild die Breite der Grundfläche. */
  readonly spriteBase: SpriteBase | undefined;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Steht in einem geschlossenen Viertel. */
  readonly isGrey: boolean;
  readonly readyImage: string | undefined;
  readonly ready: number;
  /** Das Gebäudelager ist voll, die Herstellung wartet. */
  readonly isFull: boolean;
  /** Die verlangte Straße fehlt, das Haus steht still. */
  readonly isCutOff: boolean;
  /** Die Bewohner reichen nicht, die Werkstatt pausiert. */
  readonly isPaused: boolean;
  readonly isWorkshop: boolean;
  readonly areaPercent: number;
  /** Der eigene Bereich, solange er wirkt. */
  readonly area: PlacedView['area'];
  /** Farbe und Zeichen im flachen Plan. */
  readonly plan: PlanKind;
  readonly isTall?: boolean;
}

/** `star`: Zentrale und Wahrzeichen. */
export type PlanKind = BuildingGroup | 'star';

function planKind(config: WorldConfig, rules: WorldRules, buildingId: string): PlanKind {
  if (buildingId === rules.base?.hq.building_id || landmarkOf(rules, buildingId) !== undefined) return 'star';
  if (rules.buildings[buildingId]?.legendary === true) return 'star';

  return groupOf(entryOf(config.economy?.building, buildingId)?.category ?? null);
}

export interface JoyStage {
  readonly percent: number;
  readonly name: string;
  /** Danach richtet sich das Gesicht. */
  readonly mood: 'joyLow' | 'joy' | 'joyHigh';
}

export const JOY_STAGES: readonly JoyStage[] = [
  { percent: LOW_PERCENT, name: 'Unterversorgt', mood: 'joyLow' },
  { percent: CONTENT_PERCENT, name: 'Zufrieden', mood: 'joy' },
  { percent: HAPPY_PERCENT, name: 'Begeistert', mood: 'joyHigh' },
];

export function joyStage(percent: number): JoyStage {
  return JOY_STAGES.find((stage: JoyStage) => stage.percent === percent) ?? JOY_STAGES[1];
}

/** Längere Vorschläge wären auf dem Bildschirm nicht mehr zu überblicken. */
const MAX_SUGGESTED_CELLS = 24;

export interface PeopleView {
  readonly free: number;
  readonly residents: number;
  /** Wie viele Bewohner gerade arbeiten. */
  readonly busy: number;
  /** Ertrag der Werkstätten in Prozent, je nach Freudestufe. */
  readonly percent: number;
  readonly joy: number;
  /** Ab so viel Freude ist die Stadt begeistert. */
  readonly happyJoy: number;
  /** Danach richtet sich das Gesicht in der Kopfzeile. */
  readonly mood: JoyStage['mood'];
  /** Beides in einem Satz, zum Antippen. */
  readonly sentence: string;
}

export interface LandmarkView {
  readonly buildingId: string;
  readonly name: string;
  readonly text: string;
  readonly audioAssetId: string | undefined;
  /** Was an der Ruine zu sehen ist, neben der Erklärung. */
  readonly ruinText: string | null;
  readonly finishedImage: string | undefined;
  readonly benefits: readonly Benefit[];
  readonly costs: readonly CostView[];
  /** Der Satz, was das Viertel öffnet. `null` im offenen Viertel. */
  readonly closedText: string | null;
  readonly blocker: Blocker | null;
}

export interface RemovalView {
  readonly refundText: string;
  readonly problem: string | null;
  /** Warum das Gebäude nicht ins Inventar darf. */
  readonly storeProblem: string | null;
}

export type RoadTool = 'lay' | 'remove';

const LANDMARK_PREFIX = 'landmark:';

/** Die Kennung, unter der ein Wahrzeichen auf sein Aufbauen wartet. */
export function landmarkThingId(buildingId: string): string {
  return LANDMARK_PREFIX + buildingId;
}

/** Das Gebäude hinter der Kennung eines wartenden Wahrzeichens. */
export function landmarkBuildingId(thingId: string): string {
  return thingId.slice(LANDMARK_PREFIX.length);
}

function layoutOf(rules: WorldRules, world: WorldProgress): CityLayout | null {
  return rules.base === undefined ? null : cityLayout(cityOf(rules.base), world, rules);
}

function configOf(config: WorldConfig) {
  return config.base_id === undefined ? undefined : entryOf(config.economy?.base, config.base_id)?.city;
}

export function cityGround(config: WorldConfig, rules: WorldRules, world: WorldProgress): CityGround | null {
  const layout = layoutOf(rules, world);
  if (layout === null || rules.base === undefined) return null;
  const city = configOf(config);

  return {
    columns: layout.columns,
    rows: layout.rows,
    groundImage: city?.ground_asset_id,
    roadImage: city?.road_asset_id,
    waterImage: city?.water_asset_id,
    shoreImage: city?.shore_asset_id,
    waterDetails: (city?.water_details ?? []).map(({ detail_asset_id, cells, every, motion }) => ({
      image: detail_asset_id,
      cells,
      every,
      motion: motion ?? 'still',
    })),
    paved: footprints(rules, world).filter((area: CityArea) => touchesRoad(area, layout.roads)),
    districts: layout.districts.map(({ id, x, y, columns, rows, isOpen, price, name, ground }: District) => ({
      id,
      name: name ?? city?.districts.find((entry) => entry.id === id)?.name ?? config.title,
      x,
      y,
      columns,
      rows,
      isOpen,
      isForSale: price !== undefined,
      ground,
    })),
    water: layout.ownWater,
    rocks: layout.ownRocks,
    roads: [...layout.ownRoads],
    fixedRoads: [...layout.fixedRoads],
  };
}

/** Wahrzeichen, die noch nicht im Spielstand stehen: Ruinen und fertige Bauwerke geschlossener Viertel. */
function waitingLandmarks(rules: WorldRules, world: WorldProgress): readonly LandmarkRule[] {
  const city = rules.base?.city;
  return (city === undefined ? [] : shownLandmarks(city, world, rules)).filter(
    ({ building_id }: LandmarkRule) =>
      !world.base.buildings.some(({ buildingId }: BuildingInstance) => buildingId === building_id),
  );
}

/** Wo etwas steht, gebaut oder als Ruine. */
function footprints(rules: WorldRules, world: WorldProgress): CityArea[] {
  const standing = [
    ...world.base.buildings.map(({ buildingId, x, y }: BuildingInstance) => ({ buildingId, x, y })),
    ...waitingLandmarks(rules, world).map(({ building_id, x, y }: LandmarkRule) => ({ buildingId: building_id, x, y })),
  ];

  return standing.map(({ buildingId, x, y }) => ({
    x,
    y,
    columns: rules.buildings[buildingId]?.width ?? 1,
    rows: rules.buildings[buildingId]?.height ?? 1,
  }));
}

/** Ob ein Feld der Grundfläche Kante an Kante mit einer Straße liegt. */
function touchesRoad({ x, y, columns, rows }: CityArea, roads: ReadonlySet<string>): boolean {
  const alongX = Array.from({ length: columns }, (_: unknown, index: number) => x + index);
  const alongY = Array.from({ length: rows }, (_: unknown, index: number) => y + index);

  return (
    alongX.some((column: number) => roads.has(cellKey(column, y - 1)) || roads.has(cellKey(column, y + rows))) ||
    alongY.some((row: number) => roads.has(cellKey(x - 1, row)) || roads.has(cellKey(x + columns, row)))
  );
}

export function cityThings(config: WorldConfig, rules: WorldRules, snapshot: BaseSnapshot): CityThing[] {
  const layout = layoutOf(rules, snapshot.world);
  if (layout === null) return [];
  const landmarks = configOf(config)?.landmarks;

  return [
    ...snapshot.placed.map(
      ({ instance, name, image, width, height, ready, readyResourceId, isFull, isCutOff, ...work }: PlacedView): CityThing => ({
        id: instance.id,
        isLandmark: false,
        name,
        image,
        spriteBase: buildingSpriteBase(config, instance.buildingId, instance.level),
        x: instance.x,
        y: instance.y,
        width,
        height,
        isGrey: false,
        isCutOff,
        isPaused: work.missingResidents > 0,
        isWorkshop: work.isWorkshop,
        areaPercent: work.areaPercent,
        area: work.area,
        plan: planKind(config, rules, instance.buildingId),
        isTall: rules.buildings[instance.buildingId]?.tall,
        readyImage:
          readyResourceId === null ? undefined : labelOf(rules, 'resources', readyResourceId).image,
        ready,
        isFull,
      }),
    ),
    ...waitingLandmarks(rules, snapshot.world).map(({ building_id, x, y, costs }: LandmarkRule): CityThing => {
      const entry = landmarks?.find((item) => item.building_id === building_id);
      const ruin = costs === undefined ? undefined : entry?.ruin_sprite_asset_id;
      const rule = rules.buildings[building_id];

      return {
        id: landmarkThingId(building_id),
        isLandmark: true,
        name: buildingName(config, building_id),
        image: ruin ?? buildingImage(config, building_id, 1),
        spriteBase: ruin === undefined ? buildingSpriteBase(config, building_id, 1) : entry?.ruin_sprite_base,
        x,
        y,
        width: rule?.width ?? 1,
        height: rule?.height ?? 1,
        isGrey: !layout.districts.some((district) => district.isOpen && contains(district, { x, y })),
        readyImage: undefined,
        ready: 0,
        isFull: false,
        isCutOff: false,
        isPaused: false,
        isWorkshop: false,
        areaPercent: 0,
        area: null,
        plan: 'star',
        isTall: rule?.tall,
      };
    }),
  ];
}

/** `null`, solange in dieser Welt niemand wohnt und nichts Freude macht. */
function freeText(free: number): string {
  if (free < 0) return `Es fehlen ${-free} Bewohner`;
  if (free === 0) return 'Alle Bewohner haben zu tun';

  return free === 1 ? 'Ein Bewohner ist frei' : `${free} Bewohner sind frei`;
}

export function peopleOf(rules: WorldRules, world: WorldProgress): PeopleView | null {
  const levels = Object.values(rules.buildings).flatMap((building) => building.levels);
  if (!levels.some((level) => level.residents || level.workers || level.joy)) return null;

  const free = freeResidents(world, rules);
  const totals = cityTotals(world, rules);
  const percent = joyPercent(totals);
  const { name, mood } = joyStage(percent);
  const effect = levels.some((level) => level.recipes?.length) ? ` – Werkstätten liefern ${percent} %` : '';

  return {
    free,
    residents: totals.residents,
    busy: totals.jobs,
    percent,
    joy: totals.joy,
    happyJoy: happyJoy(totals.residents),
    mood,
    sentence: `${freeText(free)}, die Stadt ist ${name.toLowerCase()}${effect}.`,
  };
}

export function landmarkView(
  config: WorldConfig,
  rules: WorldRules,
  snapshot: BaseSnapshot,
  thingId: string,
): LandmarkView | null {
  const buildingId = landmarkBuildingId(thingId);
  const landmark = landmarkOf(rules, buildingId);
  if (!thingId.startsWith(LANDMARK_PREFIX) || landmark === undefined) return null;
  const { world } = snapshot;
  const entry = entryOf(config.economy?.building, buildingId);
  const costs = landmark.costs ?? [];
  const denial = canRestore(world, rules, landmark);
  const shortfalls = shortfallsOf(config, rules, world, costs);
  const lack = shortfalls.length > 0 ? { text: shortfallText(shortfalls), shortfalls } : null;
  const ruinText = configOf(config)?.landmarks?.find((item) => item.building_id === buildingId)?.ruin_text;

  return {
    buildingId,
    name: buildingName(config, buildingId),
    // Die Erklärung steht vorn, weil ihre Aufnahme zu genau diesem Text gehört.
    text: entry?.description ?? ruinText ?? 'Das lässt sich wieder aufbauen.',
    audioAssetId: entry?.description === undefined ? undefined : entry.description_audio_path,
    ruinText: entry?.description === undefined ? null : (ruinText ?? null),
    finishedImage: buildingImage(config, buildingId, 1),
    benefits: benefitsOf(config, rules, world, buildingId, 1),
    costs: costViews(rules, world, costs),
    closedText: closedDistrictText(config, rules, world, [siteOf(world, rules, landmark)]),
    blocker: denial === null ? lack : { text: rejectionText(denial.error), label: 'Geht noch nicht', shortfalls: [] },
  };
}

export function removalOf(
  rules: WorldRules,
  snapshot: BaseSnapshot,
  instance: BuildingInstance,
): RemovalView {
  const { world, settlement, nowMs } = snapshot;
  const amounts = new Map<string, number>();
  for (const { resource_id, amount } of refundOf(rules, instance)) {
    amounts.set(resource_id, (amounts.get(resource_id) ?? 0) + amount);
  }
  const refund = [...amounts]
    .map(([id, amount]: [string, number]) => `${amount} ${labelOf(rules, 'resources', id).name}`)
    .join(', ');
  const denial = canRemove(world, rules, instance, settlement.free, nowMs);
  const storeDenial = canStore(world, rules, instance, settlement.free, nowMs);
  const demolishText =
    rules.buildings[instance.buildingId]?.legendary === true
      ? 'Das ist ein Geschenk. Du kannst es versetzen und einlagern, aber nicht abreißen.'
      : null;

  return {
    refundText: refund === '' ? 'Dafür bekommst du nichts zurück.' : `Du bekommst zurück: ${refund}.`,
    problem: denial === null ? null : (demolishText ?? leaveText(denial.error)),
    storeProblem: storeDenial === null ? null : leaveText(storeDenial.error),
  };
}

/** Warum ein Gebäude die Karte nicht verlassen kann. */
export function leaveText(error: Parameters<typeof rejectionText>[0]): string {
  switch (error) {
    case 'occupied':
      return 'Hier wird noch etwas fertig. Warte, bis es im Lager liegt.';
    case 'needs_residents':
      return 'Deine Werkstätten brauchen diese Bewohner. Baue zuerst ein anderes Wohnhaus.';
    case 'storage_full':
      return 'Dein Lager ist dafür zu voll. Gib zuerst etwas davon aus.';
    default:
      return rejectionText(error);
  }
}

/** Warum das nächste Feld nicht zu diesem Strich gehört. `null`: Es zählt mit. */
export function roadProblem(
  config: WorldConfig,
  rules: WorldRules,
  world: WorldProgress,
  tool: RoadTool,
  next: Cell,
): string | null {
  if (tool === 'lay') {
    const denial = canLayRoad(world, rules, [next]);
    if (denial === null) return null;
    return closedDistrictText(config, rules, world, [next]) ?? rejectionText(denial.error);
  }
  return canRemoveRoad(world, rules, [next]) === null
    ? null
    : 'Diese Straße gehört zu einer anderen Welt. Radiere sie dort.';
}

export function hasRoad(ground: CityGround, { x, y }: Cell): boolean {
  return ground.roads.includes(cellKey(x, y));
}

/** Das Bauwerk, dessen Grundfläche das Feld enthält. */
export function thingAt(things: readonly CityThing[], cell: Cell): CityThing | null {
  return (
    things.find(({ x, y, width, height }: CityThing) =>
      contains({ x, y, columns: width, rows: height }, cell),
    ) ?? null
  );
}

export function closedDistrictAt(ground: CityGround, cell: Cell): DistrictView | null {
  const here = ground.districts.filter((district: DistrictView) => contains(district, cell));
  return here.some(({ isOpen }: DistrictView) => isOpen) ? null : (here[0] ?? null);
}

/** Was unter dem Feldzeiger liegt, zum Vorlesen. */
export function cellText(
  ground: CityGround,
  things: readonly CityThing[],
  placed: readonly PlacedView[],
  cell: Cell,
): string {
  const place = `Feld ${cell.x + 1}, ${cell.y + 1}: `;
  const thing = thingAt(things, cell);
  if (thing !== null) {
    if (thing.isLandmark) return `${place}${thing.name}, ${thing.isGrey ? 'noch im grauen Viertel' : 'noch eine Ruine'}`;
    const level = placed.find(({ instance }: PlacedView) => instance.id === thing.id)?.instance.level ?? 1;
    return `${place}${thing.name}, Stufe ${level}${thing.ready > 0 ? ', etwas liegt bereit' : ''}`;
  }
  if (hasRoad(ground, cell)) return `${place}Straße`;
  if (ground.water.some((area: CityArea) => contains(area, cell))) return `${place}Wasser`;
  if (ground.rocks?.some((area) => contains(area, cell))) return `${place}Felsen`;
  const closed = closedDistrictAt(ground, cell);
  if (closed !== null) return `${place}${closed.name}, ${closed.isForSale ? 'zu kaufen' : 'noch zu'}`;
  return ground.districts.some((area: DistrictView) => contains(area, cell)) ? `${place}frei` : `${place}Umland`;
}

/** Wo es weitergeht, wenn Material fehlt: ein offenes Level, sonst eine Werkstatt, sonst ein Ort, der noch zu ist. */
export function sourceText(shortfalls: readonly Shortfall[]): string | null {
  const sources = shortfalls.flatMap((entry: Shortfall) => entry.sources);
  const open = sources.find((source) => source.kind === 'mission' && source.isReachable);
  if (open !== undefined) return `Das findest du in „${open.name}“.`;
  const made = sources.find((source) => source.kind === 'production');
  if (made !== undefined) return `Das stellt „${made.name}“ her.`;
  const closed = sources[0];
  return closed === undefined ? null : `Das findest du später in „${closed.name}“.`;
}

/** Felder eines Strichs als Eingabe des Zuges. */
export function cellKeys(cells: readonly Cell[]): string[] {
  return cells.map(({ x, y }: Cell) => cellKey(x, y));
}

/** Die vier Nachbarn eines Feldes. */
function besides({ x, y }: Cell): Cell[] {
  return [{ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 }];
}

/**
 * Die kürzesten Felder, die ein Bauwerk an eine Straße bringen. Ist keine erreichbar, bleibt ein Feld
 * daneben, von dem aus der Spieler selbst weiterzieht.
 */
export function roadSuggestion(
  ground: CityGround,
  { x, y, width, height }: CityThing,
  canLay: (cell: Cell) => boolean,
): readonly Cell[] {
  const area = { x, y, columns: width, rows: height };
  const roads = new Set(ground.roads);
  const isFree = (cell: Cell): boolean =>
    cell.x >= (ground.minX ?? 0) &&
    cell.y >= (ground.minY ?? 0) &&
    cell.x < ground.columns &&
    cell.y < ground.rows &&
    !contains(area, cell) &&
    canLay(cell);

  const starts: Cell[] = [];
  for (let column = x; column < x + width; column++) starts.push({ x: column, y: y - 1 }, { x: column, y: y + height });
  for (let row = y; row < y + height; row++) starts.push({ x: x - 1, y: row }, { x: x + width, y: row });

  const paths: (readonly Cell[])[] = starts.filter(isFree).map((cell: Cell) => [cell]);
  const seen = new Set(paths.flatMap((path) => path.map((cell: Cell) => cellKey(cell.x, cell.y))));
  const nearest = paths[0] ?? [];

  // Die Liste wächst beim Durchlaufen, so entsteht die Breitensuche.
  for (const path of paths) {
    const last = path.at(-1);
    if (last === undefined || path.length > MAX_SUGGESTED_CELLS) continue;
    if (besides(last).some((cell: Cell) => roads.has(cellKey(cell.x, cell.y)))) return path;
    for (const cell of besides(last)) {
      const key = cellKey(cell.x, cell.y);
      if (seen.has(key) || !isFree(cell)) continue;
      seen.add(key);
      paths.push([...path, cell]);
    }
  }
  return nearest;
}
