import { clamp, toScreen, toWorld, type Camera, type Size } from './city-projection';
import type { CityArea } from '../../../models/economy.types';
export interface WorldBox { readonly x:number; readonly y:number; readonly width:number; readonly height:number }
export interface FreeScreen { readonly left:number; readonly top:number; readonly right:number; readonly bottom:number }
/** Ground decides in plan mode; in illustrated mode show all distinct candidates. */
export function cityHitChoices(painted:readonly string[],footprint:string|null,plan:boolean):readonly string[]{
  if(plan)return footprint===null?[]:[footprint];
  return [...new Set([...painted,...(footprint===null?[]:[footprint])])];
}
export function footprintBox(a:CityArea):WorldBox{
  const left=toWorld(a.x,a.y+a.rows),right=toWorld(a.x+a.columns,a.y),top=toWorld(a.x,a.y),bottom=toWorld(a.x+a.columns,a.y+a.rows);
  return {x:left.x,y:top.y,width:right.x-left.x,height:bottom.y-top.y};
}
export function freeScreen(view:Size,coveredFrom=Infinity):FreeScreen{
  const top=clamp(view.height*.24,0,Math.max(0,view.height-80));
  const bottom=clamp(Math.min(view.height-60,coveredFrom-10),Math.min(view.height,top+80),view.height);
  const horizontal=Math.min(24,view.width*.08);
  return {left:horizontal,right:Math.max(horizontal+1,view.width-horizontal),top,bottom};
}
export function isBoxVisible(camera:Camera,view:Size,box:WorldBox,free:FreeScreen):boolean{
  const a=toScreen(camera,view,{x:box.x,y:box.y}),b=toScreen(camera,view,{x:box.x+box.width,y:box.y+box.height});
  return a.x>=free.left&&a.y>=free.top&&b.x<=free.right&&b.y<=free.bottom;
}
/** Only zoom out automatically; explicit focus can enlarge a tiny house. */
export function fitCityBox(camera:Camera,view:Size,box:WorldBox,free:FreeScreen,enlarge:boolean):Camera{
  const fit=.96*Math.min((free.right-free.left)/Math.max(1,box.width),(free.bottom-free.top)/Math.max(1,box.height));
  const zoom=clamp(Math.min(fit,enlarge?1.6:camera.zoom),.45,1.9);
  return {x:box.x+box.width/2-((free.left+free.right)/2-view.width/2)/zoom,
    y:box.y+box.height/2-((free.top+free.bottom)/2-view.height/2)/zoom,zoom};
}
