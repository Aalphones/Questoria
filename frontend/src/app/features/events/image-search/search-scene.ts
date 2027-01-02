import type { ImageSearchConfig, SearchScenePlacement, SearchTarget, ScenePoint, StorybookStageObject } from '../../../models/content.types';
import { sampleStageActor } from '../scene-media/stage';
import { validSceneDecoration } from '../storybook/cinematic-stage';
import { translatedTarget } from './image-search.types';

export interface PlacedSearchTarget {
  readonly index:number;
  readonly target:SearchTarget;
  readonly placement?:SearchScenePlacement;
}
export interface SearchCheckpoint {
  clock_ms:number;
  calm:boolean;
  caught:Record<string,ScenePoint>;
}
const number=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const point=(p:unknown):p is ScenePoint=>!!p&&typeof p==='object'&&Object.keys(p).length===2&&number((p as ScenePoint).x,0,100)&&number((p as ScenePoint).y,0,100);
export function readSearchCheckpoint(value:unknown):SearchCheckpoint {
  if(typeof value==='string')value=JSON.parse(value);
  const c=value as SearchCheckpoint;
  if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length!==3||!number(c.clock_ms,0,86400000)||!Number.isInteger(c.clock_ms)||typeof c.calm!=='boolean'||!c.caught||typeof c.caught!=='object'||Array.isArray(c.caught)||Object.entries(c.caught).some(([k,p])=>!/^(0|[1-9][0-9]?)$/.test(k)||Number(k)>31||!point(p)))throw new Error('Invalid search scene checkpoint');
  return c;
}
export function resolveSearchScene(config:ImageSearchConfig,ordinal:number):readonly PlacedSearchTarget[] {
  const layouts=config.wimmel?.layouts;
  if(!layouts?.length)return config.targets.map((target,index)=>({target,index}));
  const index=Math.max(0,Math.floor(ordinal))%layouts.length;
  return layouts[index].placements.flatMap(placement=>{
    const i=config.targets.findIndex(t=>t.id===placement.target_id);
    return i<0?[]:[{index:i,target:config.targets[i],placement}];
  });
}
export function searchPose(item:PlacedSearchTarget,clock:number,calm:boolean,caught?:ScenePoint):{position:ScenePoint|undefined;visible:boolean} {
  const p=item.placement;
  if(!p)return {position:caught,visible:true};
  if(caught)return {position:caught,visible:true};
  if(calm||!p.cycle?.length)return {position:{x:p.x,y:p.y},visible:true};
  const duration=p.cycle.reduce((sum,k)=>sum+k.duration_ms,0);
  const elapsed=Math.max(0,clock)%duration;
  let at=0,hidden=false;
  const keys=p.cycle.map(k=>{
    if(elapsed>=at&&elapsed<at+k.duration_ms)hidden=!!k.hidden;
    at+=k.duration_ms;
    return {at_ms:at,x:k.x,y:k.y,easing:'linear' as const};
  });
  const a:StorybookStageObject={id:p.target_id,sprite:item.target.layer!.sprite,x:p.x,y:p.y,width:item.target.layer!.width,height:item.target.layer!.height,z:0,keys};
  return {position:sampleStageActor(a,elapsed,duration).position,visible:!hidden};
}
export function searchTargetAt(item:PlacedSearchTarget,clock:number,calm:boolean,caught?:ScenePoint):SearchTarget {
  return translatedTarget(item.target,searchPose(item,clock,calm,caught).position);
}

interface Box {left:number;right:number;top:number;bottom:number}
const box=(x:number,y:number,w:number,h:number):Box=>({left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
const inside=(b:Box)=>b.left>=0&&b.top>=0&&b.right<=100&&b.bottom<=100;
const intersects=(a:Box,b:Box,gap=0)=>a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap;
const union=(a:Box,b:Box):Box=>({left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)});
const validId=(s:unknown):s is string=>typeof s==='string'&&/^\w[\w-]{0,63}$/.test(s);
const raster=(s:unknown)=>typeof s==='string'&&/^[\w-][\w.-]*\.(png|webp|jpe?g|avif)$/i.test(s)&&!s.includes('..');
function oppositeEdges(a:Box,b:Box,c:Box):boolean {
  const horizontal=(p:Box,q:Box)=>p.right<=c.left&&p.right>=c.left-2&&q.left>=c.right&&q.left<=c.right+2&&p.bottom>c.top&&p.top<c.bottom&&q.bottom>c.top&&q.top<c.bottom;
  const vertical=(p:Box,q:Box)=>p.bottom<=c.top&&p.bottom>=c.top-2&&q.top>=c.bottom&&q.top<=c.bottom+2&&p.right>c.left&&p.left<c.right&&q.right>c.left&&q.left<c.right;
  return horizontal(a,b)||horizontal(b,a)||vertical(a,b)||vertical(b,a);
}
/** Validate authored new scenes before they reach the renderer; legacy data is unchanged.
 * The release validator enforces the same geometry, and media reference permissions. */
export function searchCovered(config:ImageSearchConfig,x:number,y:number):boolean {
  return (config.wimmel?.layers??[]).some(l=>l.z>0&&Math.abs(x-l.x)<=l.width/2&&Math.abs(y-l.y)<=l.height/2);
}
export function validSearchScene(config:ImageSearchConfig):boolean {
  const scene=config.wimmel;
  if(scene===undefined)return true;
  try {
    if(!scene||typeof scene!=='object'||scene.viewport!==undefined&&typeof scene.viewport!=='boolean'||!Array.isArray(scene.layouts)||scene.layouts.length<2||scene.layouts.length>24||config.targets.length>32)return false;
    const targetIds=new Set<string>(),layers=scene.layers??[];
    if(!Array.isArray(layers)||layers.length>24)return false;
    let art=0;
    const covers=new Map<string,Box>();
    const layerIds=new Set<string>();
    for(const l of layers){
      if(layerIds.has(l.id)||!validSceneDecoration(l,scene.viewport===true))return false;
      layerIds.add(l.id);art+=1+(l.frames?.length??0);
      if(l.z>0)covers.set(l.id,box(l.x,l.y,l.width,l.height));
    }
    for(const t of config.targets){
      const l=t.layer;
      if(!validId(t.id)||targetIds.has(t.id)||layerIds.has(t.id)||!l||!raster(l.sprite)||t.motion!==undefined||t.polygon!==undefined||t.shape!=='rectangle'||!number(t.width,1,100)||!number(t.height,1,100)||!number(l.width,1,100)||!number(l.height,1,100)||!number(t.x,0,100)||!number(t.y,0,100)||Math.abs(t.x-l.x)>1e-6||Math.abs(t.y-l.y)>1e-6)return false;
      if(scene.viewport&&(t.width!<14||t.height!<22))return false;
      targetIds.add(t.id);art+=1+(l.frames?.length??0);
    }
    if(art>144)return false;
    const layoutIds=new Set<string>(),signatures=new Set<string>();
    for(const layout of scene.layouts){
      if(!validId(layout.id)||layoutIds.has(layout.id)||!Array.isArray(layout.placements)||!layout.placements.length||layout.placements.length>12)return false;
      layoutIds.add(layout.id);
      const signature=JSON.stringify([...layout.placements].sort((a,b)=>a.target_id.localeCompare(b.target_id)).map(p=>[p.target_id,Math.round(p.x*1e6)/1e6,Math.round(p.y*1e6)/1e6]));
      if(signatures.has(signature))return false;
      signatures.add(signature);
      const used=new Set<string>(),prior:Box[][]=[];
      let required=0;
      for(const p of layout.placements){
        const t=config.targets.find(t=>t.id===p.target_id);
        if(!t?.layer||used.has(p.target_id)||!number(p.x,0,100)||!number(p.y,0,100))return false;
        used.add(p.target_id);if(t.required!==false)required++;
        const w=Math.max(t.width!,t.layer.width),h=Math.max(t.height!,t.layer.height);
        let from={x:p.x,y:p.y},prev=box(from.x,from.y,w,h);
        let total=0,visible=0;
        const sweeps=[prev];
        if(p.cycle){
          if(!Array.isArray(p.cycle)||p.cycle.length<3||p.cycle.length>12)return false;
          for(let index=0;index<p.cycle.length;index++){
            const phase=p.cycle[index];
            if(!number(phase.x,0,100)||!number(phase.y,0,100)||!number(phase.duration_ms,1400,6000)||!Number.isInteger(phase.duration_ms)||phase.hidden!==undefined&&typeof phase.hidden!=='boolean')return false;
            const next=box(phase.x,phase.y,w,h);
            if(!inside(next))return false;
            total+=phase.duration_ms;
            if(phase.hidden){
              const cover=phase.cover_id?covers.get(phase.cover_id):undefined;
              if(!cover||index===0||index===p.cycle.length-1||p.cycle[index-1].hidden||phase.duration_ms>3000||!oppositeEdges(prev,next,cover))return false;
            }else{
              if(phase.cover_id!==undefined||Math.hypot(phase.x-from.x,(phase.y-from.y)/(scene.viewport?1:config.image_aspect??1))>18*phase.duration_ms/1000+1e-6)return false;
              visible+=phase.duration_ms;sweeps.push(union(prev,next));
            }
            prev=next;from=phase;
          }
          if(total>30000||visible<3000||visible/total<.55||Math.abs(from.x-p.x)>1e-6||Math.abs(from.y-p.y)>1e-6)return false;
        }
        if(sweeps.some(b=>!inside(b)||[...covers.values()].some(c=>intersects(b,c))||prior.some(group=>group.some(c=>intersects(b,c,2)))))return false;
        prior.push(sweeps);
      }
      if(required<(config.find_count??(config.mode==='explore'?0:1)))return false;
    }
    return true;
  }catch{return false;}
}
