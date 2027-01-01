interface Zone { x:number;y:number;width:number;height:number }
/** Authored scene is 16:9. Guided scenes may crop around the active task, but never crop its whole target.
 * For free exploration contain the complete illustration. Pointer coordinates remain tied to scene rect. */
export function fitInteractionScene(width:number,height:number,focus?:Zone,ratio=16/9) {
  ratio=Number.isFinite(ratio)&&ratio>=.5&&ratio<=3?ratio:16/9;
  width=Math.max(1,width);height=Math.max(1,height);
  const fit=Math.min(width/ratio,height);
  let scale=fit;
  if(focus && width/height<ratio) {
    // Keep an extra border around the task and related character/prop.
    const safeWidth=Math.min(1,focus.width+.12),safeHeight=Math.min(1,focus.height+.10);
    scale=Math.max(fit,Math.min(Math.max(width/ratio,height),width/(ratio*safeWidth),height/safeHeight));
  }
  const w=ratio*scale,h=scale;
  const center=focus ? {x:focus.x+focus.width/2,y:focus.y+focus.height/2} : {x:.5,y:.5};
  const offset=(viewport:number,scene:number,pos:number)=>scene<=viewport?(viewport-scene)/2:Math.min(0,Math.max(viewport-scene,viewport/2-scene*pos));
  return {width:w,height:h,left:offset(width,w,center.x),top:offset(height,h,center.y)};
}
export function taskFocus(zone:Zone,layers:readonly Zone[]):Zone {
  let left=zone.x,top=zone.y,right=zone.x+zone.width,bottom=zone.y+zone.height;
  for(const layer of layers) {
    if(layer.width>.9&&layer.height>.9)continue;
    if(layer.x<zone.x+zone.width&&layer.x+layer.width>zone.x&&layer.y<zone.y+zone.height&&layer.y+layer.height>zone.y){
      left=Math.min(left,layer.x);top=Math.min(top,layer.y);right=Math.max(right,layer.x+layer.width);bottom=Math.max(bottom,layer.y+layer.height);
    }
  }
  left=Math.max(0,left);top=Math.max(0,top);right=Math.min(1,right);bottom=Math.min(1,bottom);
  return {x:left,y:top,width:right-left,height:bottom-top};
}
