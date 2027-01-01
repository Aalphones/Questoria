/** Authored, local SFX only. A motor sample is a seamless, steady loop;
 * a hoof sample is a single impact, not a pre-recorded gallop rhythm. */
export interface VehicleSoundProfile {
  readonly mode:'engine'|'hooves'|'rolling';
  readonly loop_asset_id?:string;
  readonly step_asset_id?:string;
  readonly brake_asset_id?:string;
  readonly landing_asset_id?:string;
  readonly crash_asset_id?:string;
}
const ASSETS=['loop_asset_id','step_asset_id','brake_asset_id','landing_asset_id','crash_asset_id'];
export function isVehicleSoundProfile(value:unknown):value is VehicleSoundProfile {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const p=value as Record<string,unknown>;
  const asset=(v:unknown)=>typeof v==='string'&&v.length<=200&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:mp3|ogg|wav|m4a)$/.test(v);
  return Object.keys(p).every(k=>k==='mode'||ASSETS.includes(k))&&ASSETS.every(k=>p[k]===undefined||asset(p[k]))&&
    (p['mode']==='engine'?asset(p['loop_asset_id'])&&p['step_asset_id']===undefined:p['mode']==='hooves'?asset(p['step_asset_id'])&&p['loop_asset_id']===undefined:p['mode']==='rolling'&&p['step_asset_id']===undefined);
}
export interface DrivingSoundFrame {readonly active:boolean;readonly speed:number;readonly maxSpeed:number;readonly throttle:number;readonly brake:number;readonly grounded:boolean;readonly boost?:boolean;readonly slip?:number;readonly load?:number;readonly contactDriven?:boolean;}
export interface DrivingSoundState {rate:number;gain:number;cadence:number;stepPhase:number;brakeHeld:boolean};
export const SILENT_DRIVING:DrivingSoundState={rate:.7,gain:0,cadence:0,stepPhase:0,brakeHeld:false};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function driveSound(mode:VehicleSoundProfile['mode'],before:DrivingSoundState,f:DrivingSoundFrame,seconds:number):{state:DrivingSoundState;step:boolean;brake:boolean}{
  if(!f.active)return {state:{...SILENT_DRIVING},step:false,brake:false};
  const dt=clamp(seconds,0,.1),speed=clamp(Math.abs(f.speed)/Math.max(1,f.maxSpeed),0,1.3),throttle=clamp(f.throttle,0,1);
  const load=clamp(f.load??0,0,1)*throttle;
  const targetRate=mode==='rolling'?clamp(.65+speed*.8,.55,1.9):clamp(.65+speed*.65+throttle*.38-load*.12+(f.boost?.14:0),.55,1.9);
  const targetGain=mode==='rolling'?(f.grounded?clamp(speed*.36,0,.4):0):clamp(.16+speed*.16+throttle*.2+load*.1+(f.boost?.05:0),0,.55);
  const ease=(a:number,b:number,t:number)=>a+(b-a)*(1-Math.exp(-dt/t));
  const rate=ease(before.rate,targetRate,throttle>.1?.11:.28),gain=ease(before.gain,targetGain,.12);
  const cadence=f.grounded&&speed>.025?clamp(.8+speed*5.2,0,7.5):0;
  const phase=cadence>0?before.stepPhase+dt*cadence:0;
  const brakeHeld=f.grounded&&speed>.2&&(f.brake>.6||(f.slip??0)>.55);
  return {state:{rate,gain,cadence,stepPhase:phase%1,brakeHeld},step:mode==='hooves'&&!f.contactDriven&&phase>=1,brake:!f.contactDriven&&brakeHeld&&!before.brakeHeld};
}
