import type {RallyMaterial} from './rally.rules';

/** Repeated world-space raster: the repeat period stays fixed as camera moves. */
export function materialTransform(material:RallyMaterial,width:number,height:number):DOMMatrix2DInit|null{
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||!Number.isFinite(material.meters)||material.meters<=0)return null;
  const scale=material.meters/width;
  return {a:scale,b:0,c:0,d:scale,e:0,f:0};
}
/** Worker swatches often have uneven lighting at opposite edges. Remove only
 * low-frequency illumination bias, preserve raster grain, and mirror the four
 * quadrants so the repeat boundary is continuous (no hard checkerboard seams).
 * Once per material, capped at 512² pixels, never per frame. */
function continuousTexture(img:HTMLImageElement):{source:CanvasImageSource;period:number;height:number}{
  const fallback={source:img,period:img.naturalWidth,height:img.naturalHeight};
  try{
    const factor=Math.min(1,512/Math.max(img.naturalWidth,img.naturalHeight));
    const base=document.createElement('canvas'),w=base.width=Math.max(1,Math.round(img.naturalWidth*factor)),h=base.height=Math.max(1,Math.round(img.naturalHeight*factor));
    const context=base.getContext('2d',{willReadFrequently:true});if(!context)return fallback;
    context.drawImage(img,0,0,w,h);
    const original=context.getImageData(0,0,w,h),small=document.createElement('canvas');
    small.width=small.height=5;
    const sg=small.getContext('2d');if(!sg)return fallback;
    sg.drawImage(base,0,0,5,5);
    context.clearRect(0,0,w,h);context.imageSmoothingEnabled=true;context.drawImage(small,0,0,w,h);
    const light=context.getImageData(0,0,w,h).data;
    let mean=0;for(let i=0;i<light.length;i+=4)mean+=(light[i]+light[i+1]+light[i+2])/3;
    mean/=w*h;
    for(let i=0;i<light.length;i+=4){
      const offset=Math.max(-32,Math.min(32,((light[i]+light[i+1]+light[i+2])/3-mean)*.8));
      for(let channel=0;channel<3;channel++)original.data[i+channel]-=offset;
    }
    context.putImageData(original,0,0);
    const tile=document.createElement('canvas');tile.width=w*2;tile.height=h*2;
    const g=tile.getContext('2d');if(!g)return fallback;
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      g.save();g.translate((x?2:0)*w,(y?2:0)*h);g.scale(x?-1:1,y?-1:1);
      g.drawImage(base,0,0);g.restore();
    }
    return {source:tile,period:w,height:h};
  }catch{return fallback;}
}
export class RallyMaterialCache {
  private context:CanvasRenderingContext2D|null=null;
  private readonly patterns=new Map<string,CanvasPattern>();
  private readonly tiles=new WeakMap<HTMLImageElement,{source:CanvasImageSource;period:number;height:number}>();
  clear():void{this.patterns.clear();this.context=null;}
  pattern(g:CanvasRenderingContext2D,material:RallyMaterial|undefined,image:(id:string)=>HTMLImageElement|null):CanvasPattern|null{
    if(!material)return null;
    if(this.context!==g){this.clear();this.context=g;}
    const key=`${material.texture_asset_id}:${material.meters}`,cached=this.patterns.get(key);if(cached)return cached;
    const img=image(material.texture_asset_id);if(!img)return null;
    let tile=this.tiles.get(img);if(!tile){tile=continuousTexture(img);this.tiles.set(img,tile);}
    const transform=materialTransform(material,tile.period,tile.height);if(!transform)return null;
    const pattern=g.createPattern(tile.source,'repeat');if(!pattern||typeof pattern.setTransform!=='function')return null;
    pattern.setTransform(transform);if(this.patterns.size>=12)this.patterns.delete(this.patterns.keys().next().value!);this.patterns.set(key,pattern);return pattern;
  }
}
