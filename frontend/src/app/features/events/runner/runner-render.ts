import { gateCount, pieceLabel, troopCombat, enemyHealth, type Piece, type RunnerConfig, type RunnerFrameMedia, type RunnerState } from './runner.rules';
import { RunnerProjection, type ProjectionPoint, type RunnerFrame } from './runner-projection';
import { RunnerGround } from './runner-ground';

interface Draw { readonly z:number; readonly draw:()=>void }
const tau=Math.PI*2;
const hash=(n:number):number=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
interface P {x:number;y:number}
const palette={
  ground:{grass:'#668b56',grassDark:'#436f4b',shoulder:'#b3a17b',road:'#b6ad98',roadAlt:'#b0a58e',line:'#f3e5bf'},
  troop:{grass:'#71816b',grassDark:'#515f54',shoulder:'#9f947e',road:'#a6a2a0',roadAlt:'#959493',line:'#fff0c1'},
};
function poly(g:CanvasRenderingContext2D,points:readonly P[],fill:string):void{
  g.fillStyle=fill;g.beginPath();points.forEach((p,i)=>i===0?g.moveTo(p.x,p.y):g.lineTo(p.x,p.y));g.closePath();g.fill();
}
function oval(g:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string):void{
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,Math.max(0,rx),Math.max(0,ry),0,0,tau);g.fill();
}
function line(g:CanvasRenderingContext2D,a:P,b:P,w:number,color:string):void{
  g.strokeStyle=color;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
}
function rect(g:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,color:string):void{
  g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,Math.min(r,w/2,h/2));g.fill();
}

/** Lightweight original 2.5D illustration. No graphics state influences the simulation. */
export class RunnerRenderer{
  private readonly images=new Map<string,HTMLImageElement>();
  private readonly ground=new RunnerGround();
  private readonly collectedPieces=new Set<string>();
  private pickupEffects:{row:number;piece:Piece;tick:number|null}[]=[];
  private combatTicks=-1;
  private combatDamage:Readonly<Record<string,number>>={};
  private impacts:{key:number;tick:number}[]=[];
  constructor(private readonly canvas:HTMLCanvasElement,private readonly asset:(id:string)=>string){}
  dispose():void{this.images.clear();this.clearCollects()}
  private collectKey(row:number,piece:Piece):string{return row+':'+piece.lane+':'+(piece.altitude??1)}
  retireCollected(row:number,piece:Piece):void{
    const key=this.collectKey(row,piece);
    if(!['pickup','ring','ally','module'].includes(piece.kind)||this.collectedPieces.has(key))return;
    this.collectedPieces.add(key);
    this.pickupEffects.push({row,piece,tick:null});
    if(this.pickupEffects.length>24)this.pickupEffects.shift();
  }
  clearCollects():void{this.collectedPieces.clear();this.pickupEffects=[]}
  private image(id:string|undefined):HTMLImageElement|null{
    if(!id)return null;
    let image=this.images.get(id);
    if(!image){image=new Image();image.src=this.asset(id);this.images.set(id,image)}
    return image.complete&&image.naturalWidth>0?image:null;
  }
  private fit(g:CanvasRenderingContext2D,image:HTMLImageElement,x:number,y:number,h:number,maxWidth:number):void{
    const scale=Math.min(h/image.naturalHeight,maxWidth/image.naturalWidth);
    const w=image.naturalWidth*scale,ht=image.naturalHeight*scale;
    g.drawImage(image,x-w/2,y-ht,w,ht);
  }
  draw(c:RunnerConfig,s:RunnerState,f:RunnerFrame,reduced:boolean,moving:boolean):void{
    const canvas=this.canvas,w=canvas.clientWidth,h=canvas.clientHeight;if(w<2||h<2)return;
    const dpr=Math.min(devicePixelRatio||1,reduced?1:1.75);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const g=canvas.getContext('2d');if(!g)return;
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const p=new RunnerProjection(c,f.distance,w,h,reduced);
    this.backdrop(g,p);
    if(c.profile==='flight')this.skyCorridor(g,p,reduced);
    else this.road(g,p,reduced);
    const actors:Draw[]=[];
    const grid=4;
    if(c.scenery?.length)for(let i=Math.floor(p.rearDistance/grid);i*grid<=p.farDistance;i++){
      const z=i*grid;
      for(const side of [-1,1]){
        const index=i*2+(side===1?1:0),r=hash(index);
        const point=p.at(z,1+side*(2.03+r*.40),c.profile==='flight'?Math.round(hash(index+14)*2):1);
        if(point.x<-p.bodyHeight*2||point.x>w+p.bodyHeight*2||point.y>h+p.bodyHeight)continue;
        actors.push({z,draw:()=>this.scenery(g,p,point,index)});
      }
    }
    const rear=p.rearDistance;
    let begin=Math.min(s.row,c.rows.length);
    while(begin>0&&c.rows[begin-1].at>=rear)begin--;
    const combat=c.profile==='troop'?troopCombat(s):null;
    for(let i=begin;i<c.rows.length;i++){
      const row=c.rows[i];
      const d=row.at-f.distance;
      if(d>p.range)break;
      if(row.at<rear)continue;
      for(const piece of row.pieces){
        const point=p.at(row.at,piece.lane,piece.altitude??1);
        if(combat&&piece.kind==='enemy'){
          const hp=enemyHealth(piece,i,combat);
          if(hp>0&&i>=s.row)actors.push({z:row.at,draw:()=>this.troopEnemy(g,p,point,piece,hp,f.distance)});
          continue;
        }
        const passed=row.at<=s.distance/100&&d<=0;
        if(passed&&this.collectedPieces.has(this.collectKey(i,piece)))continue;
        actors.push({z:row.at,draw:()=>{
          const fade=passed?Math.min(1,Math.max(0,(row.at-rear)/Math.max(.1,(p.distance-rear)*.22))):1;
          if(fade>=1)this.piece(g,p,point,piece,s,passed);
          else if(fade>0){g.save();g.globalAlpha=fade*fade*(3-2*fade);this.piece(g,p,point,piece,s,passed);g.restore();}
        }});
      }
    }
    if(combat){
      if(s.ticks<this.combatTicks){this.combatTicks=-1;this.combatDamage={};this.impacts=[]}
      if(s.ticks!==this.combatTicks){
        if(this.combatTicks>=0)for(const [key,amount] of Object.entries(combat.damage)){
          if(amount>(this.combatDamage[key]??0))this.impacts.push({key:Number(key),tick:s.ticks});
        }
        this.combatDamage=combat.damage;this.combatTicks=s.ticks;
        this.impacts=this.impacts.filter(impact=>s.ticks-impact.tick<8);
      }
      for(const impact of this.impacts){
        const z=c.rows[Math.floor(impact.key/3)]?.at;if(z===undefined||z<f.distance-1)continue;
        const q=p.at(z,impact.key%3),age=(s.ticks-impact.tick)/8;
        actors.push({z:z-.02,draw:()=>{
          const radius=p.bodyHeight*q.scale*(.17+age*.40);
          g.save();g.globalAlpha=1-age;g.strokeStyle='#c9faff';g.lineWidth=Math.max(2,radius*.14);
          g.beginPath();g.ellipse(q.x,q.y-p.bodyHeight*q.scale*.44,radius,radius*.8,0,0,tau);g.stroke();g.restore();
        }});
      }

      for(const pulse of combat.pulses){
        const lane=pulse.target%3,z=pulse.at/100;
        const mod=c.troop_modules?.loadouts.find(m=>m.id===pulse.module),sprite=this.image(mod?.projectile?.sprite??c.troop_projectile?.sprite);
        actors.push({z,draw:()=>this.troopPulse(g,p,z,lane,pulse.power,sprite,mod?.pattern)});
      }
    }
    if(c.length-f.distance<=p.range&&c.length>=f.distance-1.5){
      const goal=p.at(c.length);actors.push({z:c.length,draw:()=>this.finish(g,p,goal,c.length)});
    }
    actors.sort((a,b)=>b.z-a.z).forEach(item=>{
      const visibility=p.frontVisibility(item.z);if(visibility<=0)return;
      if(visibility>=1)item.draw();
      else{g.save();g.globalAlpha*=visibility;item.draw();g.restore();}
    });
    this.player(g,p,s,f,moving,reduced);
    this.contactFeedback(g,p,s,f,reduced);
    if(c.profile==='flight'&&s.boost>0&&!reduced){
      for(let i=0;i<13;i++){
        const angle=(i/13)*tau,phase=(hash(i)+f.distance*.19)%1;
        const x=w/2+Math.cos(angle)*w*phase*.75,y=h*.50+Math.sin(angle)*h*phase*.6;
        line(g,{x,y},{x:x+Math.cos(angle)*35,y:y+Math.sin(angle)*35},2,'#d7faff90');
      }
    }
  }
  private contactFeedback(g:CanvasRenderingContext2D,p:RunnerProjection,s:RunnerState,f:RunnerFrame,reduced:boolean):void{
    const h=p.bodyHeight,c=p.config,player=p.at(f.distance,f.lane,f.altitude);
    const lift=c.profile==='flight'?0:f.jump*h*1.22;
    if(reduced)this.pickupEffects=[];
    else{
      for(const effect of this.pickupEffects)effect.tick??=s.ticks;
      this.pickupEffects=this.pickupEffects.filter(effect=>s.ticks-(effect.tick??s.ticks)>=0&&s.ticks-(effect.tick??s.ticks)<7);
      for(const effect of this.pickupEffects){
        const row=c.rows[effect.row];if(!row)continue;
        const age=(s.ticks-(effect.tick??s.ticks))/7,ease=1-(1-age)*(1-age);
        const from=p.at(Math.max(row.at,f.distance-h/160),effect.piece.lane,effect.piece.altitude??1);
        const targetY=player.y-h*.55-lift;
        const x=from.x+(player.x-from.x)*ease,y=from.y-h*.30+(targetY-from.y+h*.30)*ease-h*.18*Math.sin(Math.PI*age);
        const module=c.troop_modules?.loadouts.find(m=>m.id===effect.piece.module_id),art=this.image(effect.piece.sprite??module?.sprite);
        g.save();g.globalAlpha=(1-age)*.9;
        if(art)this.fit(g,art,x,y+h*.17,h*(.50-.30*age),h*.55);
        const r=h*(.12+age*.24);g.strokeStyle='#ffe2a1';g.lineWidth=Math.max(1.5,h*.025);
        g.beginPath();g.ellipse(x,y,r,r*.75,0,0,tau);g.stroke();g.restore();
      }
    }
    // Existing invulnerability is a useful visible state for every profile, not a flashing overlay.
    if(s.protection>0&&c.profile!=='ground'){
      const rx=h*(c.profile==='troop'?.82:.66),ry=h*(c.profile==='troop'?.46:.54);
      g.save();g.globalAlpha=.72;g.strokeStyle='#f8c56d';g.lineWidth=Math.max(2,h*.021);
      g.beginPath();g.ellipse(player.x,player.y-h*.18-lift,rx,ry,0,0,tau);g.stroke();g.restore();
    }
  }
  private backdrop(g:CanvasRenderingContext2D,p:RunnerProjection):void{
    const {width:w,height:h,config:c}=p;
    const flight=c.profile==='flight';
    const grad=g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,flight?'#194d83':'#8fc3d1');grad.addColorStop(.52,flight?'#71b9e2':'#cad9c3');grad.addColorStop(1,flight?'#cae8ef':'#688d59');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    const bg=this.image(c.background);
    if(bg){
      const k=(c.background_fit==='contain'?Math.min:Math.max)(w/bg.naturalWidth,h/bg.naturalHeight);
      const bw=bg.naturalWidth*k,bh=bg.naturalHeight*k;
      g.drawImage(bg,(w-bw)/2,(h-bh)/2,bw,bh);
    }
    // Authored background is the full-strength distant scene, not a translucent overscaled layer.
  }
  private quad(g:CanvasRenderingContext2D,p:RunnerProjection,z:number,next:number,left:number,right:number,color:string):void{
    poly(g,[p.at(z,left),p.at(next,left),p.at(next,right),p.at(z,right)],color);
  }
  private road(g:CanvasRenderingContext2D,p:RunnerProjection,reduced:boolean):void{
    const colors=palette[p.config.profile==='troop'?'troop':'ground'];
    this.ground.draw(g,p,p.config.side_texture,this.image(p.config.side_texture?.texture_asset_id),
      p.config.road_texture,this.image(p.config.road_texture?.texture_asset_id),colors.grass,colors.road,reduced);
    const step=2,first=Math.floor(p.rearDistance/step),last=Math.ceil(p.groundFarDistance/step);
    for(let i=last;i>=first;i--){
      const far=(i+1)*step,near=i*step;
      const relative=(near+far)/2-p.distance;
      const detail=Math.max(0,Math.min(1,1-(relative-p.range*.38)/(p.range*.62)));
      if(detail<=0)continue;
      g.save();g.globalAlpha=detail*detail*(reduced?.5:1);
      for(const side of [-.5,2.48])this.quad(g,p,near,far,side,side+.02,'#3b3e3655');
      if(p.config.lane_markings===true&&i%3!==0)for(const divider of [.5,1.5])this.quad(g,p,near,far,divider-.012,divider+.012,'#f3e5bf88');
      g.restore();
    }
    for(const at of p.config.checkpoints??[]){
      if(at<p.rearDistance||at>p.farDistance)continue;
      const fade=p.frontVisibility(at);if(fade<=0)continue;
      g.save();g.globalAlpha*=fade;
      this.quad(g,p,at,at+.55,-.5,2.5,'#4ba5ae');
      for(let lane=0;lane<3;lane++)this.quad(g,p,at-.14,at+.04,lane-.34,lane+.34,'#c7ffff');
      g.restore();
    }
  }
  private skyCorridor(g:CanvasRenderingContext2D,p:RunnerProjection,reduced:boolean):void{
    // Three flight heights and three lanes remain spatially distinct; there is no ground road.
    for(let z=Math.floor(p.farDistance/5)*5;z>=p.rearDistance;z-=5){
      const fade=p.frontVisibility(z);if(fade<=0)continue;
      g.save();g.globalAlpha*=fade;
      for(let altitude=0;altitude<3;altitude++){
        const a=p.at(z,-.5,altitude),b=p.at(z,2.5,altitude);
        line(g,a,b,Math.max(.5,a.scale*2),altitude===1?'#def8ff80':'#e2f5ff45');
        if(!reduced)for(let lane=0;lane<3;lane++){
          const point=p.at(z,lane,altitude),r=point.scale*3.1;
          oval(g,point.x,point.y,r,r,'#e4faff9a');
        }
      }
      g.restore();
    }
    for(let altitude=0;altitude<3;altitude++)for(const lane of [-.52,2.52]){
      g.strokeStyle='#e3faff60';g.lineWidth=1.5;g.beginPath();
      for(let z=p.farDistance;z>=p.rearDistance;z-=1.5){
        const q=p.at(z,lane,altitude);
        if(z===p.farDistance)g.moveTo(q.x,q.y);else g.lineTo(q.x,q.y);
      }g.stroke();
    }
  }
  private cloud(g:CanvasRenderingContext2D,x:number,y:number,r:number,color:string):void{
    for(const [dx,dy,size] of [[-.7,.04,.62],[-.2,-.25,.78],[.42,-.02,.72],[.90,.17,.48]]){
      oval(g,x+dx*r,y+dy*r,r*size,r*size*.57,color);
    }
  }
  private scenery(g:CanvasRenderingContext2D,p:RunnerProjection,q:ProjectionPoint,i:number):void{
    const size=p.bodyHeight*q.scale*(.75+hash(i+3)*1.12);
    const list=p.config.scenery??[],sprite=list.length?this.image(list[Math.floor(hash(i+8)*list.length)].sprite):null;
    if(sprite){this.fit(g,sprite,q.x,q.y,size*1.65,size*2.1);return}
    // Missing or loading prop raster: leave the scene empty instead of drawing cartoon trees.
  }
  private label(g:CanvasRenderingContext2D,text:string,x:number,y:number,maxWidth:number,size:number,color='#fff9de'):void{
    const font=Math.max(11,Math.min(21,size));g.font='800 '+font+'px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
    const w=Math.min(maxWidth,g.measureText(text).width+14);
    rect(g,x-w/2,y-font*.77,w,font*1.54,5,'#1b3039e8');
    g.fillStyle=color;g.fillText(text,x,y,Math.max(8,w-8));
  }
  private piece(g:CanvasRenderingContext2D,p:RunnerProjection,q:ProjectionPoint,piece:Piece,state:RunnerState,passed:boolean):void{
    const h=p.bodyHeight*q.scale,w=Math.min(h*.98,q.laneWidth*.71),x=q.x,y=q.y;
    if(y<-h*2||y>p.height+h*2||x<-w||x>p.width+w)return;
    const img=this.image(piece.sprite);
    const flight=p.config.profile==='flight';
    if(img)this.fit(g,img,x,y+(flight?h*.36:0),h*1.2,q.laneWidth*.84);
    else switch(piece.kind){
      case 'pickup':
        if(!flight)oval(g,x,y,h*.22,h*.075,'#453a2c60');
        oval(g,x,y-h*(flight?0:.32),h*.20,h*.23,'#b67a23');oval(g,x,y-h*(flight?0:.35),h*.155,h*.19,'#ffde6e');
        oval(g,x-h*.045,y-h*(flight?.05:.40),h*.045,h*.065,'#fff6b8');break;
      case 'ring':{
        const r=h*.37;g.strokeStyle='#fff0a0';g.lineWidth=Math.max(2,r*.20);g.beginPath();g.ellipse(x,y,r,r*.79,0,0,tau);g.stroke();
        g.strokeStyle='#ffbd48';g.lineWidth=Math.max(1,r*.07);g.beginPath();g.ellipse(x,y,r*1.14,r*.91,0,0,tau);g.stroke();break;
      }
      case 'hurdle':
      case 'overhang':{
        const over=piece.kind==='overhang',bar=y-h*(over?.77:.32);
        oval(g,x,y,w*.55,h*.09,'#44352e55');
        rect(g,x-w/2,y-(over?h*.94:h*.48),w*.085,over?h*.94:h*.48,2,'#b76a34');
        rect(g,x+w/2-w*.085,y-(over?h*.94:h*.48),w*.085,over?h*.94:h*.48,2,'#b76a34');
        rect(g,x-w/2,bar-w*.065,w,w*.13,2,'#ed9842');
        for(let j=0;j<4;j++)rect(g,x-w/2+j*w/4,bar-w*.065,w*.11,w*.13,1,'#ffe0a2');break;
      }
      case 'module':{
        const mod=p.config.troop_modules?.loadouts.find(m=>m.id===piece.module_id),art=this.image(mod?.sprite);
        const top=y-h*1.1;rect(g,x-w*.45,top,w*.9,h*.94,7,'#7857b9');if(art)this.fit(g,art,x,y-h*.13,h*.65,w*.7);else this.label(g,'✦',x,y-h*.5,w*.8,h*.4,'#ffecb4');if(p.config.show_piece_labels)this.label(g,mod?.label??'Modul',x,top,w*.9,h*.18,'#fff2bc');break;}
      case 'gate':{
        const top=y-h*1.18,gateW=q.laneWidth*.84;
        const positive=piece.operation==='add'||piece.operation==='multiply';
        g.fillStyle=positive?'#39d0d523':'#e475612c';g.fillRect(x-gateW/2,top,gateW,h*1.18);
        for(const side of [-1,1])rect(g,x+side*gateW*.47-gateW*.026,top,gateW*.052,h*1.18,2,positive?'#a8f3f0':'#ffb29c');
        rect(g,x-gateW/2,top,gateW,h*.26,5,positive?'#237a91':'#a44948');
        g.fillStyle='#ffffff';g.font='900 '+Math.max(11,Math.min(26,h*.26))+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(pieceLabel(piece),x,top+h*.13,gateW*.86);
        break;
      }
      case 'block':
        if(flight){this.cloud(g,x,y,w*.53,'#344e68');line(g,{x:x-w*.18,y:y+h*.12},{x:x+w*.12,y:y-h*.18},Math.max(2,h*.065),'#ffda68')}
        else{
          oval(g,x,y,w*.56,h*.12,'#42382b55');
          rect(g,x-w/2,y-h*.78,w,h*.78,4,'#896849');
          poly(g,[{x:x-w/2,y:y-h*.78},{x:x-w*.18,y:y-h*.93},{x:x+w*.53,y:y-h*.93},{x:x+w/2,y:y-h*.78}],'#ba9867');
          line(g,{x:x-w*.36,y:y-h*.66},{x:x+w*.36,y:y-h*.14},Math.max(1,h*.035),'#c4a276');
          line(g,{x:x+w*.36,y:y-h*.66},{x:x-w*.36,y:y-h*.14},Math.max(1,h*.035),'#c4a276');
        }break;
      case 'ally':
      case 'enemy':
        if(flight)this.glider(g,x,y,h*.58,0,0,piece.kind==='enemy'?'#d97563':'#61c4b4',false,null);
        else for(let j=-1;j<=1;j++)this.person(g,x+j*w*.24,y,h*.59,j*2,0,0,piece.kind==='enemy'?'#c76955':'#63baa6',null);
        break;
    }
    if(!passed&&(p.config.show_piece_labels===true||piece.kind==='gate')){
      const label=piece.kind==='gate'?'→ '+gateCount(state.troop,piece.operation,piece.amount??0,p.config.max_troop??200):pieceLabel(piece);
      this.label(g,label,x,y-h*(flight?.53:piece.kind==='gate'?.88:piece.kind==='overhang'?1.13:piece.kind==='block'?1.05:piece.kind==='hurdle'?.65:.68),
        Math.max(50,q.laneWidth*.95),h*.19);
    }
  }
  private troopEnemy(g:CanvasRenderingContext2D,p:RunnerProjection,q:ProjectionPoint,piece:Piece,hp:number,distance:number):void{
    const h=p.bodyHeight*q.scale, x=q.x,y=q.y;
    const max=piece.amount??1,art=this.image(piece.sprite),size=h*.93;
    oval(g,x,y,h*.33,h*.105,'#3b242d66');
    if(art)this.fit(g,art,x,y,size,q.laneWidth*.8);
    else this.person(g,x,y,size,distance*3,0,0,'#dc8365',null);
    const w=Math.min(q.laneWidth*.82,h*.83),barY=y-size-h*.12;
    rect(g,x-w/2,barY,w,Math.max(4,h*.09),2,'#492d3b');
    rect(g,x-w/2,barY,Math.max(1,w*hp/max),Math.max(4,h*.09),2,hp/max>.35?'#f0a75c':'#f97575');
    this.label(g,String(hp),x,barY-h*.13,Math.max(w,30),h*.18,'#ffb79b');
  }
  private troopPulse(g:CanvasRenderingContext2D,p:RunnerProjection,z:number,lane:number,power:number,art:HTMLImageElement|null,pattern?:string):void{
    const color=pattern==='surge'?'#dcaaff':pattern==='rapid'?'#ffeb83':'#64dbff';
    const count=Math.min(5,Math.max(1,Math.ceil(power/3)));
    for(let i=0;i<count;i++){
      const lateral=(i-(count-1)/2)*.12,point=p.at(z-i*.20,lane+lateral),h=p.bodyHeight*point.scale;
      const x=point.x,y=point.y-h*.42;
      const tail=p.at(z-i*.20-.75,lane+lateral);
      line(g,{x:tail.x,y:tail.y-p.bodyHeight*tail.scale*.42},{x,y},Math.max(1,h*.045),color+'90');
      oval(g,x,y,Math.max(2,h*.075),Math.max(2,h*.075),color+'80');
      if(art)this.fit(g,art,x,y+h*.09,h*.18,h*.19);
      else oval(g,x,y,Math.max(1.5,h*.042),Math.max(1.5,h*.042),'#eaffff');
    }
  }
  private finish(g:CanvasRenderingContext2D,p:RunnerProjection,q:ProjectionPoint,z:number):void{
    if(p.config.profile==='flight'){
      const r=p.bodyHeight*q.scale*.75;
      g.strokeStyle='#ffdb63';g.lineWidth=Math.max(3,r*.14);g.beginPath();g.ellipse(q.x,q.y,r,r*.78,0,0,tau);g.stroke();
      this.label(g,'ZIEL',q.x,q.y-r,100,q.scale*25);return;
    }
    this.quad(g,p,z,z+.45,-.5,2.5,'#fbedd1');
    for(let i=0;i<9;i+=2)this.quad(g,p,z,z+.45,-.5+i/3,-.5+(i+1)/3,'#33484b');
    this.label(g,'ZIEL',q.x,q.y-p.bodyHeight*q.scale,120,q.scale*27);
  }
  /** Rear-facing articulated runner. The provided idle sprite can supply head/torso; limbs and
   * crouch are independent geometry, so fallback does not pulse or squash a whole static image. */
  private person(g:CanvasRenderingContext2D,x:number,y:number,h:number,stride:number,jump:number,slide:number,color:string,art:HTMLImageElement|null):void{
    g.save();g.translate(x,y);
    const crouch=slide*.34,bob=jump>0?0:Math.sin(stride*2)*h*.025;
    const hip=-h*(.40-crouch)+bob,shoulder=hip-h*(.30-slide*.08),head=shoulder-h*.18;
    const feet=[Math.sin(stride),-Math.sin(stride)];
    for(let i=0;i<2;i++){
      const sign=i===0?-1:1,hipPoint={x:sign*h*.095,y:hip},swing=feet[i];
      const knee={x:sign*h*(.13+slide*.22),y:hip+h*(.18-jump*.13)};
      const foot={x:sign*h*(.13+slide*.33)+swing*h*.065,y:-h*(Math.max(0,swing)*.15+jump*.13+slide*.035)};
      line(g,hipPoint,knee,h*.09,'#254355');line(g,knee,foot,h*.07,'#4d6771');
      oval(g,foot.x,foot.y,h*.075,h*.042,'#233c44');
      const elbow={x:sign*h*(.23+slide*.19),y:shoulder+h*(.15-swing*.09-jump*.18)};
      const hand={x:sign*h*(.19+slide*.30),y:shoulder+h*(.26-swing*.10-jump*.27)};
      line(g,{x:sign*h*.13,y:shoulder},elbow,h*.07,'#264553');line(g,elbow,hand,h*.054,'#dce4dc');
    }
    g.save();g.translate(slide*h*.11,hip);g.rotate(slide*.55);
    if(art){
      // Clip the upper part of a static identity sprite; the actual feet above are the animated rig.
      const sourceH=art.naturalHeight*.64,ratio=art.naturalWidth/sourceH;
      const drawH=h*.54,drawW=Math.min(h*.59,drawH*ratio);
      g.drawImage(art,0,0,art.naturalWidth,sourceH,-drawW/2,-drawH,drawW,drawH);
    }else{
      rect(g,-h*.19,shoulder-hip,h*.38,Math.max(h*.13,hip-shoulder),h*.08,color);
      rect(g,-h*.13,shoulder-hip+h*.045,h*.26,h*.15,h*.04,'#8cc6bd');
      oval(g,0,head-hip,h*.17,h*.15,'#e7d5a5');
      rect(g,-h*.14,head-hip-h*.035,h*.28,h*.10,h*.04,'#315462');
    }
    g.restore();g.restore();
  }
  private glider(g:CanvasRenderingContext2D,x:number,y:number,h:number,bank:number,pitch:number,color:string,boost:boolean,pilot:HTMLImageElement|null):void{
    g.save();g.translate(x,y);g.rotate(bank*.32);g.translate(0,-pitch*h*.11);
    const thrust=boost?1.6:1;
    poly(g,[{x:-h*.115,y:h*.34},{x:0,y:h*.34+h*.55*thrust},{x:h*.115,y:h*.34}],boost?'#ffdf67b8':'#9fe7f3b8');
    poly(g,[{x:-h*.14,y:-h*.17},{x:-h*.72,y:h*.12},{x:-h*.63,y:h*.31},{x:-h*.12,y:h*.18}],color);
    poly(g,[{x:h*.14,y:-h*.17},{x:h*.72,y:h*.12},{x:h*.63,y:h*.31},{x:h*.12,y:h*.18}],color);
    oval(g,0,0,h*.23,h*.46,'#244553');oval(g,0,-h*.07,h*.17,h*.37,'#e0e6df');
    oval(g,0,-h*.14,h*.12,h*.19,'#539da9');
    if(pilot)this.fit(g,pilot,0,h*.03,h*.45,h*.28);
    poly(g,[{x:-h*.12,y:h*.23},{x:-h*.29,y:h*.41},{x:h*.29,y:h*.41},{x:h*.12,y:h*.23}],'#a2c6c5');
    g.restore();
  }
  private player(g:CanvasRenderingContext2D,p:RunnerProjection,s:RunnerState,f:RunnerFrame,moving:boolean,reduced:boolean):void{
    const c=p.config,h=p.bodyHeight,anim=c.player_animation,ground=p.at(f.distance,f.lane,f.altitude);
    // Warm up all authored frames, so the first rotation has no missing-image flicker.
    const slideFrames:readonly RunnerFrameMedia[]=anim?.slide?(Array.isArray(anim.slide)?anim.slide:[anim.slide as RunnerFrameMedia]):[];
    for(const m of [...(anim?.run??[]),...(anim?.flight??[]),...(anim?.fire??[]),...(anim?.idle?[anim.idle]:[]),...(anim?.jump?[anim.jump]:[]),...slideFrames])this.image(m.sprite);
    const frameOf=(frames:readonly RunnerFrameMedia[]|undefined):HTMLImageElement|null=>{
      if(!frames?.length)return null;
      const loaded=frames.map(frame=>this.image(frame.sprite));
      const first=loaded.find(image=>image!==null)??null;
      if(loaded.some(image=>image===null))return first;
      const i=moving?Math.floor(f.distance*3.8)%frames.length:0;
      return loaded[Math.max(0,i)]??first;
    };
    if(c.profile==='flight'){
      const sprite=frameOf(anim?.flight),pilot=this.image(anim?.idle?.sprite??c.player_sprite);
      if(s.shot>0){
        const end=p.at(f.distance+Math.min(p.range*.55,13),f.lane,f.altitude);
        line(g,{x:ground.x,y:ground.y-h*.30},end,Math.max(2,h*.065),'#b6f6ffcc');
        oval(g,end.x,end.y,h*.13,h*.13,'#e7fcff99');
      }
      if(sprite){g.save();g.translate(ground.x,ground.y);g.rotate(f.bank*.20);this.fit(g,sprite,0,h*.5,h*1.15,h*1.6);g.restore()}
      else this.glider(g,ground.x,ground.y,h,f.bank,f.pitch,'#f3bf56',s.boost>0,pilot);
      return;
    }
    const heroArt=this.image(anim?.idle?.sprite??c.player_sprite);
    const runImages=anim?.run?.map(frame=>this.image(frame.sprite));
    const runIndex=runImages?.length&&runImages.every(img=>img!==null)?(moving?Math.max(0,Math.floor(f.distance*3.8)%runImages.length):0):runImages?.findIndex(img=>img!==null)??-1;
    const mirroredRun=!!anim?.run?.[runIndex]?.mirror_x;
    const jump=s.jump>0||f.jump>.02,slide=s.slide>0||f.slide>.02,slideIndex=Math.min(slideFrames.length-1,Math.max(0,Math.floor((16-s.slide)/16*slideFrames.length))),slideMedia=slideFrames[slideIndex],slideArt=this.image(slideMedia?.sprite)??slideFrames.map(m=>this.image(m.sprite)).find(img=>img!==null)??null,pose=jump?this.image(anim?.jump?.sprite):slide?slideArt:
      moving?(frameOf(anim?.run)??heroArt):heroArt;
    if(c.profile==='troop'){
      const firing=troopCombat(s).cooldown>=4,firePose=firing?frameOf(anim?.fire):null;
      const count=Math.min(s.troop,16),size=h*(count===1?.93:.54),cols=Math.min(4,Math.ceil(Math.sqrt(count)));
      for(let i=count-1;i>=0;i--){
        const row=Math.floor(i/cols),col=i%cols,x=ground.x+(col-(Math.min(cols,count-row*cols)-1)/2)*size*.51,y=ground.y-row*size*.35;
        oval(g,x,y,size*.24,size*.087,'#293c3760');
        if(firePose||pose||heroArt)this.fit(g,(firePose||pose||heroArt)!,x,y,size,size*.78);else this.person(g,x,y,size,moving?f.stride+i*.53:0,0,0,'#e3bd67',null);
        if(firing&&row===0){oval(g,x,y-size*.72,size*.13,size*.13,'#75e4ff99');oval(g,x,y-size*.72,size*.055,size*.055,'#edffff')}
      }
      return;
    }
    const lift=f.jump*h*1.22;
    oval(g,ground.x,ground.y,h*(.30-f.jump*.11),h*(.09-f.jump*.03),'#263e3955');
    if(s.protection>0&&!reduced){g.strokeStyle='#f8c56d';g.lineWidth=2;g.beginPath();g.ellipse(ground.x,ground.y-h*.48-lift,h*.48,h*.65,0,0,tau);g.stroke()}
    if(pose||heroArt){g.save();g.translate(ground.x,ground.y-lift);g.rotate(f.bank*.085);if((slide&&slideArt&&slideMedia?.mirror_x)||(!jump&&!slide&&moving&&mirroredRun))g.scale(-1,1);
      if(slide&&!slideArt&&heroArt){g.translate(0,-h*.23);g.rotate(-Math.PI*.40*Math.max(.65,f.slide));this.fit(g,heroArt,0,h*.5,h,h*.95);}
      else this.fit(g,(pose||heroArt)!,0,0,h,slide?h*1.35:h*.95);g.restore()}
    else this.person(g,ground.x,ground.y-lift,h,moving?f.stride:0,f.jump,f.slide,'#67b7b2',null);

  }
}
