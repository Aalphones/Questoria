/** Shared renderer-free integer arithmetic. Values are semantic, not asset or palette IDs. */
export type IntegerRelation = 'equal' | 'less' | 'greater' | 'at_most' | 'at_least';
export interface IntegerTerm { readonly value: number; readonly coefficient: number }
export interface WeightedCount { readonly value: number; readonly count: number }
export interface QuantityExchange {
  readonly counts: readonly number[];
  readonly weights: readonly number[];
  readonly capacities: readonly number[];
  readonly inventory?: number;
}
const integer = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);
function sumTerms(terms: readonly IntegerTerm[]): number | null {
  let total = 0;
  for (const {value, coefficient} of terms) {
    if (!integer(value) || !integer(coefficient)) return null;
    const product = value * coefficient, next = total + product;
    if (!integer(product) || !integer(next)) return null;
    total = next;
  }
  return total;
}
export function evaluateIntegerRelation(terms: readonly IntegerTerm[], operator: IntegerRelation, target: number): boolean {
  const value = sumTerms(terms);
  if (value === null || !integer(target)) return false;
  switch (operator) {
    case 'equal': return value === target;
    case 'less': return value < target;
    case 'greater': return value > target;
    case 'at_most': return value <= target;
    case 'at_least': return value >= target;
    default: return false;
  }
}
export function quantityValue(terms: readonly WeightedCount[]): number | null {
  if (terms.some(t => !integer(t.value) || t.value < 0 || !integer(t.count) || t.count < 0)) return null;
  return sumTerms(terms.map(t => ({value:t.value,coefficient:t.count})));
}
/** Signature identifies equal partitions, rather than counting repeated gestures. */
export function partitionSignature(parts: readonly number[], symmetry: 'ordered' | 'unordered'): string | null {
  if (!parts.length || parts.some(n => !integer(n) || n < 0) || !['ordered','unordered'].includes(symmetry)) return null;
  if (quantityValue(parts.map(value=>({value,count:1}))) === null) return null;
  const values = symmetry === 'unordered' ? [...parts].sort((a,b)=>a-b) : parts;
  return values.join(':');
}
export function validExchange(state: QuantityExchange): boolean {
  const {counts,weights,capacities,inventory} = state;
  if (!counts.length || counts.length!==weights.length || counts.length!==capacities.length ||
      weights.some(v=>!integer(v)||v<1) || capacities.some(v=>!integer(v)||v<0) ||
      counts.some((v,i)=>!integer(v)||v<0||v>capacities[i]) ||
      (inventory!==undefined&&(!integer(inventory)||inventory<0))) return false;
  const total = quantityValue(counts.map((count,i)=>({count,value:weights[i]})));
  return total!==null && (inventory===undefined||total<=inventory);
}
function gcd(a:number,b:number):number { while(b!==0){ const next=a%b;a=b;b=next; } return a; }
/** Exact value-preserving exchange. -1 denotes the existing implicit reserve. */
export function exchangeCounts(state: QuantityExchange, source:number, target:number):readonly number[]|null {
  if (!validExchange(state)||!integer(source)||!integer(target)||source===target ||
      source < -1 || target < -1 || source>=state.counts.length || target>=state.counts.length) return null;
  const next=[...state.counts];
  if(source===-1||target===-1){
    if(state.inventory===undefined)return null;
    next[source===-1?target:source]+=source===-1?1:-1;
  }else{
    const a=state.weights[source],b=state.weights[target],d=gcd(a,b);
    next[source]-=b/d;next[target]+=a/d;
  }
  return validExchange({...state,counts:next})?next:null;
}

/** Exact structured five/ten decomposition for an observed whole quantity,
 * independent of art/card layout. No arbitrary values or baked numerals. */
export function fiveTenParts(value:number):readonly (readonly number[])[]{
  if(!integer(value)||value<1||value>20)return [];
  const hands=Array.from({length:Math.ceil(value/5)},(_,i)=>Math.min(5,value-i*5));
  return Array.from({length:Math.ceil(hands.length/2)},(_,i)=>hands.slice(i*2,i*2+2));
}
