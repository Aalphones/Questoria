/** Declarative, bounded visual-only recipes. Never evaluates scripts, CSS or user supplied URLs. */
export type MotionProperty='translate_x'|'translate_y'|'rotate'|'rotate_x'|'rotate_y'|'scale'|'opacity'|'brightness'|'foil_x'|'foil_y';
export type MotionEasing='linear'|'ease_in'|'ease_out'|'ease_in_out';
export interface MotionTrack {readonly property:MotionProperty;readonly easing?:MotionEasing;readonly keys:readonly {readonly at:number;readonly value:number}[]}
export interface MotionRecipe {readonly id:string;readonly name:string;readonly tags:readonly string[];readonly duration_ms:number;readonly delay_ms?:number;readonly iterations:number|'infinite';readonly direction:'normal'|'reverse'|'alternate';readonly easing:MotionEasing;readonly tracks:readonly MotionTrack[]}
export type MotionCatalog=Readonly<Record<string,MotionRecipe>>;
export interface MotionPose {x:number;y:number;rotation:number;tiltX:number;tiltY:number;scale:number;opacity:number;brightness:number;foilX:number;foilY:number}
const propertyBounds:Record<MotionProperty,readonly [number,number]>={translate_x:[-150,150],translate_y:[-150,150],rotate:[-1440,1440],rotate_x:[-30,30],rotate_y:[-30,30],foil_x:[0,100],foil_y:[0,100],scale:[.25,3],opacity:[0,1],brightness:[.5,1.5]};
const easingNames:MotionEasing[]=['linear','ease_in','ease_out','ease_in_out'];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isObj=(v:unknown):boolean=>record(v);
const has=(x:object,keys:readonly string[])=>Object.keys(x).every(k=>keys.includes(k));
const range=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v:unknown,min:number,max:number)=>range(v,min,max)&&Number.isInteger(v);
export const motionId=(x:unknown):x is string=>typeof x==='string'&&/^(?:motion_[0-9a-f]{32}|builtin_[a-z0-9_]{1,32})$/.test(x);
export function isMotionRecipe(v:unknown):v is MotionRecipe{
 if(!record(v)||!has(v,['id','name','tags','duration_ms','delay_ms','iterations','direction','easing','tracks']))return false;
 const r=v as unknown as MotionRecipe;
 if(!motionId(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>120||!Array.isArray(r.tags)||r.tags.length>8||new Set(r.tags).size!==r.tags.length||!r.tags.every(t=>typeof t==='string'&&/^[\p{L}\p{N}_ -]{1,32}$/u.test(t))||!integer(r.duration_ms,100,20000)||(r.delay_ms!==undefined&&!integer(r.delay_ms,0,5000))||!(r.iterations==='infinite'||integer(r.iterations,1,32))||!['normal','reverse','alternate'].includes(r.direction)||!easingNames.includes(r.easing)||!Array.isArray(r.tracks)||r.tracks.length<1||r.tracks.length>6)return false;
 const props=new Set<string>();
 for(const t of r.tracks){
   if(!isObj(t)||!has(t,['property','easing','keys'])||typeof t.property!=='string'||!Object.hasOwn(propertyBounds,t.property)||props.has(t.property)||t.easing!==undefined&&!easingNames.includes(t.easing)||!Array.isArray(t.keys)||t.keys.length<2||t.keys.length>12)return false;
   props.add(t.property);const [lo,hi]=propertyBounds[t.property as MotionProperty];let prior=-1;
   for(const k of t.keys){if(!isObj(k)||!has(k,['at','value'])||!range(k.at,0,1)||k.at<=prior||!range(k.value,lo,hi))return false;
     // Optical repeating motion must not create rapid flashing. At least 170ms per optical segment.
     if(r.iterations!==1&&['opacity','brightness'].includes(t.property)&&prior>=0&&(k.at-prior)*r.duration_ms<170)return false;prior=k.at;}
   if(t.keys[0].at!==0||t.keys.at(-1)?.at!==1)return false;
 }
 return true;
}
const keys=(property:MotionProperty,values:number[],at=values.map((_,i)=>i/(values.length-1))):MotionTrack=>({property,keys:values.map((value,i)=>({at:at[i],value}))});
const preset=(id:string,name:string,tags:string[],duration_ms:number,iterations:MotionRecipe['iterations'],direction:MotionRecipe['direction'],easing:MotionEasing,tracks:MotionTrack[]):MotionRecipe=>({id:'builtin_'+id,name,tags,duration_ms,iterations,direction,easing,tracks});
/** Built-ins are permanent public IDs, independent of world imports. */
export const BUILTIN_MOTIONS:MotionCatalog=Object.freeze(Object.fromEntries([
 preset('float','Schweben',['ambient','float'],2200,'infinite','normal','ease_in_out',[keys('translate_y',[0,-8,0])]),
 preset('wobble','Wackeln',['wobble','idle'],1000,1,'normal','ease_in_out',[keys('rotate',[0,-5,5,-3,0])]),
 preset('pulse','Sanftes Pulsieren',['pulse','idle'],1200,'infinite','normal','ease_in_out',[keys('scale',[1,1.08,1]),keys('brightness',[1,1.12,1])]),
 preset('spin','Drehung',['spin','fx'],1200,'infinite','normal','linear',[keys('rotate',[0,360])]),
 preset('flight','Einflug A nach B',['flight','move'],1200,1,'normal','ease_out',[keys('translate_x',[-100,0]),keys('translate_y',[22,-10,0]),keys('opacity',[0,1],[0,1])]),
 preset('rain','Regentropfen',['rain','weather'],1600,'infinite','normal','linear',[keys('translate_y',[-100,100]),keys('opacity',[0,.75,.75,0],[0,.15,.8,1])]),
 preset('lightning','Sanfter Lichtblitz',['lightning','weather'],700,1,'normal','ease_out',[keys('opacity',[.25,1,0],[0,.25,1]),keys('brightness',[1,1.4,1])]),
 preset('fade_in','Einblenden',['fade','entrance'],650,1,'normal','ease_out',[keys('opacity',[0,1])]),
 preset('impact','Aufleuchten',['impact','fx'],350,1,'normal','ease_out',[keys('scale',[.7,1.3,1]),keys('opacity',[1,.8,0])]),
 preset('card_foil','Karten-Aufglänzen',['card','foil','entrance'],1800,1,'normal','ease_in_out',[keys('rotate_x',[0,-7,4,0]),keys('rotate_y',[-10,9,-4,0]),keys('scale',[.97,1.02,1]),keys('brightness',[1,1.12,1]),keys('foil_x',[8,85,48]),keys('foil_y',[36,60,40])]),
 preset('card_foil_idle','Holografisches Kartenschweben',['card','foil','idle'],7600,'infinite','normal','ease_in_out',[keys('rotate_x',[0,-3,2,0]),keys('rotate_y',[0,4,-4,0]),keys('foil_x',[48,85,15,48]),keys('foil_y',[40,65,35,40])]),
].map(r=>[r.id,r])));
const validated=new WeakMap<object,boolean>();
function validCached(value:unknown):value is MotionRecipe{
 if(!value||typeof value!=='object')return false;let ok=validated.get(value);if(ok===undefined){ok=isMotionRecipe(value);validated.set(value,ok);}return ok;
}
export function resolveMotion(id:unknown,catalog?:MotionCatalog):MotionRecipe|undefined{
 if(!motionId(id))return undefined;const r=Object.hasOwn(BUILTIN_MOTIONS,id)?BUILTIN_MOTIONS[id]:catalog&&Object.hasOwn(catalog,id)?catalog[id]:undefined;
 return r?.id===id&&validCached(r)?r:undefined;
}
const neutral=():MotionPose=>({x:0,y:0,rotation:0,tiltX:0,tiltY:0,scale:1,opacity:1,brightness:1,foilX:48,foilY:40});
const ease=(t:number,e:MotionEasing)=>e==='ease_in'?t*t:e==='ease_out'?1-(1-t)*(1-t):e==='ease_in_out'?t*t*(3-2*t):t;
export function sampleMotion(recipe:MotionRecipe|undefined,ms:number,reduced=false):MotionPose{
 const pose=neutral();if(!validCached(recipe)||reduced||!Number.isFinite(ms))return pose;
 const elapsed=Math.max(0,ms-(recipe.delay_ms??0)),duration=recipe.duration_ms;
 if(!(duration>0))return pose;
 const total=recipe.iterations==='infinite'?Infinity:duration*recipe.iterations,ended=elapsed>=total;
 const cycle=ended&&recipe.iterations!=='infinite'?recipe.iterations-1:Math.floor(elapsed/duration);
 let phase=ended?1:(elapsed-cycle*duration)/duration;
 if(recipe.direction==='reverse'||recipe.direction==='alternate'&&cycle%2===1)phase=1-phase;
 for(const t of recipe.tracks){
   const right=t.keys.findIndex(k=>k.at>=phase),a=t.keys[Math.max(0,right-1)],b=t.keys[Math.max(0,right)];
   const value=a===b?a.value:a.value+(b.value-a.value)*ease((phase-a.at)/(b.at-a.at),t.easing??recipe.easing);
   switch(t.property){case 'translate_x':pose.x=value;break;case 'translate_y':pose.y=value;break;case 'rotate':pose.rotation=value;break;case 'rotate_x':pose.tiltX=value;break;case 'rotate_y':pose.tiltY=value;break;case 'foil_x':pose.foilX=value;break;case 'foil_y':pose.foilY=value;break;case 'scale':pose.scale=value;break;case 'opacity':pose.opacity=value;break;case 'brightness':pose.brightness=value;break;}
 }
 return pose;
}
/** Caller chooses the anchor; translation is local to the already sized artwork. */
export function motionTransform(p:MotionPose):string{return `translate(${p.x}%, ${p.y}%) rotate(${p.rotation}deg) scale(${p.scale})`+(p.tiltX||p.tiltY?` perspective(900px) rotateX(${p.tiltX}deg) rotateY(${p.tiltY}deg)`:'');}
