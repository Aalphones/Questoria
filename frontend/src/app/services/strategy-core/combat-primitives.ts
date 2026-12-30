/** Deterministic timing and combat primitives shared by lane and freely navigated battles.
 * The calling simulator owns its tick rate, target geometry, state and movement. */
export function readyAt(tick:number,ready:number):boolean {return tick>=ready;}
export function activeUntil(tick:number,until:number):boolean {return tick<until;}
export function afterTicks(tick:number,delay:number):number {return tick+delay;}
export function damageAfterArmor(power:number,armor:number):number {return Math.max(1,power-armor);}
export function shieldAbsorption(damage:number,shield:number):{damage:number;remaining:number}{
 const absorbed=Math.min(damage,shield);return {damage:damage-absorbed,remaining:shield-absorbed};
}
export function collectDue<T>(items:readonly T[],tick:number,at:(item:T)=>number):{due:T[];pending:T[]}{
 const due:T[]=[],pending:T[]=[];for(const item of items)(readyAt(tick,at(item))?due:pending).push(item);return {due,pending};
}
export function scheduledSlice<T>(items:readonly T[],cursor:number,tick:number,at:(item:T)=>number):readonly T[]{
 let end=cursor;while(end<items.length&&readyAt(tick,at(items[end])))end++;return items.slice(cursor,end);
}
export function resolvedMembers<T>(members:readonly T[],living:ReadonlySet<T>):number {
 return members.reduce((count,id)=>count+Number(!living.has(id)),0);
}
export function battleOutcome(win:boolean,lose:boolean,simultaneous:'draw'|'win'|'lose'='draw'):'won'|'lost'|'draw'|null{
 if(win&&lose)return simultaneous==='win'?'won':simultaneous==='lose'?'lost':'draw';
 return win?'won':lose?'lost':null;
}
export function stackTimedEffect(previous:{amount:number;until:number}|undefined,amount:number,tick:number,duration:number,cap:number,stacking:'refresh'|'replace'|'add'='refresh'):{amount:number;until:number}{
 return {amount:stacking==='add'?Math.min(cap,(previous?.amount??0)+amount):stacking==='replace'?amount:Math.max(previous?.amount??0,amount),until:stacking==='replace'?afterTicks(tick,duration):Math.max(previous?.until??0,afterTicks(tick,duration))};
}
