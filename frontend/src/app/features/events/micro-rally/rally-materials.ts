import type {RallyMaterial} from './rally.rules';

/** A repeating raster is mapped to fixed world metres (not screen pixels).
 * Pattern transforms are invariant under follow camera, pan, zoom and DPR.
 * A rectangular image retains its aspect ratio; no giant per-frame canvases. */
export function materialTransform(material:RallyMaterial,width:number,height:number):DOMMatrix2DInit|null{
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||!Number.isFinite(material.meters)||material.meters<=0)return null;
  const scale=material.meters/width;
  return {a:scale,b:0,c:0,d:scale,e:0,f:0};
}
export class RallyMaterialCache {
  private context:CanvasRenderingContext2D|null=null;
  private readonly patterns=new Map<string,CanvasPattern>();
  clear():void{this.patterns.clear();this.context=null;}
  pattern(g:CanvasRenderingContext2D,material:RallyMaterial|undefined,image:(id:string)=>HTMLImageElement|null):CanvasPattern|null{
    if(!material)return null;
    if(this.context!==g){this.clear();this.context=g;}
    const key=`${material.texture_asset_id}:${material.meters}`,cached=this.patterns.get(key);if(cached)return cached;
    const img=image(material.texture_asset_id);if(!img)return null;
    const transform=materialTransform(material,img.naturalWidth,img.naturalHeight);if(!transform)return null;
    const pattern=g.createPattern(img,'repeat');if(!pattern||typeof pattern.setTransform!=='function')return null;
    pattern.setTransform(transform);if(this.patterns.size>=12)this.patterns.delete(this.patterns.keys().next().value!);this.patterns.set(key,pattern);return pattern;
  }
}
