import {RallyMaterialCache} from './rally-materials';
import { Car, carVehicle, Gate, hazardActive, Point, RaceState, surfaceAt, Track, trackDistance, Vehicle } from './rally.rules';
import { dioramaProps, DioramaProp, drawDioramaProp, drawSurface, drawTerrain } from './rally-diorama';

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
  private zoom=0;
  private lastTick=-1;
  private track:Track|null=null;
  private props:readonly DioramaProp[]=[];
  private previous:readonly Car[]=[];
  private readonly wheels:number[]=[];
  private trails:{a:Point;b:Point;tick:number;color:string}[]=[];
  private readonly images = new Map<string,HTMLImageElement>();
  private readonly materials=new RallyMaterialCache();
  constructor(private readonly canvas:HTMLCanvasElement,private readonly asset:(id:string)=>string){}
  reset():void {this.center=null;this.zoom=0;this.lastTick=-1;this.previous=[];this.wheels.length=0;this.trails=[]}
  dispose():void {this.materials.clear();this.images.clear();this.reset();this.props=[];this.track=null}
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
    const resized=canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr);
    if(resized){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    const g=canvas.getContext('2d'); if(!g)return;
    g.setTransform(dpr,0,0,dpr,0,0);
    const cfg=track.config,theme=THEMES[cfg.theme??'garden'];
    if(this.track!==track){this.track=track;this.props=dioramaProps(track);this.materials.clear();this.reset()}
    if(state.ticks<this.lastTick)this.reset();
    const advance=this.lastTick<0?1:Math.max(0,state.ticks-this.lastTick),delta=Math.min(8,advance);
    const me=state.cars[0],speed=Math.hypot(me.vx,me.vy),base=Math.max(6,Math.min(w/27,h/19,30));
    const focus=reduced?project(me):project({x:me.x+me.vx*.70,y:me.y+me.vy*.70});
    const weight=reduced?1:1-Math.exp(-delta*.14);
    const targetScale=base*(reduced?1:1-Math.min(.14,speed*.007));
    this.zoom=!this.zoom||resized?targetScale:this.zoom+(targetScale-this.zoom)*weight;
    const scale=this.zoom;
    this.center = !this.center?project(me):{x:this.center.x+(focus.x-this.center.x)*weight,y:this.center.y+(focus.y-this.center.y)*weight};
    if(advance>0){this.recordMotion(track,state);this.lastTick=state.ticks;}
    const center=this.center;
    const screen=(p:Point,z=0):Point=>{const q=project(p,z);return {x:(q.x-center.x)*scale+w/2,y:(q.y-center.y)*scale+h/2}};
    const visible=(p:Point,r:number):boolean=>p.x>-r&&p.y>-r&&p.x<w+r&&p.y<h+r;
    const world=():void=>{
      g.setTransform(dpr*scale*COS,dpr*scale*TILT*SIN,dpr*scale*-SIN,dpr*scale*TILT*COS,dpr*(w/2-center.x*scale),dpr*(h/2-center.y*scale));
    };
    g.fillStyle=theme.land;g.fillRect(0,0,w,h);
    world();
    g.fillStyle=theme.grass;g.fillRect(0,0,cfg.width,cfg.height);
    const texture=(material:typeof cfg.road_texture)=>this.materials.pattern(g,material,id=>this.image(id));
    const bg=this.image(cfg.background),groundMaterial=texture(cfg.ground_texture);
    if(bg){g.drawImage(bg,0,0,cfg.width,cfg.height)}
    else if(groundMaterial){g.fillStyle=groundMaterial;g.fillRect(0,0,cfg.width,cfg.height);}
    else if(!reduced)drawTerrain(g,track,me);
    const route=()=>{g.beginPath();g.moveTo(track.points[0].x,track.points[0].y);for(const p of track.points.slice(1))g.lineTo(p.x,p.y);g.closePath()};
    const natural=cfg.edge_style==='natural'||cfg.edge_style===undefined&&!!(cfg.ground_texture||cfg.road_texture||cfg.edge_texture||cfg.ramp_texture);
    const marking=cfg.lane_markings??(natural?'subtle':'classic');
    const offsetRoute=(offset:number):void=>{
      g.beginPath();track.points.forEach((point,i)=>{
        const a=track.gates[(i+track.gates.length-1)%track.gates.length].direction,b=track.gates[i].direction;
        const dx=a.x+b.x,dy=a.y+b.y,len=Math.hypot(dx,dy)||1;
        // A bounded miter keeps ruts and assist guides beside the actual
        // centreline at turns, without widening the physical road.
        const nx=-dy/len,ny=dx/len,alignment=Math.abs(nx*(-b.y)+ny*b.x),miter=natural?Math.min(1.65,1/Math.max(.35,alignment)):1;
        const x=point.x+nx*offset*miter,y=point.y+ny*offset*miter;
        if(i)g.lineTo(x,y);else g.moveTo(x,y);
      });g.closePath();
    };
    g.lineJoin='round';g.lineCap='round';
    if(natural){
      // Soft earthen shoulder shadow and worn boundary, not a plastic curb.
      g.save();g.translate(.16,.27);route();g.lineWidth=cfg.road_width+3.5;g.strokeStyle='#2d302a45';g.stroke();g.restore();
      route();g.lineWidth=cfg.road_width+2.9;g.strokeStyle=theme.edge;g.stroke();
      const shoulder=texture(cfg.edge_texture);if(shoulder){route();g.lineWidth=cfg.road_width+2.9;g.strokeStyle=shoulder;g.stroke();}
      route();g.lineWidth=cfg.road_width+.48;g.strokeStyle='#40342148';g.stroke();
    }else{
      route();g.lineWidth=cfg.road_width+3.4;g.strokeStyle=texture(cfg.edge_texture)??theme.edge;g.stroke();
      route();g.lineWidth=cfg.road_width+1;g.strokeStyle='#f1d8b0';g.stroke();
      route();g.strokeStyle='#ba7359';g.setLineDash([1.2,1.2]);g.stroke();g.setLineDash([]);
    }
    route();g.lineWidth=cfg.road_width;g.strokeStyle=theme.road;g.stroke();
    const roadMaterial=texture(cfg.road_texture);if(roadMaterial){route();g.strokeStyle=roadMaterial;g.stroke();}
    if(natural){
      // Baked-looking subtle compaction strips live in physical world space;
      // transient tyre trails below are still driven exclusively by motion.
      for(const sign of [-1,1]){
        offsetRoute(sign*cfg.road_width*.24);g.lineWidth=.46;g.strokeStyle='#40342022';g.stroke();
        offsetRoute(sign*cfg.road_width*.24+.13);g.lineWidth=.10;g.strokeStyle='#fff0c51c';g.stroke();
      }
    }
    for(const zone of cfg.surface_zones??[])drawSurface(g,zone);
    if(state.assistLane!==undefined){
      // The visible corridor is divided into three lanes, not a sensor or tap-to-teleport overlay.
      for(const offset of [-cfg.road_width/6,cfg.road_width/6]){
        offsetRoute(offset);g.lineWidth=.12;g.strokeStyle=natural?'#fff5cfb5':'#fff0c8';g.setLineDash([1.2,1.4]);g.stroke();
      }
      offsetRoute((state.assistLane-1)*cfg.road_width/3);g.lineWidth=.18;g.strokeStyle='#8de8d9';g.setLineDash([.48,1.2]);g.stroke();g.setLineDash([]);
    }else if(marking!=='none'){
      route();g.lineWidth=marking==='subtle'?.075:.11;g.strokeStyle=marking==='subtle'?'#f5e3bb65':theme.line;g.setLineDash(marking==='subtle'?[.75,2.1]:[1.2,1.4]);g.stroke();g.setLineDash([]);
    }
    for(const [i,gate] of track.gates.entries())this.gate(g,gate,cfg.road_width,i===me.crossed%track.gates.length,i===0);
    for(const ramp of cfg.ramps??[]){
      const gate=track.gates.reduce((a,b)=>Math.hypot(a.center.x-ramp.x,a.center.y-ramp.y)<Math.hypot(b.center.x-ramp.x,b.center.y-ramp.y)?a:b);
      const r=ramp.radius;g.save();g.translate(ramp.x,ramp.y);g.rotate(Math.atan2(gate.direction.y,gate.direction.x));
      const rampMaterial=texture(cfg.ramp_texture);
      if(natural||cfg.ramp_texture){g.fillStyle='#30292044';g.fillRect(-r+.14,-r*.70,r*2,r*1.55);}
      g.fillStyle=natural?'#685139':'#845827';g.fillRect(-r,-r*.76,r*2,r*1.52);
      const gradient=g.createLinearGradient(-r,0,r,0);gradient.addColorStop(0,rampMaterial?'#fff4cd20':'#e0b56d');gradient.addColorStop(1,rampMaterial?'#49321c65':'#ae713c');
      if(rampMaterial){g.fillStyle=rampMaterial;g.fillRect(-r+.07,-r*.70,r*1.94,r*1.40);}
      g.fillStyle=gradient;g.fillRect(-r+.07,-r*.70,r*1.94,r*1.40);
      for(let row=-1;row<=1;row++){g.strokeStyle=natural||rampMaterial?'#fff2c4a0':'#fff2c4';g.lineWidth=natural?.11:.15;g.beginPath();g.moveTo(row*r*.49-r*.22,-r*.38);g.lineTo(row*r*.49+r*.18,0);g.lineTo(row*r*.49-r*.22,r*.38);g.stroke()}
      g.restore();
    }
    g.setTransform(dpr,0,0,dpr,0,0);
    if(!reduced)for(const trace of this.trails){
      const a=screen(trace.a),b=screen(trace.b),alpha=Math.max(0,1-(state.ticks-trace.tick)/180);
      if(alpha<=0)continue;g.save();g.globalAlpha=alpha*.48;g.lineWidth=Math.max(1,scale*.075);g.strokeStyle=trace.color;g.lineCap='round';g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.restore();
    }
    const actors:{y:number;draw:()=>void}[]=[];
    for(const prop of this.props){
      const p=screen(prop),size=prop.size*scale;
      if(visible(p,size))actors.push({y:p.y,draw:()=>drawDioramaProp(g,prop,p.x,p.y,scale,cfg.theme)});
    }
    for(const o of cfg.obstacles??[]){
      const p=screen(o),r=o.radius*scale;
      if(!visible(p,r+scale*4))continue;
      actors.push({y:p.y,draw:()=>{
        const active=hazardActive(o,state.ticks),img=this.image(o.sprite);
        g.save();g.globalAlpha=active?1:.45;
        g.fillStyle='#25302c55';g.beginPath();g.ellipse(p.x,p.y,r,r*.62,0,0,Math.PI*2);g.fill();
        if(img)g.drawImage(img,p.x-r,p.y-r-o.height*scale,r*2,r*2+o.height*scale);
        else{g.fillStyle=active?'#ba623e':'#d6b77c';g.strokeStyle='#513e32';g.lineWidth=2;g.beginPath();g.ellipse(p.x,p.y-o.height*scale*.3,r,r*.68,0,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#f9eabc';g.font='bold 14px sans-serif';g.textAlign='center';g.fillText(active?'!':'○',p.x,p.y-o.height*scale*.3+5)}
        if(o.period!==undefined){
          const phase=(state.ticks+(o.phase??0))%o.period;
          g.globalAlpha=1;g.strokeStyle=active?'#faab74':'#b0e8c1';g.lineWidth=Math.max(2,r*.07);
          g.beginPath();g.arc(p.x,p.y,r*1.12,-Math.PI/2,-Math.PI/2+Math.PI*2*phase/o.period);g.stroke();
        }
        g.restore();
      }});
    }
    for(const prop of cfg.scenery??[]){
      const img=this.image(prop.sprite), p=screen(prop),size=prop.size*scale;
      if(img&&visible(p,size))actors.push({y:p.y,draw:()=>{
        if(natural){g.save();g.fillStyle='#252c2340';g.beginPath();g.ellipse(p.x+size*.06,p.y+size*.025,size*.29,size*.105,0,0,Math.PI*2);g.fill();g.restore();}
        g.drawImage(img,p.x-size/2,p.y-size,size,size);
      }});
    }
    state.cars.forEach((car,i)=>{
      const p=screen(car),v=carVehicle(cfg,state,i);
      if(visible(p,scale*4))actors.push({y:p.y,draw:()=>this.car(g,car,v,p,screen(car,car.z),scale,i===0,this.wheels[i]??0,reduced)});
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
  private car(g:CanvasRenderingContext2D,car:Car,v:Vehicle,p:Point,raised:Point,s:number,player:boolean,rotation:number,reduced:boolean):void{
    const size=s*.8;g.save();
    g.fillStyle='#1d282866';g.beginPath();g.ellipse(p.x,p.y,size,size*.6,0,0,Math.PI*2);g.fill();
    const heading=project({x:Math.cos(car.angle),y:Math.sin(car.angle)}),a=Math.atan2(heading.y,heading.x);
    g.translate(raised.x,raised.y);g.rotate(a);
    const image=this.image(v.sprite);
    if(image)g.drawImage(image,-size*1.35,-size,size*2.7,size*2);
    else{
      for(const dx of [-.67,.43])for(const dy of [-.66,.47]){
        const treadX=dx*size,treadY=dy*size;g.fillStyle='#1b2428';g.fillRect(treadX,treadY,.48*size,.28*size);
        g.fillStyle='#718080';
        for(let tread=0;tread<3;tread++){
          const phase=((tread/3+rotation)%1+1)%1;
          g.fillRect(treadX+phase*.40*size,treadY+.02*size,.055*size,.24*size);
        }
      }
      g.fillStyle=v.color;g.strokeStyle=player?'#fff4bf':'#293031';g.lineWidth=player?2.5:1.4;
      g.beginPath();g.roundRect(-size,-size*.47,size*2,size*.94,size*.2);g.fill();g.stroke();
      g.fillStyle='#72afbb';g.fillRect(-size*.3,-size*.35,size*.66,size*.7);
      g.fillStyle='#d4e5e1';g.fillRect(size*.20,-size*.33,size*.08,size*.66);
      g.fillStyle='#f8edd0';g.fillRect(size*.8,-size*.36,size*.12,size*.22);g.fillRect(size*.8,size*.14,size*.12,size*.22);
    }
    g.restore();
    if(car.hit>0&&!reduced){
      const fade=car.hit/30;g.save();g.globalAlpha=fade;g.strokeStyle='#ffd992';g.lineWidth=2;
      for(let i=0;i<5;i++){const a=i/5*Math.PI*2,dx=Math.cos(a),dy=Math.sin(a);
        g.beginPath();g.moveTo(raised.x+dx*size,raised.y+dy*size);g.lineTo(raised.x+dx*size*(1.9-fade*.35),raised.y+dy*size*(1.9-fade*.35));g.stroke();}
      g.restore();
    }
    if(player){g.fillStyle='#fff46a';g.beginPath();g.moveTo(raised.x,raised.y-size*1.1);g.lineTo(raised.x-4,raised.y-size*1.55);g.lineTo(raised.x+4,raised.y-size*1.55);g.fill();}
  }
  private recordMotion(track:Track,state:RaceState):void{
    state.cars.forEach((car,i)=>{
      const before=this.previous[i];if(!before){this.wheels[i]=0;return;}
      this.wheels[i]=((this.wheels[i]??0)+Math.hypot(car.x-before.x,car.y-before.y)*2.3)%1;
      const slip=Math.abs(-car.vx*Math.sin(car.angle)+car.vy*Math.cos(car.angle));
      const off=trackDistance(track,car)>track.config.road_width/2||surfaceAt(track,car)==='mud';
      if(car.z>.09||before.z>.09||Math.hypot(car.vx,car.vy)<2||(!off&&slip<1.6))return;
      for(const side of [-1,1]){
        const point=(c:Car)=>({x:c.x-Math.cos(c.angle)*.48-Math.sin(c.angle)*side*.31,y:c.y-Math.sin(c.angle)*.48+Math.cos(c.angle)*side*.31});
        this.trails.push({a:point(before),b:point(car),tick:state.ticks,color:off?'#a48b67':'#344340'});
      }
    });
    this.previous=state.cars;this.trails=this.trails.filter(t=>state.ticks-t.tick<180).slice(-180);
  }
  private miniMap(g:CanvasRenderingContext2D,track:Track,state:RaceState,w:number,h:number):void{
    const width=Math.min(120,w*.26),height=Math.min(92,h*.25),s=Math.min((width-12)/track.config.width,(height-12)/track.config.height), left=w-width-8,top=8;
    g.fillStyle='#182a30d9';g.beginPath();g.roundRect(left,top,width,height,7);g.fill();
    const lx=left+(width-track.config.width*s)/2,ly=top+(height-track.config.height*s)/2;
    g.strokeStyle='#d2c8a9';g.lineWidth=2;g.beginPath();track.points.forEach((p,i)=>i===0?g.moveTo(lx+p.x*s,ly+p.y*s):g.lineTo(lx+p.x*s,ly+p.y*s));g.closePath();g.stroke();
    state.cars.forEach((c,i)=>{g.fillStyle=i===0?'#fff46a':'#77c9d4';g.beginPath();g.arc(lx+c.x*s,ly+c.y*s,i===0?3.5:2.5,0,Math.PI*2);g.fill()});
  }
}
