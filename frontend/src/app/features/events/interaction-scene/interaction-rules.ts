import {applyRecipe,mutateCounts,previewRecipe,type RecipeItem,type RecipeSelection} from '../../../models/learning/recipe-rules';
import type { Action, Condition, InteractionConfig, InteractionState, Region } from './interaction-scene.types';

export function initialState(config: InteractionConfig): InteractionState {
  return { scene: config.start_scene, values: config.variables.map(variable => variable.initial), completed: [], progress: {} };
}

export function requirement(config: InteractionConfig, state: InteractionState, condition: Condition): boolean {
  const idx = config.variables.findIndex(variable => variable.id === condition.key);
  return idx >= 0 && state.values[idx] >= condition.min;
}

export function available(config: InteractionConfig, state: InteractionState, action: Action): boolean {
  if (state.scene !== action.scene || (!action.repeatable && state.completed.includes(action.id)) ||
      !(action.after ?? []).every(id => state.completed.includes(id)) ||
      !(action.requires ?? []).every(condition => requirement(config, state, condition))) return false;
  return actionValues(config,state,action)!==null;
}
/** Uses the same checked recipe as grid/assembly; no second persistent inventory. */
export function actionValues(config:InteractionConfig,state:InteractionState,action:Action):readonly number[]|null {
  const capacity=config.variables.map(v=>v.max);
  if(!action.recipe)return mutateCounts(state.values,capacity,(action.changes??[]).map(c=>({
    index:config.variables.findIndex(v=>v.id===c.key),mode:c.mode,value:c.value
  })));
  const recipe=action.recipe,stock:RecipeItem[]=config.variables.flatMap((v,i)=>state.values[i]>0?
    [{id:v.id,kind:v.id,count:state.values[i],value:v.value}]:[]);
  const picks:RecipeSelection[]=[];
  for(const input of recipe.inputs){
    const p=picks.find(x=>x.id===input.kind);
    if(p){if(recipe.match==='ordered')return null;picks.splice(picks.indexOf(p),1,{id:p.id,count:p.count+input.count});}
    else picks.push({id:input.kind,count:input.count});
  }
  const alternative=action.recipe_alternative??0,outputs=alternative===0?recipe.outputs:recipe.alternatives?.[alternative-1];
  if(!outputs)return null;
  let sequence=0;
  const outputIds=outputs.map(()=>{let id:string;do{id='recipe_output_'+sequence++;}while(stock.some(s=>s.id===id));return id;});
  const preview=previewRecipe(recipe,stock,picks,outputIds,alternative);
  const next=preview&&applyRecipe(recipe,stock,preview);
  if(!next)return null;
  const counts=config.variables.map(v=>next.filter(s=>s.kind===v.id).reduce((n,s)=>n+s.count,0));
  return next.every(s=>config.variables.some(v=>v.id===s.kind&&s.value===v.value))&&
    counts.every((n,i)=>n<=capacity[i])?counts:null;
}

export const ALL_STROKE_CELLS: readonly number[]=Array.from({length:36},(_,i)=>i);
export function requiredStrokeCells(action:Action):readonly number[]{return action.mask?.cells??ALL_STROKE_CELLS;}
/** An unmasked sparkle stroke is a repeated care gesture, not a coverage puzzle.
 * Explicitly authored masks still use their exact visible cells. */
export function isCareStroke(action: Action): boolean {
  return action.gesture === 'stroke' && action.effect === 'sparkle' && !action.mask;
}
interface StrokePoint { readonly x:number; readonly y:number }
const CARE_UNIT = .10;
/** Accumulate purposeful travel in units of the authored target's dimensions.
 * Keep unused travel on the same segment as the next anchor. A stationary tap
 * or tiny jitter cannot earn a unit, including at a clamped zone edge. */
export function careStrokeStep(zone: Region, from: StrokePoint, to: StrokePoint):
  { readonly units:number; readonly anchor:StrokePoint } {
  if (!inZone(zone,from.x,from.y,.08) || !inZone(zone,to.x,to.y,.08)) return {units:0,anchor:to};
  const clamp = (value:number):number => Math.max(0,Math.min(1,value));
  const a = {x:clamp((from.x-zone.x)/zone.width),y:clamp((from.y-zone.y)/zone.height)};
  const b = {x:clamp((to.x-zone.x)/zone.width),y:clamp((to.y-zone.y)/zone.height)};
  const distance = Math.hypot(b.x-a.x,b.y-a.y);
  const units = Math.floor((distance + 1e-9)/CARE_UNIT);
  if (!units) return {units:0,anchor:from};
  const fraction = Math.min(1,units*CARE_UNIT/distance);
  return {units,anchor:{
    x:zone.x+(a.x+(b.x-a.x)*fraction)*zone.width,
    y:zone.y+(a.y+(b.y-a.y)*fraction)*zone.height,
  }};
}
/** Reuse the legacy 36-token save format; previous partial coverage remains
 * valid credit and deliberate new travel fills only remaining tokens. */
export function careProgressCells(state: InteractionState, action: Action, units: number): readonly number[] {
  if (!isCareStroke(action) || !Number.isInteger(units) || units < 1) return [];
  const previous = state.progress[action.id] ?? [];
  return ALL_STROKE_CELLS.filter(cell => !previous.includes(cell)).slice(0,units);
}
export function interactionGoal(action:Action):number {
  return action.mask?.cells?.length??action.goal??(action.gesture==='stroke'?28:action.gesture==='hold'?6:1);
}
/** Erledigte Schritte werden nur einmal gezählt, wiederholbare Effekte jedoch erneut angewandt. */
export function addProgress(config: InteractionConfig, state: InteractionState, action: Action,
  cells: readonly number[] = []): InteractionState {
  if (!available(config, state, action)) return state;
  const eligible=requiredStrokeCells(action);
  const previous = (state.progress[action.id] ?? []).filter(cell=>action.gesture!=='stroke'||eligible.includes(cell));
  const goal = interactionGoal(action);
  const added = action.gesture === 'stroke' ? [...new Set([...previous, ...cells.filter(cell =>
    Number.isInteger(cell) && eligible.includes(cell))])] : [...previous, previous.length];
  if (added.length === previous.length) return state;
  const progress = { ...state.progress };
  for (const id of action.mask_remove ?? []) {
    progress[id] = (progress[id] ?? []).filter(cell => !added.includes(cell));
  }
  progress[action.id] = added;
  if (added.length < goal) return { ...state, progress };
  for (const id of action.mask_remove ?? []) progress[id] = [];
  const values=actionValues(config,state,action);
  if(!values)return state;
  return { scene: action.next_scene ?? state.scene, values,
    completed: state.completed.includes(action.id) ? state.completed : [...state.completed, action.id],
    progress: { ...progress, [action.id]: action.repeatable ? [] : action.gesture === 'stroke' ?
      [...eligible] : added } };
}

export function inZone(zone: Region, x: number, y: number, tolerance = 0): boolean {
  return x >= zone.x - tolerance && x <= zone.x + zone.width + tolerance &&
    y >= zone.y - tolerance && y <= zone.y + zone.height + tolerance;
}

/** Werkzeugradius von etwas mehr als einer Zelle; die Abdeckung bleibt auf das Ziel begrenzt. */
export function strokeCells(zone: Region, x: number, y: number,radius=1.4): number[] {
  const cx = (x - zone.x) / zone.width * 6;
  const cy = (y - zone.y) / zone.height * 6;
  return Array.from({ length: 36 }, (_, i) => i).filter(i =>
    Math.hypot(i % 6 + .5 - cx, Math.floor(i / 6) + .5 - cy) <= radius);
}
/** Fill the cells actually swept by a sampled pointer segment, even when it enters/leaves a zone. */
export function sweptStrokeCells(zone:Region, from:{x:number;y:number},to:{x:number;y:number},radius=1.4):number[] {
  const relative=Math.max(Math.abs(to.x-from.x)/zone.width,Math.abs(to.y-from.y)/zone.height);
  const samples=Math.min(192,Math.max(1,Math.ceil(relative*18)));
  const cells=new Set<number>();
  for (let i=0;i<=samples;i++) {
    const t=i/samples;
    for (const cell of strokeCells(zone,from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t,radius)) cells.add(cell);
  }
  return [...cells];
}
/** Deliberate contact movement, not a tap/drop or pointer jitter. A short physical
 * movement threshold (relative to the authored zone) applies before painting cells.
 * Keep the anchor until enough movement accumulates so slow rubbing is valid. */
export function deliberateStroke(zone: Region, from: {x:number;y:number}, to: {x:number;y:number},radius=1.4): number[] {
  if (!inZone(zone,from.x,from.y,.02) || !inZone(zone,to.x,to.y,.02) ||
      Math.hypot((to.x-from.x)/zone.width,(to.y-from.y)/zone.height) < .045) return [];
  return sweptStrokeCells(zone,from,to,radius);
}
export function percent(action: Action, state: InteractionState): number {
  if (!action.repeatable && state.completed.includes(action.id)) return 100;
  const goal = interactionGoal(action);
  const progress=state.progress[action.id]??[];
  return Math.min(100, Math.round(progress.filter(c=>action.gesture!=='stroke'||requiredStrokeCells(action).includes(c)).length*100/goal));
}

export function solved(config: InteractionConfig, state: InteractionState): boolean {
  return config.actions.every(action => action.optional || state.completed.includes(action.id));
}

/** Resumed interaction data is accepted only if it still fits this exact scene config. */
export function restoreState(config: InteractionConfig, saved: unknown): InteractionState {
  if (!saved || typeof saved !== 'object') return initialState(config);
  const state = saved as Partial<InteractionState>;
  if (!config.scenes.some(scene => scene.id === state.scene) || !Array.isArray(state.values) ||
      state.values.length !== config.variables.length ||
      !state.values.every((value, i) => Number.isInteger(value) && value >= 0 && value <= config.variables[i].max) ||
      !Array.isArray(state.completed) ||
      !state.completed.every(id => config.actions.some(action => action.id === id)) || new Set(state.completed).size!==state.completed.length ||
      !state.progress || typeof state.progress !== 'object') return initialState(config);
  for (const [id, cells] of Object.entries(state.progress)) {
    if (!config.actions.some(action => action.id === id) || !Array.isArray(cells) ||
        cells.length > 36 || new Set(cells).size!==cells.length || !cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell < 36)) return initialState(config);
  }
  // For opt-in masks, retain only the authored, visible dirt cells. Existing legacy
  // save formats remain unchanged; stale complete states preserve their completion.
  const progress={...state.progress};
  for(const a of config.actions)if(a.mask?.cells&&progress[a.id]){
    progress[a.id]=progress[a.id].filter(c=>a.mask?.cells?.includes(c));
  }
  return {...state,progress} as InteractionState;
}
