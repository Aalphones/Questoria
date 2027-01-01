import {evaluateIntegerRelation, exchangeCounts, partitionSignature, quantityValue, validExchange} from '../../../models/learning/quantity-rules';
import {validLearningSkin,type LearningUiSkin} from '../../../ui/learning-skin/learning-skin';
/** Alle Werkzeuge rechnen mit Ganzzahlen. Dezimalstellen werden über die Einheit dargestellt. */
export interface MathQuestion {
  question: string;
  question_simple?: string;
  question_audio_path?: string;
  hint?: string;
  free_play?: boolean;
  show_values?: boolean;
}
export interface QuantityAreaArt {
  sprite: string; aspect: number; inside: {x:number;y:number;w:number;h:number}; open_front?:boolean;
}
export interface QuantityFlash {
  group:number;count:number;duration_ms?:number;
  remember_question?:string;remember_audio_path?:string;recall_question?:string;recall_audio_path?:string;
}
export interface QuantityGroup {
  area_art?:QuantityAreaArt;
  label: string;
  image?: string;
  initial: number;
  capacity: number;
  weight?: number;
  columns?: number;
}
export interface QuantityRule {
  coefficients: readonly number[];
  operator: 'equal' | 'less' | 'greater' | 'at_most' | 'at_least';
  value: number;
}
export interface QuantityConfig extends MathQuestion {
  groups: readonly QuantityGroup[];
  number_space?: 5 | 10 | 20;
  partition?: {target:number;symmetry:'ordered'|'unordered';distinct:number};
  quantity_flash?: QuantityFlash;
  stock_art?:QuantityAreaArt;
  stock_label?:string;
  inventory?: number;
  weight_scale?: number;
  unit?: string;
  rules?: readonly QuantityRule[];
  solution?: readonly number[];
}
export interface GridOption {
  label: string;
  value: number;
  image?: string;
  color?: string;
}
export interface GridCell {
  initial?: number;
  locked?: boolean;
  label?: string;
}
export interface GridRule {
  cells: readonly number[];
  operator: 'sum' | 'same' | 'distinct' | 'count' | 'runs';
  target_cell?: number;
  runs?: readonly number[];
  value?: number;
  option?: number;
}
export interface GridConfig extends MathQuestion {
  rows: number;
  columns: number;
  topology?: 'rectangle' | 'wall';
  cells: readonly GridCell[];
  palette: readonly GridOption[];
  rules?: readonly GridRule[];
  solution?: readonly number[];
  chart?: boolean;
}
export interface InstrumentConfig extends MathQuestion {
  ui_skin?:LearningUiSkin;
  /** Normalisierte innere Messöffnung eines eigens freigestellten Rahmens. */
  instrument_window?: {x:number;y:number;w:number;h:number;aspect?:number};
  instrument: 'clock' | 'timeline' | 'calendar' | 'balance' | 'ruler' | 'thermometer' | 'fill' | 'cash';
  min: number;
  max: number;
  initial: number;
  increment: number;
  unit?: string;
  target_value?: number;
  tolerance?: number;
  scale?: number;
  /** Waage: Gegenwert. Kasse: Preis, der aus dem gezahlten Betrag herausgerechnet wird. */
  reference?: number;
  denominations?: readonly { value: number; label: string; image?: string }[];
  measure?: number;
  piece_solution?: readonly number[];
  calendar_start?: string;
}
export function validInstrumentWindow(value:unknown, defaultAspect=.5):value is NonNullable<InstrumentConfig['instrument_window']>{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const r=value as NonNullable<InstrumentConfig['instrument_window']>;
  const inRange=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
  return Object.keys(r).every(k=>['x','y','w','h','aspect'].includes(k))&&inRange(r.x,0,1)&&inRange(r.y,0,1)&&inRange(r.w,.15,1)&&inRange(r.h,.15,1)&&r.x+r.w<=1&&r.y+r.h<=1&&inRange(r.aspect??defaultAspect,.2,1.5);
}
export type MathConfig = QuantityConfig | GridConfig | InstrumentConfig;

export function isQuantity(config: MathConfig): config is QuantityConfig {
  return 'groups' in config;
}
export function isGrid(config: MathConfig): config is GridConfig {
  return 'cells' in config;
}
export function isInstrument(config: MathConfig): config is InstrumentConfig {
  return 'instrument' in config;
}
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function objectish(value: unknown): boolean { return object(value); }
function whole(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}
function hasQuestion(value: unknown): value is MathQuestion & Record<string, unknown> {
  return object(value) && typeof value['question'] === 'string' && value['question'].length > 0;
}
export const weight = (group: QuantityGroup): number => group.weight ?? 1;
export const total = (config: QuantityConfig, values: readonly number[]): number =>
  quantityValue(config.groups.map((group,index)=>({value:weight(group),count:values[index]}))) ?? NaN;
const exchangeState = (config:QuantityConfig,counts:readonly number[])=>({
  counts,weights:config.groups.map(weight),capacities:config.groups.map(g=>g.capacity),inventory:config.inventory
});
export function quantityValid(config: QuantityConfig, values: readonly number[]): boolean {
  return validExchange(exchangeState(config,values)) &&
    (config.number_space===undefined||total(config,values)<=config.number_space);
}
export function quantityPartitionSignature(config:QuantityConfig,values:readonly number[]):string|null {
  return config.partition&&quantityValid(config,values)&&total(config,values)===config.partition.target
    ? partitionSignature(values.map((count,i)=>count*weight(config.groups[i])),config.partition.symmetry):null;
}
export function quantitySolved(config: QuantityConfig, values: readonly number[]): boolean {
  if (!quantityValid(config, values) || (config.partition&&!quantityPartitionSignature(config,values))) return false;
  return config.rules?.length ? config.rules.every(rule =>
    rule.coefficients.length===values.length&&evaluateIntegerRelation(
      rule.coefficients.map((coefficient,index)=>({coefficient,value:values[index]})),rule.operator,rule.value))
    : config.partition!==undefined || config.solution?.every((count, index) => count === values[index]) === true;
}
/** Only valid canonical discoveries count, including after reload. */
export function distinctPartitions(config:QuantityConfig,history:readonly (readonly number[])[]):readonly (readonly number[])[] {
  const seen=new Set<string>(),result:(readonly number[])[]=[];
  for(const values of history){
    const signature=quantitySolved(config,values)?quantityPartitionSignature(config,values):null;
    if(signature===null||seen.has(signature))continue;
    seen.add(signature);result.push(values);
  }
  return result;
}

export function gridValid(config: GridConfig, values: readonly number[]): boolean {
  return values.length === config.cells.length && values.every((value, index) =>
    whole(value, -1, config.palette.length - 1) &&
    (!config.cells[index].locked || value === (config.cells[index].initial ?? -1)));
}
export function gridSolved(config: GridConfig, values: readonly number[]): boolean {
  if (!gridValid(config, values)) return false;
  if (!config.rules?.length) return config.solution?.every((option, index) => option === values[index]) === true;
  return config.rules.every(rule => {
    const indices = rule.cells.map(cell => values[cell]);
    if (rule.operator === 'count') return indices.filter(option => option === rule.option).length === rule.value;
    if (rule.operator === 'runs') {
      const lengths: number[] = [];
      let current = 0;
      for (const index of indices) {
        if (index === rule.option) current++;
        else if (current > 0) { lengths.push(current); current = 0; }
      }
      if (current > 0) lengths.push(current);
      return rule.runs?.length === lengths.length && lengths.every((length, i) => rule.runs?.[i] === length);
    }
    if (indices.some(option => option === -1)) return false;
    const numbers = indices.map(option => config.palette[option].value);
    switch (rule.operator) {
      case 'sum': {
        const target = rule.target_cell === undefined ? rule.value : config.palette[values[rule.target_cell]]?.value;
        return target!==undefined&&evaluateIntegerRelation(numbers.map(value=>({value,coefficient:1})),'equal',target);
      }
      case 'same': return indices.every(option => option === indices[0]);
      case 'distinct': return new Set(numbers).size === numbers.length;
    }
  });
}
export function instrumentValid(config: InstrumentConfig, value: number): boolean {
  return whole(value, config.min, config.max) && (value - config.min) % config.increment === 0;
}
export function pieceAmount(config: InstrumentConfig, counts: readonly number[]): number {
  return config.initial + (config.denominations ?? []).reduce((value, piece, index) => value + piece.value * counts[index], 0);
}
export function piecesValid(config: InstrumentConfig, counts: readonly number[]): boolean {
  return counts.length === config.denominations?.length && counts.every(count => whole(count, 0, 100)) &&
    instrumentValid(config, pieceAmount(config, counts));
}
/** One measured pour/drain operation; never silently truncate a bottle. */
export function measuredPour(config:InstrumentConfig,current:number,steps:number):number|null{
  if(config.instrument!=='fill'||config.denominations?.length||!Number.isInteger(steps)||![-1,1,2].includes(steps)||!instrumentValid(config,current))return null;
  const next=current+steps*config.increment;
  return instrumentValid(config,next)?next:null;
}
export function instrumentSolved(config: InstrumentConfig, value: number): boolean {
  return instrumentValid(config, value) && config.target_value !== undefined &&
    Math.abs(value - config.target_value) <= (config.tolerance ?? 0);
}
export function picturedQuantity(q:QuantityConfig):boolean {
  return q.groups.length<=3 && q.groups.every(g=>!!g.image&&g.image===q.groups[0].image&&g.capacity<=40&&(g.weight??1)===1)
    && q.inventory!==undefined&&q.inventory<=40&&(q.weight_scale??1)===1;
}
export function fixedPicturedPartition(q:QuantityConfig):boolean {
  if(!picturedQuantity(q)||q.groups.length!==2||q.free_play||q.groups.reduce((n,g)=>n+g.initial,0)!==q.inventory)return false;
  for(let a=0;a<=q.groups[0].capacity;a++)for(let b=0;b<=q.groups[1].capacity;b++)
    if(a+b<q.inventory!&&quantitySolved(q,[a,b]))return false;
  return true;
}
export function validQuantityArea(a:QuantityAreaArt):boolean {
  return !!a&&typeof a.sprite==='string'&&/^[a-zA-Z0-9._/-]+\.(png|webp)$/i.test(a.sprite)&&!a.sprite.includes('..')
    &&Number.isFinite(a.aspect)&&a.aspect>=.65&&a.aspect<=3&&!!a.inside
    &&[a.inside.x,a.inside.y,a.inside.w,a.inside.h].every(n=>Number.isFinite(n)&&n>=0&&n<=1)
    &&a.inside.w>=.3&&a.inside.h>=.3&&a.inside.x+a.inside.w<=1&&a.inside.y+a.inside.h<=1
    &&(a.open_front===undefined||typeof a.open_front==='boolean');
}
export function quantityPhaseInstruction(q:QuantityConfig,show:boolean):{text:string;audio?:string} {
  const flash=q.quantity_flash;
  return show?{text:flash?.remember_question??'Schau genau hin. Merke dir die Menge.',audio:flash?.remember_audio_path}
    :{text:flash?.recall_question??'Stelle die gemerkte Menge nach.',audio:flash?.recall_audio_path};
}
export function isQuantityConfig(value: unknown): value is QuantityConfig {
  if (!hasQuestion(value) || !Array.isArray(value['groups']) || value['groups'].length < 1 || value['groups'].length > 8) return false;
  const config = value as unknown as QuantityConfig;
  if (!config.groups.every(group => objectish(group) && typeof group.label === 'string' &&
    whole(group.capacity, 1, 100) && whole(group.initial, 0, group.capacity) &&
    whole(group.weight ?? 1, 1, 1000) && whole(group.columns ?? 5, 1, 10))) return false;
  if (!whole(config.weight_scale ?? 1, 1, 1000)) return false;
  if(config.number_space!==undefined&&(![5,10,20].includes(config.number_space)||(config.inventory??0)>config.number_space))return false;
  const partition=config.partition,flash=config.quantity_flash;
  if(partition!==undefined&&(!objectish(partition)||config.free_play||config.groups.length!==2||config.number_space===undefined||
    !whole(partition.target,0,config.number_space)||!['ordered','unordered'].includes(partition.symmetry)||
    !whole(partition.distinct,1,21)||Object.keys(partition).some(k=>!['target','symmetry','distinct'].includes(k))))return false;
  if(flash!==undefined&&(!objectish(flash)||!whole(flash.group,0,config.groups.length-1)||!whole(flash.count,0,config.number_space??20)||
    !whole(flash.duration_ms??1400,300,5000)||!config.groups[flash.group].image||
    Object.keys(flash).some(k=>!['group','count','duration_ms','remember_question','remember_audio_path','recall_question','recall_audio_path'].includes(k))))return false;
  if((config.stock_art||config.groups.some(g=>g.area_art))&&(!picturedQuantity(config)||[config.stock_art,...config.groups.map(g=>g.area_art)].some(a=>a&&!validQuantityArea(a))))return false;
  if(flash&&((flash.remember_audio_path&&!flash.remember_question)||(flash.recall_audio_path&&!flash.recall_question)||quantityPhaseInstruction(config,true).text===quantityPhaseInstruction(config,false).text))return false;
  if (config.inventory !== undefined && !whole(config.inventory, 0, 100000)) return false;
  if (!quantityValid(config, config.groups.map(group => group.initial))) return false;
  if (config.rules !== undefined && (!Array.isArray(config.rules) || config.rules.length === 0 ||
    !config.rules.every(rule => objectish(rule) && Array.isArray(rule.coefficients) &&
      rule.coefficients.length === config.groups.length && rule.coefficients.every((n: unknown) => whole(n, -1000, 1000)) &&
      ['equal','less','greater','at_most','at_least'].includes(rule.operator) && whole(rule.value, -1000000, 1000000)))) return false;
  if(partition){
    const witnesses:number[][]=[];
    for(let a=0;a<=Math.min(config.groups[0].capacity,partition.target);a++)
      for(let b=0;b<=Math.min(config.groups[1].capacity,partition.target);b++)witnesses.push([a,b]);
    if(distinctPartitions(config,witnesses).length<partition.distinct)return false;
  }
  return config.free_play === true || (Array.isArray(config.solution) && quantitySolved(config, config.solution));
}
export function isGridConfig(value: unknown): value is GridConfig {
  if (!hasQuestion(value) || !whole(value['rows'], 1, 10) || !whole(value['columns'], 1, 10) ||
    !Array.isArray(value['cells']) || !Array.isArray(value['palette'])) return false;
  const config = value as unknown as GridConfig;
  const length = config.topology === 'wall' ? config.rows * (config.rows + 1) / 2 : config.rows * config.columns;
  if (config.cells.length !== length || config.palette.length < 1 || config.palette.length > 100 ||
    !config.palette.every(option => objectish(option) && typeof option.label === 'string' && whole(option.value, -10000, 10000)) ||
    !config.cells.every(cell => objectish(cell) && whole(cell.initial ?? -1, -1, config.palette.length - 1))) return false;
  if (config.rules !== undefined && (!Array.isArray(config.rules) || config.rules.length === 0 ||
    !config.rules.every(rule => objectish(rule) && Array.isArray(rule.cells) && rule.cells.length > 0 &&
      rule.cells.every((n: unknown) => whole(n, 0, length - 1)) && new Set(rule.cells).size === rule.cells.length &&
      ['same','sum','distinct','count','runs'].includes(rule.operator) &&
      (rule.operator !== 'sum' || (rule.target_cell !== undefined
        ? whole(rule.target_cell, 0, length - 1) && !rule.cells.includes(rule.target_cell)
        : whole(rule.value, -1000000, 1000000))) &&
      (rule.operator !== 'runs' || (whole(rule.option, 0, config.palette.length - 1) && Array.isArray(rule.runs) &&
        rule.runs.every((run: unknown) => whole(run, 1, rule.cells.length)))) &&
      (rule.operator !== 'count' || (whole(rule.option, -1, config.palette.length - 1) && whole(rule.value, 0, length)))))) return false;
  return config.free_play === true || (Array.isArray(config.solution) && gridSolved(config, config.solution));
}
export function isInstrumentConfig(value: unknown): value is InstrumentConfig {
  if (!hasQuestion(value)) return false;
  const config = value as unknown as InstrumentConfig;
  if(!validLearningSkin(config.ui_skin)||(config.ui_skin?.preset!==undefined&&!['ruler','timeline'].includes(config.instrument)))return false;
  const vessel=['fill','thermometer'].includes(config.instrument), clock=config.instrument==='clock', frame=!!config.ui_skin?.frame_asset_id, window=config.instrument_window;
  if((vessel&&frame&&!window)||(window!==undefined&&(!(vessel||clock)||!frame||!validInstrumentWindow(window,clock?1:.5))))return false;
  if(clock&&window&&Math.abs(window.w*(window.aspect??1)/window.h-1)>.02)return false;
  if (!['clock','timeline','calendar','balance','ruler','thermometer','fill','cash'].includes(config.instrument) ||
    !whole(config.min, -1000000, 1000000) || !whole(config.max, config.min + 1, 1000000) ||
    !whole(config.increment, 1, config.max - config.min) || !whole(config.scale ?? 1, 1, 1000) ||
    (config.max - config.min) % config.increment !== 0 || !instrumentValid(config, config.initial)) return false;
  if (config.instrument === 'calendar' && (typeof config.calendar_start !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(config.calendar_start) || !Number.isFinite(Date.parse(config.calendar_start)) || new Date(config.calendar_start).toISOString().slice(0, 10) !== config.calendar_start || config.min < 0 || config.max > 366 || (config.scale ?? 1) !== 1)) return false;
  if (config.instrument === 'clock' && (config.min < 0 || config.max > 1439 || (config.scale ?? 1) !== 1)) return false;
  if (config.denominations !== undefined && (!['balance', 'cash'].includes(config.instrument) || !Array.isArray(config.denominations) || !config.denominations.length ||
    !config.denominations.every(d => objectish(d) && whole(d.value, 1, config.max - config.min) &&
      d.value % config.increment === 0 && typeof d.label === 'string'))) return false;
  if (!whole(config.tolerance ?? 0, 0, config.max - config.min)) return false;
  if (config.free_play) return true;
  if (!whole(config.target_value, config.min, config.max)) return false;
  if (config.denominations?.length) {
    return Array.isArray(config.piece_solution) && piecesValid(config, config.piece_solution) &&
      instrumentSolved(config, pieceAmount(config, config.piece_solution));
  }
  const nearest = config.min + Math.round((config.target_value - config.min) / config.increment) * config.increment;
  return instrumentSolved(config, nearest);
}

/** Eine Fingerbewegung über eine rechteckige Tafel füllt auch übersprungene Rasterpunkte. */
export function strokeCells(from: number, to: number, columns: number): readonly number[] {
  let x = from % columns, y = Math.floor(from / columns);
  const targetX = to % columns, targetY = Math.floor(to / columns);
  const dx = Math.abs(targetX - x), sx = x < targetX ? 1 : -1;
  const dy = -Math.abs(targetY - y), sy = y < targetY ? 1 : -1;
  let error = dx + dy;
  const cells: number[] = [];
  while (x !== targetX || y !== targetY) {
    const doubled = 2 * error;
    if (doubled >= dy) { error += dy; x += sx; }
    if (doubled <= dx) { error += dx; y += sy; }
    cells.push(y * columns + x);
  }
  return cells;
}

/** Ein Uhrzeiger darf mit einer Rasterung nicht doppelt über die Stunde springen. */
/** Convert pointer coordinates using the actual square SVG dial, not the decorative bezel.
 * SVG uses xMidYMid meet, so a nearly-square registered rectangle remains exact. */
export function clockPoint(rect:{left:number;top:number;width:number;height:number},clientX:number,clientY:number):{x:number;y:number}|null{
  const side=Math.min(rect.width,rect.height);
  return side>0?{x:(clientX-rect.left-rect.width/2)*200/side,y:(clientY-rect.top-rect.height/2)*200/side}:null;
}
export function clockDragMinute(raw: number, previous: number, minute: number, min: number, max: number): number {
  const change = ((minute - previous + 90) % 60) - 30;
  return Math.max(min, Math.min(max, raw + change));
}

/** Gewichtserhaltend zwischen Schalen umtauschen, auch bei Bündeln/Bruchteilen. */
export function transferQuantity(config: QuantityConfig, values: readonly number[], source: number, target: number): readonly number[] | null {
  if(!quantityValid(config,values))return null;
  const next=exchangeCounts(exchangeState(config,values),source,target);
  return next&&quantityValid(config,next)?next:null;
}
