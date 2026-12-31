import { trackDistance, type Point, type Track, type SurfaceZone } from './rally.rules';

export interface DioramaProp extends Point { readonly size:number; readonly kind:number }
const hash=(n:number):number=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
/** Stable native miniature scenery; stays outside the physical shoulder and never adds invisible walls. */
export function dioramaProps(track:Track):readonly DioramaProp[]{
  const out:DioramaProp[]=[];
  if(track.config.scenery?.length||track.config.background&&(track.config.edge_style==='natural'||track.config.ground_texture||track.config.road_texture))return out;
  for(let y=5;y<track.config.height-3;y+=11)for(let x=5;x<track.config.width-3;x+=11){
    const seed=x*13+y*17,p={x:x+(hash(seed)-.5)*4,y:y+(hash(seed+6)-.5)*4};
    const size=2.3+hash(seed+2)*2.8;
    if(trackDistance(track,p)>track.config.road_width/2+size+2.2)out.push({...p,size,kind:Math.floor(hash(seed+1)*3)});
  }
  return out;
}
function ellipse(g:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string):void{
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fill();
}
function box(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,color:string):void{
  g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,Math.min(w/2,h/2,r));g.fill();
}
function poly(g:CanvasRenderingContext2D,points:readonly Point[],color:string):void{
  g.fillStyle=color;g.beginPath();points.forEach((p,i)=>i===0?g.moveTo(p.x,p.y):g.lineTo(p.x,p.y));g.closePath();g.fill();
}
/** The floor has recognizable miniature-world material scale, not a generic grid. */
export function drawTerrain(g:CanvasRenderingContext2D,track:Track,near:Point):void{
  const c=track.config,theme=c.theme??'garden';
  const step=theme==='workbench'?5:theme==='courtyard'?2.8:3.6;
  const minX=Math.max(0,Math.floor((near.x-34)/step)*step),maxX=Math.min(c.width,near.x+34);
  const minY=Math.max(0,Math.floor((near.y-34)/step)*step),maxY=Math.min(c.height,near.y+34);
  for(let y=minY;y<maxY;y+=step)for(let x=minX;x<maxX;x+=step){
    const r=hash(Math.round(x*13+y*23));
    if(theme==='garden'){
      ellipse(g,x+r*step,y+hash(r*42)*step,.42+r*.55,.18+r*.24,r>.5?'#759b64':'#4e7950');
      if(r>.76){g.strokeStyle='#b8c17a';g.lineWidth=.10;g.beginPath();g.moveTo(x,y+.4);g.lineTo(x+.16,y);g.stroke()}
    }else if(theme==='workbench'){
      g.strokeStyle='#78563c';g.lineWidth=.10;g.beginPath();g.moveTo(x,y);g.lineTo(x+step,y);g.stroke();
      g.strokeStyle=r>.5?'#b18d68':'#977044';g.lineWidth=.16;g.beginPath();g.moveTo(x+.2,y+.5+r*1.6);g.quadraticCurveTo(x+step*.5,y+r*2,x+step,y+.5+r*1.6);g.stroke();
    }else{
      const px=x+(Math.round(y/step)%2)*step*.5;
      box(g,px,y,step-.12,step-.11,.28,['#b1b8aa','#a0aa9b','#929d91'][Math.floor(r*3)]);
    }
  }
}
/** Large everyday motifs emphasize toy scale. They are original native geometries, no external artwork. */
export function drawDioramaProp(g:CanvasRenderingContext2D,prop:DioramaProp,x:number,y:number,scale:number,theme:Track['config']['theme']):void{
  const s=prop.size*scale;g.save();g.translate(x,y);
  ellipse(g,0,0,s*.46,s*.20,'#25352b55');
  if((theme??'garden')==='garden'){
    if(prop.kind===0){
      poly(g,[{x:-s*.39,y:-s*.64},{x:s*.39,y:-s*.64},{x:s*.24,y:0},{x:-s*.24,y:0}],'#ba7951');
      ellipse(g,0,-s*.64,s*.42,s*.14,'#dc9c6c');ellipse(g,0,-s*.64,s*.32,s*.095,'#765d43');
      for(let i=0;i<5;i++){
        const a=i/5*Math.PI*2;
        ellipse(g,Math.sin(a)*s*.23,-s*.80-Math.cos(a)*s*.17,s*.18,s*.25,i%2?'#689b5c':'#427d51');
      }
      ellipse(g,0,-s*.99,s*.15,s*.16,'#e5ad5c');
    }else if(prop.kind===1){
      box(g,-s*.32,-s*.47,s*.64,s*.46,s*.10,'#86afb2');ellipse(g,0,-s*.46,s*.32,s*.11,'#b3d2c8');
      poly(g,[{x:s*.22,y:-s*.30},{x:s*.68,y:-s*.63},{x:s*.73,y:-s*.52},{x:s*.40,y:-s*.12}],'#86afb2');
      g.strokeStyle='#7fa3a7';g.lineWidth=s*.09;g.beginPath();g.arc(-s*.32,-s*.25,s*.20,Math.PI*.6,Math.PI*1.4);g.stroke();
    }else{
      for(let i=-1;i<=1;i++)ellipse(g,i*s*.18,-s*(.22+hash(i+3)*.10),s*.27,s*.26,i===0?'#77a661':'#518c50');
    }
  }else if(theme==='workbench'){
    if(prop.kind===0){
      g.save();g.rotate(-.43);
      box(g,-s*.62,-s*.14,s*1.22,s*.26,s*.07,'#e0ad46');
      poly(g,[{x:s*.60,y:-s*.14},{x:s*.88,y:0},{x:s*.60,y:s*.12}],'#ddc092');
      poly(g,[{x:s*.80,y:-s*.04},{x:s*.88,y:0},{x:s*.80,y:s*.04}],'#45423d');
      box(g,-s*.73,-s*.14,s*.18,s*.26,s*.06,'#d18b90');g.restore();
    }else if(prop.kind===1){
      box(g,-s*.31,-s*.67,s*.62,s*.67,s*.06,'#8ea9ae');ellipse(g,0,-s*.67,s*.32,s*.115,'#b9d1cc');
      box(g,-s*.275,-s*.45,s*.55,s*.28,s*.025,'#ede4ca');box(g,-s*.34,-s*.75,s*.68,s*.11,s*.04,'#54717b');
    }else{
      box(g,-s*.38,-s*.33,s*.76,s*.33,s*.05,'#b5875d');
      poly(g,[{x:-s*.38,y:-s*.33},{x:-s*.18,y:-s*.49},{x:s*.56,y:-s*.49},{x:s*.38,y:-s*.33}],'#d2ad79');
      g.strokeStyle='#846042';g.lineWidth=s*.035;g.beginPath();g.moveTo(-s*.28,-s*.30);g.lineTo(s*.28,-s*.04);g.stroke();
    }
  }else{
    if(prop.kind===1){
      box(g,-s*.48,-s*.28,s*.96,s*.17,s*.035,'#b9a17f');box(g,-s*.43,-s*.54,s*.86,s*.16,s*.03,'#a38a68');
      for(const dx of [-.40,.29])box(g,dx*s,-s*.14,s*.12,s*.14,s*.02,'#5e6a62');
    }else{
      box(g,-s*.32,-s*.28,s*.64,s*.28,s*.04,'#947960');
      ellipse(g,0,-s*.28,s*.36,s*.13,'#c7af8c');
      ellipse(g,0,-s*.54,s*.30,s*.34,'#5e8e62');ellipse(g,s*.17,-s*.44,s*.20,s*.23,'#75a06b');
    }
  }
  g.restore();
}
export function drawSurface(g:CanvasRenderingContext2D,zone:SurfaceZone):void{
  const {x,y,radius:r,kind}=zone;
  g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();
  const colors={mud:['#8c6243','#ac8661'],ice:['#8ed0e3','#e5f7f5'],boost:['#49a997','#c6f7a2']}[kind];
  g.fillStyle=colors[0];g.fillRect(x-r,y-r,r*2,r*2);
  g.strokeStyle=colors[1];g.lineWidth=.16;
  for(let i=-r;i<r;i+=.8){g.beginPath();g.moveTo(x-r,y+i);g.lineTo(x+r,y+i+1.5);g.stroke()}
  g.restore();
  g.strokeStyle=colors[1];g.lineWidth=.16;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.stroke();
  g.fillStyle='#203c40';g.textAlign='center';g.font='bold 1.0px system-ui';g.fillText(kind==='mud'?'Matsch':kind==='ice'?'Glatt':'Boost',x,y+.3);
}
