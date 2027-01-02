import {seededRandom,shuffle} from '../../../services/variation';
import {applyRecipe,previewRecipe,validRecipe,type RecipeSpec,type RecipeItem} from '../../../models/learning/recipe-rules';
/** Shared logical board for puzzle, assembly and arrangement. Coordinates are fractions of the board. */
export type BoardMode = 'grid' | 'contour' | 'free_mount' | 'assembly' | 'guided_assembly' |
  'configuration' | 'free_design' | 'sequence' | 'slots' | 'repair' | 'segment';

export interface BoardPart {
  readonly id: string;
  readonly label: string;
  readonly image?: string;
  readonly sprite?: string;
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
  /** Optional normalized polygon inside the slot's w/h rectangle. */
  readonly polygon?: readonly (readonly [number,number])[];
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
/** Optional stock-based composition on a single circular scene. */
export interface CompositionZone {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly finish_effect?: 'warm';
}
export interface BoardConfig {
  readonly mode: BoardMode;
  readonly definition_id?: string;
  readonly definition_revision?: number;
  readonly restore?: string;
  readonly store_slot?: string;
  readonly restore_slot?: string;
  readonly allow_incomplete?: boolean;
  readonly question: string;
  readonly question_simple?: string;
  readonly question_audio_path?: string;
  readonly feedback_correct_audio_path?: string;
  readonly shuffle_parts?: boolean;
  readonly sequence_art?: { readonly frame_asset_id: string; readonly sprite_asset_id: string };
  readonly audio_path?: string;
  readonly success?: string;
  readonly background?: string;
  readonly illustration?: string;
  readonly labelled_pieces?: boolean;
  /** Alternative complete illustrations for registered horizontal strips. */
  readonly image_sets?: readonly { readonly illustration: string }[];
  readonly ratio?: number;
  readonly composition?: CompositionZone;
  readonly recipe?:RecipeSpec;
  readonly recipe_alternative?:number;
  readonly recipe_output_slots?:readonly string[];
  readonly recipe_witness?:readonly string[];
  readonly assistance?: 'full' | 'outline' | 'none';
  readonly change_assistance?: boolean;
  readonly snap?: number;
  readonly parts?: readonly BoardPart[];
  readonly slots?: readonly BoardSlot[];
  readonly grid?: { readonly rows: number; readonly columns: number; readonly shape?: 'rect' | 'tabs' };
  readonly initial?: readonly InitialPlacement[];
  readonly solutions?: readonly (readonly string[])[];
  readonly metrics?: readonly BoardMetric[];
  /** Exact requested part counts; unspecified part IDs count as zero. */
  readonly target_counts?: Readonly<Record<string, number>>;
  readonly exclusions?: readonly (readonly string[])[];
  readonly segments?: readonly string[];
  readonly cuts?: readonly (readonly number[])[];
}

/** One whole image per persisted attempt/round; consecutive attempts cycle.
 * The authored slot registration, not a separately shuffled row/image list,
 * defines the corresponding horizontal crop for each part ID. */
export function stripIllustration(config: BoardConfig, ordinal: number): string | undefined {
  const sets = config.mode === 'contour' && config.labelled_pieces ? config.image_sets : undefined;
  if (!sets?.length) return config.illustration;
  return sets[Math.max(0, Math.floor(ordinal)) % sets.length]?.illustration ?? config.illustration;
}
export function stripCropPart(config: BoardConfig, part: BoardPart): BoardPart {
  if (!config.labelled_pieces || !config.image_sets?.length) return part;
  const slots = [...(config.slots ?? [])].sort((a,b) => a.y-b.y);
  const row = slots.findIndex(slot => slot.accept?.length === 1 && slot.accept[0] === part.id);
  return row < 0 ? part : {...part, crop:[0,row,1,slots.length,0]};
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

/** Full sequence tray order is derived before filtering placed pieces, so
 * interrupted/resumed or repeated pointer interactions never move other cards. */
export function sequenceTrayOrder(config:BoardConfig,parts:readonly BoardPart[],seed:number):readonly BoardPart[]{
  return config.mode==='sequence'&&config.shuffle_parts?shuffle([...parts],seededRandom(seed)):parts;
}

/** Keep both photo and labelled strip trays mixed even if the draw equals
 * the solution. Derive the whole order once from the persisted event seed. */
export function mixedPictureOrder(config:BoardConfig,ranked:readonly BoardPart[]):readonly BoardPart[] {
  if((config.mode!=='grid'&&!config.labelled_pieces)||ranked.length<2)return ranked;
  const answer=[...slotsFor(config)].sort((a,b)=>a.y-b.y||a.x-b.x).map(slot=>slot.accept?.[0]);
  return ranked.length===answer.length&&ranked.every((part,i)=>part.id===answer[i]) ? [...ranked.slice(1),ranked[0]] : ranked;
}

export function pictureTrayOrder(config:BoardConfig,parts:readonly BoardPart[],seed:number):readonly BoardPart[]{
  return mixedPictureOrder(config,shuffle([...parts],seededRandom(seed)));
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

/** One atomic direct drag between ordinary arrangement slots. Stock and IDs do not change. */
export function rearrangePlacement(config:BoardConfig,state:readonly Placement[],id:string,targetId:string): readonly Placement[] {
  if (!isSequence(config)) return state;
  const slots=slotsFor(config),parts=partsFor(config);
  const piece=state.find(p=>p.id===id),from=slots.find(slot=>slot.id===piece?.slot),to=slots.find(slot=>slot.id===targetId);
  if (!piece || !from || !to || from.id===to.id || (from.capacity ?? 1)!==1 || (to.capacity ?? 1)!==1) return state;
  const occupant=state.find(p=>p.slot===to.id);
  // A dependent assembly is deliberately not detached by a reorder. Its explicit remove/assemble flow stays available.
  if (slots.some(slot=>slot.parent===piece.part || (occupant && slot.parent===occupant.part)) ||
    !isAvailable(to,state)) return state;
  const [tx,ty]=slotPosition(to,state,parts),[fx,fy]=slotPosition(from,state,parts);
  const result=state.map(p=>p.id===id ? {...p,slot:to.id,x:tx,y:ty} :
    p.id===occupant?.id ? {...p,slot:from.id,x:fx,y:fy}:p);
  return result.every(p=>slots.some(slot=>slot.id===p.slot && isAvailable(slot,result))) ? result : state;
}

export function clampFreePlacement(part:BoardPart,scale:number,x:number,y:number):readonly [number,number] {
  const w=Math.min(.5,(part.w??.16)*scale/2), h=Math.min(.5,(part.h??.19)*scale/2);
  return [Math.max(w,Math.min(1-w,x)),Math.max(h,Math.min(1-h,y))];
}

/** Conservative footprint: even the rotated sprite corners fit within the edible/target zone. */
export function compositionFits(config:BoardConfig,part:BoardPart,scale:number,x:number,y:number):boolean {
  const z=config.composition;
  return !z || [x,y,scale].every(Number.isFinite) && scale>0 &&
    Math.hypot(x-z.x,y-z.y) + Math.hypot(part.w??.16,part.h??.19)*scale/2 <= z.radius+1e-8;
}

export function compositionState(config:BoardConfig,state:readonly Placement[],complete=false):boolean {
  if(!config.composition)return true;
  const parts=partsFor(config),ids=new Set<string>(),counts=new Map<string,number>();
  for(const p of state){
    const part=parts.find(v=>v.id===p.part);
    if(!part||typeof p.id!=='string'||ids.has(p.id)||p.slot!==''||p.mirror||
      !(part.angles??[0]).includes(p.angle)||!(part.scales??[1]).includes(p.scale)||
      !compositionFits(config,part,p.scale,p.x,p.y))return false;
    ids.add(p.id);const count=(counts.get(p.part)??0)+1;
    if(count>(part.quantity??1))return false;
    counts.set(p.part,count);
  }
  return !complete||parts.every(p=>(counts.get(p.id)??0)===(config.target_counts ? config.target_counts[p.id]??0 : p.quantity??1));
}

function validComposition(config:BoardConfig):boolean {
  const z=config.composition;
  if(!z)return true;
  if(config.mode!=='free_design'||config.ratio!==1||!config.background||
    !Number.isFinite(z.x)||!Number.isFinite(z.y)||!Number.isFinite(z.radius)||z.radius<.15||z.radius>.5||
    z.x-z.radius<0||z.x+z.radius>1||z.y-z.radius<0||z.y+z.radius>1||
    (z.finish_effect!==undefined&&z.finish_effect!=='warm')||
    config.slots?.length||config.initial?.length||config.metrics?.length||config.exclusions?.length||
    config.solutions?.length||config.allow_incomplete||config.illustration)return false;
  const parts=partsFor(config);
  return parts.length<=8&&parts.reduce((n,p)=>n+(p.quantity??1),0)<=24&&parts.every(p=>
    typeof (p.sprite??p.image)==='string'&&!!(p.sprite??p.image)&&!(p.sprite&&p.image)&&typeof p.w==='number'&&typeof p.h==='number'&&
    p.w>0&&p.h>0&&Number.isInteger(p.quantity??1)&&(p.quantity??1)>=1&&(p.quantity??1)<=8&&
    !p.mirror&&(!(p.scales?.length)||p.scales.every(s=>s===1))&&
    (!(p.angles?.length)||p.angles.every(a=>a===0))&&compositionFits(config,p,1,z.x,z.y));
}

/** Whole-order goal, separate from the stock and placement order. */
function validTargetCounts(config: BoardConfig): boolean {
  const target=config.target_counts;
  if(target===undefined)return true;
  if(!target||typeof target!=='object'||Array.isArray(target)||
    (config.mode!=='configuration'&&(config.mode!=='free_design'||!config.composition))||
    config.initial?.length||config.metrics?.length||config.exclusions?.length||config.solutions?.length||
    config.recipe||config.restore||config.restore_slot||config.store_slot||config.allow_incomplete)return false;
  const parts=partsFor(config),slots=slotsFor(config);
  const known=new Map(parts.map(p=>[p.id,p.quantity??1]));
  if(known.size!==parts.length||parts.some(p=>['__proto__','constructor','prototype'].includes(p.id)))return false;
  const entries=Object.entries(target);
  if(!entries.length||entries.some(([id,n])=>!known.has(id)||!Number.isInteger(n)||n<0||n>(known.get(id)??0)||
    ['__proto__','constructor','prototype'].includes(id)))return false;
  const total=entries.reduce((sum,[,n])=>sum+n,0);
  const stock=parts.reduce((sum,p)=>sum+(p.quantity??1),0);
  return total>0&&total<stock&&(!!config.composition||
    slots.every(s=>(s.capacity??1)===1&&!s.parent&&!s.after?.length)&&
    total>=slots.filter(s=>s.required!==false).length&&total<=slots.length);
}

/** Check exact counts even on restored interaction snapshots; never trust a completion flag. */
export function targetCountState(config:BoardConfig,state:readonly Placement[],complete=false):boolean {
  if(!config.target_counts)return true;
  const parts=partsFor(config),slots=slotsFor(config),ids=new Set<string>(),occupied=new Set<string>(),counts=new Map<string,number>();
  if(!Array.isArray(state))return false;
  for(const p of state){
    if(!p||typeof p.id!=='string'||ids.has(p.id))return false;
    const part=parts.find(v=>v.id===p.part);
    if(!part)return false;
    ids.add(p.id);
    const count=(counts.get(p.part)??0)+1;
    if(count>(part.quantity??1))return false;
    counts.set(p.part,count);
    if(!config.composition){
      const slot=slots.find(v=>v.id===p.slot);
      if(!slot||occupied.has(slot.id)||!matches(part,slot,p.angle))return false;
      occupied.add(slot.id);
    }
  }
  return !complete||parts.every(part=>(counts.get(part.id)??0)===(config.target_counts?.[part.id]??0));
}

export function arrangementAnswer(config: BoardConfig, state: readonly Placement[]): readonly string[] {
  return slotsFor(config).flatMap(slot => state.filter(p => p.slot === slot.id).map(p => p.part));
}

export function fullBoard(config: BoardConfig, state: readonly Placement[]): boolean {
  const slots = slotsFor(config);
  return slots.filter(s => s.required !== false).every(s => state.some(p => p.slot === s.id)) &&
    state.every(p => p.slot === '' || slots.some(s => s.id === p.slot && isAvailable(s, state)));
}

function assemblyRecipeOutputs(config:BoardConfig){
  const n=config.recipe_alternative??0;
  return n===0?config.recipe?.outputs:config.recipe?.alternatives?.[n-1];
}
export function assemblyOutputParts(config:BoardConfig):readonly string[]{
  return config.recipe?[...config.recipe.outputs,...(config.recipe.alternatives??[]).flat()].map(a=>a.kind):[];
}
/** Recipe assembly uses the same pure atomic transition, writing only actual existing placements. */
export function assemblyRecipeTransform(config:BoardConfig,state:readonly Placement[]):readonly Placement[]|null {
  const recipe=config.recipe,slots=slotsFor(config),parts=partsFor(config),outputSlots=config.recipe_output_slots;
  if(!recipe||!outputSlots)return null;
  const ordered=slots.flatMap(slot=>state.filter(p=>p.slot===slot.id));
  if(ordered.length!==state.length||!ordered.every(p=>parts.some(part=>part.id===p.part)))return null;
  const stock:RecipeItem[]=ordered.map(p=>({id:p.id,kind:p.part,count:1,value:parts.find(part=>part.id===p.part)?.properties?.['value']}));
  const outputs=assemblyRecipeOutputs(config);
  if(!outputs)return null;
  const preview=previewRecipe(recipe,stock,stock.map(p=>({id:p.id,count:1})),outputs.map((_,i)=>'product_'+i),config.recipe_alternative??0,96);
  const items=preview&&applyRecipe(recipe,stock,preview,96);
  if(!items)return null;
  let index=0;
  const result:Placement[]=[];
  for(const item of items)for(let n=0;n<item.count;n++){
    const slot=slots.find(s=>s.id===outputSlots[index]),part=parts.find(p=>p.id===item.kind);
    const angle=slot?.angle??part?.angles?.[0]??0,scale=part?.scales?.[0]??1;
    if(!slot||!part||slot.required!==false||slot.parent||slot.after?.length||!matches(part,slot,angle)||
       item.value!==part.properties?.['value']||(part.quantity??1)<items.filter(v=>v.kind===item.kind).reduce((a,v)=>a+v.count,0))return null;
    result.push({id:'recipe_result_'+index++,part:part.id,slot:slot.id,x:slot.x,y:slot.y,angle,scale,mirror:false});
  }
  return index===outputSlots.length?result:null;
}
export function assemblyRecipeFinished(config:BoardConfig,state:readonly Placement[]):boolean {
  const outputs=assemblyRecipeOutputs(config),slots=config.recipe_output_slots;
  if(!config.recipe||!outputs||!slots||state.length!==slots.length)return false;
  if(outputs.reduce((n,a)=>n+a.count,0)!==slots.length)return false;
  const parts=outputs.flatMap(a=>Array.from({length:a.count},()=>a.kind));
  return parts.length===slots.length&&state.every((p,i)=>{
    const slot=slotsFor(config).find(s=>s.id===slots[i]),part=partsFor(config).find(v=>v.id===p.part);
    return !!slot&&!!part&&p.id==='recipe_result_'+i&&p.slot===slots[i]&&p.part===parts[i]&&p.x===slot.x&&p.y===slot.y&&
      p.angle===(slot.angle??part.angles?.[0]??0)&&p.scale===(part.scales?.[0]??1)&&!p.mirror;
  });
}
function validAssemblyRecipe(config:BoardConfig):boolean {
  const r=config.recipe;
  if(!r)return config.recipe_alternative===undefined&&config.recipe_output_slots===undefined&&config.recipe_witness===undefined;
  if(config.mode!=='configuration'||config.composition||config.store_slot||config.restore_slot||config.restore||config.allow_incomplete||
    !validRecipe(r)||!config.recipe_output_slots||config.recipe_output_slots.length>48||new Set(config.recipe_output_slots).size!==config.recipe_output_slots.length||
    !config.recipe_witness?.length||r.match==='ordered'&&r.inputs.some(a=>a.count!==1))return false;
  if(!Number.isSafeInteger(config.recipe_alternative??0)||(config.recipe_alternative??0)<0||
    (config.recipe_alternative??0)>(r.alternatives?.length??0))return false;
  const outputs=assemblyOutputParts(config);
  if(r.inputs.some(a=>outputs.includes(a.kind)))return false;
  const slots=slotsFor(config),required=slots.filter(s=>s.required!==false);
  if(required.some(s=>(s.capacity??1)!==1||s.parent||s.after?.length)||
    slots.filter(s=>s.required===false).length!==config.recipe_output_slots.length)return false;
  // Author's explicit witness must be transformable.
  return [config.recipe_witness].every(solution=>{
    if(solution.length!==required.length)return false;
    const witness=solution.map((part,i):Placement=>({id:'witness_'+i,part,slot:required[i].id,x:required[i].x,y:required[i].y,
      angle:required[i].angle??partsFor(config).find(p=>p.id===part)?.angles?.[0]??0,scale:1,mirror:false}));
    return !!assemblyRecipeTransform(config,witness)&&witness.every(p=>{const part=partsFor(config).find(v=>v.id===p.part);
      return !!part&&matches(part,required.find(s=>s.id===p.slot)!,p.angle)&&witness.filter(v=>v.part===p.part).length<=(part.quantity??1);});
  });
}

export function checkBoard(config: BoardConfig, state: readonly Placement[]): boolean {
  const parts = partsFor(config), slots = slotsFor(config);
  if(config.recipe&&(!assemblyRecipeTransform(config,state)))return assemblyRecipeFinished(config,state);
  if(!compositionState(config,state,true)||!targetCountState(config,state,true))return false;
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

function segmentDistance(x: number,y: number,a: readonly [number,number],b: readonly [number,number]): number {
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const denominator=dx*dx+dy*dy;
  const t=denominator === 0 ? 0 : Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/denominator));
  return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);
}

export function targetDistance(x: number,y: number,slot: BoardSlot,state: readonly Placement[],
  parts: readonly BoardPart[]): number {
  const [sx,sy]=slotPosition(slot,state,parts);
  if (!slot.polygon?.length) return Math.hypot(x-sx,y-sy);
  const parent=parentOf(slot,state), rad=(parent?.angle ?? 0)*Math.PI/180;
  const polygon=slot.polygon.map(([u,v]): readonly [number,number] => {
    const xx=(u-.5)*(slot.w ?? .16)*(parent?.mirror ? -1 : 1);
    const yy=(v-.5)*(slot.h ?? .19);
    return [sx+xx*Math.cos(rad)-yy*Math.sin(rad),sy+xx*Math.sin(rad)+yy*Math.cos(rad)];
  });
  let inside=false;
  let distance=Infinity;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[i],b=polygon[j];
    if (!a || !b) continue;
    if ((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    distance=Math.min(distance,segmentDistance(x,y,a,b));
  }
  return inside ? 0 : distance;
}

/** Only simple horizontal text sequences get the large reading-stone treatment.
 * All illustrated, polygonal, parented and creative boards keep their original geometry. */
export function compactSequenceLayout(config: BoardConfig): { width: number; height: number; ratio: number } | null {
  const parts = partsFor(config), slots = slotsFor(config);
  if (config.mode !== 'sequence' || !parts.length || !slots.length ||
    parts.some(p => p.image || p.sprite || p.crop) ||
    slots.some(s => s.polygon || s.parent || Math.abs(s.y - .5) >= .2)) return null;
  const xs = slots.map(s => s.x).sort((a,b) => a-b);
  const spacing = xs.slice(1).map((x,i) => x-xs[i]);
  const width = Math.min(.26, ...spacing.map(gap => gap*.86), xs[0]*2, (1-xs.at(-1)!)*2);
  if (width <= 0) return null;
  if(config.sequence_art) {
    const ratio=2.1;
    return {width,height:width*ratio,ratio};
  }
  return { width, height: .34, ratio: Math.min(config.ratio ?? 1.6, 1.7) };
}

export function nearestSlot(x: number, y: number, part: BoardPart, angle: number,
  state: readonly Placement[], config: BoardConfig, minRadius = 0): BoardSlot | undefined {
  const parts = partsFor(config);
  const compact = compactSequenceLayout(config);
  const candidates = slotsFor(config).filter(s => isAvailable(s, state) &&
    (isSequence(config) || matches(part, s, angle)) &&
    (isSequence(config) || state.filter(p => p.slot === s.id).length < (s.capacity ?? 1)))
    .map(slot => {
      const [sx, sy] = slotPosition(slot, state, parts);
      const inVisibleTextSlot = compact && Math.abs(sx-x) <= compact.width/2 && Math.abs(sy-y) <= compact.height/2;
      return { slot, distance: Math.hypot(sx-x,sy-y), target: inVisibleTextSlot ? 0 : targetDistance(x,y,slot,state,parts) };
    }).filter(row => row.target <= Math.max(row.slot.radius ?? config.snap ?? (row.slot.polygon ? .04 : .12), minRadius))
    .sort((a, b) => a.distance - b.distance);
  if (candidates[0] && candidates[1] && Math.abs(candidates[0].distance-candidates[1].distance)<.005) return undefined;
  return candidates[0]?.slot;
}

/** Opt-in picture strips have a fixed, gap-free board and independent labelled targets. */
function validLabelledPieces(config:BoardConfig):boolean {
  if(config.labelled_pieces===undefined||config.labelled_pieces===false)return true;
  if(config.labelled_pieces!==true||config.mode!=='contour'||typeof config.illustration!=='string'||
    config.assistance!=='outline'||config.change_assistance!==false||config.initial?.length||config.metrics?.length||config.exclusions?.length||
    !Array.isArray(config.parts)||!Array.isArray(config.slots))return false;
  const n=config.parts.length;
  if(n<2||n>6||typeof config.ratio!=='number'||config.ratio<.5||config.ratio*n>5.400001||config.slots.length!==n||
    !config.parts.every(p=>p&&typeof p==='object')||!config.slots.every(p=>p&&typeof p==='object')||
    new Set(config.parts.map(p=>p.id)).size!==n||new Set(config.slots.map(p=>p.id)).size!==n||
    new Set(config.parts.map(p=>p.label)).size!==n||new Set(config.slots.map(p=>p.label)).size!==n)return false;
  const seen=new Set<string>();
  const label=(v:unknown,max:number)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
  const near=(a:number|undefined,b:number)=>typeof a==='number'&&Math.abs(a-b)<=1e-6;
  return [...config.slots].sort((a,b)=>a.y-b.y).every((slot,i)=>{
    const part=config.parts?.find(p=>p.id===slot.accept?.[0]);
    if(!part||seen.has(part.id)||slot.accept?.length!==1||!label(slot.label,24)||!label(part.label,8)||
      (!!part.image===!!part.sprite)||(part.quantity??1)!==1||(slot.capacity??1)!==1||slot.required===false||
      slot.parent||slot.after?.length||slot.tags?.length||part.mirror||part.angles?.some(a=>a!==0)||part.scales?.some(a=>a!==1)||
      (slot.angle??0)!==0||!near(slot.x,.5)||!near(slot.y,(i+.5)/n)||!near(slot.w,1)||!near(part.w,1)||
      !near(slot.h,1/n)||!near(part.h,1/n)||JSON.stringify(slot.polygon)!=='[[0,0],[1,0],[1,1],[0,1]]')return false;
    seen.add(part.id);return true;
  });
}

export function validBoardConfig(value: unknown): value is BoardConfig {
  if (typeof value !== 'object' || value === null) return false;
  const conf = value as BoardConfig;
  if ((conf.shuffle_parts!==undefined && (typeof conf.shuffle_parts!=='boolean'||conf.shuffle_parts&&conf.mode!=='sequence')) || !validLabelledPieces(conf) || typeof conf.question !== 'string' || !['grid','contour','free_mount','assembly','guided_assembly',
    'configuration','free_design','sequence','slots','repair','segment'].includes(conf.mode)) return false;
  if (conf.sequence_art !== undefined) {
    const art=conf.sequence_art, raster=(id:unknown)=>typeof id==='string' && /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|webp|jpe?g)$/.test(id);
    if(!art || !raster(art.frame_asset_id) || !raster(art.sprite_asset_id) || conf.background || conf.illustration ||
      !Array.isArray(conf.parts)||conf.parts.length>6||!Array.isArray(conf.slots)||conf.slots.length<2||conf.slots.length>4||!compactSequenceLayout(conf))return false;
  }
  if (conf.mode === 'segment') return Array.isArray(conf.segments) && conf.segments.length > 1 &&
    Array.isArray(conf.cuts) && conf.cuts.length > 0;
  if (conf.mode === 'grid') return typeof conf.illustration === 'string' && !!conf.grid &&
    Number.isInteger(conf.grid.rows) && Number.isInteger(conf.grid.columns) &&
    conf.grid.rows > 0 && conf.grid.columns > 0 && conf.grid.rows * conf.grid.columns <= 48;
  return Array.isArray(conf.parts) && conf.parts.length > 0 && Array.isArray(conf.slots) &&
    (conf.slots.length > 0 || conf.mode === 'free_design') &&
    validComposition(conf) && validTargetCounts(conf) && validAssemblyRecipe(conf) && (!conf.restore || restoredBoard(conf) !== undefined);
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
      if(config.composition&&!compositionFits(config,part,p.scale,p.x,p.y))return undefined;
      if (p.slot !== '' && (!slot || !isAvailable(slot,result) || !matches(part,slot,p.angle) ||
        result.filter(old=>old.slot===p.slot).length >= (slot.capacity ?? 1))) return undefined;
      const [x,y] = slot ? slotPosition(slot,result,parts) : [p.x,p.y];
      if (Math.hypot(x-p.x,y-p.y)>.0001) return undefined;
      result = [...result,{ id:p.id,part:p.part,slot:p.slot,x,y,angle:p.angle,scale:p.scale,mirror:p.mirror }];
    }
    return compositionState(config,result)?result:undefined;
  } catch { return undefined; }
}

export const MAX_ASSEMBLY_PROJECTS = 24;
export const MAX_ASSEMBLY_PROJECT_BYTES = 96 * 1024;
export const MAX_ASSEMBLY_RESULT_BYTES = 24 * 1024;
export function isProjectSlot(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z_][a-zA-Z0-9_-]{0,63}$/.test(id) &&
    !['__proto__','constructor','prototype'].includes(id);
}
export function assemblyProjectBytes(projects: unknown): number {
  return new TextEncoder().encode(JSON.stringify(projects)).length;
}
export function projectDefinition(result: string): { definitionId: string; definitionRevision: number } | undefined {
  try {
    if (assemblyProjectBytes(result) > MAX_ASSEMBLY_RESULT_BYTES) return undefined;
    const value = JSON.parse(result) as Record<string, unknown>;
    if (value['schema_version'] !== 1 || typeof value['definition_id'] !== 'string' ||
      !Number.isSafeInteger(value['definition_revision']) || Number(value['definition_revision'])<1 ||
      !Array.isArray(value['instances']) || value['instances'].length > 96) return undefined;
    return { definitionId:value['definition_id'], definitionRevision:Number(value['definition_revision']) };
  } catch { return undefined; }
}

/** Open-ended projects and embedded editors require an intentional submit. */
export function automaticBoard(config: BoardConfig, embedded = false): boolean {
  if(config.recipe||config.target_counts)return false;
  if (embedded || config.allow_incomplete) return false;
  if(config.composition)return config.composition.finish_effect!=='warm';
  if(config.mode === 'free_design') return false;
  if (config.mode === 'segment') return !!config.cuts?.length;
  return slotsFor(config).some(s => s.required !== false) || !!config.solutions?.length ||
    !!config.metrics?.some(m => m.min !== undefined || m.max !== undefined);
}

/** Grid placements (including a resumed journal) have one unique, correctly
 * registered instance per slot. Reject stale or malformed solved snapshots. */
export function validGridPlacements(config:BoardConfig, state:readonly Placement[]):boolean {
  if(config.mode!=='grid'&&!config.labelled_pieces)return true;
  if(!Array.isArray(state)||!state.every(p=>p&&typeof p==='object'))return false;
  const slots=slotsFor(config),parts=partsFor(config);
  return state.length<=slots.length && new Set(state.map(p=>p.id)).size===state.length &&
    new Set(state.map(p=>p.part)).size===state.length && new Set(state.map(p=>p.slot)).size===state.length &&
    state.every(p=>{
      const slot=slots.find(v=>v.id===p.slot),part=parts.find(v=>v.id===p.part);
      return !!p.id && !!slot && !!part && matches(part,slot,p.angle) &&
        Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x-slot.x)<1e-6 && Math.abs(p.y-slot.y)<1e-6 &&
        p.angle%360===0 && p.scale===1 && p.mirror===false;
    });
}

export function completedBoard(config: BoardConfig, placed: readonly Placement[], cuts: readonly number[]): boolean {
  if(!validGridPlacements(config,placed))return false;
  return config.mode === 'segment' ? !!config.cuts?.some(row => row.length === cuts.length &&
    row.every((cut,i) => cut === cuts[i])) : checkBoard(config, placed);
}
