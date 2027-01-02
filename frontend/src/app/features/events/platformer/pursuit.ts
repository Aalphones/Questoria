import type { Vec2 } from '../../../services/physics/physics-types';
import { pursuitTarget, stepPursuit, type PursuitMemory } from '../hazards/pursuit-state';

/**
 * Begehbare Segmente und Kanten für Verfolger im Kletterlevel. Aufgebaut aus Geometrie und
 * Fähigkeitsprofil; bewegte Blockaden ändern nur die betroffenen Kanten. Suchaufträge laufen
 * stabil der Reihe nach, ein Auftrag je Tick; ist ein Weg ungeklärt, wartet der Verfolger davor.
 */
export type PursuitEdgeKind = 'run' | 'jump' | 'climb' | 'wait' | 'land';

export interface PursuitNode {
  readonly id: string;
  readonly position: Vec2;
}

export interface PursuitEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: PursuitEdgeKind;
  readonly cost: number;
  readonly ability?: 'jump' | 'climb';
}

export interface PursuitAbilities {
  readonly jump: boolean;
  readonly climb: boolean;
  readonly jumpDistance: number;
  readonly jumpHeight: number;
  readonly climbDistance: number;
  readonly speed: number;
}

export interface PursuitGeometry {
  readonly nodes: readonly PursuitNode[];
  readonly edges: readonly PursuitEdge[];
  readonly abilities: PursuitAbilities;
}

export interface PursuitRoute {
  readonly edges: readonly string[];
  readonly nodes: readonly string[];
}

/** Baut Kanten aus benannten Knoten; nur was das Fähigkeitsprofil erlaubt, landet im Graphen. */
export function buildPursuitGraph(nodes: readonly PursuitNode[], links: readonly { from: string; to: string; kind: 'run' | 'jump' | 'climb' | 'land' }[], abilities: PursuitAbilities): PursuitGeometry {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const edges: PursuitEdge[] = [];
  const push = (from: string, to: string, kind: PursuitEdgeKind, cost: number, ability?: 'jump' | 'climb'): void => {
    edges.push({ id: `${from}>${to}:${kind}`, from, to, kind, cost, ...(ability ? { ability } : {}) });
  };
  for (const link of links) {
    const from = byId.get(link.from);
    const to = byId.get(link.to);
    if (!from || !to) continue;
    const dx = Math.abs(to.position.x - from.position.x);
    const dyUp = from.position.y - to.position.y;
    if (link.kind === 'jump') {
      if (!abilities.jump || dx > abilities.jumpDistance || dyUp > abilities.jumpHeight) continue;
      push(link.from, link.to, 'jump', Math.hypot(dx, dyUp) + 1, 'jump');
    } else if (link.kind === 'climb') {
      if (!abilities.climb || Math.abs(dyUp) > abilities.climbDistance || dx > 0.5) continue;
      push(link.from, link.to, 'climb', Math.abs(dyUp), 'climb');
    } else if (link.kind === 'land') {
      if (to.position.y < from.position.y) continue;
      push(link.from, link.to, 'land', Math.abs(dyUp) + dx * 0.25);
    } else {
      if (Math.abs(to.position.y - from.position.y) > 0.6) continue;
      push(link.from, link.to, 'run', dx);
    }
  }
  return { nodes, edges, abilities };
}

/** Kanten, die von einer bewegten Blockade betroffen sind, lassen sich einzeln schalten. */
export class PursuitGraph {
  private readonly blocked = new Set<string>();
  private readonly adjacency = new Map<string, PursuitEdge[]>();

  constructor(readonly geometry: PursuitGeometry) {
    for (const edge of geometry.edges) {
      const list = this.adjacency.get(edge.from) ?? [];
      list.push(edge);
      this.adjacency.set(edge.from, list);
    }
  }

  setBlocked(edgeIds: readonly string[], isBlocked: boolean): void {
    for (const id of edgeIds) {
      if (isBlocked) this.blocked.add(id);
      else this.blocked.delete(id);
    }
  }

  isBlocked(edgeId: string): boolean {
    return this.blocked.has(edgeId);
  }

  /** Deterministischer kürzester Weg; gesperrte Kanten bleiben draußen. */
  shortest(from: string, to: string): PursuitRoute | null {
    const distance = new Map<string, number>([[from, 0]]);
    const prior = new Map<string, { node: string; edge: string }>();
    const visited = new Set<string>();
    while (true) {
      let current: string | null = null;
      let best = Infinity;
      for (const [node, cost] of distance) {
        if (!visited.has(node) && cost < best) {
          best = cost;
          current = node;
        }
      }
      if (current === null) break;
      if (current === to) break;
      visited.add(current);
      for (const edge of (this.adjacency.get(current) ?? []).slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
        if (this.blocked.has(edge.id)) continue;
        const next = best + edge.cost;
        if (next < (distance.get(edge.to) ?? Infinity)) {
          distance.set(edge.to, next);
          prior.set(edge.to, { node: current, edge: edge.id });
        }
      }
    }
    if (!distance.has(to)) return null;
    const edges: string[] = [];
    const nodes: string[] = [to];
    let cursor = to;
    while (cursor !== from) {
      const step = prior.get(cursor);
      if (!step) return null;
      edges.unshift(step.edge);
      nodes.unshift(step.node);
      cursor = step.node;
    }
    return { edges, nodes };
  }
}

export interface SearchRequest {
  readonly id: number;
  readonly from: string;
  readonly to: string;
}

/** Einstein-Suchwarteschlange: ein wartender Auftrag je Tick, stabile Reihenfolge nach Kennung. */
export class PursuitScheduler {
  private readonly pending = new Map<number, SearchRequest>();
  private readonly routes = new Map<number, PursuitRoute | null>();

  enqueue(request: SearchRequest): void {
    this.pending.set(request.id, request);
  }

  processOne(graph: PursuitGraph): SearchRequest | null {
    let next: SearchRequest | null = null;
    for (const request of this.pending.values()) {
      if (next === null || request.id < next.id) next = request;
    }
    if (next === null) return null;
    this.pending.delete(next.id);
    this.routes.set(next.id, graph.shortest(next.from, next.to));
    return next;
  }

  routeOf(id: number): PursuitRoute | null | undefined {
    return this.routes.get(id);
  }
}

export interface PursuerAgent {
  readonly id: string;
  node: string;
  path: readonly string[];
  memory: PursuitMemory;
  headStartLeft: number;
}

export interface PursuerStepResult {
  readonly agent: PursuerAgent;
  readonly moved: boolean;
  readonly waiting: boolean;
  readonly arrived: boolean;
  readonly caught: boolean;
}

/**
 * Ein Tick Verfolgung. Ohne geklärten Weg oder vor gesperrter Kante wird gewartet, nie
 * teleportiert. Gruppen halten Abstand über `spacing` hinter dem Vordermann.
 */
export function stepPursuer(
  agent: PursuerAgent,
  graph: PursuitGraph,
  context: {
    readonly tick: number;
    readonly sees: boolean;
    readonly target: Vec2;
    readonly home: Vec2;
    readonly safeZone?: { readonly contains: (point: Vec2) => boolean };
    readonly difficulty?: 'forgiving' | 'balanced' | 'challenging';
    readonly spacing?: number;
    readonly leaderDistance?: number;
  },
): PursuerStepResult {
  const node = graph.geometry.nodes.find(candidate => candidate.id === agent.node);
  if (!node) return { agent, moved: false, waiting: true, arrived: false, caught: false };
  const difficultyFactor = context.difficulty === 'challenging' ? 1.25 : context.difficulty === 'forgiving' ? 0.75 : 1;
  const headStart = Math.max(0, agent.headStartLeft - 1);
  const memory = stepPursuit(agent.memory, { searchTicks: 120 }, { tick: context.tick, sees: context.sees, target: context.target });
  const insideSafe = context.safeZone?.contains(node.position) ?? false;
  if (headStart > 0 || (memory.mode === 'idle' && insideSafe)) {
    return { agent: { ...agent, headStartLeft: headStart, memory }, moved: false, waiting: true, arrived: false, caught: false };
  }
  const spacing = context.spacing ?? 0;
  if (spacing > 0 && (context.leaderDistance ?? 0) < spacing) {
    return { agent: { ...agent, headStartLeft: headStart, memory }, moved: false, waiting: true, arrived: false, caught: false };
  }
  const targetNode = nearestNode(graph.geometry.nodes, pursuitTarget(memory, context.target, context.home));
  const firstEdge = agent.path[0];
  if (firstEdge && graph.isBlocked(firstEdge)) {
    return { agent: { ...agent, headStartLeft: headStart, memory: { ...memory, mode: 'search', searchLeft: Math.max(memory.searchLeft, 1) } }, moved: false, waiting: true, arrived: false, caught: false };
  }
  if (agent.path.length === 0 && targetNode !== agent.node) {
    return { agent: { ...agent, headStartLeft: headStart, memory }, moved: false, waiting: true, arrived: false, caught: false };
  }
  const stepBudget = graph.geometry.abilities.speed * difficultyFactor / 60;
  const edge = graph.geometry.edges.find(candidate => candidate.id === firstEdge);
  if (!edge) {
    const arrived = targetNode === agent.node;
    const caught = arrived && memory.mode === 'pursuit' && distance(node.position, context.target) < 0.8;
    return { agent: { ...agent, headStartLeft: headStart, memory }, moved: false, waiting: false, arrived, caught };
  }
  const to = graph.geometry.nodes.find(candidate => candidate.id === edge.to);
  if (!to) return { agent, moved: false, waiting: true, arrived: false, caught: false };
  const canConsume = edge.cost <= stepBudget + 1e-9 || edge.kind === 'run';
  const nextPath = canConsume ? agent.path.slice(1) : agent.path;
  const caught = canConsume && edge.to === targetNode && memory.mode === 'pursuit' && distance(to.position, context.target) < 0.8;
  return {
    agent: { ...agent, node: canConsume ? edge.to : agent.node, path: nextPath, headStartLeft: headStart, memory },
    moved: canConsume,
    waiting: !canConsume,
    arrived: canConsume && edge.to === targetNode,
    caught,
  };
}

function nearestNode(nodes: readonly PursuitNode[], point: Vec2): string {
  let best: PursuitNode | null = null;
  let bestDistance = Infinity;
  for (const node of nodes) {
    const current = distance(node.position, point);
    if (current < bestDistance || (Math.abs(current - bestDistance) < 1e-9 && best !== null && node.id < best.id)) {
      best = node;
      bestDistance = current;
    }
  }
  return best?.id ?? '';
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Sichtkontakt mit fester Blockadeprüfung; für Wachen, Verfolger und Bootsverfolger. */
export function hasSight(from: Vec2, to: Vec2, isBlocked: (point: Vec2) => boolean): boolean {
  const delta = { x: to.x - from.x, y: to.y - from.y };
  const total = Math.hypot(delta.x, delta.y);
  const steps = Math.max(1, Math.ceil(total / 0.25));
  for (let step = 1; step < steps; step++) {
    const share = step / steps;
    if (isBlocked({ x: from.x + delta.x * share, y: from.y + delta.y * share })) return false;
  }
  return true;
}

export interface GuardContext {
  readonly safeZone: { readonly contains: (point: Vec2) => boolean };
  readonly difficulty: 'forgiving' | 'balanced' | 'challenging';
  readonly baseHeadStartTicks: number;
}

/** Wachen warten vor der Denkzone und geben beim Verlassen einen sichtbaren Vorsprung. */
export function guardHeadStart(context: GuardContext, playerInsideSafeZone: boolean, wasInsideSafeZone: boolean): number {
  if (playerInsideSafeZone || !wasInsideSafeZone) return context.baseHeadStartTicks;
  const factor = context.difficulty === 'forgiving' ? 1.5 : context.difficulty === 'challenging' ? 0.7 : 1;
  return Math.max(1, Math.round(context.baseHeadStartTicks * factor));
}

export type CompanionMode = 'follow' | 'wait' | 'help';

export interface CompanionState {
  readonly mode: CompanionMode;
  readonly position: Vec2;
  readonly helpedTransitions: readonly string[];
  readonly blocksGoal: false;
}

/** Begleiter: folgen, an markierten Übergängen einmalig helfen, sonst am sicheren Ort warten. */
export function stepCompanion(
  state: CompanionState,
  context: {
    readonly target: Vec2;
    readonly pathBlocked: boolean;
    readonly transitionId?: string;
    readonly sceneChanged: boolean;
    readonly step?: number;
  },
): CompanionState {
  if (context.sceneChanged) {
    return { mode: 'follow', position: context.target, helpedTransitions: state.helpedTransitions, blocksGoal: false };
  }
  if (context.pathBlocked) {
    return { ...state, mode: 'wait', blocksGoal: false };
  }
  if (context.transitionId && !state.helpedTransitions.includes(context.transitionId)) {
    return { mode: 'help', position: state.position, helpedTransitions: [...state.helpedTransitions, context.transitionId], blocksGoal: false };
  }
  const step = context.step ?? 0.2;
  const dx = context.target.x - state.position.x;
  const dy = context.target.y - state.position.y;
  const remaining = Math.hypot(dx, dy);
  const share = remaining <= step ? 1 : step / remaining;
  return { mode: 'follow', position: { x: state.position.x + dx * share, y: state.position.y + dy * share }, helpedTransitions: state.helpedTransitions, blocksGoal: false };
}
