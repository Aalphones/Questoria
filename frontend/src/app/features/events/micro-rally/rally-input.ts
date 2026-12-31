import {clamp,type DriverInput,type RallyLane} from './rally.rules';
export function throttleAt(clientY:number,top:number,height:number):number{
  const raw=clamp((top+height/2-clientY)/Math.max(1,height*.38),-1,1);
  return Math.abs(raw)<.10?0:Math.sign(raw)*(Math.abs(raw)-.10)/.90;
}
export function steeringAt(clientX:number,left:number,width:number):number{return clamp((clientX-left-width/2)/Math.max(1,width*.42),-1,1);}
export interface RallyControls {readonly keys:ReadonlySet<string>;readonly keyboard:'arrows'|'wasd'|'both';readonly steer:number|null;readonly throttle:number;readonly driveHeld:boolean;readonly autoThrottle:boolean;readonly gentle:boolean;readonly lane?:RallyLane;readonly pad:Gamepad|null}
export function readRallyControls(c:RallyControls):DriverInput{
  if(c.lane!==undefined)return {steer:0,throttle:0,brake:0,drift:false,assistLane:c.lane};
  const key=(a:string,b:string)=>c.keyboard!=='wasd'&&c.keys.has(a)||c.keyboard!=='arrows'&&c.keys.has(b);
  let steer=c.steer??(Number(key('ArrowRight','KeyD'))-Number(key('ArrowLeft','KeyA')));
  let throttle=Math.max(Number(key('ArrowUp','KeyW')),Math.max(0,c.throttle));let brake=Math.max(Number(key('ArrowDown','KeyS')),Math.max(0,-c.throttle));
  let drift=c.keys.has('Space')||c.keys.has('ShiftLeft')||c.keys.has('ShiftRight');
  if(c.pad){const value=(i:number)=>c.pad?.buttons[i]?.value??0;const axis=c.pad.axes[0]??0;if(Math.abs(axis)>.12)steer=axis;steer+=Number(value(15)>.5)-Number(value(14)>.5);throttle=Math.max(throttle,value(7),value(0));brake=Math.max(brake,value(6),value(1));drift||=value(2)>.5;}
  if(c.autoThrottle&&brake===0&&!c.driveHeld)throttle=1;
  const quantize=(v:number,lo:number,hi:number)=>Math.round(clamp(v,lo,hi)*100)/100;
  return {steer:quantize(steer*(c.gentle?.72:1),-1,1),throttle:quantize(throttle,0,1),brake:quantize(brake,0,1),drift};
}
