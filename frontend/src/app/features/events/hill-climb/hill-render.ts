import {materialTimbre,type PhysicsCue} from '../../../services/physics/contact-feedback';
import { HILL_SAILING_PROFILE, HillConfig, HillState, hillCoinsNear, hillGround } from './hill.rules';
import { sampleWater } from '../../../services/physics/water-surface';
import { sailingWater } from './hill-sailing';
import {hillRigidGround,hillRigidTerrain} from './hill-rigid';
import type {HillRigidWheel,HillMountArt,MountArtPart,MountSegmentArt} from './hill-rigid.types';
import {UPPER,LOWER,HOOF,type MountLegFrame,type MountSegment} from './hill-mount';
import {hillBackingRatio} from './hill-presentation';

export class HillRenderer {
  private readonly ctx:CanvasRenderingContext2D;
  private cameraY:number|null=null;
  private width=0;private height=0;
  private economy=false;private dirty=true;private readonly observer?:ResizeObserver;
  private backgroundCache?:HTMLCanvasElement;private backgroundCacheSource?:HTMLImageElement;
  private skyGradient?:CanvasGradient;private soilGradient?:CanvasGradient;private terrainTransform?:DOMMatrix;
  private readonly images:HTMLImageElement[]=[];private readonly rigImages:HTMLImageElement[]=[];
  private vehicle?:HTMLImageElement;
  private readonly rigidArt?:{body:HTMLImageElement;rear:HTMLImageElement;front:HTMLImageElement;suspension:HTMLImageElement};
  private readonly trailerArt?:{body:HTMLImageElement;wheel:HTMLImageElement;suspension:HTMLImageElement};
  private readonly riderArt?:HTMLImageElement;
  private mountArt?:Map<keyof HillMountArt,HTMLImageElement>;
  private readonly sailingHull?:HTMLImageElement;
  private background?:HTMLImageElement;
  private terrain?:HTMLImageElement;
  private terrainPattern?:CanvasPattern;
  private coin?:HTMLImageElement;
  private goalArt?:HTMLImageElement;
  private readonly runFrames:readonly HTMLImageElement[];
  private readonly jumpFrame?:HTMLImageElement;
  private readonly reducedMotion=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private readonly canvas:HTMLCanvasElement,private readonly config:HillConfig,asset:(id:string)=>string,private readonly externalBackground=false){
    const ctx=canvas.getContext('2d',{alpha:externalBackground});if(!ctx)throw new Error('Canvas nicht verfügbar');this.ctx=ctx;
    const img=(id:string):HTMLImageElement=>{const frame=new Image();this.images.push(frame);
      frame.onload=()=>{this.dirty=true;};frame.onerror=()=>{this.dirty=true;};frame.src=asset(id);return frame;};
    this.runFrames=(config.vehicle_animation?.run??[]).map(frame=>img(frame.sprite));
    const jump=config.vehicle_animation?.jump;
    if(jump)this.jumpFrame=img(jump.sprite);
    if(config.physics_profile&&config.rigid_vehicle_art){const a=config.rigid_vehicle_art;this.rigidArt={body:img(a.body_asset_id),rear:img(a.rear_tire_asset_id),front:img(a.front_tire_asset_id),suspension:img(a.suspension_asset_id)};}
    else if(config.vehicle_asset_id)this.vehicle=img(config.vehicle_asset_id);
    if(config.rigid_trailer){const t=config.rigid_trailer;this.trailerArt={body:img(t.body_asset_id),wheel:img(t.tire_asset_id),suspension:img(t.suspension_asset_id)};}
    if(config.rigid_rider)this.riderArt=img(config.rigid_rider.sprite);
    if(config.rigid_mount_art)this.mountArt=new Map(Object.entries(config.rigid_mount_art).map(([k,a])=>[k as keyof HillMountArt,img(a.sprite)]));
    if(config.physics_profile===HILL_SAILING_PROFILE&&config.sailing)this.sailingHull=img(config.sailing.hull_asset_id);
    if(config.background_asset_id&&!externalBackground)this.background=img(config.background_asset_id);
    if(config.terrain_texture)this.terrain=img(config.terrain_texture.texture_asset_id);
    if(config.coin_sprite_asset_id)this.coin=img(config.coin_sprite_asset_id);
    if(config.goal_sprite_asset_id)this.goalArt=img(config.goal_sprite_asset_id);
    this.rigImages.push(...Object.values(this.rigidArt??{}),...Object.values(this.trailerArt??{}),...(this.riderArt?[this.riderArt]:[]),...(this.mountArt?[...this.mountArt.values()]:[]));
    if(typeof ResizeObserver!=='undefined'){this.observer=new ResizeObserver(()=>{this.dirty=true;});this.observer.observe(canvas);}
  }
  reset():void{this.cameraY=null;this.dirty=true;}
  setEconomy(value:boolean):void{if(this.economy!==value){this.economy=value;this.dirty=true;}}
  needsRedraw():boolean{return this.dirty||(!this.observer&&(this.canvas.clientWidth!==this.width||this.canvas.clientHeight!==this.height));}
  dispose():void{this.observer?.disconnect();for(const image of this.images){image.onload=null;image.onerror=null;}this.backgroundCache=undefined;this.terrainPattern=undefined;this.terrainTransform=undefined;}
  private layerImages():readonly HTMLImageElement[]{return this.rigImages;}
  rigidArtReady():boolean{
    if(this.config.physics_profile===HILL_SAILING_PROFILE)return this.ready(this.sailingHull)&&!this.rigidArtFailed();
    return !this.config.physics_profile||!!(this.rigidArt||this.mountArt)&&this.layerImages().every(im=>this.ready(im))&&!this.rigidArtFailed();
  }
  rigidArtFailed():boolean{
    if(this.config.physics_profile===HILL_SAILING_PROFILE)return !this.sailingHull||this.sailingHull.complete&&!this.sailingHull.naturalWidth;
    if(!this.config.physics_profile)return false;
    const art=this.rigidArt;if(!art&&!this.mountArt)return true;
    if(this.layerImages().some(im=>im.complete&&!im.naturalWidth))return true;
    if(!this.layerImages().every(im=>this.ready(im)))return false;
    if(this.mountArt)return false;
    if(!art)return true;
    return [art.rear,art.front,...(this.trailerArt?[this.trailerArt.wheel]:[])].some(im=>Math.abs(im.naturalWidth/im.naturalHeight-1)>.02)||[art.suspension,...(this.trailerArt?[this.trailerArt.suspension]:[])].some(im=>im.naturalHeight<im.naturalWidth*2);
  }
  private ground(x:number):number{return this.config.physics_profile?hillRigidGround(this.config,x):hillGround(this.config,x);}
  private path(start:number,end:number):readonly {x:number;y:number}[]{
    if(this.config.physics_profile)return [{x:start,y:this.ground(start)},...hillRigidTerrain(this.config).filter(p=>p.x>start&&p.x<end),{x:end,y:this.ground(end)}];
    const points:{x:number;y:number}[]=[];for(let x=start;x<=end;x+=.28)points.push({x,y:this.ground(x)});return points;
  }
  private resize():void{
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight,dpr=hillBackingRatio(w,h,window.devicePixelRatio||1,this.economy);
    if(w===this.width&&h===this.height&&this.canvas.width===Math.round(w*dpr)&&this.canvas.height===Math.round(h*dpr))return;
    this.width=w;this.height=h;this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);this.ctx.imageSmoothingQuality=this.economy?'low':'medium';
    this.backgroundCache=undefined;this.backgroundCacheSource=undefined;this.terrainPattern=undefined;this.skyGradient=undefined;this.soilGradient=undefined;
  }
  private contactParticles:{cue:PhysicsCue;tick:number}[]=[];
  physicsFeedback(cues:readonly PhysicsCue[],tick:number):void{
    this.contactParticles=this.contactParticles.filter(p=>tick>=p.tick&&tick-p.tick<20);
    if(!this.reducedMotion)this.contactParticles.push(...cues.filter(c=>c.point).map(cue=>({cue,tick})));
    this.contactParticles=this.contactParticles.slice(this.economy?-3:-8);
  }
  draw(state:HillState):void{
    this.resize();this.dirty=false;const {ctx,width:w,height:h}=this;if(w<1||h<1)return;
    const px=Math.max(11,Math.min(w/18,h/9.3,60));
    const cameraX=state.x-w*(state.rigid?.trailer?.wheel?.x!==undefined ? .43 : .31)/px;
    const targetY=state.y+(this.ground(state.x+7)-this.ground(state.x))*.22;
    this.cameraY=this.cameraY===null?targetY:this.cameraY+(targetY-this.cameraY)*(this.economy?.144375:.075);
    const cameraY=this.cameraY,base=h*.54;
    const sx=(x:number)=>(x-cameraX)*px,sy=(y:number)=>base-(y-cameraY)*px;
    if(this.externalBackground){ctx.clearRect(0,0,w,h);}
    else if(this.ready(this.background)){
      // The background is screen-fixed, not terrain. Resample exactly once
      // per backing size; do not scale a 2MP raster on every animation frame.
      const image=this.background;
      if(typeof document!=='undefined'&&(!this.backgroundCache||this.backgroundCacheSource!==image)){
        const cache=document.createElement('canvas');cache.width=this.canvas.width;cache.height=this.canvas.height;
        const c=cache.getContext('2d',{alpha:false});
        if(c){const scale=Math.max(cache.width/image.naturalWidth,cache.height/image.naturalHeight),iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
          const sky=c.createLinearGradient(0,0,0,cache.height);sky.addColorStop(0,'#83c8dd');sky.addColorStop(.7,'#e1efd1');sky.addColorStop(1,'#b1cf8e');c.fillStyle=sky;c.fillRect(0,0,cache.width,cache.height);c.imageSmoothingQuality=this.economy?'low':'medium';c.drawImage(image,(cache.width-iw)/2,(cache.height-ih)/2,iw,ih);
          this.backgroundCache=cache;this.backgroundCacheSource=image;}
      }
      if(this.backgroundCache)ctx.drawImage(this.backgroundCache,0,0,w,h);
      else{const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight),iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;ctx.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);}
    }else{
      if(!this.skyGradient){const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#83c8dd');sky.addColorStop(.7,'#e1efd1');sky.addColorStop(1,'#b1cf8e');this.skyGradient=sky;}
      ctx.fillStyle=this.skyGradient;ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#ffeab0';ctx.beginPath();ctx.arc(w*.82,h*.19,Math.min(w,h)*.07,0,Math.PI*2);ctx.fill();
      this.landscape(w,h,cameraX,.13,'#9cc9b3',.52,.12);
      this.landscape(w,h,cameraX,.32,'#7fa88a',.67,.09);
      this.landscape(w,h,cameraX,.56,'#5e9271',.79,.075);
      for(let i=0;i<5;i++){
        const x=((i*193-cameraX*1.7)% (w+220)+(w+220))%(w+220)-100;
        const y=h*(.12+(i%3)*.07);
        ctx.fillStyle='#fff9';ctx.beginPath();
        ctx.ellipse(x,y,27,9,0,0,Math.PI*2);ctx.ellipse(x+20,y-5,21,12,0,0,Math.PI*2);ctx.ellipse(x+39,y,23,9,0,0,Math.PI*2);ctx.fill();
      }
    }
    const start=cameraX-2,end=cameraX+w/px+2;
    const terrainPath=this.path(start,end);
    ctx.beginPath();ctx.moveTo(sx(start),h+10);for(const p of terrainPath)ctx.lineTo(sx(p.x),sy(p.y));
    ctx.lineTo(sx(end),h+10);ctx.closePath();
    if(!this.soilGradient){const soil=ctx.createLinearGradient(0,base-40,0,h);soil.addColorStop(0,'#b18c4f');soil.addColorStop(1,'#70523b');this.soilGradient=soil;}ctx.fillStyle=this.soilGradient;ctx.fill();
    // Author-provided soil repeats in stable world metres, never in screen-space strips.
    // The existing authoritative terrain path is the clip and collision geometry stays unchanged.
    const texture=this.terrain,material=this.config.terrain_texture;
    let textured=false;
    if(material&&this.ready(texture)&&typeof DOMMatrix!=='undefined'){
      this.terrainPattern??=ctx.createPattern(texture,'repeat')??undefined;
      const pattern=this.terrainPattern;
      if(pattern&&typeof pattern.setTransform==='function'){
        const scale=material.meters*px/texture.naturalWidth;
        const transform=this.terrainTransform??=new DOMMatrix();transform.a=scale;transform.d=scale;transform.e=sx(0);transform.f=sy(0);pattern.setTransform(transform);
        ctx.fillStyle=pattern;ctx.fill();textured=true;
      }
    }
    ctx.beginPath();for(const [i,p] of terrainPath.entries()){const y=sy(p.y);if(i===0)ctx.moveTo(sx(p.x),y);else ctx.lineTo(sx(p.x),y);}
    ctx.strokeStyle='#4f713b';ctx.lineWidth=Math.max(6,px*.3);ctx.lineJoin='round';ctx.stroke();ctx.strokeStyle='#a1bd64';ctx.lineWidth=Math.max(3,px*.11);ctx.stroke();
    // Deterministic grasses, pebbles and fence posts move with the actual ground.
    if(!textured)for(let i=Math.floor(start);i<=end;i++){
      const n=(Math.sin(i*37.27)*43758.54)%1,random=Math.abs(n);
      const x=i+.4,y=this.ground(x);
      if(i%4===0){
        ctx.strokeStyle='#65884a';ctx.lineWidth=Math.max(1,px*.035);
        for(let g=-1;g<=1;g++){ctx.beginPath();ctx.moveTo(sx(x),sy(y));ctx.lineTo(sx(x+g*.2),sy(y+.18+random*.22));ctx.stroke();}
      }
      if(i%7===0){ctx.fillStyle='#c9a76b';ctx.beginPath();ctx.ellipse(sx(x),sy(y-.38-random*.4),px*.13,px*.075,random,0,Math.PI*2);ctx.fill();}
    }
    for(const coin of hillCoinsNear(this.config,start,end))if(!state.claimed.includes(coin.id)){
      const cy=this.ground(coin.x)+coin.y;const spin=Math.max(.35,Math.abs(Math.cos(state.ticks*.085+coin.id*.7)));
      ctx.save();ctx.translate(sx(coin.x),sy(cy));ctx.scale(spin,1);
      if(this.ready(this.coin)){this.drawArt(this.coin,0,0,px*.72,px*.72,false);ctx.restore();continue;}
      ctx.fillStyle='#704c25';ctx.beginPath();ctx.arc(0,0,px*.33,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffc94e';ctx.beginPath();ctx.arc(0,-px*.03,px*.27,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff0a0';ctx.lineWidth=px*.05;ctx.stroke();
      ctx.fillStyle='#be8729';ctx.fillRect(-px*.035,-px*.19,px*.07,px*.32);ctx.restore();
    }
    if(this.config.mode!=='endless'&&this.config.goal>=start&&this.config.goal<=end){
      const x=sx(this.config.goal),y=sy(this.ground(this.config.goal));
      if(this.ready(this.goalArt))this.drawArt(this.goalArt,x,y,px*2.7,px*3.2,true);
      else{ctx.fillStyle='#5e4639';ctx.fillRect(x-px*.05,y-px*3,px*.10,px*3);
        for(let col=0;col<4;col++)for(let row=0;row<3;row++){ctx.fillStyle=(col+row)%2?'#314743':'#fff8df';ctx.fillRect(x+col*px*.23,y-px*3+row*px*.23,px*.24,px*.24);}}

    }
    if(this.config.physics_profile===HILL_SAILING_PROFILE){this.drawSailing(state,px,sx,sy,start,end);return;}
    if(state.boost){ctx.strokeStyle='#ffe5ad';ctx.lineCap='round';for(let i=0;i<(this.economy?3:7);i++){const f=(state.ticks+i*7)%25/25,dx=(1+f*3)*px;ctx.globalAlpha=(1-f)*.8;ctx.lineWidth=px*.08*(1-f);ctx.beginPath();ctx.moveTo(sx(state.x)-dx,sy(state.y)+(i-3)*px*.18);ctx.lineTo(sx(state.x)-dx-px*.6,sy(state.y)+(i-3)*px*.18);ctx.stroke();}ctx.globalAlpha=1;}
    if(this.config.physics_profile){
      if(!this.reducedMotion)for(const {cue,tick} of this.contactParticles){
        const age=(state.ticks-tick)/20;if(age<0||age>=1||!cue.point)continue;
        ctx.save();ctx.fillStyle=materialTimbre(cue.material).color;ctx.globalAlpha=(1-age)*Math.min(.5,cue.gain+.15);
        for(let i=0;i<(this.economy?2:4);i++){ctx.beginPath();ctx.arc(sx(cue.point.x)-age*px*(.18+i*.18),sy(cue.point.y)-age*px*(.1+i*.11),Math.max(1,px*(.05+age*.04)),0,Math.PI*2);ctx.fill();}ctx.restore();
      }
      if(state.mount)this.drawMountRig(state,px,sx,sy);else this.drawRigid(state,px,sx,sy);return;
    }
    ctx.save();ctx.translate(sx(state.x),sy(state.y));ctx.rotate(-state.angle);ctx.scale(px,px);
    const ready=(im:HTMLImageElement|undefined):im is HTMLImageElement=>!!im&&im.complete&&im.naturalWidth>0;
    const baseImage=ready(this.vehicle)?this.vehicle:this.runFrames.find(ready);
    if(baseImage){
      let image=baseImage;
      if(!this.reducedMotion){
        if(!state.grounded&&ready(this.jumpFrame))image=this.jumpFrame;
        else if(Math.abs(state.vx)>.12&&this.runFrames.length&&this.runFrames.every(ready)){
          // Distance-based animation, so wheels and legs stop when the vehicle stops.
          const phase=((state.wheel%(Math.PI*2))+(Math.PI*2))%(Math.PI*2);
          image=this.runFrames[Math.min(this.runFrames.length-1,Math.floor(phase/(Math.PI*2)*this.runFrames.length))];
        }
      }
      // Constant frame size and baseline from the authored idle canvas prevent flicker and floating feet.
      const ratio=baseImage.naturalWidth/baseImage.naturalHeight,iw=Math.min(3.35,2.4*ratio),ih=iw/ratio;
      const anchor=this.config.vehicle_animation?.ground_anchor??1;
      ctx.drawImage(image,-iw*.5,.94-ih*anchor,iw,ih);
    }else if(this.config.vehicle_kind==='mount')this.mount(state);
    else this.tractor(state);
    ctx.restore();
  }
  /** Each painted limb aligns its measured source joint endpoints to the actual solver segment, not a pose flipbook. */
  private drawMountRig(state:HillState,px:number,sx:(x:number)=>number,sy:(y:number)=>number):void{
    const art=this.config.rigid_mount_art,images=this.mountArt,frame=state.mount;
    if(!art||!images||!frame||!this.rigidArtReady())return;
    const c=this.ctx;
    const segment=(key:keyof HillMountArt,a:MountSegmentArt,p:MountSegment,length:number)=>{
      const im=images.get(key)!;const dx=(a.bottom.x-a.top.x)*im.naturalWidth,dy=(a.bottom.y-a.top.y)*im.naturalHeight,dist=Math.hypot(dx,dy);
      if(dist<1)return;const scale=length*px/dist,mx=(a.top.x+a.bottom.x)*im.naturalWidth/2,my=(a.top.y+a.bottom.y)*im.naturalHeight/2;
      c.save();c.translate(sx(p.x),sy(p.y));c.rotate(-p.angle+Math.PI/2-Math.atan2(dy,dx));c.drawImage(im,-mx*scale,-my*scale,im.naturalWidth*scale,im.naturalHeight*scale);c.restore();
    };
    const leg=(l:MountLegFrame)=>{
      const front=l.id.startsWith('fore'),keys=front?['fore_upper','fore_lower','fore_hoof'] as const:['hind_upper','hind_lower','hind_hoof'] as const;
      segment(keys[0],art[keys[0]],l.upper,UPPER);segment(keys[1],art[keys[1]],l.lower,LOWER);segment(keys[2],art[keys[2]],l.hoof,HOOF);
    };
    const part=(key:'body'|'head'|'tail'|'rider',a:MountArtPart,x:number,y:number,rotation=0)=>{
      const im=images.get(key)!,w=a.width*px,h=w*im.naturalHeight/im.naturalWidth;
      c.save();c.translate(sx(state.x),sy(state.y));c.rotate(-state.angle);c.translate(x*px,-y*px);c.rotate(rotation);
      c.drawImage(im,-w*a.pivot.x,-h*a.pivot.y,w,h);c.restore();
    };
    for(const l of frame.legs.filter(l=>l.id.endsWith('_far')))leg(l);
    const follow=(n:number,limit:number)=>this.reducedMotion?0:Math.max(-limit,Math.min(limit,n));
    part('tail',art.tail,-1,.13,follow(state.omega*.055+state.vy*.025,.20));part('body',art.body,0,0);
    for(const l of frame.legs.filter(l=>l.id.endsWith('_near')))leg(l);
    part('head',art.head,.78,.22,follow(-state.omega*.04,.12));part('rider',art.rider,art.rider.anchor?.x??-.15,art.rider.anchor?.y??.50,follow(-state.angle*.22-state.omega*.025,.14));
  }
  /** All raster layers are separately registered to actual solver transforms, never a baked wheel image. */
  private drawRigid(state:HillState,px:number,sx:(x:number)=>number,sy:(y:number)=>number):void{
    const art=this.rigidArt,config=this.config.rigid_vehicle_art,rigid=state.rigid;
    if(!art||!config||!rigid||!this.rigidArtReady())return;
    const c=this.ctx;
    const suspend=(wheel:HillRigidWheel,image:HTMLImageElement,extension=0)=>{
      const x=sx(wheel.anchor.x),y=sy(wheel.anchor.y),dx=sx(wheel.axle.x)-x,dy=sy(wheel.axle.y)-y,len=Math.hypot(dx,dy);
      if(len<.1)return;
      // The authored upper bracket reaches inside the raster body. The axle is still
      // exactly at the physical endpoint; only the stationary art attachment is extended.
      const extra=extension*px;
      c.save();c.translate(x-dx/len*extra,y-dy/len*extra);c.rotate(Math.atan2(-dx,dy));c.drawImage(image,-px*.09,0,px*.18,len+extra);c.restore();
    };
    const trailer=rigid.trailer,ta=this.trailerArt,tc=this.config.rigid_trailer;
    if(trailer&&ta&&tc){
      suspend(trailer.wheel,ta.suspension,tc.mount_extension);
      c.save();c.translate(sx(trailer.x),sy(trailer.y));c.rotate(-trailer.angle);
      const width=tc.body_width*px,height=width*ta.body.naturalHeight/ta.body.naturalWidth;
      c.drawImage(ta.body,-width*tc.body_pivot.x,-height*tc.body_pivot.y,width,height);c.restore();
      const wheel=trailer.wheel,d=2*wheel.radius*px;
      c.save();c.translate(sx(wheel.x),sy(wheel.y));c.rotate(-wheel.angle);c.drawImage(ta.wheel,-d*.5,-d*.5,d,d);c.restore();
    }
    suspend(rigid.rear,art.suspension,config.mount_extension?.rear);suspend(rigid.front,art.suspension,config.mount_extension?.front);
    const tire=(image:HTMLImageElement,wheel:HillRigidWheel)=>{
      const diameter=2*wheel.radius*px; c.save();c.translate(sx(wheel.x),sy(wheel.y));c.rotate(-wheel.angle);
      c.drawImage(image,-diameter*.5,-diameter*.5,diameter,diameter);c.restore();
    };
    const smallRollers=this.config.rigid_tuning?.wheel_radius!==undefined&&this.config.rigid_tuning.wheel_radius<=.32;
    if(smallRollers){tire(art.rear,rigid.rear);tire(art.front,rigid.front);}
    c.save();c.translate(sx(state.x),sy(state.y));c.rotate(-state.angle);
    const width=config.body_width*px,height=width*art.body.naturalHeight/art.body.naturalWidth;
    c.drawImage(art.body,-width*config.body_pivot.x,-height*config.body_pivot.y,width,height);
    const rider=this.config.rigid_rider,ra=this.riderArt;
    if(rider&&ra){const rw=rider.width*px,rh=rw*ra.naturalHeight/ra.naturalWidth;c.drawImage(ra,rider.anchor.x*px-rw*rider.pivot.x,-rider.anchor.y*px-rh*rider.pivot.y,rw,rh);}
    c.restore();
    if(!smallRollers){tire(art.rear,rigid.rear);tire(art.front,rigid.front);}
  }
  /** Wasserlinie, Schaum, Segelform und angekündigte Gefahren für das Segelprofil. */
  private drawSailing(state:HillState,px:number,sx:(x:number)=>number,sy:(y:number)=>number,start:number,end:number):void {
    const c=this.ctx,frame=state.sailing,cfg=this.config.sailing;
    if(!frame||!cfg)return;
    const water=sailingWater(this.config),tick=frame.waterTick;
    const step=Math.max(.15,(end-start)/120);
    c.save();
    const surface=(x:number)=>sampleWater(water,x,tick).height;
    c.beginPath();c.moveTo(sx(start),sy(surface(start)));
    for(let x=start;x<=end+step;x+=step)c.lineTo(sx(x),sy(surface(x)));
    c.lineTo(sx(end+step),this.height+12);c.lineTo(sx(start),this.height+12);c.closePath();
    const sea=c.createLinearGradient(0,sy(surface((start+end)/2))-20,0,this.height);
    sea.addColorStop(0,'rgba(93,205,214,.82)');sea.addColorStop(1,'rgba(16,95,128,.94)');
    c.fillStyle=sea;c.fill();
    c.beginPath();for(let x=start;x<=end+step;x+=step){const y=sy(surface(x));if(x===start)c.moveTo(sx(x),y);else c.lineTo(sx(x),y);}
    c.strokeStyle='rgba(232,252,250,.92)';c.lineWidth=Math.max(1.5,px*.08);c.stroke();
    c.restore();
    // Segelform und Windrichtung: Breite und Farbe folgen dem Segeldruck.
    c.save();c.translate(sx(state.x),sy(state.y));c.rotate(-state.angle);
    const hl=cfg.hull_half_length*px,hh=cfg.hull_half_height*px;
    c.fillStyle='#7b4d29';c.beginPath();c.moveTo(-hl,hh*.2);c.quadraticCurveTo(0,hh*1.35,hl,hh*.15);c.quadraticCurveTo(hl*.92,-hh*.9,0,-hh);c.quadraticCurveTo(-hl*.9,-hh*.8,-hl,hh*.2);c.fill();
    c.strokeStyle='#4b2c15';c.lineWidth=Math.max(1,px*.04);c.stroke();
    c.strokeStyle='#3d2a1f';c.lineWidth=Math.max(1.5,px*.06);c.beginPath();c.moveTo(0,-hh);c.lineTo(0,-hh-px*2.2);c.stroke();
    const dir=cfg.wind_direction,billow=(.35+frame.pressure*.9)*px*(1.3+cfg.hull_half_length*.4);
    c.fillStyle=frame.pressure>.65?'#f4f0dc':'#e6e3d2';
    c.beginPath();c.moveTo(0,-hh-px*2.1);
    c.quadraticCurveTo(dir*billow,-hh-px*1.2,dir*px*.2,-hh-px*.1);
    c.closePath();c.fill();c.strokeStyle='rgba(52,73,74,.55)';c.lineWidth=Math.max(1,px*.025);c.stroke();
    if(frame.boostLeft>0){
      c.strokeStyle='rgba(232,252,250,.9)';c.lineCap='round';
      for(let i=0;i<(this.economy?2:5);i++){const f=(state.ticks+i*7)%25/25;c.globalAlpha=(1-f)*.8;c.lineWidth=px*.07*(1-f);c.beginPath();c.moveTo(-hl-px*.25*(i+1),-hh*.2+(i-2)*hh*.4);c.lineTo(-hl-px*(.5+f*1.5),-hh*.2+(i-2)*hh*.4);c.stroke();}
      c.globalAlpha=1;
    }
    if(this.ready(this.sailingHull)){
      const w=hl*2.05,h=w*this.sailingHull.naturalHeight/this.sailingHull.naturalWidth;
      c.drawImage(this.sailingHull,-w*.5,-h*.5,w,h);
    }
    c.restore();
    // Schaum am eintauchenden Bug, Richtung folgt der Fahrt.
    if((frame.bowSubmerged||frame.sternSubmerged)&&Math.abs(frame.vx)>.2){
      const bowX=sx(frame.bow.x),bowY=sy(frame.bow.y),back=frame.vx>0?-1:1;
      c.save();c.strokeStyle='rgba(240,255,252,.78)';c.lineWidth=Math.max(1.5,px*.07);c.lineCap='round';
      for(let i=0;i<(this.economy?3:6);i++){const a=state.ticks*.11+i*.9;c.beginPath();c.arc(bowX+back*px*(.25+i*.16),bowY+Math.sin(a)*px*.08,px*(.09+i*.025),0,Math.PI*2);c.stroke();}
      c.restore();
    }
    if(frame.volley){
      const impact=frame.volley.impact;
      c.save();
      if(frame.volley.phase==='warning'){
        c.strokeStyle='#ffd36a';c.setLineDash([px*.2,px*.14]);c.lineWidth=Math.max(1.5,px*.07);
        c.beginPath();c.ellipse(sx(impact.x),sy(frame.waveHeight),frame.volley.radius*px,px*.22,0,0,Math.PI*2);c.stroke();
      }else if(frame.volley.projectile){
        c.fillStyle='#ff8c4a';c.beginPath();c.arc(sx(frame.volley.projectile.x),sy(frame.volley.projectile.y),Math.max(2,px*.2),0,Math.PI*2);c.fill();
      }
      c.restore();
    }
    if(frame.pursuit){
      const x=sx(frame.pursuit.x),y=sy(surface(frame.pursuit.x));
      c.save();c.fillStyle=frame.pursuit.closing==='closing'?'#ffb04f':'#f5f1d8';
      c.beginPath();c.moveTo(x-px*.35,y-px*.4);c.lineTo(x+px*.35,y-px*.4);c.lineTo(x,y-px*.05);c.closePath();c.fill();
      c.fillStyle='#fff';c.font=`${Math.max(10,px*.32)}px sans-serif`;c.fillText(`${Math.max(0,Math.round(frame.pursuit.gap))} m`,x,y-px*.55);c.restore();
    }
  }
  private ready(im:HTMLImageElement|undefined):im is HTMLImageElement{return !!im&&im.complete&&im.naturalWidth>0&&im.naturalHeight>0;}
  private drawArt(im:HTMLImageElement,x:number,y:number,maxW:number,maxH:number,baseline:boolean):void{
    const fit=Math.min(maxW/im.naturalWidth,maxH/im.naturalHeight),w=im.naturalWidth*fit,h=im.naturalHeight*fit;
    this.ctx.drawImage(im,x-w/2,y-(baseline?h:h/2),w,h);
  }
  private landscape(w:number,h:number,camera:number,parallax:number,color:string,base:number,amplitude:number):void{
    const c=this.ctx;c.beginPath();c.moveTo(0,h);for(let x=0;x<=w+10;x+=10){
      const a=x*.009+camera*parallax*.19,y=h*(base+amplitude*Math.sin(a)+amplitude*.45*Math.cos(a*2.17));c.lineTo(x,y);
    }c.lineTo(w,h);c.fillStyle=color;c.fill();
  }
  private wheel(x:number,y:number,r:number,rotation:number):void{
    const c=this.ctx;c.save();c.translate(x,y);c.rotate(rotation);c.fillStyle='#293331';c.strokeStyle='#162321';c.lineWidth=.07;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.stroke();
    for(let i=0;i<12;i++){c.save();c.rotate(i*Math.PI/6);c.fillStyle='#43534b';c.fillRect(-.06,-r+.045,.12,.15);c.restore();}
    c.fillStyle='#e2d7b6';c.beginPath();c.arc(0,0,r*.54,0,Math.PI*2);c.fill();
    for(let i=0;i<6;i++){c.save();c.rotate(i*Math.PI/3);c.fillStyle='#999787';c.fillRect(-.025,-r*.51,.05,r*.42);c.restore();}
    c.fillStyle='#778578';c.beginPath();c.arc(0,0,r*.16,0,Math.PI*2);c.fill();c.restore();
  }
  private tractor(s:HillState):void{
    const c=this.ctx;c.fillStyle='#303c3c';c.fillRect(-1.36,-.03,2.7,.35);
    c.fillStyle='#267baf';c.beginPath();c.roundRect(-1.48,-.67,1.55,.59,.14);c.fill();
    c.fillStyle='#398ebd';c.beginPath();c.roundRect(-.02,-.64,1.41,.7,.14);c.fill();
    c.fillStyle='#1f608d';c.fillRect(.3,-.48,.88,.17);c.fillStyle='#173e4f';c.fillRect(1.13,-.54,.18,.54);
    c.fillStyle='#ffeab2';c.fillRect(1.23,-.52,.1,.17);c.fillStyle='#384643';c.fillRect(-.2,-1,.12,.45);
    c.fillStyle='#2275a9';c.fillRect(-1.29,-1.62,1.15,.22);c.strokeStyle='#315555';c.lineWidth=.09;c.beginPath();c.roundRect(-1.16,-1.4,.91,.94,.06);c.stroke();
    c.fillStyle='#b9e8e2';c.fillRect(-1.07,-1.32,.72,.69);c.fillStyle='#793f37';c.fillRect(-.99,-.92,.32,.28);
    c.fillStyle='#f0bd83';c.beginPath();c.arc(-.76,-1.05,.17,0,Math.PI*2);c.fill();c.fillStyle='#e09a47';c.fillRect(-.91,-1.22,.3,.11);
    this.wheel(-1.05,.28,.66,s.wheel*.75);this.wheel(1.05,.43,.48,s.wheel);
  }
  private mount(s:HillState):void{
    const c=this.ctx,phase=s.wheel*1.8,bob=s.grounded?Math.sin(phase*2)*.055:0;
    c.translate(0,bob);c.strokeStyle='#8c5c43';c.lineCap='round';
    for(let i=0;i<4;i++){const back=i<2,bend=s.grounded?Math.sin(phase+(i%2)*Math.PI+(back?1.4:0))*.47:(i%2?.25:-.35);
      const x=back?-.64:.68; c.lineWidth=.19;c.beginPath();c.moveTo(x,-.15);c.lineTo(x+bend*.55,.36);c.lineTo(x+bend,.81);c.stroke();c.lineWidth=.2;c.strokeStyle='#4c4741';c.beginPath();c.moveTo(x+bend,.81);c.lineTo(x+bend+.13,.81);c.stroke();c.strokeStyle='#8c5c43';}
    c.fillStyle='#b88258';c.beginPath();c.ellipse(0,-.32,1.12,.53,0,0,Math.PI*2);c.fill();
    c.strokeStyle='#b88258';c.lineWidth=.5;c.beginPath();c.moveTo(.67,-.38);c.lineTo(.99,-1.05);c.stroke();c.fillStyle='#b88258';c.beginPath();c.ellipse(1.18,-1.08,.44,.28,.18,0,Math.PI*2);c.fill();
    c.strokeStyle='#714a38';c.lineWidth=.19;c.beginPath();c.moveTo(.85,-1.38);c.lineTo(.67,-.64);c.stroke();c.beginPath();c.moveTo(-.95,-.35);c.quadraticCurveTo(-1.47,-.25,-1.45,.42+Math.sin(phase)*.1);c.stroke();
    c.fillStyle='#382a26';c.beginPath();c.arc(1.25,-1.18,.05,0,Math.PI*2);c.fill();c.fillStyle='#5e526e';c.beginPath();c.roundRect(-.55,-.86,.8,.24,.1);c.fill();
  }
}
