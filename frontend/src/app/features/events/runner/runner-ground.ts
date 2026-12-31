import type {RunnerMaterial} from './runner.rules';
import type {RunnerProjection} from './runner-projection';

/** The ground uses a bounded low-resolution buffer rather than one discontinuous texture
 * scanline per screen strip. Canvas scales the completed layer once, with smoothing. */
export const MAX_GROUND_PIXELS=32768;
const ATLAS_SIZE=128,LANE_METERS=1.2;
type Rgb=readonly [number,number,number];
interface Mip {readonly size:number; readonly rgba:Uint8ClampedArray}
export interface GroundMip {
  readonly levels:readonly Mip[];
  readonly aspect:number;
  readonly average:Rgb;
  readonly opacity:number;
}
export interface GroundSurface {readonly material:RunnerMaterial;readonly mip:GroundMip}
interface SurfaceRow {
  readonly mip:GroundMip;
  readonly low:Mip;
  readonly high:Mip;
  readonly blend:number;
  readonly weight:number;
  readonly base:Rgb;
  readonly u0:number;
  readonly du:number;
  readonly v:number;
}
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
const smooth=(n:number)=>{const a=clamp(n,0,1);return a*a*(3-2*a)};
const wrap=(n:number)=>n-Math.floor(n);
const blend=(a:number,b:number,t:number)=>a+(b-a)*t;

/** A power-of-two square in normalized UV space. Its physical aspect is stored independently.
 * Premultiplied RGB avoids transparent-edge halos when an author supplied alpha. */
export function groundMip(rgba:Uint8ClampedArray,aspect:number):GroundMip {
  const premultiplied=new Uint8ClampedArray(rgba.length);
  for(let i=0;i<rgba.length;i+=4){
    const a=rgba[i+3]/255;
    premultiplied[i]=rgba[i]*a;premultiplied[i+1]=rgba[i+1]*a;premultiplied[i+2]=rgba[i+2]*a;premultiplied[i+3]=rgba[i+3];
  }
  const levels:Mip[]=[{size:ATLAS_SIZE,rgba:premultiplied}];
  for(let n=ATLAS_SIZE;n>1;n/=2){
    const src=levels[levels.length-1].rgba,side=n/2,next=new Uint8ClampedArray(side*side*4);
    for(let y=0;y<side;y++)for(let x=0;x<side;x++){
      const a=(y*2*n+x*2)*4,b=a+n*4,out=(y*side+x)*4;
      for(let k=0;k<4;k++)next[out+k]=(src[a+k]+src[a+4+k]+src[b+k]+src[b+4+k])/4;
    }
    levels.push({size:side,rgba:next});
  }
  const last=levels[levels.length-1].rgba,opacity=last[3]/255;
  const average:Rgb=opacity>0?[last[0]/opacity,last[1]/opacity,last[2]/opacity]:[0,0,0];
  return {levels,aspect:clamp(aspect,.125,8),average,opacity};
}

/** The returned dimensions are independent of DPR, bounded even on very large displays. */
export function groundBufferSize(width:number,height:number):{width:number;height:number}{
  const scale=Math.min(1,240/width,220/height,Math.sqrt(MAX_GROUND_PIXELS/(width*height)));
  const w=Math.max(1,Math.floor(width*scale));
  const h=Math.max(1,Math.min(Math.floor(height*scale),Math.floor(MAX_GROUND_PIXELS/w)));
  return {width:w,height:h};
}

function bilinear(mip:Mip,u:number,v:number,output:Float64Array):void{
  const side=mip.size,mask=side-1,rgba=mip.rgba;
  const x=wrap(u)*side-.5,y=wrap(v)*side-.5,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const a=((iy&mask)*side+(ix&mask))*4,b=((iy&mask)*side+((ix+1)&mask))*4;
  const c=(((iy+1)&mask)*side+(ix&mask))*4,d=(((iy+1)&mask)*side+((ix+1)&mask))*4;
  for(let k=0;k<4;k++)output[k]=blend(blend(rgba[a+k],rgba[b+k],fx),blend(rgba[c+k],rgba[d+k],fx),fy);
}

/** Estimate the UV footprint of one output sample, as well as a conservative 30 fps
 * longitudinal motion footprint (including boost). Never clamp an actual repeat to
 * a minimum screen width, which would move the pattern with the camera. */
function surfaceRow(surface:GroundSurface|null,base:Rgb,p:RunnerProjection,z:number,worldSpan:number,xStep:number,origin:number,laneWidth:number,reduced:boolean):SurfaceRow|null{
  if(!surface)return null;
  const {mip,material}=surface;
  const du=xStep*LANE_METERS/(Math.max(.0001,laneWidth)*material.meters*mip.aspect);
  const dv=worldSpan/material.meters;
  const travel=p.config.speed*1.6/30/material.meters;
  const footprint=Math.max(1,ATLAS_SIZE*Math.max(du,dv,travel)*(reduced?2:1.35));
  const lod=clamp(Math.log2(footprint),0,mip.levels.length-1),index=Math.floor(lod);
  // Distant repeats no longer resolve to a texture, so smoothly converge to its average.
  const distanceFade=1-smooth((z-p.distance-p.range*.42)/(p.range*.67));
  const repeatFade=1-smooth((Math.max(du,dv,travel)-.12)/.40);
  const weight=(reduced?0:.73)*distanceFade*repeatFade;
  const tint=mip.opacity*.60;
  const tinted:Rgb=[blend(base[0],mip.average[0],tint),blend(base[1],mip.average[1],tint),blend(base[2],mip.average[2],tint)];
  return {mip,low:mip.levels[index],high:mip.levels[Math.min(index+1,mip.levels.length-1)],blend:lod-index,
    weight,base:tinted,u0:-origin*du/xStep+.5*du,du,v:z/material.meters};
}

/** Rasterize the two materials in one shared inverse projection. Adjacent samples have
 * continuous world UVs, including wraparound, and the road/verge boundary is antialiased.
 * There are no independent per-tile/per-strip draw calls or screen-space overlapping seams. */
export function renderGround(rgba:Uint8ClampedArray,width:number,height:number,p:RunnerProjection,top:number,side:GroundSurface|null,road:GroundSurface|null,sideColor:Rgb,roadColor:Rgb,reduced:boolean):void{
  const dx=p.width/width,dy=(p.height-top)/height;
  const low=new Float64Array(4),high=new Float64Array(4),sideRgb=new Float64Array(3),roadRgb=new Float64Array(3);
  const colorAt=(row:SurfaceRow|null,fallback:Rgb,x:number,out:Float64Array):void=>{
    if(!row||row.weight<.002){const c=row?.base??fallback;out[0]=c[0];out[1]=c[1];out[2]=c[2];return}
    const u=row.u0+x*row.du;
    bilinear(row.low,u,row.v,low);bilinear(row.high,u,row.v,high);
    const alpha=blend(low[3],high[3],row.blend)/255;
    for(let k=0;k<3;k++){
      const sample=blend(low[k],high[k],row.blend)+row.base[k]*(1-alpha);
      out[k]=blend(row.base[k],sample,row.weight);
    }
  };
  for(let y=0;y<height;y++){
    const py=top+(y+.5)*dy,z=p.worldAtY(py),span=Math.abs(p.worldAtY(py-dy/2)-p.worldAtY(py+dy/2));
    const a=p.at(z,-.5),b=p.at(z,2.5),origin=p.at(z,0).x;
    const sr=surfaceRow(side,sideColor,p,z,span,dx,origin,a.laneWidth,reduced);
    const rr=surfaceRow(road,roadColor,p,z,span,dx,origin,a.laneWidth,reduced);
    // Blend the horizon into the existing authored background, independent of world phase.
    const fade=smooth((py-top)/Math.max(10,Math.min(28,p.height*.045)));
    for(let x=0;x<width;x++){
      const px=(x+.5)*dx,i=(y*width+x)*4;
      const coverage=clamp(Math.min((px-a.x)/dx+.5,(b.x-px)/dx+.5),0,1);
      if(coverage<1)colorAt(sr,sideColor,x,sideRgb);
      if(coverage>0)colorAt(rr,roadColor,x,roadRgb);
      for(let k=0;k<3;k++)rgba[i+k]=coverage===0?sideRgb[k]:coverage===1?roadRgb[k]:blend(sideRgb[k],roadRgb[k],coverage);
      rgba[i+3]=fade*255;
    }
  }
}

function rgb(hex:string):Rgb{return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]}

/** Cached mipmaps are built once when an image is loaded. A readback failure (for example
 * CORS) leaves a stable solid material, never the old unfiltered sampling path. */
export class RunnerGround{
  private readonly cache=new WeakMap<HTMLImageElement,GroundMip|null>();
  private buffer:HTMLCanvasElement|null=null;
  private pixels:ImageData|null=null;
  private mip(image:HTMLImageElement|null):GroundMip|null{
    if(!image)return null;
    const cached=this.cache.get(image);if(cached!==undefined)return cached;
    let result:GroundMip|null=null;
    try{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=ATLAS_SIZE;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(ctx){
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,0,0,ATLAS_SIZE,ATLAS_SIZE);
        result=groundMip(ctx.getImageData(0,0,ATLAS_SIZE,ATLAS_SIZE).data,image.naturalWidth/image.naturalHeight);
      }
    }catch{ /* Same-origin or readable images only; the fallback remains stable. */ }
    this.cache.set(image,result);return result;
  }
  draw(g:CanvasRenderingContext2D,p:RunnerProjection,sideMaterial:RunnerMaterial|undefined,sideImage:HTMLImageElement|null,roadMaterial:RunnerMaterial|undefined,roadImage:HTMLImageElement|null,sideColor:string,roadColor:string,reduced:boolean):void{
    const top=p.at(p.groundFarDistance).y;
    const {width,height}=groundBufferSize(p.width,p.height-top);
    this.buffer??=document.createElement('canvas');
    const buffer=this.buffer,ctx=buffer.getContext('2d');if(!ctx)return;
    if(buffer.width!==width||buffer.height!==height||!this.pixels){
      buffer.width=width;buffer.height=height;this.pixels=ctx.createImageData(width,height);
    }
    const sm=this.mip(sideImage),rm=this.mip(roadImage);
    const side=sm&&sideMaterial?{mip:sm,material:sideMaterial}:null,road=rm&&roadMaterial?{mip:rm,material:roadMaterial}:null;
    renderGround(this.pixels.data,width,height,p,top,side,road,rgb(sideColor),rgb(roadColor),reduced);
    ctx.putImageData(this.pixels,0,0);
    g.save();g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium';
    g.drawImage(buffer,0,top,p.width,p.height-top);g.restore();
  }
}
