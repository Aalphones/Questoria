import { command, initialStrategy, isStrategyConfig, restoreStrategy, strategyBatch,
  type StrategyConfig, type StrategyState } from './simulation';

type Step = {kind:'advance';ticks:number}|{kind:'build';type:string;x:number;y:number}|
  {kind:'train';type:string;structure:string}|{kind:'research';type:string}|{kind:'move';troop:string;x:number;y:number}|
  {kind:'moba_pick';troop:string;type:string;position:string}|{kind:'moba_direction';troop:string;dx:number;dy:number}|
  {kind:'moba_buy';troop:string;type:string}|{kind:'moba_attack';troop:string;target:string};
export interface StrategyProbePlan { readonly event_index?:number; readonly steps:readonly Step[] }
export interface StrategyProbeReport {
  readonly phase:StrategyState['phase']; readonly tick:number; readonly sequence:number;
  readonly structures:number; readonly troops:number; readonly rejected:readonly {step:number;reason:string}[];
  readonly replay_ok:boolean; readonly bytes:number;
}
export async function runStrategyProbe(raw:unknown, plan:StrategyProbePlan):Promise<StrategyProbeReport>{
  if(!isStrategyConfig(raw))throw Error('Keine gültige feste Strategie-Konfiguration.');
  const config:StrategyConfig=raw;
  if(!Array.isArray(plan.steps)||plan.steps.length<1||plan.steps.length>32)throw Error('Ungültiger Prüfablauf.');
  let budget=600, state=initialStrategy(config);
  const rejected:{step:number;reason:string}[]=[];
  for(const [index,step] of plan.steps.entries()){
    if(state.phase!=='active')break;
    if(step.kind==='advance'){
      if(!Number.isInteger(step.ticks)||step.ticks<1||step.ticks>400||step.ticks>budget)throw Error('Ungültiges Tick-Budget.');
      budget-=step.ticks;
      if(config.flow?.mode==='turn_based'&&step.ticks%config.flow.ticks_per_round!==0){
        rejected.push({step:index,reason:'whole_round_required'});continue;
      }
      for(let ticks=step.ticks;ticks>0&&state.phase==='active';ticks-=20){
        state=strategyBatch(config,state,Math.min(20,ticks));
        await new Promise<void>(resolve=>setTimeout(resolve,0));
      }
    }else if(['build','train','research','move','moba_pick','moba_direction','moba_buy','moba_attack'].includes(step.kind)){
      const decision=command(config,state,{...step,seq:state.sequence+1});
      if(decision.ok)state=decision.state;else rejected.push({step:index,reason:decision.reason});
    }else throw Error('Unbekannter Prüfschritt.');
  }
  const snapshot=JSON.stringify(state);
  return {phase:state.phase,tick:state.tick,sequence:state.sequence,structures:state.structures.length,troops:state.troops.length,
    rejected,replay_ok:restoreStrategy(config,snapshot)!==null,bytes:new TextEncoder().encode(snapshot).length};
}
