import type { Material } from '../../models/economy.types';
import { aggregate } from '../material.rules';
import { debit, type Balances } from './ledger';

/** Shared, pure economy rules. Persistent city and isolated missions keep separate states
 * and clocks, but capacity, reservation and accounting semantics are identical. */
export function remainingCapacity(capacity:number, stock:number, reserved=0):number {
  return Math.max(0, capacity-stock-reserved);
}

export function collectAmount(available:number, free:number):number {
  return Math.max(0, Math.min(available,free));
}

/** The paid input balance is returned only if the entire output is reservable.
 * Capacity callbacks refer to the unmodified stock and already committed space. */
export function prepareRecipe(
  balance:Balances, inputs:readonly Material[], outputs:readonly Material[],
  capacityFor:(id:string)=>number, reservedFor:(id:string)=>number, known:(id:string)=>boolean,
):{ok:true;resources:Balances}|{ok:false;reason:'ingredients'|'full'|'invalid'} {
  const sums=aggregate(outputs);
  if(!sums||!outputs.length)return {ok:false,reason:'invalid'};
  const paid=debit(balance,inputs,known);
  if(!paid.ok)return {ok:false,reason:paid.error==='insufficient'?'ingredients':'invalid'};
  for(const [id,n] of sums){
    if(!known(id)||!Number.isSafeInteger(capacityFor(id))||!Number.isSafeInteger(reservedFor(id)))return {ok:false,reason:'invalid'};
    if(n>remainingCapacity(capacityFor(id),paid.resources[id]??0,reservedFor(id)))return {ok:false,reason:'full'};
  }
  return {ok:true,resources:paid.resources};
}

/** Deterministic shortage assignment in an explicitly ordered policy. A partially
 * staffed site remains distinguishable from a fully staffed one. */
export function allocateShortage(
  orderedJobs:readonly {id:string;needed:number}[], shortage:number,
):ReadonlyMap<string,number> {
  const result=new Map<string,number>();
  let lack=Math.max(0,shortage);
  for(const job of orderedJobs){if(lack<=0)break;if(job.needed<=0)continue;
    const missing=Math.min(job.needed,lack);result.set(job.id,missing);lack-=missing;}
  return result;
}

/** Capped periodic production without floating point loss on long offline intervals.
 * Inputs are already validated by the adapter. Overflow is never redeemed later. */
export function settleCappedCycle(
  ready:number, remainder:number, passed:number, period:number, units:number, capacity:number,
):{ready:number;remainder:number} {
  const elapsed=BigInt(passed)+BigInt(Math.min(remainder,period-1));
  const produced=(elapsed/BigInt(period))*BigInt(units);
  const room=BigInt(remainingCapacity(capacity,ready));
  const next=ready+Number(produced<room?produced:room);
  return {ready:next,remainder:next>=capacity?0:Number(elapsed%BigInt(period))};
}

/** Stable preflight of an atomic collection; a store is selected only when at least
 * one unit can fit. Partial yields leave leftovers for the authoritative reducer. */
export function claimableStores(stores:readonly {id:string;contents:readonly Material[]}[],free:ReadonlyMap<string,number>):string[]{
  const room=new Map(free),seen=new Set<string>(),ids:string[]=[];
  for(const store of stores){
    if(seen.has(store.id))continue;seen.add(store.id);let accepted=false;
    for(const row of store.contents){
      const available=room.get(row.resource_id)??0,amount=collectAmount(row.amount,available);
      if(amount>0){room.set(row.resource_id,available-amount);accepted=true;}
    }
    if(accepted)ids.push(store.id);
  }
  return ids;
}
