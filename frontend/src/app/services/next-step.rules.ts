import type { WorldConfig } from '../models/content.types';
import type { BuildingLevel } from '../models/economy.types';
import type { WorldRules } from '../models/world-actions.types';
import type { WorldProgress } from '../models/world-progress.types';
import {
  baseSnapshot,
  buildingName,
  entryOf,
  labelOf,
  levelBlocker,
  missionName,
  nextGoal,
  openMissionFor,
  shortfallText,
  shortfallsOf,
  type BaseSnapshot,
  type PlacedView,
  type Shortfall,
} from './base-view.rules';
import { nearestPlace } from './city.rules';
import { isOptionalMission, missionsByPriority, nodeStates, stageStates } from './progress.rules';
import { nextReadyAtMs } from './production-view.rules';
import { sourcesOf, type ProductionSource } from './production.rules';
import { areaBlocker, firstUnmet, missionBlocker } from './progression.rules';
import { readyText } from './time-text';

/** Das nächste Ziel als Satz mit Weg dorthin, für Ergebnisansicht, Karte und Atelier. */
export interface NextStep {
  readonly text: string;
  readonly link: readonly string[];
  readonly linkLabel: string;
  /** Sagt der Stadt, was gleich offen sein soll: `build`, `focus` oder `idea`. */
  readonly params?: Readonly<Record<string, string>>;
}

/** Alles, was die Schritte in der Stadt gemeinsam brauchen. */
interface Way {
  readonly config: WorldConfig & { readonly world_id: string };
  readonly rules: WorldRules;
  readonly snapshot: BaseSnapshot;
}

function play({ config }: Way, id: string, name: string, text: string): NextStep {
  return { text, link: ['/theme', config.world_id, 'episode', id], linkLabel: name };
}

function inCity({ config }: Way, text: string, linkLabel: string, params?: Readonly<Record<string, string>>): NextStep {
  return { text, link: ['/stadt', config.world_id], linkLabel, ...(params ? { params } : {}) };
}

function makes(level: BuildingLevel | undefined, resourceId: string): boolean {
  return level !== undefined && sourcesOf(level).some((source: ProductionSource) => source.resourceId === resourceId);
}

/** Ein Haus, das sofort gebaut werden kann und `isWanted` erfüllt. */
function buildable(
  { config, rules, snapshot }: Way,
  isWanted: (level: BuildingLevel) => boolean,
): string | undefined {
  const { world } = snapshot;

  return Object.entries(rules.buildings).find(([buildingId, rule]) => {
    const first = rule.levels[0];
    const count = world.base.buildings.filter((entry) => entry.buildingId === buildingId).length;

    return (
      first !== undefined &&
      isWanted(first) &&
      (rule.max_count === null || count < rule.max_count) &&
      buildingId !== rules.base?.hq.building_id &&
      levelBlocker(config, rules, world, buildingId, 1) === null
    );
  })?.[0];
}

/** Fehlendes Material, das ein Haus liefert: abholen, warten, umstellen oder das Haus dafür bauen. */
function productionStep(way: Way, shortfalls: readonly Shortfall[], text: string): NextStep | null {
  const { config, rules, snapshot } = way;
  const { world, nowMs, placed, settlement } = snapshot;
  for (const { resourceId, name } of shortfalls) {
    const stocked = placed.find(
      ({ readyResourceId, ready }: PlacedView) => readyResourceId === resourceId && ready > 0,
    );
    if (stocked) {
      return inCity(way, `${text} In „${stocked.name}“ liegt ${name} bereit.`, 'Abholen', {
        focus: stocked.instance.id,
      });
    }
    const houses = placed.filter(({ instance }: PlacedView) =>
      makes(rules.buildings[instance.buildingId]?.levels[instance.level - 1], resourceId),
    );
    const working = houses.find(({ instance, isCutOff, missingResidents }: PlacedView) => {
      const isMaking = settlement.sites.get(instance.id)?.active?.resourceId === resourceId;
      const isStill = isCutOff || missingResidents > 0;

      return entryOf(world.orders, instance.id)?.resourceId === resourceId || (isMaking && !isStill);
    });
    const readyAtMs = working
      ? nextReadyAtMs(world, settlement.sites.get(working.instance.id), working.instance.id)
      : null;
    if (working && readyAtMs !== null) {
      const wait = `„${working.name}“ arbeitet daran. ${readyText(nowMs, readyAtMs)}`;

      return inCity(way, `${text} ${wait}`, 'Zur Stadt', { focus: working.instance.id });
    }
    const house = houses[0];
    if (house?.isCutOff) {
      return inCity(way, `${text} „${house.name}“ braucht zuerst eine Straße.`, 'Zur Stadt', {
        focus: house.instance.id,
      });
    }
    if (house && house.missingResidents > 0) {
      return inCity(way, `${text} „${house.name}“ braucht zuerst Bewohner.`, 'Zur Stadt', {
        focus: house.instance.id,
      });
    }
    if (house) {
      const isMaking = settlement.sites.get(house.instance.id)?.active?.resourceId === resourceId;
      const hint = isMaking
        ? `Hol in „${house.name}“ ab, dann entsteht dort wieder ${name}.`
        : `Stelle „${house.name}“ auf ${name} um.`;

      return inCity(way, `${text} ${hint}`, 'Zur Stadt', { focus: house.instance.id });
    }
    const maker = buildable(way, (level: BuildingLevel) => makes(level, resourceId));
    if (maker !== undefined) {
      const house = buildingName(config, maker);

      return inCity(way, `${text} Baue „${house}“, dort entsteht ${name}.`, `${house} bauen`, { build: maker });
    }
  }

  return null;
}

/** Zur fehlenden Idee: kaufen, das Material dafür holen oder die Mission davor spielen. */
function ideaStep(way: Way, blueprintId: string, text: string): NextStep {
  const { config, rules, snapshot } = way;
  const { world } = snapshot;
  const name = labelOf(rules, 'blueprints', blueprintId).name;
  const idea = entryOf(rules.ideas, blueprintId);
  const show = inCity(way, `${text} Dafür fehlt die Idee „${name}“.`, 'Zur Idee', { idea: blueprintId });
  if (idea === undefined) return show;
  const unmet = idea.requires ? firstUnmet(world, rules, idea.requires) : null;
  if (unmet !== null) {
    return unmet.type === 'mission_completed' && missionBlocker(world, rules, unmet.episode_id) === null
      ? play(way, unmet.episode_id, missionName(config, unmet.episode_id), show.text)
      : show;
  }
  const shortfalls = shortfallsOf(config, rules, world, idea.costs);
  if (shortfalls.length === 0) {
    return inCity(way, `Du kannst jetzt die Idee „${name}“ kaufen.`, 'Idee kaufen', { idea: blueprintId });
  }
  const lacking = `${show.text} ${shortfallText(shortfalls)}`;
  const material = openMissionFor(shortfalls);
  if (material) return play(way, material.episodeId, material.name, lacking);

  return productionStep(way, shortfalls, lacking) ?? { ...show, text: lacking };
}

/** Der Zug in der Stadt, der ein Gebäude auf die verlangte Stufe bringt. */
function buildingStep(way: Way, buildingId: string, wanted: number, text: string): NextStep {
  const { config, rules, snapshot } = way;
  const { world } = snapshot;
  const house = world.base.buildings.find((entry) => entry.buildingId === buildingId);
  const level = house?.level ?? 0;
  const blocker = levelBlocker(config, rules, world, buildingId, Math.min(wanted, level + 1));
  const name = buildingName(config, buildingId);
  const focus = house ? { focus: house.id } : undefined;

  if (blocker === null) {
    const action = house ? 'ausbauen' : 'bauen';
    const hq = rules.base?.hq;
    const candidate = { id: '', buildingId, level: 1, x: 0, y: 0 };
    const hasRoom = house !== undefined || nearestPlace(world, rules, candidate, { x: hq?.x ?? 0, y: hq?.y ?? 0 }) !== null;
    if (!hasRoom && rules.base?.city) {
      return inCity(way, `Für „${name}“ ist kein Platz am Weg frei. Ziehe einen neuen Weg.`, 'Weg ziehen', {
        build: 'road',
      });
    }

    return inCity(way, `Du kannst jetzt „${name}“ ${action}.`, `${name} ${action}`, focus ?? { build: buildingId });
  }
  if (blocker.planId !== undefined && entryOf(rules.ideas, blocker.planId)) {
    return ideaStep(way, blocker.planId, text);
  }
  if (blocker.label === 'Bewohner fehlen') {
    const home = buildable(way, ({ residents }: BuildingLevel) => (residents ?? 0) > 0);
    if (home !== undefined) {
      const homeName = buildingName(config, home);

      return inCity(way, `${text} Baue zuerst „${homeName}“.`, `${homeName} bauen`, { build: home });
    }
  }

  return productionStep(way, blocker.shortfalls, text) ?? inCity(way, text, 'Zur Stadt', focus);
}

export function nextWorldStep(
  config: WorldConfig & { readonly world_id: string },
  rules: WorldRules | undefined,
  progress: WorldProgress,
  now: number,
  isCompleted: (episodeId: string) => boolean,
): NextStep {
  const missions = missionsByPriority(config);
  const waiting = ({ id, name }: { readonly id: string; readonly name: string }): NextStep => ({
    text: `Als Nächstes wartet „${name}“.`,
    link: ['/theme', config.world_id, 'episode', id],
    linkLabel: name,
  });
  const done: NextStep = {
    text: 'Du hast alle Missionen dieser Welt geschafft.',
    link: ['/'],
    linkLabel: 'Andere Welt',
  };
  const snapshot = rules?.base ? baseSnapshot(config, rules, progress, now) : null;
  if (!rules?.progression || snapshot === null) {
    const first = missions.find(({ id }) => !isCompleted(id));
    return first ? waiting(first) : done;
  }

  const goal = nextGoal(config, rules, snapshot);
  if (goal.kind === 'done') return done;
  if (goal.kind === 'mission') return waiting({ id: goal.episodeId, name: goal.name });

  const way: Way = { config, rules, snapshot };
  const missing = missionBlocker(snapshot.world, rules, goal.episodeId);
  const locked = `„${goal.name}“ ist noch verschlossen.`;
  const text = `${locked} ${goal.blocker.text}`;
  if (missing?.type === 'mission_completed') {
    const required = missions.find(({ id }) => id === missing.episode_id);
    if (required && missionBlocker(snapshot.world, rules, required.id) === null) {
      return play(way, required.id, required.name, text);
    }
  }
  const material = openMissionFor(goal.blocker.shortfalls);
  if (material) return play(way, material.episodeId, material.name, text);

  if (missing?.type === 'item_owned' && goal.blocker.shortfalls.length === 0 &&
    entryOf(rules.items, missing.item_id)) {
    const { name } = labelOf(rules, 'items', missing.item_id);
    return {
      text: `Du kannst jetzt „${name}“ flicken.`,
      link: ['/theme', config.world_id, 'atelier'],
      linkLabel: `${name} flicken`,
    };
  }
  if (missing?.type === 'base_level_at_least' && rules.base) {
    return buildingStep(way, rules.base.hq.building_id, missing.level, text);
  }
  if (missing?.type === 'building_level_at_least') {
    return buildingStep(way, missing.building_id, missing.level, text);
  }

  return inCity(way, text, 'Zur Stadt');
}

/** Result navigation is a continuation of this authored route, not a suggestion
 * for the next unfinished mission. Never leap over a locked successor. */
export function nextEpisodeStep(
  config:WorldConfig & {readonly world_id:string},rules:WorldRules|undefined,
  progress:WorldProgress,episodeId:string,isCompleted:(id:string)=>boolean,
):NextStep|null {
  const maps=config.arc_overview.stages.flatMap(stage=>{
    const map=config.maps.find(m=>m.id===stage.map_id);
    return map?[map]:[];
  });
  const sequence=maps.flatMap(map=>{
    const playable=map.nodes.filter(n=>!!n.episode_ref);
    const hasMain=playable.some(n=>!isOptionalMission(config,n.episode_ref!));
    return playable.map(node=>({map,node,main:!hasMain||!isOptionalMission(config,node.episode_ref!)}));
  });
  const current=sequence.findIndex(({node})=>node.episode_ref===episodeId);
  if(current<0)return null;
  // Follow an authored forward route first. A directly connected optional
  // game is a legitimate continuation if there is no direct main-route successor.
  // Never skip the selected locked successor just to find an unlocked branch.
  const from=sequence[current];
  const later=sequence.slice(current+1);
  const direct=later.filter(entry=>entry.map.id===from.map.id &&
    (from.map.routes??[]).some(([a,b])=>(a===from.node.id&&b===entry.node.id)||(b===from.node.id&&a===entry.node.id)));
  const successor=direct.find(entry=>entry.main)??direct[0]??later.find(entry=>entry.main);
  if(!successor)return null;
  const {map,node}=successor,id=node.episode_ref!;
  const unlocked=rules?.progression
    ? areaBlocker(progress,rules,map.id)===null&&(isCompleted(id)||missionBlocker(progress,rules,id)===null)
    : nodeStates(config,map,isCompleted,stageStates(config,isCompleted).get(map.id)??'locked').get(node.id)!=='locked';
  if(!unlocked)return null;
  return {text:`Als Nächstes wartet „${node.name}“.`,link:['/theme',config.world_id,'episode',id],linkLabel:node.name};
}
