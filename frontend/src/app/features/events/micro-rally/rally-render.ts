import {materialTimbre,type PhysicsCue} from '../../../services/physics/contact-feedback';
import {rigidRallyVisual,rigidWheelDimensions,type RigidCarVisual} from './rally-physics';
import {RallyMaterialCache} from './rally-materials';
import {clampCourseCamera,courseViewport,courseArtFits,drawCourseArt,drawCoursePeriphery,RallyDetailTiles,RallySpriteBounds,rallyStrutDrawSize,rallyWheelPlane} from './rally-art';
import { arcadeActive, pickupReady, Car, carVehicle, CAR_BODY_LENGTH, CAR_BODY_WIDTH, Gate, hazardActive, Point, RaceState, surfaceAt, Track, trackDistance, Vehicle } from './rally.rules';
import { dioramaProps, DioramaProp, drawDioramaProp, drawSurface, drawTerrain } from './rally-diorama';

const ANGLE = Math.PI / 6;
const COS = Math.cos(ANGLE), SIN = Math.sin(ANGLE), TILT = .72;
const project = (p:Point,z=0):Point => ({x:COS*p.x-SIN*p.y,y:TILT*(SIN*p.x+COS*p.y)-z*.85});
const unproject=(p:Point):Point=>({x:COS*p.x+SIN*p.y/TILT,y:-SIN*p.x+COS*p.y/TILT});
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
  private contactParticles:{cue:PhysicsCue;tick:number}[]=[];
  physicsFeedback(cues:readonly PhysicsCue[],tick:number):void{this.contactParticles=this.contactParticles.filter(p=>tick>=p.tick&&tick-p.tick<18);this.contactParticles.push(...cues.filter(c=>c.point).map(cue=>({cue,tick})));this.contactParticles=this.contactParticles.slice(-8);}
  private trails:{a:Point;b:Point;tick:number;color:string}[]=[];
  private readonly images = new Map<string,{image:HTMLImageElement;attempts:number;started:number}>();
  private readonly materials=new RallyMaterialCache();
  private readonly spriteBounds=new RallySpriteBounds();
  private readonly baseTiles=new RallyDetailTiles();
  private readonly detailTiles=new RallyDetailTiles();
  constructor(private readonly canvas:HTMLCanvasElement,private readonly asset:(id:string)=>string){}
  reset():void {this.center=null;this.zoom=0;this.lastTick=-1;this.previous=[];this.wheels.length=0;this.trails=[];this.contactParticles=[]}
  dispose():void {this.materials.clear();this.images.clear();this.baseTiles.clear();this.detailTiles.clear();this.reset();this.props=[];this.track=null}
  private image(id:string|undefined):HTMLImageElement|null{
    if(!id)return null;
    // URLs are release-scoped. A temporary media error must not poison the
    // renderer for the rest of the session or for a later release.
    const url=this.asset(id),now=performance.now();let entry=this.images.get(url);
    if(!entry||entry.image.complete&&entry.image.naturalWidth===0&&entry.attempts<3&&now-entry.started>1000*entry.attempts){
      const image=new Image();entry={image,attempts:(entry?.attempts??0)+1,started:now};
      this.images.set(url,entry);image.src=url;
    }
    return entry.image.complete&&entry.image.naturalWidth>0?entry.image:null;
  }
  draw(track:Track,state:RaceState,reduced:boolean):void {
    const canvas=this.canvas, rect=canvas.getBoundingClientRect();
    const w=rect.width,h=rect.height;if(w<2||h<2)return;
    const dpr=Math.min(devicePixelRatio||1,reduced?1:1.75);
    const resized=canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr);
    if(resized){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
    const g=canvas.getContext('2d'); if(!g)return;
    g.setTransform(dpr,0,0,dpr,0,0);
    const rigid=rigidRallyVisual(state);
    const cfg=track.config,theme=THEMES[cfg.theme??'garden'];
    if(this.track!==track){this.track=track;this.props=dioramaProps(track);this.materials.clear();this.baseTiles.clear();this.detailTiles.clear();this.reset()}
    if(state.ticks<this.lastTick)this.reset();
    const advance=this.lastTick<0?1:Math.max(0,state.ticks-this.lastTick),delta=Math.min(8,advance);
    const me=state.cars[0],speed=Math.hypot(me.vx,me.vy),base=Math.max(8,Math.min(w/23,h/14.5,38));
    const playerPosition=project(me),look=project({x:me.vx*.84,y:me.vy*.84});
    // Keep a useful forward view without pushing the car against a narrow mobile edge.
    const focus=reduced?playerPosition:{x:playerPosition.x+Math.max(-w*.24/base,Math.min(w*.24/base,look.x)),y:playerPosition.y+Math.max(-h*.22/base,Math.min(h*.22/base,look.y))};
    const weight=reduced?1:1-Math.exp(-delta*.14);
    const targetScale=base*(reduced?1:1-Math.min(.12,speed*.006));
    this.zoom=!this.zoom||resized?targetScale:this.zoom+(targetScale-this.zoom)*weight;
    const scale=this.zoom;
    const bg=this.image(cfg.background);
    const courseArt=!!bg&&cfg.background_mode==='course'&&courseArtFits(cfg.width,cfg.height,bg.naturalWidth,bg.naturalHeight);
    this.center = !this.center?project(me):{x:this.center.x+(focus.x-this.center.x)*weight,y:this.center.y+(focus.y-this.center.y)*weight};
    if(courseArt)this.center=clampCourseCamera(this.center,me,cfg.width,cfg.height,w,h,scale,project,unproject);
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
    const groundMaterial=texture(cfg.ground_texture);
    // The projected world rectangle no longer ends in a large, flat background
    // at a bend. Continue the same physical raster outside the playable border.
    if(groundMaterial){const margin=Math.ceil(Math.hypot(w,h)/scale/TILT)+4;g.fillStyle=groundMaterial;g.fillRect(-margin,-margin,cfg.width+2*margin,cfg.height+2*margin);}
    if(courseArt&&bg){
      const mirror=!!cfg.background_mirror_x,desktop=w>=900&&typeof matchMedia==='function'&&matchMedia('(hover: hover) and (pointer: fine)').matches;
      drawCoursePeriphery(g,bg,cfg.width,cfg.height,mirror,courseViewport(center,w,h,scale,unproject));
      drawCourseArt(g,bg,cfg.width,cfg.height,mirror);
      const baseDensity=this.baseTiles.draw(g,cfg.background_base_tiles,cfg.width,cfg.height,mirror,
        screen,w,h,dpr*scale,bg.naturalWidth,this.asset,true,reduced?2:desktop?6:4,reduced?0:1);
      const tiledBase=!!cfg.background_base_tiles?.length;
      this.detailTiles.draw(g,cfg.background_detail_tiles,cfg.width,cfg.height,mirror,
        screen,w,h,dpr*scale,tiledBase?Math.max(bg.naturalWidth,baseDensity*cfg.width):bg.naturalWidth,this.asset,
        !reduced&&desktop&&(!tiledBase||baseDensity>0));
    }
    else{
      this.baseTiles.clear();this.detailTiles.clear();
      if(bg&&cfg.background_mode!=='course')g.drawImage(bg,0,0,cfg.width,cfg.height);
      else if(!groundMaterial&&!reduced)drawTerrain(g,track,me);
    }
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
    if(!courseArt){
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
    }
    for(const zone of cfg.surface_zones??[])drawSurface(g,zone);
    if(state.assistLane!==undefined){
      // A restrained local guidance line, rather than a highway painted over
      // the miniature world. The three logical assist lanes are unchanged.
      g.save();g.beginPath();g.arc(me.x,me.y,8.5,0,Math.PI*2);g.clip();
      offsetRoute((state.assistLane-1)*cfg.road_width/3);g.lineWidth=.10;g.strokeStyle=courseArt?'#d5fff29a':'#8de8d9';
      g.setLineDash([.5,1.3]);g.stroke();g.restore();
    }else if(!courseArt&&marking!=='none'){
      route();g.lineWidth=marking==='subtle'?.055:.085;g.strokeStyle=marking==='subtle'?'#f5e3bb55':theme.line;
      g.setLineDash(marking==='subtle'?[.75,2.1]:[1.2,1.4]);g.stroke();g.setLineDash([]);
    }
    // Hidden logical checkpoints remain on the minimap. Only the actual
    // start/finish line is painted in the world; no yellow target across the road.
    this.gate(g,track.gates[0],cfg.road_width);
    for(const ramp of cfg.ramps??[]){
      const gate=track.gates.reduce((a,b)=>Math.hypot(a.center.x-ramp.x,a.center.y-ramp.y)<Math.hypot(b.center.x-ramp.x,b.center.y-ramp.y)?a:b);
      const r=ramp.radius;g.save();g.translate(ramp.x,ramp.y);g.rotate(Math.atan2(gate.direction.y,gate.direction.x));
      const rampArt=this.image(ramp.sprite);
      if(rampArt){
        // Registered overhead asset: uphill end to +X, same world
        // transform as the physical ramp, no vector arrows on top.
        const bounds=this.spriteBounds.of(rampArt),fit=Math.min(2*r/bounds.w,1.52*r/bounds.h);
        const w=bounds.w*fit,h=bounds.h*fit;
        g.drawImage(rampArt,bounds.x,bounds.y,bounds.w,bounds.h,-w/2,-h/2,w,h);
      }else{
        const rampMaterial=texture(cfg.ramp_texture);
        if(natural||cfg.ramp_texture){g.fillStyle='#30292044';g.fillRect(-r+.14,-r*.70,r*2,r*1.55);}
        g.fillStyle=natural?'#685139':'#845827';g.fillRect(-r,-r*.76,r*2,r*1.52);
        const gradient=g.createLinearGradient(-r,0,r,0);gradient.addColorStop(0,rampMaterial?'#fff4cd20':'#e0b56d');gradient.addColorStop(1,rampMaterial?'#49321c65':'#ae713c');
        if(rampMaterial){g.fillStyle=rampMaterial;g.fillRect(-r+.07,-r*.70,r*1.94,r*1.40);}
        g.fillStyle=gradient;g.fillRect(-r+.07,-r*.70,r*1.94,r*1.40);
        g.strokeStyle='#49321c55';g.lineWidth=.065;
        for(let row=-2;row<=2;row++){g.beginPath();g.moveTo(row*r*.36,-r*.66);g.lineTo(row*r*.36,r*.66);g.stroke();}
      }
      g.restore();
    }
    // The true elevation and its overhead art share the exact same circular
    // world footprint. Clip alpha bleed; use a signed relief fallback while
    // the authored raster loads, never a surprise invisible road defect.
    for(const patch of cfg.terrain_patches??[]){
      const r=patch.radius;g.save();g.translate(patch.x,patch.y);
      g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.clip();
      const art=this.image(patch.sprite);
      if(art){const b=this.spriteBounds.of(art);g.drawImage(art,b.x,b.y,b.w,b.h,-r,-r,r*2,r*2);}
      else{const shade=g.createRadialGradient(0,0,0,0,0,r);
        shade.addColorStop(0,patch.height<0?'#372b225e':'#c3a97a8c');shade.addColorStop(.64,patch.height<0?'#543c2450':'#a1896655');shade.addColorStop(1,'#513a2500');
        g.fillStyle=shade;g.fillRect(-r,-r,r*2,r*2);}
      g.restore();
    }
    g.setTransform(dpr,0,0,dpr,0,0);
    if(!reduced)for(const trace of this.trails){
      const a=screen(trace.a),b=screen(trace.b),alpha=Math.max(0,1-(state.ticks-trace.tick)/180);
      if(alpha<=0)continue;g.save();g.globalAlpha=alpha*.48;g.lineWidth=Math.max(1,scale*.075);g.strokeStyle=trace.color;g.lineCap='round';g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();g.restore();
    }
    if(!reduced)for(const {cue,tick} of this.contactParticles){
      const age=(state.ticks-tick)/18;if(age<0||age>=1||!cue.point)continue;const p=screen(cue.point);
      g.save();g.fillStyle=materialTimbre(cue.material).color;g.globalAlpha=(1-age)*Math.min(.55,cue.gain+.15);
      for(let i=0;i<4;i++){const a=i*1.57+.4,r=age*scale*.42;g.beginPath();g.arc(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,Math.max(1,scale*.055),0,Math.PI*2);g.fill();}g.restore();
    }
    const actors:{y:number;draw:()=>void}[]=[];
    for(const prop of courseArt?[]:this.props){
      const p=screen(prop),size=prop.size*scale;
      if(visible(p,size))actors.push({y:p.y,draw:()=>drawDioramaProp(g,prop,p.x,p.y,scale,cfg.theme)});
    }
    for(const [index,o] of (cfg.obstacles??[]).entries()){
      const knocked=state.knocked?.find(k=>k.index===index);
      const age=knocked?Math.min(1,Math.max(0,(state.ticks-knocked.tick)/32)):0,ease=1-(1-age)**3;
      const physical=rigid?.obstacles.get(index);
      const position=physical?.position??(knocked?{x:o.x+(knocked.x-o.x)*ease,y:o.y+(knocked.y-o.y)*ease}:o);
      const tilt=physical?.rotation??(knocked?ease*.95*(knocked.x>=o.x?1:-1):0);
      const p=screen(position),r=o.radius*scale;
      if(!visible(p,r+scale*4))continue;
      actors.push({y:p.y,draw:()=>{
        const active=hazardActive(o,state.ticks),img=this.image(o.sprite);
        g.save();g.globalAlpha=active?1:.45;
        g.fillStyle='#25302c55';g.beginPath();g.ellipse(p.x,p.y,r,r*.62,0,0,Math.PI*2);g.fill();
        if(img){const b=this.spriteBounds.of(img),width=r*2.15,height=Math.min(width*b.h/b.w,r*2+o.height*scale);
          g.save();g.translate(p.x,p.y);if(tilt)g.rotate(tilt);g.drawImage(img,b.x,b.y,b.w,b.h,-width/2,r*.45-height,width,height);g.restore();}
        else if(o.soft){g.save();g.translate(p.x,p.y);if(tilt)g.rotate(tilt);g.fillStyle='#ed8343';g.beginPath();g.moveTo(-r*.7,0);g.lineTo(0,-r*1.6);g.lineTo(r*.7,0);g.closePath();g.fill();g.restore();}
        else{g.fillStyle=active?'#ba623e':'#d6b77c';g.strokeStyle='#513e32';g.lineWidth=2;g.beginPath();g.ellipse(p.x,p.y-o.height*scale*.3,r,r*.68,0,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#f9eabc';g.font='bold 14px sans-serif';g.textAlign='center';g.fillText(active?'!':'○',p.x,p.y-o.height*scale*.3+5)}
        if(o.period!==undefined){
          const phase=(state.ticks+(o.phase??0))%o.period;
          g.globalAlpha=1;g.strokeStyle=active?'#faab74':'#b0e8c1';g.lineWidth=Math.max(2,r*.07);
          g.beginPath();g.arc(p.x,p.y,r*1.12,-Math.PI/2,-Math.PI/2+Math.PI*2*phase/o.period);g.stroke();
        }
        g.restore();
      }});
    }
    for(const prop of courseArt?[]:cfg.scenery??[]){
      const img=this.image(prop.sprite), p=screen(prop),size=prop.size*scale;
      if(img&&visible(p,size))actors.push({y:p.y,draw:()=>{
        if(natural){g.save();g.fillStyle='#252c2340';g.beginPath();g.ellipse(p.x+size*.06,p.y+size*.025,size*.29,size*.105,0,0,Math.PI*2);g.fill();g.restore();}
        const b=this.spriteBounds.of(img),width=size*Math.min(1,b.w/b.h),height=size*Math.min(1,b.h/b.w);
        g.drawImage(img,b.x,b.y,b.w,b.h,p.x-width/2,p.y-height,width,height);
      }});
    }
    (cfg.pickups??[]).forEach((pickup,i)=>{
      if(!pickupReady(state,i))return;
      const p=screen(pickup),size=scale*pickup.radius*1.35;
      if(!visible(p,size*2))return;
      actors.push({y:p.y,draw:()=>{
        const img=this.image(pickup.sprite),color=pickup.kind==='boost'?'#ffcd56':pickup.kind==='shield'?'#63e1dd':'#bfa3ff';
        g.save();g.fillStyle=color+'38';g.strokeStyle=color;g.lineWidth=Math.max(2,scale*.06);
        g.beginPath();g.ellipse(p.x,p.y,size*.68,size*.41,0,0,Math.PI*2);g.fill();g.stroke();
        if(img)g.drawImage(img,p.x-size*.64,p.y-size*1.30,size*1.28,size*1.28);
        g.restore();
      }});
    });
    state.cars.forEach((car,i)=>{
      const p=screen(car),v=carVehicle(cfg,state,i);
      if(visible(p,scale*4))actors.push({y:p.y,draw:()=>{
        this.car(g,car,v,p,screen(car,car.z),scale,i===0,this.wheels[i]??0,reduced,rigid?.cars[i]);
        const kind=arcadeActive(state,i,'shield')?'shield':arcadeActive(state,i,'slow')?'slow':arcadeActive(state,i,'boost')?'boost':null;
        if(kind){const color=kind==='shield'?'#63e1dd':kind==='slow'?'#bfa3ff':'#ffcd56';
          g.save();g.strokeStyle=color;g.globalAlpha=.88;g.lineWidth=Math.max(2,scale*.07);
          g.beginPath();g.ellipse(p.x,p.y,scale*1.22,scale*.66,0,0,Math.PI*2);g.stroke();g.restore();}
      }});
    });
    actors.sort((a,b)=>a.y-b.y).forEach(item=>item.draw());
    // Next checkpoint arrow remains readable even when the camera does not show the next bend.
    const dest=screen(track.gates[me.crossed%track.gates.length].center);
    if(!courseArt&&state.assistLane!==undefined&&!visible(dest,0)){
      const dx=dest.x-w/2,dy=dest.y-h/2,ratio=Math.min((w/2-22)/(Math.abs(dx)||1),(h/2-22)/(Math.abs(dy)||1));
      g.save();g.translate(w/2+dx*ratio,h/2+dy*ratio);g.rotate(Math.atan2(dy,dx));g.fillStyle='#ffdd75';g.strokeStyle='#162d33';g.lineWidth=2;
      g.beginPath();g.moveTo(11,0);g.lineTo(-8,-8);g.lineTo(-8,8);g.closePath();g.fill();g.stroke();g.restore();
    }
    this.miniMap(g,track,state,w,h);
    if(cfg.background_mode==='course'&&!courseArt){
      const entry=cfg.background?this.images.get(this.asset(cfg.background)):undefined;
      const failed=!!bg||!!entry&&entry.attempts>=3&&entry.image.complete&&entry.image.naturalWidth===0;
      const label=failed?'Streckenbild nicht verfügbar':'Streckenbild lädt…';
      g.save();g.font='600 12px sans-serif';g.textAlign='left';g.textBaseline='middle';
      const labelWidth=g.measureText(label).width+14;g.fillStyle='#182a30d9';g.fillRect(6,6,labelWidth,24);
      g.fillStyle='#fff4d6';g.fillText(label,13,18);g.restore();
    }
  }
  private gate(g:CanvasRenderingContext2D,gate:Gate,road:number):void{
    const {center:p,direction:d}=gate;
    g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(d.y,d.x));
    const square=.33,cols=Math.ceil(road/square),cell=road/cols;
    for(let row=0;row<2;row++)for(let col=0;col<cols;col++){
      g.fillStyle=(row+col)%2?'#332a25c0':'#f6edd6d0';g.fillRect((row-1)*square,-road/2+col*cell,square,cell);
    }
    g.restore();
  }
  private car(g:CanvasRenderingContext2D,car:Car,v:Vehicle,p:Point,raised:Point,s:number,player:boolean,rotation:number,reduced:boolean,physical?:RigidCarVisual):void{
    const size=s*.95;g.save();
    const heading=project({x:Math.cos(car.angle),y:Math.sin(car.angle)}),a=Math.atan2(heading.y,heading.x);
    // No permanent ring/marker. Only a tight contact shadow during a jump.
    if(car.z>.05){g.fillStyle='#1d28283b';g.beginPath();g.ellipse(p.x,p.y,size*.78,size*.30,a,0,Math.PI*2);g.fill();}
    g.translate(raised.x,raised.y);
    const overhead=this.image(v.race_sprite),image=overhead??this.image(v.sprite);
    const shell=physical?this.image(v.rally_body_sprite):null,tire=physical?this.image(v.rally_tire_sprite):null,suspension=physical?this.image(v.rally_suspension_sprite):null;
    if(physical&&shell&&tire){
      // These raster layers share the same world XY orientation and metre scale
      // as the collider; front steering and suspension compression are actual profile state.
      const dim=rigidWheelDimensions(),tb=this.spriteBounds.of(tire),sb=this.spriteBounds.of(shell);
      const vertical=.85*s;
      const forward=project({x:Math.cos(car.angle),y:Math.sin(car.angle)}),side=project({x:-Math.sin(car.angle),y:Math.cos(car.angle)});
      // Render each real contact plane independently of chassis lift. The
      // strut's upper and lower endpoints come from the physical spring length;
      // wheel steer/spin stay independent and the shell attitude uses pitch/roll.
      const planes=physical.wheels.map(wheel=>({wheel,...rallyWheelPlane(wheel.anchor,wheel.height,wheel.strutLength,car.z,s,forward,side)}));
      if(suspension)for(const {wheel,x,topY} of planes){
        const b=this.spriteBounds.of(suspension),size=rallyStrutDrawSize(wheel.strutLength,vertical,b);
        g.drawImage(suspension,b.x,b.y,b.w,b.h,x-size.width/2,topY,size.width,size.height);
      }
      for(const {wheel,x,y} of planes){
        g.save();g.translate(x,y);
        g.transform(COS,TILT*SIN,-SIN,TILT*COS,0,0);g.rotate(car.angle+wheel.steer);
        const length=2*dim.radius*s,width=dim.width*s;
        g.drawImage(tire,tb.x,tb.y,tb.w,tb.h,-length/2,-width/2,length,width);
        if(!reduced){g.globalAlpha=.16;g.fillStyle='#eee4c9';const stripe=((wheel.spin/Math.PI)%1+1)%1;g.fillRect(-length/2+stripe*length,-width*.4,Math.max(1,s*.035),width*.8);}
        g.restore();
      }
      const fit=s*Math.min(CAR_BODY_LENGTH/sb.w,CAR_BODY_WIDTH/sb.h),length=sb.w*fit,width=sb.h*fit;
      const centerHeight=physical.wheels.reduce((sum,w)=>sum+w.height+w.strutLength,0)/physical.wheels.length;
      g.save();g.translate(0,(car.z-centerHeight)*vertical);
      g.transform(forward.x,forward.y-.85*physical.pitch,side.x,side.y-.85*physical.roll,0,0);
      g.drawImage(shell,sb.x,sb.y,sb.w,sb.h,-length/2,-width/2,length,width);g.restore();
    }else if(overhead){
      // A true 90° top-down sprite rotates in world XY, then receives the
      // identical affine projection as the course. Fit the chassis footprint
      // with one uniform scale; never compress one source axis.
      g.transform(COS,TILT*SIN,-SIN,TILT*COS,0,0);g.rotate(car.angle);
      const b=this.spriteBounds.of(overhead),fit=s*Math.min(CAR_BODY_LENGTH/b.w,CAR_BODY_WIDTH/b.h);
      const length=b.w*fit,width=b.h*fit;
      g.drawImage(overhead,b.x,b.y,b.w,b.h,-length/2,-width/2,length,width);
    }else if(image){
      g.rotate(a);
      const b=this.spriteBounds.of(image),fit=Math.min(size*2.55/b.w,size*1.85/b.h);
      const length=b.w*fit,width=b.h*fit;g.drawImage(image,b.x,b.y,b.w,b.h,-length/2,-width/2,length,width);
    }
    else{
      g.rotate(a);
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
  }
  private recordMotion(track:Track,state:RaceState):void{
    const physical=rigidRallyVisual(state);
    state.cars.forEach((car,i)=>{
      const before=this.previous[i];if(!before){this.wheels[i]=0;return;}
      this.wheels[i]=((this.wheels[i]??0)+Math.hypot(car.x-before.x,car.y-before.y)*2.3)%1;
      const body=physical?.cars[i];
      if(body){
        if(Math.hypot(car.vx,car.vy)<2)return;
        for(const wheel of body.wheels){
          const dirty=wheel.surface==='mud'||wheel.surface==='shoulder';
          if(!wheel.grounded||wheel.load<=0||(!dirty&&Math.max(wheel.slip,wheel.longitudinalSlip)<1.6))continue;
          const point=(c:Car)=>({x:c.x+Math.cos(c.angle)*wheel.anchor.x-Math.sin(c.angle)*wheel.anchor.y,y:c.y+Math.sin(c.angle)*wheel.anchor.x+Math.cos(c.angle)*wheel.anchor.y});
          this.trails.push({a:point(before),b:point(car),tick:state.ticks,color:dirty?'#a48b67':'#344340'});
        }
        return;
      }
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
