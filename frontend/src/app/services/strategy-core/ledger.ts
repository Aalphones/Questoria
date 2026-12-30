import type { Material } from '../../models/economy.types';
import { aggregate, natural } from '../material.rules';

export type Balances = Readonly<Record<string, number>>;
export type DebitResult =
  | { ok: true; resources: Balances }
  | { ok: false; error: 'invalid' }
  | { ok: false; error: 'unknown' | 'insufficient'; id: string };

/** Eine atomare Kostenbuchung. Gleiche Rohstoff-ID wird zusammengefasst, der alte Stand bleibt unverändert. */
export function debit(balance: Balances, rows: readonly Material[], known: (id: string) => boolean): DebitResult {
  const costs = aggregate(rows);
  if (!costs) return { ok: false, error: 'invalid' };
  const resources = { ...balance };
  for (const [id, amount] of costs) {
    if (!known(id)) return { ok: false, error: 'unknown', id };
    const have = Object.hasOwn(resources, id) ? resources[id] : 0;
    if (!natural(have)) return { ok: false, error: 'invalid' };
    if (have < amount) return { ok: false, error: 'insufficient', id };
    Object.defineProperty(resources, id, { value: have - amount, enumerable: true, configurable: true, writable: true });
  }
  return { ok: true, resources };
}


/** Atomically credit validated rows. A caller may require known IDs and
 * authoritative room after a footprint/warehouse change. No partial credit. */
export function credit(balance: Balances, rows: readonly Material[],
  known: (id: string) => boolean, room?: (id: string) => number): DebitResult {
  const sums = aggregate(rows);
  if (!sums) return { ok:false, error:'invalid' };
  const resources = { ...balance };
  for (const [id, amount] of sums) {
    if (!known(id)) return {ok:false,error:'unknown',id};
    const have=Object.hasOwn(resources,id)?resources[id]:0;
    if (!natural(have)||!natural(have+amount)) return {ok:false,error:'invalid'};
    if (room && amount>room(id)) return {ok:false,error:'insufficient',id};
    Object.defineProperty(resources,id,{value:have+amount,enumerable:true,configurable:true,writable:true});
  }
  return {ok:true,resources};
}

/** Common investment refund; adapters choose policy/capacity. Strategy uses
 * actually journaled investment and a percentage; the persistent city has
 * a full validated historical purchase/upgrade contract. */
export function investmentRefund(paid:readonly Material[],percent:number,
  room:(id:string)=>number=()=>Number.MAX_SAFE_INTEGER):Material[] | null {
  const sums=aggregate(paid);
  if(!sums||!Number.isInteger(percent)||percent<0||percent>100)return null;
  const out:Material[]=[];
  for(const [resource_id,total] of sums){
    const available=room(resource_id);
    if(!Number.isSafeInteger(available))return null;
    const projected=Number(BigInt(total)*BigInt(percent)/100n);
    const amount=Math.max(0,Math.min(projected,available));
    if(amount>0)out.push({resource_id,amount});
  }
  return out;
}
