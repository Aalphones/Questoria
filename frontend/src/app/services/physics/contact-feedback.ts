import type {ContactEvent,Vec2} from './physics-types';
export type PhysicsCueKind='impact'|'landing'|'slide'|'roll'|'joint';
export interface PhysicsSample {readonly key:string;readonly kind:PhysicsCueKind;readonly material:string;readonly speed:number;readonly impulse?:number;readonly load?:number;readonly slip?:number;readonly point?:Vec2;}
export interface PhysicsCue {readonly key:string;readonly kind:PhysicsCueKind;readonly material:string;readonly gain:number;readonly rate:number;readonly point?:Vec2;}
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
/** Authoring material IDs vary per profile. Unknown material receives a neutral response. */
export function materialTimbre(material:string):{color:string;frequency:number;decay:number;rate:number}{
  const s=material.toLowerCase();
  if(/mud|soil|dirt|earth|grass|sand|terrain/.test(s))return {color:'#b29673',frequency:440,decay:.15,rate:.78};
  if(/ice|glass|crystal/.test(s))return {color:'#d2e8ee',frequency:2100,decay:.10,rate:1.24};
  if(/metal|steel|iron|chassis/.test(s))return {color:'#e4c4a0',frequency:1800,decay:.12,rate:1.15};
  if(/wood|beam/.test(s))return {color:'#b8a18e',frequency:680,decay:.11,rate:.9};
  if(/cone|rubber|tire/.test(s))return {color:'#b0a698',frequency:360,decay:.065,rate:.84};
  return {color:'#b9b3a5',frequency:900,decay:.1,rate:1};
}
export function contactSamples(contacts:readonly ContactEvent<2>[],onlyBody?:string):PhysicsSample[]{
  return contacts.filter(e=>e.phase==='contact'&&!e.sensor&&(!onlyBody||e.pair.includes(onlyBody))).map(e=>({
    key:e.pair.join('/'),kind:'impact',material:onlyBody?e.materials[e.pair[0]===onlyBody?1:0]:e.materials.find(m=>m==='platformer_terrain')??e.materials.find(m=>m!=='chassis')??e.materials[0],
    speed:Math.sqrt(Math.max(0,e.relativeSpeed**2-e.slip**2)),impulse:e.normalImpulse,load:e.load,slip:e.slip,point:e.point,
  }));
}
export function sampleCue(s:PhysicsSample):PhysicsCue|null{
  const speed=s.speed,impulse=s.impulse??0,load=s.load??0,slip=s.slip??0;
  if(![speed,impulse,load,slip].every(v=>Number.isFinite(v)&&v>=0))return null;
  let strength:number;
  if(s.kind==='slide'){if(speed<.35||slip<.7||load<3)return null;strength=clamp(slip/7,0,1)*clamp(load/55,.08,1);}
  else if(s.kind==='roll'){if(speed<.35||load<3)return null;strength=clamp(speed/6,.04,1)*clamp(load/45,.08,1);}
  else if(s.kind==='joint'){if(speed<.4)return null;strength=clamp(speed/4,.04,.65);}
  else if(s.kind==='landing'&&s.impulse===undefined){if(speed<.7)return null;strength=clamp(speed/8,.04,1);}
  else{if(speed<.35||impulse<.34)return null;strength=clamp(Math.sqrt(impulse/18)*clamp(speed/2,.22,1),.04,1);}
  const mat=materialTimbre(s.material);
  return {key:s.key,kind:s.kind,material:s.material,gain:clamp(.035+strength*.48,.035,.52),rate:clamp(mat.rate*(.78+Math.min(1,speed/9)*.58),.5,1.8),point:s.point};
}
/** Stateful LIVE-only gate: persistent contacts, duplicate solver events, sleep and replay do not produce a barrage.
 * At most one strongest impact and one strongest sliding/joint cue per tick; bounded cooldown cache. */
export class PhysicsFeedback {
  private tick=-1;
  private readonly last=new Map<string,number>();
  private readonly global=new Map<string,number>();
  consume(tick:number,samples:readonly PhysicsSample[]):PhysicsCue[]{
    if(!Number.isSafeInteger(tick)||tick<0)return [];
    if(tick<this.tick){this.last.clear();this.global.clear();}
    if(tick===this.tick)return [];
    this.tick=tick;
    for(const [key,t] of this.last)if(tick-t>180)this.last.delete(key);
    const candidates=samples.map(sampleCue).filter((c):c is PhysicsCue=>c!==null).sort((a,b)=>b.gain-a.gain||a.key.localeCompare(b.key));
    const result:PhysicsCue[]=[];
    for(const c of candidates){
      const group=c.kind==='impact'||c.kind==='landing'?'impact':'motion',key=c.kind+'/'+c.key;
      if(tick-(this.global.get(group)??-Infinity)<(group==='impact'?7:18)||tick-(this.last.get(key)??-Infinity)<(group==='impact'?15:30))continue;
      this.global.set(group,tick);this.last.set(key,tick);result.push(c);
      if(result.length>=2)break;
    }
    return result;
  }
  reset():void{this.tick=-1;this.last.clear();this.global.clear();}
}
