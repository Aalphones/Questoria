import {quantityValue} from './quantity-rules';

/** Shared immutable recipe model for scene, grid and assembly adapters. */
export interface RecipeAmount { readonly kind:string; readonly count:number; readonly value?:number }
export interface RecipeItem extends RecipeAmount { readonly id:string }
export interface RecipeSelection { readonly id:string; readonly count:number }
export interface RecipeSpec {
  readonly id:string;
  readonly match:'multiset'|'ordered';
  readonly inputs:readonly RecipeAmount[];
  readonly outputs:readonly RecipeAmount[];
  readonly alternatives?:readonly (readonly RecipeAmount[])[];
  readonly requires?:readonly RecipeAmount[];
  readonly conserve_value?:boolean;
}
export interface RecipePreview {
  readonly recipe:string;
  readonly before:string;
  readonly selection:readonly RecipeSelection[];
  readonly outputIds:readonly string[];
  readonly alternative:number;
  readonly next:readonly RecipeItem[];
}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=1000000;
const value=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=1000000;
const amount=(a:RecipeAmount,stock=false):boolean=>!!a&&id(a.kind)&&count(a.count)&&(a.value===undefined||value(a.value))&&Object.keys(a).every(k=>['kind','count','value',...(stock?['id']:[])].includes(k));
const list=(items:readonly RecipeAmount[]|undefined,max=64):boolean=>Array.isArray(items)&&items.length>0&&items.length<=max&&items.every(a=>amount(a));
export function validRecipe(recipe:RecipeSpec):boolean {
  return !!recipe&&Object.keys(recipe).every(k=>['id','match','inputs','outputs','alternatives','requires','conserve_value'].includes(k))&&id(recipe.id)&&['multiset','ordered'].includes(recipe.match)&&list(recipe.inputs)&&list(recipe.outputs)&&
    (recipe.requires===undefined||list(recipe.requires))&&
    (recipe.alternatives===undefined||Array.isArray(recipe.alternatives)&&recipe.alternatives.length<=8&&recipe.alternatives.every(a=>list(a)))&&
    (recipe.conserve_value===undefined||typeof recipe.conserve_value==='boolean')&&
    (!recipe.conserve_value||[...recipe.outputs,...(recipe.alternatives??[]).flat()].every(a=>a.value!==undefined));
}
function validStock(stock:readonly RecipeItem[],maxItems:number):boolean {
  return Array.isArray(stock)&&Number.isSafeInteger(maxItems)&&maxItems>=1&&maxItems<=4096&&stock.length<=maxItems&&
    stock.every(a=>amount(a,true)&&id(a.id))&&new Set(stock.map(a=>a.id)).size===stock.length;
}
function tallies(items:readonly RecipeAmount[]):Map<string,number> {
  const sums=new Map<string,number>();
  for(const a of items)sums.set(a.kind,(sums.get(a.kind)??0)+a.count);
  return sums;
}
/** For exact selection, no unused ingredients can disappear. Ordered recipe matches selection order. */
function matches(recipe:RecipeSpec,selected:readonly RecipeAmount[]):boolean {
  if(recipe.match==='ordered')return recipe.inputs.length===selected.length&&recipe.inputs.every((a,i)=>
    a.kind===selected[i].kind&&a.count===selected[i].count&&(a.value===undefined||a.value===selected[i].value));
  const supplied=tallies(selected),required=tallies(recipe.inputs);
  if(supplied.size!==required.size||[...required].some(([k,n])=>supplied.get(k)!==n))return false;
  const valued=new Map<string,number>();
  for(const a of recipe.inputs)if(a.value!==undefined){
    const key=JSON.stringify([a.kind,a.value]);valued.set(key,(valued.get(key)??0)+a.count);
  }
  return [...valued].every(([key,count])=>selected.filter(s=>JSON.stringify([s.kind,s.value])===key).reduce((n,s)=>n+s.count,0)>=count);
}
function fingerprint(recipe:RecipeSpec,stock:readonly RecipeItem[]):string {
  // Canonical arrays explicitly encode the fields, not insertion order of object keys.
  const a=(v:RecipeAmount)=>[v.kind,v.count,v.value??null];
  return JSON.stringify([recipe.id,recipe.match,recipe.inputs.map(a),recipe.outputs.map(a),
    recipe.alternatives?.map(x=>x.map(a))??[],recipe.requires?.map(a)??[],recipe.conserve_value??false,
    stock.map(x=>[x.id,...a(x)])]);
}
/** Returns a checked state, never mutates stock and never allocates IDs behind the adapter's back. */
export function previewRecipe(recipe:RecipeSpec,stock:readonly RecipeItem[],selection:readonly RecipeSelection[],
  outputIds:readonly string[],alternative=0,maxItems=4096):RecipePreview|null {
  if(!validRecipe(recipe)||!validStock(stock,maxItems)||!Array.isArray(selection)||!selection.length||
    selection.length>64||!selection.every(s=>!!s&&id(s.id)&&count(s.count))||new Set(selection.map(s=>s.id)).size!==selection.length||
    !Number.isSafeInteger(alternative)||alternative<0||alternative>(recipe.alternatives?.length??0))return null;
  const outputs=alternative===0?recipe.outputs:recipe.alternatives![alternative-1];
  if(!Array.isArray(outputIds)||outputIds.length!==outputs.length||!outputIds.every(id)||new Set(outputIds).size!==outputIds.length)return null;
  const selected:RecipeAmount[]=[];
  for(const pick of selection){
    if(!pick||!id(pick.id)||!count(pick.count))return null;
    const source=stock.find(a=>a.id===pick.id);
    if(!source||source.count<pick.count)return null;
    selected.push({kind:source.kind,count:pick.count,value:source.value});
  }
  if(!matches(recipe,selected))return null;
  if(recipe.requires?.some(req=>stock.filter(s=>s.kind===req.kind&&(req.value===undefined||s.value===req.value)).reduce((n,s)=>n+s.count,0)<req.count))return null;
  if(recipe.conserve_value){
    if(selected.some(a=>a.value===undefined))return null;
    const before=quantityValue(selected.map(a=>({value:a.value!,count:a.count})));
    const after=quantityValue(outputs.map(a=>({value:a.value!,count:a.count})));
    if(before===null||after===null||before!==after)return null;
  }
  const picked=new Map(selection.map(s=>[s.id,s.count]));
  const remainder=stock.flatMap(a=>{const left=a.count-(picked.get(a.id)??0);return left?[{...a,count:left}]:[];});
  // Retained item IDs are unavailable; fully consumed IDs may be explicitly reused.
  if(outputIds.some(output=>remainder.some(a=>a.id===output)))return null;
  const next=[...remainder,...outputs.map((a,i)=>({...a,id:outputIds[i]}))];
  if(!validStock(next,maxItems))return null;
  return {recipe:recipe.id,before:fingerprint(recipe,stock),selection:selection.map(s=>({...s})),outputIds:[...outputIds],alternative,next};
}
/** A stale/tampered preview cannot consume stock. Never trust preview.next on commit. */
export function applyRecipe(recipe:RecipeSpec,stock:readonly RecipeItem[],preview:RecipePreview,maxItems=4096):readonly RecipeItem[]|null {
  if(!preview||preview.recipe!==recipe.id||!validRecipe(recipe)||!validStock(stock,maxItems)||preview.before!==fingerprint(recipe,stock))return null;
  const checked=previewRecipe(recipe,stock,preview.selection,preview.outputIds,preview.alternative,maxItems);
  return checked?.next??null;
}
/** Inversion is author-selected, not an automatic refund. Alternatives need their own explicit inverse. */
export function inverseRecipe(recipe:RecipeSpec,inverseId:string):RecipeSpec|null {
  if(!validRecipe(recipe)||!id(inverseId)||recipe.alternatives?.length||recipe.requires?.length||recipe.match!=='multiset'||
      (recipe.conserve_value&&recipe.inputs.some(a=>a.value===undefined)))return null;
  const inverse:RecipeSpec={id:inverseId,match:'multiset',inputs:recipe.outputs,outputs:recipe.inputs,conserve_value:recipe.conserve_value};
  return validRecipe(inverse)?inverse:null;
}
export interface RecipeChainStep { readonly recipe:RecipeSpec;readonly selection:readonly RecipeSelection[];readonly outputIds:readonly string[];readonly alternative?:number }
/** Explicit deterministic bounded chain; each completed step is atomic, loops/invalid steps stop. */
export function applyRecipeChain(stock:readonly RecipeItem[],nextStep:(stock:readonly RecipeItem[],step:number)=>RecipeChainStep|null,
  limit=16,maxItems=4096):{stock:readonly RecipeItem[];steps:number;reason:'done'|'blocked'|'cycle'|'limit'} {
  if(!Number.isSafeInteger(limit)||limit<1||limit>64||!validStock(stock,maxItems))return {stock,steps:0,reason:'blocked'};
  const key=(items:readonly RecipeItem[])=>JSON.stringify(items.map(a=>[a.kind,a.count,a.value??null]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
  const seen=new Set([key(stock)]);
  let current=stock;
  for(let i=0;i<limit;i++){
    const step=nextStep(current,i);
    if(!step)return {stock:current,steps:i,reason:'done'};
    const p=previewRecipe(step.recipe,current,step.selection,step.outputIds,step.alternative,maxItems);
    const next=p&&applyRecipe(step.recipe,current,p,maxItems);
    if(!next)return {stock:current,steps:i,reason:'blocked'};
    const signature=key(next);
    if(seen.has(signature))return {stock:current,steps:i,reason:'cycle'};
    seen.add(signature);current=next;
  }
  return {stock:current,steps:limit,reason:'limit'};
}
/** Atomic state-vector mutations for existing scene actions (legacy set/add semantics). */
export function mutateCounts(values:readonly number[],capacities:readonly number[],changes:readonly {index:number;mode:'set'|'add';value:number}[]):readonly number[]|null {
  if(values.length!==capacities.length||values.some((v,i)=>!Number.isSafeInteger(v)||v<0||v>capacities[i])||
      capacities.some(v=>!Number.isSafeInteger(v)||v<0))return null;
  const next=[...values];
  for(const c of changes){
    if(!Number.isSafeInteger(c.index)||c.index<0||c.index>=next.length||!Number.isSafeInteger(c.value)||!['add','set'].includes(c.mode))return null;
    const n=c.mode==='set'?c.value:next[c.index]+c.value;
    if(!Number.isSafeInteger(n)||n<0||n>capacities[c.index])return null;
    next[c.index]=n;
  }
  return next;
}
