import type {Point,RallyDetailTile} from './rally.rules';
/** Presentation-only tools for a registered, top-down race diorama.
 * The authored bitmap is aligned to the physical world rectangle, not the camera.
 * Flight/track collision, gates, obstacles and surface zones remain simulation data. */
export function courseArtFits(worldWidth:number,worldHeight:number,imageWidth:number,imageHeight:number):boolean {
  if(![worldWidth,worldHeight,imageWidth,imageHeight].every(v=>Number.isFinite(v)&&v>0))return false;
  return Math.abs(imageWidth/imageHeight/(worldWidth/worldHeight)-1)<=.025;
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

/** Normalized 8K detail tiles, requested only for the visible high-density
 * desktop viewport. Base art is always drawn first; unloaded/bad tiles are
 * simply skipped. Never allocate a full-resolution composite canvas. */
export class RallyDetailTiles {
  private readonly images=new Map<string,HTMLImageElement>();
  clear():void {this.images.clear();}
  draw(g:CanvasRenderingContext2D,tiles:readonly RallyDetailTile[]|undefined,width:number,height:number,mirror:boolean,
       screen:(p:Point)=>Point,viewportWidth:number,viewportHeight:number,pixelsPerMetre:number,baseWidth:number,
       asset:(id:string)=>string,enabled:boolean):void {
    if(!enabled||!tiles?.length||pixelsPerMetre<=baseWidth/width){this.clear();return;}
    const candidates=tiles.flatMap(tile=>{
      const [x,y,w,h]=tile.rect,wx=(mirror?1-x-w:x)*width,wy=y*height,ww=w*width,wh=h*height;
      const corners=[screen({x:wx,y:wy}),screen({x:wx+ww,y:wy}),screen({x:wx,y:wy+wh}),screen({x:wx+ww,y:wy+wh})];
      const minX=Math.min(...corners.map(p=>p.x)),maxX=Math.max(...corners.map(p=>p.x));
      const minY=Math.min(...corners.map(p=>p.y)),maxY=Math.max(...corners.map(p=>p.y));
      const visibleArea=Math.max(0,Math.min(maxX,viewportWidth)-Math.max(minX,0))*Math.max(0,Math.min(maxY,viewportHeight)-Math.max(minY,0));
      return visibleArea>0?[{tile,visibleArea}]:[];
    }).sort((a,b)=>b.visibleArea-a.visibleArea).slice(0,6);
    const active=new Set(candidates.map(({tile})=>tile.asset_id));
    for(const id of this.images.keys())if(!active.has(id))this.images.delete(id);
    g.save();
    if(mirror){g.translate(width,0);g.scale(-1,1);}
    for(const {tile} of candidates){
      let img=this.images.get(tile.asset_id);
      if(!img){img=new Image();img.src=asset(tile.asset_id);this.images.set(tile.asset_id,img);}
      const [x,y,w,h]=tile.rect;
      if(img.complete&&img.naturalWidth<=2048&&img.naturalHeight<=2048&&courseArtFits(w*width,h*height,img.naturalWidth,img.naturalHeight))
        g.drawImage(img,x*width,y*height,w*width,h*height);
    }
    g.restore();
  }
}
