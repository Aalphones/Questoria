/** Shared logical board for puzzle, assembly and arrangement. Coordinates are fractions of the board. */
export type BoardMode = 'grid' | 'contour' | 'free_mount' | 'assembly' | 'guided_assembly' |
  'configuration' | 'free_design' | 'sequence' | 'slots' | 'repair' | 'segment';

export interface BoardPart {
  readonly id: string;
  readonly label: string;
  readonly image?: string;
  readonly audio_path?: string;
  readonly tags?: readonly string[];
  readonly w?: number;
  readonly h?: number;
  readonly angles?: readonly number[];
  readonly scales?: readonly number[];
  readonly mirror?: boolean;
  readonly quantity?: number;
  readonly properties?: Readonly<Record<string, number>>;
  readonly layer?: number;
  readonly crop?: readonly number[];
}
export interface BoardSlot {
  readonly id: string;
  readonly label?: string;
  readonly x: number;
  readonly y: number;
  readonly w?: number;
  readonly h?: number;
  readonly radius?: number;
  readonly accept?: readonly string[];
  readonly tags?: readonly string[];
  readonly angle?: number;
  readonly required?: boolean;
  readonly capacity?: number;
  readonly parent?: string;
  readonly after?: readonly string[];
}
export interface BoardMetric {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
  readonly operator?: 'sum' | 'product' | 'minimum' | 'maximum';
  readonly min?: number;
  readonly max?: number;
}
export interface Placement {
  readonly [key: string]: string | number | boolean;
  readonly id: string;
  readonly part: string;
  readonly slot: string;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly scale: number;
  readonly mirror: boolean;
}
export interface InitialPlacement {
  readonly part: string;
  readonly slot: string;
  readonly angle?: number;
}
export interface BoardConfig {
  readonly mode: BoardMode;
  readonly definition_id?: string;
  readonly definition_revision?: number;
  readonly restore?: string;
  readonly question: string;
  readonly question_simple?: string;
  readonly question_audio_path?: string;
  readonly audio_path?: string;
  readonly success?: string;
  readonly background?: string;
  readonly illustration?: string;
  readonly ratio?: number;
  readonly assistance?: 'full' | 'outline' | 'none';
  readonly change_assistance?: boolean;
  readonly snap?: number;
  readonly parts?: readonly BoardPart[];
  readonly slots?: readonly BoardSlot[];
  readonly grid?: { readonly rows: number; readonly columns: number; readonly shape?: 'rect' | 'tabs' };
  readonly initial?: readonly InitialPlacement[];
  readonly solutions?: readonly (readonly string[])[];
  readonly metrics?: readonly BoardMetric[];
  readonly exclusions?: readonly (readonly string[])[];
  readonly segments?: readonly string[];
  readonly cuts?: readonly (readonly number[])[];
}

export function partsFor(config: BoardConfig): readonly BoardPart[] {
  if (config.mode !== 'grid' || !config.grid) return config.parts ?? [];
  const { rows, columns } = config.grid;
  return Array.from({ length: rows * columns }, (_, i) => ({
    id: 'tile_' + i, label: 'Puzzleteil ' + (i + 1),
    w: 1 / columns, h: 1 / rows,
    crop: [i % columns, Math.floor(i / columns), columns, rows, config.grid?.shape === "tabs" ? .16 : 0],
  }));
}

export function slotsFor(config: BoardConfig): readonly BoardSlot[] {
  if (config.mode !== 'grid' || !config.grid) return config.slots ?? [];
  const { rows, columns } = config.grid;
  return Array.from({ length: rows * columns }, (_, i) => ({
    id: 'slot_' + i, label: 'Platz ' + (i + 1),
    x: (i % columns + .5) / columns, y: (Math.floor(i / columns) + .5) / rows,
    w: 1 / columns, h: 1 / rows, accept: ['tile_' + i],
  }));
}

export function parentOf(slot: BoardSlot, state: readonly Placement[]): Placement | undefined {
  return slot.parent ? state.find(p => p.part === slot.parent) : undefined;
}

export function slotPosition(slot: BoardSlot, state: readonly Placement[], parts: readonly BoardPart[]): readonly [number, number] {
  const parent = parentOf(slot, state);
  if (!parent) return [slot.x, slot.y];
  const part = parts.find(p => p.id === parent.part);
  const x = (slot.x - .5) * (part?.w ?? .18) * parent.scale * (parent.mirror ? -1 : 1);
  const y = (slot.y - .5) * (part?.h ?? .18) * parent.scale;
  const rad = parent.angle * Math.PI / 180;
  return [parent.x + x * Math.cos(rad) - y * Math.sin(rad), parent.y + x * Math.sin(rad) + y * Math.cos(rad)];
}

export function isAvailable(slot: BoardSlot, state: readonly Placement[]): boolean {
  return (!slot.parent || !!parentOf(slot, state)) &&
    (slot.after ?? []).every(id => state.some(placement => placement.slot === id));
}

export function matches(part: BoardPart, slot: BoardSlot, angle: number): boolean {
  if (slot.accept?.length && !slot.accept.includes(part.id)) return false;
  if (slot.tags?.length && !slot.tags.some(tag => part.tags?.includes(tag))) return false;
  return slot.angle === undefined || ((angle - slot.angle) % 360 + 360) % 360 === 0;
}

export function availableCount(part: BoardPart, state: readonly Placement[]): number {
  return (part.quantity ?? 1) - state.filter(p => p.part === part.id).length;
}

export function removeTree(id: string, state: readonly Placement[], slots: readonly BoardSlot[]): readonly Placement[] {
  const removed = state.find(p => p.id === id);
  if (!removed) return state;
  const children = slots.filter(s => s.parent === removed.part || s.after?.includes(removed.slot)).map(s => s.id);
  let result = state.filter(p => p.id !== id);
  for (const child of result.filter(p => children.includes(p.slot))) result = [...removeTree(child.id, result, slots)];
  return result;
}

export function initialState(config: BoardConfig): readonly Placement[] {
  const slots = slotsFor(config);
  const parts = partsFor(config);
  let state: Placement[] = [];
  for (const [index, initial] of (config.initial ?? []).entries()) {
    const slot = slots.find(s => s.id === initial.slot);
    if (!slot) continue;
    const [x, y] = slotPosition(slot, state, parts);
    state = [...state, { id: 'initial_' + index, part: initial.part, slot: slot.id,
      x, y, angle: initial.angle ?? 0, scale: parts.find(p => p.id === initial.part)?.scales?.[0] ?? 1, mirror: false }];
  }
  return state;
}

export function metricValue(metric: BoardMetric, parts: readonly BoardPart[], state: readonly Placement[]): number {
  const values = state.map(p => parts.find(part => part.id === p.part)?.properties?.[metric.key] ?? 0);
  switch (metric.operator ?? 'sum') {
    case 'product': return values.length ? values.reduce((a, b) => a * b, 1) : 0;
    case 'minimum': return values.length ? Math.min(...values) : 0;
    case 'maximum': return values.length ? Math.max(...values) : 0;
    default: return values.reduce((a, b) => a + b, 0);
  }
}

export function isSequence(config: BoardConfig): boolean {
  return ['sequence', 'slots', 'repair'].includes(config.mode);
}

export function arrangementAnswer(config: BoardConfig, state: readonly Placement[]): readonly string[] {
  return slotsFor(config).flatMap(slot => state.filter(p => p.slot === slot.id).map(p => p.part));
}

export function fullBoard(config: BoardConfig, state: readonly Placement[]): boolean {
  const slots = slotsFor(config);
  return slots.filter(s => s.required !== false).every(s => state.some(p => p.slot === s.id)) &&
    state.every(p => p.slot === '' || slots.some(s => s.id === p.slot && isAvailable(s, state)));
}

export function checkBoard(config: BoardConfig, state: readonly Placement[]): boolean {
  const parts = partsFor(config), slots = slotsFor(config);
  if (config.mode !== 'free_design' && !fullBoard(config, state)) return false;
  if (config.solutions?.length) {
    const answer = arrangementAnswer(config, state);
    if (!config.solutions.some(s => s.length === answer.length && s.every((value, i) => value === answer[i]))) return false;
  }
  if (state.some(p => {
    const part = parts.find(item => item.id === p.part), slot = slots.find(s => s.id === p.slot);
    return !part || (slot !== undefined && !matches(part, slot, p.angle));
  })) return false;
  const placed = state.map(p => p.part);
  if (config.exclusions?.some(group => group.every(id => placed.includes(id)))) return false;
  return (config.metrics ?? []).every(metric => {
    const value = metricValue(metric, parts, state);
    return Number.isFinite(value) && (metric.min === undefined || value >= metric.min) &&
      (metric.max === undefined || value <= metric.max);
  });
}

export function nearestSlot(x: number, y: number, part: BoardPart, angle: number,
  state: readonly Placement[], config: BoardConfig): BoardSlot | undefined {
  const parts = partsFor(config);
  const candidates = slotsFor(config).filter(s => isAvailable(s, state) &&
    (isSequence(config) || matches(part, s, angle)) &&
    (isSequence(config) || state.filter(p => p.slot === s.id).length < (s.capacity ?? 1)))
    .map(slot => {
      const [sx, sy] = slotPosition(slot, state, parts);
      return { slot, distance: Math.hypot(sx - x, sy - y) };
    }).filter(row => row.distance <= (row.slot.radius ?? config.snap ?? .12))
    .sort((a, b) => a.distance - b.distance);
  return candidates[0]?.slot;
}

export function validBoardConfig(value: unknown): value is BoardConfig {
  if (typeof value !== 'object' || value === null) return false;
  const conf = value as BoardConfig;
  if (typeof conf.question !== 'string' || !['grid','contour','free_mount','assembly','guided_assembly',
    'configuration','free_design','sequence','slots','repair','segment'].includes(conf.mode)) return false;
  if (conf.mode === 'segment') return Array.isArray(conf.segments) && conf.segments.length > 1 &&
    Array.isArray(conf.cuts) && conf.cuts.length > 0;
  if (conf.mode === 'grid') return typeof conf.illustration === 'string' && !!conf.grid &&
    Number.isInteger(conf.grid.rows) && Number.isInteger(conf.grid.columns) &&
    conf.grid.rows > 0 && conf.grid.columns > 0 && conf.grid.rows * conf.grid.columns <= 48;
  return Array.isArray(conf.parts) && conf.parts.length > 0 && Array.isArray(conf.slots) &&
    (conf.slots.length > 0 || conf.mode === 'free_design') &&
    (!conf.restore || restoredBoard(conf) !== undefined);
}

/** Polygon tabs use opposite signs on either side of the same shared edge. */
export function cropClip(part: BoardPart): string {
  const [col=0,row=0,columns=1,rows=1,t=0] = part.crop ?? [];
  if (t === 0) return 'none';
  const extent = 1+2*t;
  const parity = (a: number,b: number): number => (a+b)%2 === 0 ? 1 : -1;
  const signs = [row === 0 ? 0 : -parity(col,row-1),
    col === columns-1 ? 0 : parity(col,row),
    row === rows-1 ? 0 : parity(col,row),
    col === 0 ? 0 : -parity(col-1,row)];
  const corners = [[0,0],[1,0],[1,1],[0,1],[0,0]] as const;
  const samples = [[0,0],[.35,0],[.38,.2],[.35,.48],[.36,.74],[.41,.94],[.5,1],
    [.59,.94],[.64,.74],[.65,.48],[.62,.2],[.65,0],[1,0]] as const;
  const points: string[] = [];
  for (let edge=0;edge<4;edge++) {
    const start = corners[edge], end = corners[edge+1];
    if (!start || !end) continue;
    const dx=end[0]-start[0],dy=end[1]-start[1];
    for (const [along,offset] of samples) {
      const normal = (signs[edge] ?? 0)*offset*t;
      const x=start[0]+dx*along+dy*normal, y=start[1]+dy*along-dx*normal;
      points.push(100*(x+t)/extent+'% '+100*(y+t)/extent+'%');
    }
  }
  return 'polygon('+points.join(',')+')';
}

/** A revision-bound editable result; no inventory items are minted by saving it. */
export function assemblyResult(config: BoardConfig, state: readonly Placement[]): string {
  return JSON.stringify({
    schema_version: 1, definition_id: config.definition_id ?? '',
    definition_revision: config.definition_revision ?? 1, instances: state,
    metrics: (config.metrics ?? []).map(metric => ({
      key: metric.key, value: metricValue(metric, partsFor(config), state),
    })), valid: checkBoard(config,state),
  });
}

/** Reopening a result rechecks references, quantities and geometry instead of trusting reported metrics. */
export function restoredBoard(config: BoardConfig): readonly Placement[] | undefined {
  if (!config.restore) return undefined;
  try {
    const row = JSON.parse(config.restore) as Record<string, unknown>;
    if (row['schema_version'] !== 1 || row['definition_id'] !== (config.definition_id ?? '') ||
      row['definition_revision'] !== (config.definition_revision ?? 1) || !Array.isArray(row['instances']) ||
      row['instances'].length > 96) return undefined;
    const source = row['instances'] as readonly Placement[];
    const parts = partsFor(config), slots = slotsFor(config);
    let result: readonly Placement[] = [];
    for (const p of source) {
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || result.some(old => old.id === p.id) ||
        typeof p.part !== 'string' || typeof p.slot !== 'string' ||
        !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x<0 || p.x>1 || p.y<0 || p.y>1 ||
        typeof p.mirror !== 'boolean') return undefined;
      const part = parts.find(item => item.id === p.part);
      if (!part || availableCount(part,result)<1 || !(part.angles ?? [0]).includes(p.angle) ||
        !(part.scales ?? [1]).includes(p.scale) || (p.mirror && !part.mirror)) return undefined;
      const slot = slots.find(s => s.id === p.slot);
      if (p.slot === '' && config.mode !== 'free_design') return undefined;
      if (p.slot !== '' && (!slot || !isAvailable(slot,result) || !matches(part,slot,p.angle) ||
        result.filter(old=>old.slot===p.slot).length >= (slot.capacity ?? 1))) return undefined;
      const [x,y] = slot ? slotPosition(slot,result,parts) : [p.x,p.y];
      if (Math.hypot(x-p.x,y-p.y)>.0001) return undefined;
      result = [...result,{ id:p.id,part:p.part,slot:p.slot,x,y,angle:p.angle,scale:p.scale,mirror:p.mirror }];
    }
    return result;
  } catch { return undefined; }
}
