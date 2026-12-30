import { Car, carVehicle, Gate, hazardActive, Point, RaceState, Track, Vehicle } from './rally.rules';

const ANGLE = Math.PI / 6;
const COS = Math.cos(ANGLE), SIN = Math.sin(ANGLE), TILT = .72;
const project = (p:Point,z=0):Point => ({x:COS*p.x-SIN*p.y,y:TILT*(SIN*p.x+COS*p.y)-z*.85});
const THEMES = {
  garden: { land:'#527c52', road:'#b9a588', edge:'#82735e', line:'#e9d8b3', grass:'#628a58' },
  workbench: { land:'#916b4d', road:'#c0bbaa', edge:'#776b58', line:'#f2e7c2', grass:'#a6815c' },
  courtyard: { land:'#82917b', road:'#b7ad9a', edge:'#6e7461', line:'#eadfc5', grass:'#95a187' },
} as const;

/** Fixed diagonal orthographic projection and camera follow. Canvas has no gameplay state. */
export class RallyRenderer {
  private center:Point|null=null;
  private readonly images = new Map<string,HTMLImageElement>();
  constructor(private readonly canvas:HTMLCanvasElement,private readonly asset:(id:string)=>string){}
  reset():void {this.center=null}
  dispose():void {this.images.clear();this.center=null}
  private image(id:string|undefined):HTMLImageElement|null{
    if(!id)return null;
    let img=this.images.get(id);
    if(!img){img=new Image();img.src=this.asset(id);this.images.set(id,img)}
    return img.complete&&img.naturalWidth>0?img:null;
  }
  draw(track:Track,state:RaceState,reduced:boolean):void {
    const canvas=this.canvas, rect=canvas.getBoundingClientRect();
    const w=rect.width,h=rect.height;if(w<2||h<2)return;
    const dpr=Math.min(devicePixelRatio||1,reduced?1:1.75);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    const g=canvas.getContext('2d'); if(!g)return;
    g.setTransform(dpr,0,0,dpr,0,0);
    const cfg=track.config,theme=THEMES[cfg.theme??'garden'];
    const scale=Math.max(6,Math.min(w/27,h/19,30));
    const me=state.cars[0],focus=project({x:me.x+me.vx*.6,y:me.y+me.vy*.6});
    this.center = !this.center||reduced?project(me):{x:this.center.x+(focus.x-this.center.x)*.13,y:this.center.y+(focus.y-this.center.y)*.13};
    const center=this.center;
    const screen=(p:Point,z=0):Point=>{const q=project(p,z);return {x:(q.x-center.x)*scale+w/2,y:(q.y-center.y)*scale+h/2}};
    const visible=(p:Point,r:number):boolean=>p.x>-r&&p.y>-r&&p.x<w+r&&p.y<h+r;
    const world=():void=>{
      g.setTransform(dpr*scale*COS,dpr*scale*TILT*SIN,dpr*scale*-SIN,dpr*scale*TILT*COS,dpr*(w/2-center.x*scale),dpr*(h/2-center.y*scale));
    };
    g.fillStyle=theme.land;g.fillRect(0,0,w,h);
    world();
    g.fillStyle=theme.grass;g.fillRect(0,0,cfg.width,cfg.height);
    const bg=this.image(cfg.background);if(bg){g.drawImage(bg,0,0,cfg.width,cfg.height)}
    else if(!reduced){
      g.strokeStyle=theme.land;g.lineWidth=.11;
      for(let x=0;x<=cfg.width;x+=4){g.beginPath();g.moveTo(x,0);g.lineTo(x,cfg.height);g.stroke()}
      for(let y=0;y<=cfg.height;y+=4){g.beginPath();g.moveTo(0,y);g.lineTo(cfg.width,y);g.stroke()}
    }
    const route=()=>{g.beginPath();g.moveTo(track.points[0].x,track.points[0].y);for(const p of track.points.slice(1))g.lineTo(p.x,p.y);g.closePath()};
    g.lineJoin='round';g.lineCap='round';route();g.lineWidth=cfg.road_width+3.4;g.strokeStyle=theme.edge;g.stroke();
    route();g.lineWidth=cfg.road_width;g.strokeStyle=theme.road;g.stroke();
    route();g.lineWidth=.11;g.strokeStyle=theme.line;g.setLineDash([1.2,1.4]);g.stroke();g.setLineDash([]);
    for(const [i,gate] of track.gates.entries())this.gate(g,gate,cfg.road_width,i===me.crossed%track.gates.length,i===0);
    for(const ramp of cfg.ramps??[]){
      g.fillStyle='#bd8539';g.strokeStyle='#e7c371';g.lineWidth=.15;g.beginPath();g.arc(ramp.x,ramp.y,ramp.radius,0,Math.PI*2);g.fill();g.stroke();
      g.fillStyle='#fff4c9';g.font='1.3px sans-serif';g.textAlign='center';g.fillText('▲',ramp.x,ramp.y+.45);
    }
    g.setTransform(dpr,0,0,dpr,0,0);
    const actors:{y:number;draw:()=>void}[]=[];
    for(const o of cfg.obstacles??[]){
      const p=screen(o),r=o.radius*scale;
      if(!visible(p,r+scale*4))continue;
      actors.push({y:p.y,draw:()=>{
        const active=hazardActive(o,state.ticks),img=this.image(o.sprite);
        g.save();g.globalAlpha=active?1:.45;
        g.fillStyle='#25302c55';g.beginPath();g.ellipse(p.x,p.y,r,r*.62,0,0,Math.PI*2);g.fill();
        if(img)g.drawImage(img,p.x-r,p.y-r-o.height*scale,r*2,r*2+o.height*scale);
        else{g.fillStyle=active?'#ba623e':'#d6b77c';g.strokeStyle='#513e32';g.lineWidth=2;g.beginPath();g.ellipse(p.x,p.y-o.height*scale*.3,r,r*.68,0,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#f9eabc';g.font='bold 14px sans-serif';g.textAlign='center';g.fillText(active?'!':'○',p.x,p.y-o.height*scale*.3+5)}
        g.restore();
      }});
    }
    for(const prop of cfg.scenery??[]){
      const img=this.image(prop.sprite), p=screen(prop),size=prop.size*scale;
      if(img&&visible(p,size))actors.push({y:p.y,draw:()=>g.drawImage(img,p.x-size/2,p.y-size,size,size)});
    }
    state.cars.forEach((car,i)=>{
      const p=screen(car),v=carVehicle(cfg,state,i);
      if(visible(p,scale*4))actors.push({y:p.y,draw:()=>this.car(g,car,v,p,screen(car,car.z),scale,i===0)});
    });
    actors.sort((a,b)=>a.y-b.y).forEach(item=>item.draw());
    // Next checkpoint arrow remains readable even when the camera does not show the next bend.
    const dest=screen(track.gates[me.crossed%track.gates.length].center);
    if(!visible(dest,0)){
      const dx=dest.x-w/2,dy=dest.y-h/2,ratio=Math.min((w/2-22)/(Math.abs(dx)||1),(h/2-22)/(Math.abs(dy)||1));
      g.save();g.translate(w/2+dx*ratio,h/2+dy*ratio);g.rotate(Math.atan2(dy,dx));g.fillStyle='#ffdd75';g.strokeStyle='#162d33';g.lineWidth=2;
      g.beginPath();g.moveTo(11,0);g.lineTo(-8,-8);g.lineTo(-8,8);g.closePath();g.fill();g.stroke();g.restore();
    }
    this.miniMap(g,track,state,w,h);
  }
  private gate(g:CanvasRenderingContext2D,gate:Gate,road:number,expected:boolean,start:boolean):void{
    const {center:p,direction:d}=gate, side={x:-d.y,y:d.x};
    g.strokeStyle=expected?'#fff46a':start?'#fff':'#fff9';g.lineWidth=expected?.36:.16;g.setLineDash(start?[.5,.4]:[]);
    g.beginPath();g.moveTo(p.x-side.x*road/2,p.y-side.y*road/2);g.lineTo(p.x+side.x*road/2,p.y+side.y*road/2);g.stroke();g.setLineDash([]);
    if(expected){
      g.fillStyle='#fff46a';g.beginPath();g.moveTo(p.x+d.x*.65,p.y+d.y*.65);g.lineTo(p.x-d.x*.6+side.x*.55,p.y-d.y*.6+side.y*.55);g.lineTo(p.x-d.x*.6-side.x*.55,p.y-d.y*.6-side.y*.55);g.closePath();g.fill();
    }
  }
  private car(g:CanvasRenderingContext2D,car:Car,v:Vehicle,p:Point,raised:Point,s:number,player:boolean):void{
    const size=s*.8;g.save();
    g.fillStyle='#1d282866';g.beginPath();g.ellipse(p.x,p.y,size,size*.6,0,0,Math.PI*2);g.fill();
    const heading=project({x:Math.cos(car.angle),y:Math.sin(car.angle)}),a=Math.atan2(heading.y,heading.x);
    g.translate(raised.x,raised.y);g.rotate(a);
    const image=this.image(v.sprite);
    if(image)g.drawImage(image,-size*1.35,-size,size*2.7,size*2);
    else{
      g.fillStyle='#20272a';for(const x of [-.65,.45])for(const y of [-.65,.46])g.fillRect(x*size,y*size,.44*size,.25*size);
      g.fillStyle=v.color;g.strokeStyle=player?'#fff4bf':'#293031';g.lineWidth=player?2.5:1.4;
      g.beginPath();g.roundRect(-size,-size*.47,size*2,size*.94,size*.2);g.fill();g.stroke();
      g.fillStyle='#72afbb';g.fillRect(-size*.3,-size*.35,size*.66,size*.7);g.fillStyle='#f8edd0';g.fillRect(size*.8,-size*.36,size*.12,size*.22);g.fillRect(size*.8,size*.14,size*.12,size*.22);
    }
    g.restore();
    if(player){g.fillStyle='#fff46a';g.beginPath();g.moveTo(raised.x,raised.y-size*1.1);g.lineTo(raised.x-4,raised.y-size*1.55);g.lineTo(raised.x+4,raised.y-size*1.55);g.fill();}
  }
  private miniMap(g:CanvasRenderingContext2D,track:Track,state:RaceState,w:number,h:number):void{
    const width=Math.min(120,w*.26),height=Math.min(92,h*.25),s=Math.min((width-12)/track.config.width,(height-12)/track.config.height), left=w-width-8,top=8;
    g.fillStyle='#182a30d9';g.beginPath();g.roundRect(left,top,width,height,7);g.fill();
    const lx=left+(width-track.config.width*s)/2,ly=top+(height-track.config.height*s)/2;
    g.strokeStyle='#d2c8a9';g.lineWidth=2;g.beginPath();track.points.forEach((p,i)=>i===0?g.moveTo(lx+p.x*s,ly+p.y*s):g.lineTo(lx+p.x*s,ly+p.y*s));g.closePath();g.stroke();
    state.cars.forEach((c,i)=>{g.fillStyle=i===0?'#fff46a':'#77c9d4';g.beginPath();g.arc(lx+c.x*s,ly+c.y*s,i===0?3.5:2.5,0,Math.PI*2);g.fill()});
  }
}
