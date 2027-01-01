import type { MemoryConfig, MemoryPair, MemoryNumberForm, MemoryNumberGroups } from '../../../models/content.types';
import { fiveTenParts,quantityValue } from '../../../models/learning/quantity-rules';
import { formatDataValue } from '../../../services/data-context';

export interface MemoryCard {
  readonly id: number;
  readonly partnerId: number;
  readonly pairNumber: number;
  readonly text: string;
  readonly image?: string;
  readonly sound_asset_id?: string;
  readonly value?:number;
  readonly form?:MemoryNumberForm;
}

export function isMemoryConfig(config: unknown): config is MemoryConfig {
  const candidate = config as Partial<MemoryConfig> | null;
  const pairs = candidate?.pairs;
  if (
    typeof candidate?.question !== 'string' ||
    (candidate.question_simple !== undefined && typeof candidate.question_simple !== 'string') ||
    (candidate.question_audio_path !== undefined && typeof candidate.question_audio_path !== 'string') ||
    (candidate.speak_cards !== undefined && typeof candidate.speak_cards !== 'boolean')
  ) return false;
  if(candidate.number_groups!==undefined)return pairs===undefined&&isMemoryNumberGroups(candidate.number_groups);
  if (!Array.isArray(pairs) || pairs.length < 3 || pairs.length > 8 || !pairs.every(isMemoryPair)
  ) {
    return false;
  }

  const owners = new Map<string, number>();
  return memoryCards(pairs).every((card: MemoryCard) => {
    const keys = [
      ...(card.text ? ['text:' + card.text.trim().toLowerCase()] : []),
      ...(card.sound_asset_id ? ['sound:' + card.sound_asset_id] : []),
      ...(card.image === undefined ? [] : ['image:' + card.image]),
    ];
    return keys.every((key: string) => {
      const owner = owners.get(key);
      owners.set(key, card.pairNumber);
      return owner === undefined || owner === card.pairNumber;
    });
  });
}

const numberForms=['digit','quantity','fingers'] as const;
const sprite=(v:unknown):v is string=>typeof v==='string'&&v.length<=255&&/^[-A-Za-z0-9_][-A-Za-z0-9_.]*\.(png|webp)$/iu.test(v);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function isMemoryNumberGroups(raw:unknown):raw is MemoryNumberGroups{
  if(!object(raw)||Object.keys(raw).some(k=>!['version','values','forms','quantity_asset_id','finger_assets','card_back_asset_id','card_face_asset_id'].includes(k))||raw['version']!==1)return false;
  const values=raw['values'],forms=raw['forms'],fingers=raw['finger_assets'],quantity=raw['quantity_asset_id'];
  return Array.isArray(values)&&values.length>=3&&values.length<=6&&new Set(values).size===values.length&&values.every(v=>Number.isSafeInteger(v)&&v>=1&&v<=20)&&
    Array.isArray(forms)&&(forms.length===2||forms.length===3)&&new Set(forms).size===forms.length&&forms.every(f=>numberForms.some(v=>v===f))&&
    (raw['card_back_asset_id']===undefined||sprite(raw['card_back_asset_id']))&&(raw['card_face_asset_id']===undefined||sprite(raw['card_face_asset_id']))&&
    (forms.includes('quantity')?sprite(quantity):quantity===undefined)&&
    (forms.includes('fingers')?Array.isArray(fingers)&&fingers.length===5&&fingers.every(sprite)&&new Set(fingers).size===5:fingers===undefined);
}
/** Form identity stays distinct even when equal values share a reusable art asset. */
export function numberMemoryCards(config:MemoryNumberGroups):readonly MemoryCard[]{
  return config.values.flatMap((value,index)=>config.forms.map((form,i)=>({
    id:index*config.forms.length+i,partnerId:-1,pairNumber:index+1,value,form,text:form==='digit'?String(value):'',
  })));
}
export function memoryRepresentation(value:number):readonly (readonly number[])[]{
  const parts=fiveTenParts(value);
  return quantityValue(parts.flat().map(n=>({value:1,count:n})))===value?parts:[];
}
export interface NumberMemoryState {
  readonly version:1;readonly key:string;readonly matched:readonly number[];readonly seen:readonly number[];readonly open:readonly number[];readonly mistakes:number;
}
export function initialNumberMemory(config:MemoryNumberGroups,seed:number):NumberMemoryState{
  return {version:1,key:[seed,config.values.join(','),config.forms.join(',')].join('|'),matched:[],seen:[],open:[],mistakes:0};
}
const ids=(v:unknown,max:number,cap:number,min=0):v is number[]=>Array.isArray(v)&&v.length<=cap&&new Set(v).size===v.length&&v.every(n=>Number.isSafeInteger(n)&&n>=min&&n<=max);
export function readNumberMemorySave(raw:unknown):NumberMemoryState{
  if(typeof raw!=='string'||raw.length>2048)throw new Error('Memory save');
  const v:unknown=JSON.parse(raw);
  if(!object(v)||Object.keys(v).length!==6||v['version']!==1||typeof v['key']!=='string'||!/^[-]?[0-9]+\|[0-9,]+\|(?:digit|quantity|fingers)(?:,(?:digit|quantity|fingers)){1,2}$/.test(v['key'])||v['key'].length>128||
    !ids(v['matched'],6,6,1)||!ids(v['seen'],17,18)||!ids(v['open'],17,3)||typeof v['mistakes']!=='number'||!Number.isSafeInteger(v['mistakes'])||v['mistakes']<0||v['mistakes']>9999)throw new Error('Memory save');
  const [seedText,valuesText,formsText]=String(v['key']).split('|');
  const seed=Number(seedText),values=valuesText.split(',').map(Number),forms=formsText.split(',') as MemoryNumberForm[];
  const state=v as unknown as NumberMemoryState;
  if(!Number.isSafeInteger(seed)||String(seed)!==seedText||values.length<3||values.length>6||new Set(values).size!==values.length||values.some(n=>!Number.isSafeInteger(n)||n<1||n>20)||values.join(',')!==valuesText||new Set(forms).size!==forms.length||!validNumberMemory(state,{version:1,values,forms},seed))throw new Error('Memory save');
  return state;
}
export function validNumberMemory(state:NumberMemoryState,config:MemoryNumberGroups,seed:number):boolean{
  const k=config.forms.length,n=config.values.length,key=initialNumberMemory(config,seed).key;
  if(state.key!==key||!ids(state.matched,n,n,1)||!ids(state.seen,n*k-1,n*k)||!ids(state.open,n*k-1,k))return false;
  const group=(id:number)=>Math.floor(id/k)+1;
  return state.open.every(id=>state.seen.includes(id)&&!state.matched.includes(group(id)))&&
    state.matched.every(g=>Array.from({length:k},(_,i)=>(g-1)*k+i).every(id=>state.seen.includes(id)))&&
    (state.open.length<k||new Set(state.open.map(group)).size>1);
}
export function chooseNumberCard(config:MemoryNumberGroups,state:NumberMemoryState,id:number):NumberMemoryState{
  const k=config.forms.length,group=Math.floor(id/k)+1;
  if(!Number.isSafeInteger(id)||id<0||id>=config.values.length*k||state.open.length>=k||state.open.includes(id)||state.matched.includes(group))return state;
  const open=[...state.open,id],seen=state.seen.includes(id)?state.seen:[...state.seen,id];
  if(open.length<k)return {...state,open,seen};
  if(open.every(card=>Math.floor(card/k)+1===group))return {...state,open:[],seen,matched:[...state.matched,group]};
  return {...state,open,seen,mistakes:Math.min(9999,state.mistakes+1)};
}
export function closeNumberCards(config:MemoryNumberGroups,state:NumberMemoryState):NumberMemoryState{
  return state.open.length===config.forms.length?{...state,open:[]}:state;
}
function isMemoryPair(value: unknown): value is MemoryPair {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const pair = value as MemoryPair;
  return (pair.first !== undefined || pair.first_image !== undefined || pair.first_sound_asset_id !== undefined) &&
    [pair.first, pair.second].every((text: unknown) =>
      text === undefined || (typeof text === 'string' && text.trim() !== '') ||
      (typeof text === 'number' && Number.isFinite(text)),
    ) &&
    [pair.first_image, pair.second_image].every((image: unknown) =>
      image === undefined || (typeof image === 'string' && image.trim() !== ''),
    );
}

export function memoryCards(pairs: readonly MemoryPair[]): readonly MemoryCard[] {
  return pairs.flatMap((pair: MemoryPair, index: number) => {
    const id = 2 * index;
    const pairNumber = index + 1;
    const first = cardFace(pair.first, pair.first_image, pair.first_sound_asset_id);
    const second = pair.second === undefined && pair.second_image === undefined && pair.second_sound_asset_id === undefined
      ? first
      : cardFace(pair.second, pair.second_image, pair.second_sound_asset_id);
    return [
      { id, partnerId: id + 1, pairNumber, ...first },
      { id: id + 1, partnerId: id, pairNumber, ...second },
    ];
  });
}

function cardFace(text: string | number | undefined, image?: string, sound?: string): Pick<MemoryCard, 'text' | 'image' | 'sound_asset_id'> {
  return {
    text: text === undefined ? '' : formatDataValue(text, '/pairs'),
    ...(sound === undefined ? {} : {sound_asset_id: sound}),
    ...(image === undefined ? {} : { image }),
  };
}

export function isMistake(first: MemoryCard, second: MemoryCard, seen: readonly number[]): boolean {
  return first.id !== second.id && first.partnerId !== second.id && seen.includes(first.partnerId);
}

export function memoryColumns(count: number, width: number, height: number, gap: number, minWidth: number, square=false): number {
  const availableWidth = Math.max(0, width);
  const availableHeight = Math.max(0, height);
  if (!availableWidth || !availableHeight) return Math.min(3, count);
  const maxColumns = Math.min(8, count, Math.max(1, Math.floor((availableWidth + gap) / (minWidth + gap))));
  let best = 1;
  let bestScore = -1;
  for (let columns = 1; columns <= maxColumns; columns++) {
    const rows = Math.ceil(count / columns);
    const cardWidth = (availableWidth - (columns - 1) * gap) / columns;
    const cardHeight = (availableHeight - (rows - 1) * gap) / rows;
    if (cardHeight < 44 && columns < maxColumns) continue;
    // Slightly portrait-shaped playing cards; favour complete rows over holes
    // when the resulting image size is approximately the same.
    const size = Math.min(cardWidth, cardHeight * (square?1:.82));
    const score = size * (count % columns === 0 ? 1 : square?.93:.97);
    if (score > bestScore) { bestScore = score; best = columns; }
  }
  return best;
}

/** Numeric art is square. The same measured geometry determines its complete card face and hit area. */
export function numberMemoryLayout(count:number,width:number,height:number,gap:number,minWidth=76):{columns:number;rows:number;size:number}{
  const cols=memoryColumns(count,width,height,gap,minWidth,true),rows=Math.ceil(count/cols);
  return {columns:cols,rows,size:Math.max(66,Math.floor(Math.min((width-(cols-1)*gap)/cols,(height-(rows-1)*gap)/rows)))};
}
