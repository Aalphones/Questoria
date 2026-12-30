import { nearestSlot, type BoardConfig, type BoardSlot } from '../assembly/assembly.rules';

export interface DressAnchor { readonly x:number; readonly y:number; readonly w:number; readonly h:number }
export interface DressSlot extends DressAnchor { readonly id:string; readonly label:string }
export interface Garment extends DressAnchor {
  readonly id:string;readonly label:string;readonly sprite:string;
  readonly thumbnail?: {readonly sprite:string};
  readonly category?:string;readonly slots:readonly string[];readonly layer?:number;
}
export interface DressUpConfig {
  readonly figure:{readonly sprite:string;readonly alt?:string};
  readonly ratio?:number;readonly background?:string;readonly question?:string;
  readonly question_audio_path?:string;readonly slots:readonly DressSlot[];readonly items:readonly Garment[];
  readonly initial_items?:readonly string[];
  readonly goal?: {readonly required_items?:readonly string[];readonly required_slots?:readonly string[]};
}
const id=(s:unknown):s is string=>typeof s==='string'&&/^[a-zA-Z_][a-zA-Z0-9_-]{0,47}$/.test(s)&&!['__proto__','constructor','prototype'].includes(s);
const nonempty=(s:unknown)=>typeof s==='string'&&s.trim().length>0;
const unit=(n:unknown,min=0)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=1;
const anchor=(v:DressAnchor)=>!!v&&unit(v.x)&&unit(v.y)&&unit(v.w,.015)&&unit(v.h,.015);
const unique=(values:readonly string[])=>new Set(values).size===values.length;
const list=(v:unknown,limit:number):v is string[]=>Array.isArray(v)&&v.length<=limit&&v.every(id)&&unique(v);
const conflicts=(a:Garment,b:Garment)=>a.slots.some(slot=>b.slots.includes(slot));

/** Dress-up snaps use the very same polygon/distance/tie-break logic as puzzle pieces.
 * Occupied targets remain eligible because a new garment replaces conflicting clothing. */
export function dressSnap(config:DressUpConfig,item:Garment,x:number,y:number,minRadius=0):DressSlot|undefined {
  const slots:BoardSlot[]=config.slots.filter(slot=>item.slots.includes(slot.id)).map(slot=>({
    ...slot,polygon:[[0,0],[1,0],[1,1],[0,1]],radius:.015,accept:[item.id],
  }));
  const part={id:item.id,label:item.label,image:item.sprite};
  const board:BoardConfig={mode:'slots',question:'',slots,parts:[part]};
  const match=nearestSlot(x,y,part,0,[],board,minRadius);
  return config.slots.find(slot=>slot.id===match?.id);
}
export function equip(config:DressUpConfig,worn:readonly string[],itemId:string):readonly string[] {
  const item=config.items.find(i=>i.id===itemId);
  if(!item||worn.includes(itemId))return worn;
  return [...worn.filter(id=>{const current=config.items.find(i=>i.id===id);return !!current&&!conflicts(current,item);}),item.id];
}
export function restoreOutfit(config:DressUpConfig,value:unknown):readonly string[] {
  // A malformed or outdated save cannot create overlapping clothing or unknown assets.
  if(!Array.isArray(value))return restoreOutfit(config,config.initial_items??[]);
  let result:readonly string[]=[];
  for(const key of value.slice(0,24))if(typeof key==='string')result=equip(config,result,key);
  return result;
}
export function goalMet(config:DressUpConfig,worn:readonly string[]):boolean {
  const goal=config.goal;
  if(!goal)return true;
  return (goal.required_items??[]).every(key=>worn.includes(key)) &&
    (goal.required_slots??[]).every(slot=>config.items.some(i=>worn.includes(i.id)&&i.slots.includes(slot)));
}
export function orderedGarments(config:DressUpConfig,worn:readonly string[]):readonly Garment[] {
  return config.items.filter(i=>worn.includes(i.id)).sort((a,b)=>(a.layer??0)-(b.layer??0));
}
export function isDressUpConfig(value:unknown):value is DressUpConfig {
  const c=value as DressUpConfig|null;
  if(!c||typeof c!=='object'||!c.figure||!nonempty(c.figure.sprite)||!Number.isFinite(c.ratio??.65)||(c.ratio??.65)<.35||(c.ratio??.65)>1.5||
    !Array.isArray(c.slots)||c.slots.length<1||c.slots.length>16||!c.slots.every(s=>anchor(s)&&id(s.id)&&nonempty(s.label))||!unique(c.slots.map(s=>s.id))||
    !Array.isArray(c.items)||c.items.length<1||c.items.length>48||!c.items.every(i=>anchor(i)&&id(i.id)&&nonempty(i.label)&&nonempty(i.sprite)&&
      list(i.slots,16)&&i.slots.length>0&&i.slots.every((slot:string)=>c.slots.some(s=>s.id===slot))&&
      (i.layer===undefined||(Number.isInteger(i.layer)&&i.layer>=0&&i.layer<=100))&&
      (i.thumbnail===undefined||!!i.thumbnail&&nonempty(i.thumbnail.sprite))&&
      (i.category===undefined||nonempty(i.category)))||!unique(c.items.map(i=>i.id)))return false;
  const initial=c.initial_items??[];
  if(!list(initial,16)||restoreOutfit(c,initial).length!==initial.length)return false;
  const goal=c.goal;
  if(goal!==undefined){
    if(!goal||typeof goal!=='object')return false;
    const required=goal.required_items??[],slots=goal.required_slots??[];
    if(!list(required,16)||!list(slots,16)||required.length+slots.length===0||
      restoreOutfit(c,required).length!==required.length||slots.some(slot=>!c.slots.some(s=>s.id===slot)))return false;
    if(!feasibleGoal(c,required,slots))return false;
  }
  return true;
}


/** Bounded subset search: at most 16 slots and 2^16 memoized occupancy masks. */
export function feasibleGoal(c:DressUpConfig,required:readonly string[],slots:readonly string[]):boolean {
  const bits=(ids:readonly string[])=>ids.reduce((mask,id)=>mask|(1<<c.slots.findIndex(slot=>slot.id===id)),0);
  const target=bits(slots), masks=c.items.map(i=>bits(i.slots));
  const fixed=c.items.reduce((mask,item,i)=>required.includes(item.id)?mask|masks[i]:mask,0);
  const seen=new Set<number>();
  const solve=(occupied:number):boolean=>{
    if((occupied&target)===target)return true;
    if(seen.has(occupied))return false;
    seen.add(occupied);
    const missing=target&~occupied, next=missing&-missing;
    return masks.some(mask=>(mask&next)!==0&&(mask&occupied)===0&&solve(occupied|mask));
  };
  return solve(fixed);
}
