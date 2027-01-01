import {materialTimbre,type PhysicsCue} from '../../../services/physics/contact-feedback';
import { HillConfig, HillState, hillCoinsNear, hillGround } from './hill.rules';
import {hillRigidGround,hillRigidTerrain} from './hill-rigid';
import type {HillRigidWheel} from './hill-rigid.types';

export class HillRenderer {
  private readonly ctx:CanvasRenderingContext2D;
  private cameraY:number|null=null;
  private width=0;private height=0;
  private vehicle?:HTMLImageElement;
  private readonly rigidArt?:{body:HTMLImageElement;rear:HTMLImageElement;front:HTMLImageElement;suspension:HTMLImageElement};
  private background?:HTMLImageElement;
  private terrain?:HTMLImageElement;
  private terrainPattern?:CanvasPattern;
  private coin?:HTMLImageElement;
  private goalArt?:HTMLImageElement;
  private readonly runFrames:readonly HTMLImageElement[];
  private readonly jumpFrame?:HTMLImageElement;
  private readonly reducedMotion=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private readonly canvas:HTMLCanvasElement,private readonly config:HillConfig,asset:(id:string)=>string){
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas nicht verfügbar');this.ctx=ctx;
    const img=(id:string):HTMLImageElement=>{const frame=new Image();frame.src=asset(id);return frame;};
    this.runFrames=(config.vehicle_animation?.run??[]).map(frame=>img(frame.sprite));
    const jump=config.vehicle_animation?.jump;
    if(jump)this.jumpFrame=img(jump.sprite);
    if(config.physics_profile&&config.rigid_vehicle_art){const a=config.rigid_vehicle_art;this.rigidArt={body:img(a.body_asset_id),rear:img(a.rear_tire_asset_id),front:img(a.front_tire_asset_id),suspension:img(a.suspension_asset_id)};}
    else if(config.vehicle_asset_id)this.vehicle=img(config.vehicle_asset_id);
    if(config.background_asset_id)this.background=img(config.background_asset_id);
    if(config.terrain_texture)this.terrain=img(config.terrain_texture.texture_asset_id);
    if(config.coin_sprite_asset_id)this.coin=img(config.coin_sprite_asset_id);
    if(config.goal_sprite_asset_id)this.goalArt=img(config.goal_sprite_asset_id);
  }
  reset():void{this.cameraY=null;}
  rigidArtReady():boolean{return !this.config.physics_profile||!!this.rigidArt&&Object.values(this.rigidArt).every(im=>this.ready(im))&&!this.rigidArtFailed();}
  rigidArtFailed():boolean{
    if(!this.config.physics_profile)return false;
    const art=this.rigidArt;if(!art)return true;
    if(Object.values(art).some(im=>im.complete&&!im.naturalWidth))return true;
    if(!Object.values(art).every(im=>this.ready(im)))return false;
    return [art.rear,art.front].some(im=>Math.abs(im.naturalWidth/im.naturalHeight-1)>.02)||art.suspension.naturalHeight<art.suspension.naturalWidth*2;
  }
  private ground(x:number):number{return this.config.physics_profile?hillRigidGround(this.config,x):hillGround(this.config,x);}
  private path(start:number,end:number):readonly {x:number;y:number}[]{
    if(this.config.physics_profile)return [{x:start,y:this.ground(start)},...hillRigidTerrain(this.config).filter(p=>p.x>start&&p.x<end),{x:end,y:this.ground(end)}];
    const points:{x:number;y:number}[]=[];for(let x=start;x<=end;x+=.28)points.push({x,y:this.ground(x)});return points;
  }
  private resize():void{
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if(w===this.width&&h===this.height&&this.canvas.width===Math.round(w*dpr))return;
    this.width=w;this.height=h;this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  private contactParticles:{cue:PhysicsCue;tick:number}[]=[];
  physicsFeedback(cues:readonly PhysicsCue[],tick:number):void{
    this.contactParticles=this.contactParticles.filter(p=>tick>=p.tick&&tick-p.tick<20);
    if(!this.reducedMotion)this.contactParticles.push(...cues.filter(c=>c.point).map(cue=>({cue,tick})));
    this.contactParticles=this.contactParticles.slice(-8);
  }
  draw(state:HillState):void{
    this.resize();const {ctx,width:w,height:h}=this;if(w<1||h<1)return;
    const px=Math.max(11,Math.min(w/18,h/9.3,60));
    const cameraX=state.x-w*.31/px;
    const targetY=state.y+(this.ground(state.x+7)-this.ground(state.x))*.22;
    this.cameraY=this.cameraY===null?targetY:this.cameraY+(targetY-this.cameraY)*.075;
    const cameraY=this.cameraY,base=h*.54;
    const sx=(x:number)=>(x-cameraX)*px,sy=(y:number)=>base-(y-cameraY)*px;
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#83c8dd');sky.addColorStop(.7,'#e1efd1');sky.addColorStop(1,'#b1cf8e');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    if(this.background?.complete&&this.background.naturalWidth){
      const image=this.background,scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
      const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
      ctx.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);
    }else{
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
    const soil=ctx.createLinearGradient(0,base-40,0,h);soil.addColorStop(0,'#b18c4f');soil.addColorStop(1,'#70523b');ctx.fillStyle=soil;ctx.fill();
    // Author-provided soil repeats in stable world metres, never in screen-space strips.
    // The existing authoritative terrain path is the clip and collision geometry stays unchanged.
    const texture=this.terrain,material=this.config.terrain_texture;
    let textured=false;
    if(material&&this.ready(texture)&&typeof DOMMatrix!=='undefined'){
      this.terrainPattern??=ctx.createPattern(texture,'repeat')??undefined;
      const pattern=this.terrainPattern;
      if(pattern&&typeof pattern.setTransform==='function'){
        const scale=material.meters*px/texture.naturalWidth;
        pattern.setTransform(new DOMMatrix().translate(sx(0),sy(0)).scale(scale));
        ctx.save();ctx.clip();ctx.fillStyle=pattern;ctx.fillRect(0,0,w,h);ctx.restore();textured=true;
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
    if(state.boost){ctx.strokeStyle='#ffe5ad';ctx.lineCap='round';for(let i=0;i<7;i++){const f=(state.ticks+i*7)%25/25,dx=(1+f*3)*px;ctx.globalAlpha=(1-f)*.8;ctx.lineWidth=px*.08*(1-f);ctx.beginPath();ctx.moveTo(sx(state.x)-dx,sy(state.y)+(i-3)*px*.18);ctx.lineTo(sx(state.x)-dx-px*.6,sy(state.y)+(i-3)*px*.18);ctx.stroke();}ctx.globalAlpha=1;}
    if(this.config.physics_profile){
      if(!this.reducedMotion)for(const {cue,tick} of this.contactParticles){
        const age=(state.ticks-tick)/20;if(age<0||age>=1||!cue.point)continue;
        ctx.save();ctx.fillStyle=materialTimbre(cue.material).color;ctx.globalAlpha=(1-age)*Math.min(.5,cue.gain+.15);
        for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(sx(cue.point.x)-age*px*(.18+i*.18),sy(cue.point.y)-age*px*(.1+i*.11),Math.max(1,px*(.05+age*.04)),0,Math.PI*2);ctx.fill();}ctx.restore();
      }
      this.drawRigid(state,px,sx,sy);return;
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
  /** All raster layers are separately registered to actual solver transforms, never a baked wheel image. */
  private drawRigid(state:HillState,px:number,sx:(x:number)=>number,sy:(y:number)=>number):void{
    const art=this.rigidArt,config=this.config.rigid_vehicle_art,rigid=state.rigid;
    if(!art||!config||!rigid||!this.rigidArtReady())return;
    const c=this.ctx;
    const suspend=(wheel:HillRigidWheel)=>{
      const x=sx(wheel.anchor.x),y=sy(wheel.anchor.y),dx=sx(wheel.axle.x)-x,dy=sy(wheel.axle.y)-y,len=Math.hypot(dx,dy);
      if(len<.1)return;
      c.save();c.translate(x,y);c.rotate(Math.atan2(-dx,dy));c.drawImage(art.suspension,-px*.09,0,px*.18,len);c.restore();
    };
    suspend(rigid.rear);suspend(rigid.front);
    c.save();c.translate(sx(state.x),sy(state.y));c.rotate(-state.angle);
    const width=config.body_width*px,height=width*art.body.naturalHeight/art.body.naturalWidth;
    c.drawImage(art.body,-width*config.body_pivot.x,-height*config.body_pivot.y,width,height);c.restore();
    const tire=(image:HTMLImageElement,wheel:HillRigidWheel)=>{
      const diameter=2*wheel.radius*px; c.save();c.translate(sx(wheel.x),sy(wheel.y));c.rotate(-wheel.angle);
      c.drawImage(image,-diameter*.5,-diameter*.5,diameter,diameter);c.restore();
    };
    tire(art.rear,rigid.rear);tire(art.front,rigid.front);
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
