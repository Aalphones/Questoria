import { gridAdjacent } from '../../../models/learning/path-topology';
import { evaluateIntegerRelation, type IntegerRelation } from '../../../models/learning/quantity-rules';

export interface ChainNode {
  readonly id: string; readonly label: string; readonly token?: string;
  readonly image?: string; readonly sprite?: string; readonly audio_path?: string;
  readonly entry?: string; readonly exit?: string; readonly value?: number;
  readonly row?: number; readonly column?: number; readonly uses?: number;
}
export type Topology = { readonly kind: 'free' } | { readonly kind: 'grid'; readonly diagonal?: boolean }
  | { readonly kind: 'graph'; readonly edges: readonly (readonly [string,string])[]; readonly directed?: boolean };
export interface ApprovedChain {
  readonly id: string; readonly label: string; readonly audio_path?: string;
  readonly variants: readonly { readonly tokens: readonly string[]; readonly witness: readonly string[] }[];
}
export type ChainRule = { readonly kind: 'sequence'; readonly approved: readonly ApprovedChain[]; readonly collect?: number }
  | { readonly kind: 'relation'; readonly operator: 'equal' | 'pairs'; readonly pairs?: readonly (readonly [string,string])[]; readonly witness: readonly string[] }
  | { readonly kind: 'sum'; readonly operator: IntegerRelation; readonly target: number; readonly witness: readonly string[] };
export interface SemanticChain { readonly nodes: readonly ChainNode[]; readonly topology: Topology; readonly min_length: number; readonly max_length: number; readonly rule: ChainRule }
export interface SemanticPathConfig {
  readonly mode: 'semantic_path'; readonly question: string; readonly question_simple?: string; readonly question_audio_path?: string;
  readonly feedback_correct_audio_path?: string; readonly feedback_wrong_audio_path?: string;
  readonly background?: string; readonly chain: SemanticChain;
}
export interface FoundChain { readonly id: string; readonly path: readonly string[] }
export interface ChainState { readonly path: readonly string[]; readonly found: readonly FoundChain[]; readonly attempts: number; readonly done: boolean }
export const emptyChain = (): ChainState => ({path:[], found:[], attempts:0, done:false});
const whole = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v) && !['__proto__','constructor','prototype'].includes(v);
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim() && Array.from(v).length <= 160;
const list = (v: unknown): v is string[] => Array.isArray(v) && v.every(id);
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v,i)=>v===b[i]);
const unique = (values: readonly string[]): boolean => new Set(values).size === values.length;
const nodeOf = (c: SemanticChain, id: string): ChainNode | undefined => c.nodes.find(n=>n.id===id);
export function chainAdjacent(c: SemanticChain, a: ChainNode, b: ChainNode): boolean {
  const t = c.topology;
  if (t.kind === 'free') return true;
  if (t.kind === 'grid') return gridAdjacent([a.row!,a.column!], [b.row!,b.column!], t.diagonal);
  return t.edges.some(([from,to])=>from===a.id&&to===b.id||!t.directed&&from===b.id&&to===a.id);
}
export function validChainDraft(c: SemanticChain, path: readonly string[]): boolean {
  if (!Array.isArray(path) || path.length > c.max_length) return false;
  const uses = new Map<string,number>();
  let previous: ChainNode | undefined;
  for (const key of path) {
    const n = nodeOf(c,key);
    if (!n || (previous && !chainAdjacent(c,previous,n))) return false;
    const count = (uses.get(key)??0)+1;
    if (count > (n.uses??1)) return false;
    uses.set(key,count); previous=n;
  }
  return true;
}
export function appendChain(c: SemanticChain, path: readonly string[], key: string): readonly string[] {
  const next = [...path,key]; return validChainDraft(c,next) ? next : path;
}
export function retractChain(path: readonly string[]): readonly string[] { return path.slice(0,-1); }
export function matchedChain(c: SemanticChain, path: readonly string[]): string | null {
  if (path.length < c.min_length || !validChainDraft(c,path)) return null;
  const nodes=path.map(key=>nodeOf(c,key)!); const r=c.rule;
  if (r.kind==='sequence') {
    const tokens=nodes.map(n=>n.token??'');
    return r.approved.find(a=>a.variants.some(v=>same(v.tokens,tokens)))?.id??null;
  }
  if (r.kind==='sum') return evaluateIntegerRelation(nodes.map(n=>({value:n.value??NaN,coefficient:1})),r.operator,r.target)?'complete':null;
  for(let i=1;i<nodes.length;i++) {
    const a=nodes[i-1].exit,b=nodes[i].entry;
    if(!a||!b || !(r.operator==='equal'?a===b:r.pairs?.some(([x,y])=>x===a&&y===b)))return null;
  }
  return 'complete';
}
export function chainGoal(c: SemanticChain): number { return c.rule.kind==='sequence'?(c.rule.collect??1):1; }
/** Explicit finish only. Duplicate completed words and empty chains are not new attempts. */
export function finishChain(c: SemanticChain, state: ChainState): { state: ChainState; result: 'wrong'|'already'|'found'|'done'|'incomplete'; match?: string } {
  if(state.done)return {state,result:'done'};
  if(state.path.length<c.min_length)return {state,result:'incomplete'};
  const match=matchedChain(c,state.path);
  if(match===null)return {state:{...state,attempts:Math.min(1000000,state.attempts+1)},result:'wrong'};
  if(state.found.some(f=>f.id===match))return {state,result:'already'};
  const found=[...state.found,{id:match,path:[...state.path]}];
  const done=found.length>=chainGoal(c);
  return {state:{...state,found,path:done?state.path:[],done},result:done?'done':'found',match};
}
/** Persist only IDs and actual accepted paths; do not trust a saved done flag. */
export function restoreChain(c: SemanticChain, saved: unknown): ChainState {
  if(!saved||typeof saved!=='object')return emptyChain();
  const s=saved as Partial<ChainState>;
  const path=list(s.path)&&validChainDraft(c,s.path)?s.path:[];
  const found: FoundChain[]=[];
  if(Array.isArray(s.found))for(const item of s.found.slice(0,chainGoal(c))) {
    if(item&&id(item.id)&&list(item.path)&&matchedChain(c,item.path)===item.id&&!found.some(f=>f.id===item.id))found.push({id:item.id,path:item.path});
  }
  const done=found.length>=chainGoal(c);
  return {path:done?found.at(-1)!.path:path,found,done,attempts:whole(s.attempts,0,1000000)?s.attempts:0};
}
export function chainWitness(c: SemanticChain): readonly string[] {
  return c.rule.kind==='sequence'?c.rule.approved[0]?.variants[0]?.witness??[]:c.rule.witness;
}
export function chainAnswer(c: SemanticChain, state: ChainState): readonly string[] {
  return chainGoal(c)>1?state.found.map(f=>f.id):state.found[0]?.path??state.path;
}
export function isSemanticPathConfig(value: unknown): value is SemanticPathConfig {
  if(!value||typeof value!=='object')return false;
  const cfg=value as Partial<SemanticPathConfig>, c=cfg.chain;
  if(Object.keys(cfg).some(k=>!['mode','question','question_simple','question_audio_path','feedback_correct_audio_path','feedback_wrong_audio_path','background','chain'].includes(k))||cfg.mode!=='semantic_path'||typeof cfg.question!=='string'||!cfg.question.trim()||!c||typeof c!=='object'||
    !Array.isArray(c.nodes)||c.nodes.length<2||c.nodes.length>20||!c.topology||!c.rule||
    !whole(c.min_length,2,12)||!whole(c.max_length,c.min_length,12))return false;
  if(!c.nodes.every(n=>n&&id(n.id)&&text(n.label)&&whole(n.uses??1,1,4)&&
    (n.token===undefined||id(n.token))&&(n.entry===undefined||id(n.entry))&&(n.exit===undefined||id(n.exit))&&
    (n.value===undefined||whole(n.value,-1000000,1000000))&&!(n.image&&n.sprite)&&
    [n.image,n.sprite,n.audio_path].every(v=>v===undefined||typeof v==='string'&&!!v.trim()))||!unique(c.nodes.map(n=>n.id)))return false;
  if(c.topology.kind==='grid') {
    if(c.topology.diagonal!==undefined&&typeof c.topology.diagonal!=='boolean')return false;
    if(!c.nodes.every(n=>whole(n.row,0,7)&&whole(n.column,0,7))||!unique(c.nodes.map(n=>`${n.row},${n.column}`)))return false;
  } else if(c.topology.kind==='graph') {
    const t=c.topology;
    if(t.directed!==undefined&&typeof t.directed!=='boolean')return false;
    if(!Array.isArray(t.edges)||t.edges.length<1||t.edges.length>190||!t.edges.every(e=>Array.isArray(e)&&e.length===2&&e[0]!==e[1]&&e.every(k=>!!nodeOf(c,k)))||
      !unique(t.edges.map(e=>t.directed?e.join(':'):[...e].sort().join(':'))))return false;
  } else if(c.topology.kind!=='free')return false;
  const r=c.rule;
  if(r.kind==='sequence') {
    if(!c.nodes.every(n=>id(n.token))||!Array.isArray(r.approved)||r.approved.length<1||r.approved.length>24||
      !whole(r.collect??1,1,r.approved.length)||!r.approved.every(a=>a&&id(a.id)&&text(a.label)&&Array.isArray(a.variants)&&a.variants.length>=1&&a.variants.length<=8&&
      a.variants.every((v: ApprovedChain['variants'][number])=>v&&list(v.tokens)&&list(v.witness)&&v.tokens.length>=c.min_length&&v.tokens.length<=c.max_length&&
        same(v.tokens,v.witness.map((k: string)=>nodeOf(c,k)?.token??''))&&validChainDraft(c,v.witness)&&v.witness.length>=c.min_length)))return false;
    return unique(r.approved.map(a=>a.id))&&unique(r.approved.flatMap(a=>a.variants.map((v: ApprovedChain['variants'][number])=>v.tokens.join(':'))));
  }
  if(r.kind==='relation') {
    if(!c.nodes.every(n=>id(n.entry)&&id(n.exit))||!['equal','pairs'].includes(r.operator)||!list(r.witness))return false;
    if(r.operator==='pairs'&&(!Array.isArray(r.pairs)||r.pairs.length<1||r.pairs.length>100||!r.pairs.every(p=>Array.isArray(p)&&p.length===2&&id(p[0])&&id(p[1])&&c.nodes.some(n=>n.exit===p[0])&&c.nodes.some(n=>n.entry===p[1]))||!unique(r.pairs.map(p=>p.join(':')))))return false;
    return matchedChain(c,r.witness)!==null;
  }
  return r.kind==='sum'&&c.nodes.every(n=>whole(n.value,-1000000,1000000))&&whole(r.target,-12000000,12000000)&&
    ['equal','less','greater','at_most','at_least'].includes(r.operator)&&list(r.witness)&&matchedChain(c,r.witness)!==null;
}
