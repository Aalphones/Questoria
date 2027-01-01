import type {Point,RallyDetailTile} from './rally.rules';
/** Presentation-only tools for a registered, top-down race diorama.
 * The authored bitmap is aligned to the physical world rectangle, not the camera.
 * Flight/track collision, gates, obstacles and surface zones remain simulation data. */
export function courseArtFits(worldWidth:number,worldHeight:number,imageWidth:number,imageHeight:number):boolean {
  if(![worldWidth,worldHeight,imageWidth,imageHeight].every(v=>Number.isFinite(v)&&v>0))return false;
  return Math.abs(imageWidth/imageHeight/(worldWidth/worldHeight)-1)<=.025;
}
/** Keep a registered spring's actual narrow alpha silhouette as its physical length changes. */
export function rallySuspensionDrawSize(compression:number,scale:number,bounds:{w:number;h:number}):{width:number;height:number}{
  const height=(.35+compression)*scale;
  return {width:Math.min(.40*scale,height*bounds.w/Math.max(1,bounds.h)),height};
}
/** Exact spring-anchor separation in the projected vertical plane, not a cosmetic scale factor. */
export function rallyStrutDrawSize(length:number,scale:number,bounds:{w:number;h:number}):{width:number;height:number}{
  const height=length*scale;
  return {width:Math.min(.4*scale,height*bounds.w/Math.max(1,bounds.h)),height};
}
/** Exact screen offsets for a wheel and strut endpoint, in the same camera
 * projection as the chassis. They share XY but may have different heights. */
export function rallyWheelPlane(anchor:Point,height:number,strutLength:number,carHeight:number,scale:number,forward:Point,side:Point):{x:number;y:number;topY:number}{
  const x=(forward.x*anchor.x+side.x*anchor.y)*scale;
  const y=(forward.y*anchor.x+side.y*anchor.y+(carHeight-height)*.85)*scale;
  return {x,y,topY:y-strutLength*.85*scale};
}
export interface ImageBounds {readonly x:number;readonly y:number;readonly w:number;readonly h:number}
export class RallySpriteBounds {
  private readonly bounds=new WeakMap<HTMLImageElement,ImageBounds>();
  of(img:HTMLImageElement):ImageBounds {
    const saved=this.bounds.get(img);if(saved)return saved;
    const fallback={x:0,y:0,w:img.naturalWidth,h:img.naturalHeight};
    let result=fallback;
    try {
      const canvas=document.createElement('canvas'),scale=Math.min(1,256/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const g=canvas.getContext('2d',{willReadFrequently:true});if(!g)return fallback;
      g.drawImage(img,0,0,canvas.width,canvas.height);
      const {data}=g.getImageData(0,0,canvas.width,canvas.height);
      let minX=canvas.width,minY=canvas.height,maxX=-1,maxY=-1;
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>64){
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
      }
      if(maxX>=minX&&maxY>=minY){
        const x=Math.max(0,Math.floor((minX-1)/scale)),y=Math.max(0,Math.floor((minY-1)/scale));
        result={x,y,w:Math.min(img.naturalWidth,Math.ceil((maxX+2)/scale))-x,h:Math.min(img.naturalHeight,Math.ceil((maxY+2)/scale))-y};
      }
    }catch{/* Offline/tainted media retain their original framing, never break play. */}
    this.bounds.set(img,result);return result;
  }
}
/** Draw an exact full-course bitmap in world metres. Mirroring is a content
 * transform on the complete authored map, not a second render or a physics mutation. */
export function drawCourseArt(g:CanvasRenderingContext2D,img:HTMLImageElement,width:number,height:number,mirror:boolean):void {
  g.save();
  if(mirror){g.translate(width,0);g.scale(-1,1);}
  g.drawImage(img,0,0,width,height);
  g.restore();
}

/** Both normalized tile layers use the same bounded visible cache. The overview
 * is always drawn first; unloaded or invalid tiles never hide it. */
export class RallyDetailTiles {
  private readonly images=new Map<string,HTMLImageElement>();
  private evict(id:string,img:HTMLImageElement):void {if(!img.complete)img.removeAttribute?.('src');this.images.delete(id)}
  clear():void {for(const [id,img] of this.images)this.evict(id,img)}
  draw(g:CanvasRenderingContext2D,tiles:readonly RallyDetailTile[]|undefined,width:number,height:number,mirror:boolean,
       screen:(p:Point)=>Point,viewportWidth:number,viewportHeight:number,pixelsPerMetre:number,baseWidth:number,
       asset:(id:string)=>string,enabled:boolean,maxVisible=6,prefetch=0):number {
    if(!enabled||!tiles?.length||pixelsPerMetre<=baseWidth/width){this.clear();return 0;}
    const candidates=tiles.map(tile=>{
      const [x,y,w,h]=tile.rect,wx=(mirror?1-x-w:x)*width,wy=y*height,ww=w*width,wh=h*height;
      const corners=[screen({x:wx,y:wy}),screen({x:wx+ww,y:wy}),screen({x:wx,y:wy+wh}),screen({x:wx+ww,y:wy+wh})];
      const minX=Math.min(...corners.map(p=>p.x)),maxX=Math.max(...corners.map(p=>p.x));
      const minY=Math.min(...corners.map(p=>p.y)),maxY=Math.max(...corners.map(p=>p.y));
      const visibleArea=Math.max(0,Math.min(maxX,viewportWidth)-Math.max(minX,0))*Math.max(0,Math.min(maxY,viewportHeight)-Math.max(minY,0));
      const near=Math.hypot(Math.max(0,minX-viewportWidth,-maxX),Math.max(0,minY-viewportHeight,-maxY));
      return {tile,visibleArea,near};
    });
    const visible=candidates.filter(t=>t.visibleArea>0).sort((a,b)=>b.visibleArea-a.visibleArea).slice(0,Math.min(6,maxVisible));
    const nearby=prefetch>0?candidates.filter(t=>t.visibleArea===0&&t.near<=Math.max(48,.2*Math.min(viewportWidth,viewportHeight)))
      .sort((a,b)=>a.near-b.near).slice(0,1):[];
    const active=new Set([...visible,...nearby].map(({tile})=>tile.asset_id));
    for(const [id,img] of this.images)if(!active.has(id))this.evict(id,img);
    // Request visible tiles first; prefetch only one nearby invisible tile and only keep the bounded selection.
    for(const {tile} of [...visible,...nearby])if(!this.images.has(tile.asset_id)){
      const img=new Image();img.src=asset(tile.asset_id);this.images.set(tile.asset_id,img);
    }
    let density=0;
    g.save();
    if(mirror){g.translate(width,0);g.scale(-1,1);}
    for(const {tile} of visible){
      const img=this.images.get(tile.asset_id)!;
      const [x,y,w,h]=tile.rect;
      const tileDensity=Math.min(img.naturalWidth/(w*width),img.naturalHeight/(h*height));
      if(img.complete&&img.naturalWidth<=2048&&img.naturalHeight<=2048&&tileDensity>baseWidth/width&&courseArtFits(w*width,h*height,img.naturalWidth,img.naturalHeight)){
        g.drawImage(img,x*width,y*height,w*width,h*height);
        density=Math.max(density,tileDensity);
      }
    }
    g.restore();
    return density;
  }
}

export interface CourseViewportBounds {readonly left:number;readonly right:number;readonly top:number;readonly bottom:number}
/** Inverse-project the screen corners using the renderer's own projection. */
export function courseViewport(center:Point,w:number,h:number,scale:number,unproject:(p:Point)=>Point):CourseViewportBounds {
  const x=w/(2*scale),y=h/(2*scale);
  const corners=[unproject({x:center.x-x,y:center.y-y}),unproject({x:center.x+x,y:center.y-y}),unproject({x:center.x-x,y:center.y+y}),unproject({x:center.x+x,y:center.y+y})];
  return {left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),
    top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
}

/** Fit the registered art where possible, but preserve a visible player margin.
 * Corners of a rotated viewport sometimes cannot fit without obscuring the car. */
export function clampCourseCamera(center:Point,player:Point,width:number,height:number,w:number,h:number,scale:number,
       project:(p:Point)=>Point,unproject:(p:Point)=>Point):Point {
  const bounds=courseViewport(center,w,h,scale,unproject),worldCenter=unproject(center),px=project(player);
  const fit=(n:number,extent:number,total:number)=>extent>=total/2?total/2:Math.max(extent,Math.min(total-extent,n));
  const q=project({x:fit(worldCenter.x,(bounds.right-bounds.left)/2,width),y:fit(worldCenter.y,(bounds.bottom-bounds.top)/2,height)});
  // Keep the normal follow-camera composition, not merely a visible car at the very edge.
  const safeX=Math.max(0,Math.min(w/(2*scale)-2,w*.20/scale)),safeY=Math.max(0,Math.min(h/(2*scale)-2,h*.20/scale));
  return {x:Math.max(px.x-safeX,Math.min(px.x+safeX,q.x)),y:Math.max(px.y-safeY,Math.min(px.y+safeY,q.y))};
}

/** Only the visible non-playable peripheral strips extend edge colors. Narrow
 * reflected overview strips meet the true image edge, not a new drivable area.
 * No generated road geometry, giant bitmap or per-frame offscreen canvas. */
export function drawCoursePeriphery(g:CanvasRenderingContext2D,img:HTMLImageElement,width:number,height:number,
       mirror:boolean,bounds:CourseViewportBounds):void {
  const l=Math.max(0,-bounds.left),r=Math.max(0,bounds.right-width),t=Math.max(0,-bounds.top),b=Math.max(0,bounds.bottom-height);
  if(l+r+t+b<=.01)return;
  const iw=img.naturalWidth,ih=img.naturalHeight,sx=Math.max(1,Math.round(iw*.025)),sy=Math.max(1,Math.round(ih*.025));
  const left=mirror?r:l,right=mirror?l:r;
  const parts=(extent:number,pixels:number,strip:number,low:number,high:number)=>[
    {src:0,len:strip,dst:0,size:low,anchor:0,flip:true},
    {src:0,len:pixels,dst:0,size:extent,anchor:0,flip:false},
    {src:pixels-strip,len:strip,dst:-high,size:high,anchor:extent,flip:true}
  ];
  g.save();
  if(mirror){g.translate(width,0);g.scale(-1,1);}
  for(const x of parts(width,iw,sx,left,right))for(const y of parts(height,ih,sy,t,b)){
    if(x.size<=.01||y.size<=.01||!x.flip&&!y.flip)continue;
    g.save();g.translate(x.anchor,y.anchor);g.scale(x.flip?-1:1,y.flip?-1:1);
    g.drawImage(img,x.src,y.src,x.len,y.len,x.dst,y.dst,x.size,y.size);g.restore();
  }
  g.restore();
}
