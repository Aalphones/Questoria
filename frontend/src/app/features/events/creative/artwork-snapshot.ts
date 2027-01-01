import type { Artwork, CreativeConfig } from './creative.rules';

const MAX_SIDE=1024,MAX_BASE64=2133336;
export function hasArtwork(art:Artwork):boolean {
  return art.strokes.length>0 || art.stickers.length>0 || Object.keys(art.fills).length>0;
}
export function archiveCanvasSize(aspect:number,maximum=MAX_SIDE):readonly[number,number]{
  const ratio=Number.isFinite(aspect)&&aspect>=.5&&aspect<=2?aspect:1;
  return ratio>=1?[maximum,Math.round(maximum/ratio)]:[Math.round(maximum*ratio),maximum];
}
function loadImage(url:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const image=new Image();
    const timer=setTimeout(()=>{image.onload=null;image.onerror=null;reject(new Error('Artwork image timeout'));},10000);
    image.onload=()=>{clearTimeout(timer);resolve(image);};
    image.onerror=()=>{clearTimeout(timer);reject(new Error('Artwork image unavailable'));};
    image.src=url;
  });
}
function contain(ctx:CanvasRenderingContext2D,image:HTMLImageElement,x:number,y:number,w:number,h:number):void{
  const scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);
  const dw=image.naturalWidth*scale,dh=image.naturalHeight*scale;
  ctx.drawImage(image,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
}

/** Repaint only the actual authored paper and validated model, never the DOM, toolbar or cursor. */
export async function renderArtworkSnapshot(
  document:Document, config:CreativeConfig, art:Artwork, aspect:number, url:(id:string)=>string,
):Promise<string>{
  const ids=new Set<string>();
  if(config.background)ids.add(config.background);
  for(const placed of art.stickers){
    const sticker=config.stickers?.find(item=>item.id===placed.id);
    if(sticker?.image)ids.add(sticker.image);
  }
  const images=new Map(await Promise.all([...ids].map(async id=>[id,await loadImage(url(id))] as const)));
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=archiveCanvasSize(aspect);
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Artwork canvas unavailable');
  const hex=(id:string)=>config.palette.find(x=>x.id===id)?.hex??(/^#[0-9a-f]{6}$/i.test(id)?id:'#ffffff');
  ctx.scale(canvas.width/100,canvas.height/100);
  ctx.fillStyle='#fffffa';ctx.fillRect(0,0,100,100);
  const background=config.background&&images.get(config.background);
  if(background){
    if(aspect!==1)ctx.drawImage(background,0,0,100,100);
    else contain(ctx,background,0,0,100,100);
  }
  for(const region of config.regions??[]){
    if(!region.points.length)continue;
    ctx.beginPath();ctx.moveTo(region.points[0][0]*100,region.points[0][1]*100);
    for(const [x,y] of region.points.slice(1))ctx.lineTo(x*100,y*100);
    ctx.closePath();
    ctx.fillStyle=art.fills[region.id]?hex(art.fills[region.id]):'#fffdf5b0';
    ctx.fill();ctx.strokeStyle='#40505a';ctx.lineWidth=.6;ctx.stroke();
  }
  for(let layer=0;layer<(config.layers??3);layer++){
    for(const stroke of art.strokes){
      if(stroke.layer!==layer||!stroke.points.length)continue;
      ctx.fillStyle=hex(stroke.color);ctx.strokeStyle=hex(stroke.color);ctx.lineWidth=stroke.size;
      ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
      const [x,y]=stroke.points[0];
      if(stroke.points.length===1){ctx.arc(x*100,y*100,stroke.size/2,0,Math.PI*2);ctx.fill();}
      else {ctx.moveTo(x*100,y*100);for(const [px,py] of stroke.points.slice(1))ctx.lineTo(px*100,py*100);ctx.stroke();}
    }
    for(const placed of art.stickers){
      const sticker=config.stickers?.find(item=>item.id===placed.id);
      if(placed.layer!==layer||!sticker)continue;
      ctx.save();ctx.translate(placed.point[0]*100,placed.point[1]*100);ctx.rotate(placed.rotation*Math.PI/180);
      const image=sticker.image&&images.get(sticker.image);
      if(image)contain(ctx,image,-placed.size/2,-placed.size/2,placed.size,placed.size);
      else if(sticker.symbol){ctx.font=placed.size+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#111';ctx.fillText(sticker.symbol,0,0);}
      ctx.restore();
    }
  }
  // Photos/painted backgrounds can be dense. Preserve ratio and actual pixels;
  // downscale only if the lossless PNG would exceed the server bound.
  for(const maximum of [MAX_SIDE,768,640,512]){
    const target=maximum===MAX_SIDE?canvas:document.createElement('canvas');
    if(target!==canvas){
      [target.width,target.height]=archiveCanvasSize(aspect,maximum);
      const dest=target.getContext('2d',{alpha:false});if(!dest)throw new Error('Artwork canvas unavailable');
      dest.drawImage(canvas,0,0,target.width,target.height);
    }
    const result=target.toDataURL('image/png');
    if(result.startsWith('data:image/png;base64,')&&result.length-22<=MAX_BASE64)return result.slice(22);
  }
  throw new Error('Artwork too large');
}
