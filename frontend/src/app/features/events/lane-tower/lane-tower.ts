import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { DataValue } from '../../../models/dynamic-data.types';
import { InputModeService } from '../../../services/input-mode.service';
import { pulseHaptic } from '../../../services/haptics';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { MobileBoardDrag, type DragGhost } from '../mobile-board-drag';
import { BoardNavigation } from '../assembly/board-navigation';
import { LaneTowerConfig, TowerState, Projectile, Defender, advance, collect, initialState, place, placementProblem, remove, restoreState, schedule, terrain, waveNumber } from './lane-tower.rules';

interface TowerFlash { id:string; lane:number; position:number; label:string; kind:'hit'|'burst'|'guard'|'attack'|'muzzle'; }
interface IncomeFly { id:string; x:number; y:number; dx:number; dy:number; amount:number; }

@Component({
  imports:[SolvedTransition],
  selector:'qst-lane-tower',
  templateUrl:'./lane-tower.html',
  styleUrls:['./lane-tower.scss','./lane-tower-mobile.scss'],
  host:{class:'episode-stage-fill'},
  changeDetection:ChangeDetectionStrategy.OnPush,
})
export class LaneTower {
  readonly config=input.required<LaneTowerConfig>();
  readonly context=input.required<EventContext>();
  private readonly content=inject(ContentService);
  private readonly inputMode=inject(InputModeService);
  private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly supplyHud=viewChild<ElementRef<HTMLElement>>('supplyHud');
  protected readonly incomeFlights=signal<readonly IncomeFly[]>([]);
  protected readonly settingsOpen=signal(false);
  private flightId=0;
  private flightTimers=new Set<ReturnType<typeof setTimeout>>();
  private noticeTimer:ReturnType<typeof setTimeout>|undefined;
  private readonly voice=inject(NarrationService);
  private readonly sound=inject(GameSound);
  private readonly document=inject(DOCUMENT);
  protected readonly stage=inject(StagePause);
  private readonly run=inject(EpisodeRun);
  private readonly finish=this.run.bindFinish();
  private readonly saved=signal<DataValue>(null);
  protected readonly state=signal<TowerState|null>(null);
  protected readonly selected=signal<number|null>(null);
  protected readonly dragGhost=signal<DragGhost|null>(null);
  protected readonly hoverTile=signal<string|null>(null);
  private readonly palette=viewChild<ElementRef<HTMLElement>>('palette');
  protected readonly trayOverflow=signal(false);
  protected readonly trayBack=signal(false);
  protected readonly trayForward=signal(false);
  private readonly touchDrag:MobileBoardDrag<number>;
  protected readonly shovel=signal(false);
  protected readonly paused=signal(false);
  protected readonly slow=signal(false);
  protected readonly notice=signal('');
  protected readonly flashes=signal<readonly TowerFlash[]>([]);
  protected readonly spawns=computed(()=>schedule(this.config()));
  protected readonly lanes=computed(()=>Array.from({length:this.config().lanes},(_,i)=>i));
  protected readonly depths=computed(()=>Array.from({length:this.config().depth},(_,i)=>i));
  protected readonly wave=computed(()=>this.state()?waveNumber(this.config(),this.state()!):1);
  protected readonly remaining=computed(()=>this.spawns().length-(this.state()?.spawned??0)+(this.state()?.enemies.length??0));
  protected readonly nextWave=computed(()=>this.config().waves.find(w=>w.at>(this.state()?.tick??0)));
  protected readonly warnedLanes=computed(()=>new Set(this.nextWave()?.groups.map(g=>g.lane)??[]));
  protected readonly secondsToWave=computed(()=>Math.max(0,Math.ceil(((this.nextWave()?.at??0)-(this.state()?.tick??0))/10)));
  protected readonly defenders=computed(()=>this.config().defenders.map((d,i)=>({...d,index:i})));
  protected readonly active=computed(()=>['running','planning'].includes(this.state()?.phase??''));
  protected readonly canInteract=computed(()=>this.active()&&!this.paused()&&!this.stage.isOpen()&&!this.settingsOpen());
  private finished=false;
  constructor(){
    const destroy=inject(DestroyRef);
    const host=this.host;
    destroy.onDestroy(new BoardNavigation(host,false,()=>this.stage.isOpen()).attach());
    this.touchDrag=new MobileBoardDrag(host,g=>{
      this.dragGhost.set(g);
      this.hoverTile.set(g?this.targetTile(this.document.elementFromPoint(g.x,g.y))?.dataset['towerTile']??null:null);
    },index=>{
      const s=this.state();if(!s||!this.canInteract()||this.document.hidden||this.unavailable(index,s))return false;
      this.choose(index);return true;
    },(index,hit)=>{
      const coords=this.targetTile(hit)?.dataset['towerTile']?.split(':').map(Number);
      if(!coords||coords.length!==2||this.selected()!==index||!this.canInteract()||this.document.hidden)return;
      const [lane,depth]=coords;if(!Number.isInteger(lane)||!Number.isInteger(depth))return;
      this.tap(lane,depth);
    },'up',true);
    effect(()=>{
      if(!this.canInteract())untracked(()=>this.touchDrag.cancel());
    });
    effect(onCleanup=>{
      const el=this.palette()?.nativeElement;
      if(!el)return;
      const read=()=>this.updateTray();
      const observer=new ResizeObserver(read);
      observer.observe(el);
      for(const child of el.children)observer.observe(child);
      read();
      onCleanup(()=>observer.disconnect());
    });
    destroy.onDestroy(()=>this.touchDrag.destroy());
    this.run.trackInteraction({towerState:this.saved});
    const interrupt=()=>{this.touchDrag.cancel();if(this.state()?.phase==='running'){this.paused.set(true);this.saved.set(this.state());}};
    const hidden=()=>{if(this.document.hidden)interrupt();};
    const win=this.document.defaultView;
    win?.addEventListener('blur',interrupt);
    const keyboard=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.repeat||event.ctrlKey||event.metaKey||event.altKey||this.stage.isOpen()||this.document.hidden||
        (this.document.activeElement!==this.document.body&&!host.contains(this.document.activeElement)))return;
      if(event.key==='Escape'){
        if(this.settingsOpen()){this.settings();event.preventDefault();event.stopPropagation();}
        else if(this.selected()!==null||this.shovel()){this.clearSelection();event.preventDefault();event.stopPropagation();}
      } else if(this.canInteract()&&/^[1-9]$/.test(event.key)){
        const index=Number(event.key)-1;
        if(index<this.config().defenders.length){this.choose(index);event.preventDefault();}
      }
    };
    host.addEventListener('keydown',keyboard);
    this.document.addEventListener('visibilitychange',hidden);
    destroy.onDestroy(()=>{this.document.removeEventListener('visibilitychange',hidden);win?.removeEventListener('blur',interrupt);host.removeEventListener('keydown',keyboard);for(const id of this.flightTimers)clearTimeout(id);clearTimeout(this.noticeTimer);});
    let last=0;
    const timer=setInterval(()=>{
      const now=performance.now(), elapsed=now-last;
      const s=this.state();
      if (!s || s.phase!=='running' || this.paused() || this.settingsOpen() || this.stage.isOpen() || this.document.hidden) {last=now;return;}
      if(elapsed<(this.slow()?200:100))return;
      last=now;
      const next=advance(this.config(),s,this.spawns());
      this.flashes.set(this.feedback(s,next));
      this.income(s,next);
      this.state.set(next);
      if(next.tick%10===0||next.phase!==s.phase)this.saved.set(next);
      if(next.phase!==s.phase)this.sound.play(next.phase==='won'?'gate_right':'gate_wrong');
    },50);
    destroy.onDestroy(()=>clearInterval(timer));
    afterNextRender(()=>{
      const s=restoreState(this.config(),this.saved());
      this.state.set(s);if(!this.config().collect_supply&&s.pending===0&&this.saved()!==null)this.saved.set(s);last=performance.now();
      if(s.phase==='running')this.paused.set(true);
    });
  }
  protected url(id:string):string{return this.content.assetUrl(this.context(),id);}
  protected speak():void{this.voice.speak(this.config().instruction);}
  protected settings():void{
    this.settingsOpen.update(v=>!v);
    if(this.settingsOpen()) {
      this.saved.set(this.state());
      this.touchDrag.cancel();
    }
    const open=this.settingsOpen();
    // Focus only after the overlay's inert attributes have been painted.
    this.document.defaultView?.requestAnimationFrame(()=>{
      if(this.settingsOpen()===open&&!this.stage.isOpen())this.host.querySelector<HTMLElement>(open?'.settings-panel button':'.gear')?.focus();
    });
  }
  protected clearSelection():void{this.selected.set(null);this.shovel.set(false);this.touchDrag.cancel();this.inform('');}
  protected get touchMode():boolean{return this.inputMode.mode()==='touch';}
  protected keyboardMode():boolean{return this.inputMode.mode()==='keyboard';}
  protected projectileColor(shot:Projectile):string{return (shot.source===undefined?undefined:this.config().defenders[shot.source]?.projectile_color)??'#f1ff9d';}
  protected projectileSprite(shot:Projectile):string|null{const id=shot.source===undefined?undefined:this.config().defenders[shot.source]?.projectile_sprite_asset_id;return id?this.url(id):null;}
  protected roleIcon(d:Defender):string{return ({shooter:'➤',blocker:'⛨',generator:'✦',burst:'✷',support:'◇'})[d.role];}
  private haptic(ms=12):void{pulseHaptic(ms,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined)}
  private inform(text:string):void{clearTimeout(this.noticeTimer);this.notice.set(text);if(text)this.noticeTimer=setTimeout(()=>this.notice.set(''),2000);}
  private launchIncome(amount:number,from:HTMLElement|null):void{
    if(amount<=0)return;
    const target=this.supplyHud()?.nativeElement.getBoundingClientRect();
    const board=this.host.querySelector<HTMLElement>('.board')?.getBoundingClientRect();
    if(!target||!board)return;
    const source=from?.getBoundingClientRect();
    const x=source?source.left+source.width*.5:board.left+board.width*.72;
    const y=source?source.top+source.height*.35:board.top+board.height*.15;
    const id='income-'+(++this.flightId);
    this.incomeFlights.update(all=>[...all,{id,x,y,dx:target.left+target.width/2-x,dy:target.top+target.height/2-y,amount}].slice(-30));
    const timer=setTimeout(()=>{this.incomeFlights.update(all=>all.filter(t=>t.id!==id));this.flightTimers.delete(timer);},650);
    this.flightTimers.add(timer);
  }
  private income(old:TowerState,next:TowerState):void{
    if(this.config().collect_supply)return;
    let amount=next.supply-old.supply;
    if(amount<=0)return;
    for(const placed of old.placed){
      const d=this.config().defenders[placed.type],after=next.placed.find(p=>p.lane===placed.lane&&p.depth===placed.depth&&p.type===placed.type);
      if(d.role!=='generator'||!after||after.ready<=placed.ready)continue;
      const n=Math.min(amount,d.power);amount-=n;
      this.launchIncome(n,this.host.querySelector<HTMLElement>('[data-tower-tile="'+placed.lane+':'+placed.depth+'"]'));
    }
    if(amount>0)this.launchIncome(amount,null);
  }
  protected ground(lane:number,depth:number){return terrain(this.config(),lane,depth);}
  protected tileArt(kind:'land'|'water'|'blocked'|'guard'|'resource'):string|null{
    const id=this.config().tile_art?.[kind],src=id?this.url(id):null;
    return src&&!this.failedTileArt().has(src)?src:null;
  }
  private readonly failedTileArt=signal<ReadonlySet<string>>(new Set());
  protected tileArtFailed(src:string):void{this.failedTileArt.update(old=>old.has(src)?old:new Set([...old,src]));}
  protected units(lane:number,depth:number){return this.state()?.placed.filter(p=>p.lane===lane&&p.depth===depth)??[];}
  protected laneEnemies(lane:number){return this.state()?.enemies.filter(e=>e.lane===lane)??[];}
  protected shots(lane:number){return this.state()?.projectiles?.filter(p=>p.lane===lane)??[];}
  protected laneFlashes(lane:number){return this.flashes().filter(f=>f.lane===lane);}
  protected canPlace(lane:number,depth:number){const s=this.state(),type=this.selected();return this.canInteract()&&!!s&&type!==null&&!placementProblem(this.config(),s,type,lane,depth);}
  protected warning(lane:number){return this.warnedLanes().has(lane)&&(this.state()?.phase==='planning'||this.secondsToWave()<=5);}
  private feedback(old:TowerState,next:TowerState):TowerFlash[]{
    const c=this.config(),fx:TowerFlash[]=[],tick=next.tick;
    for(const enemy of old.enemies){const after=next.enemies.find(e=>e.index===enemy.index);const hp=after?.health??0;
      if(hp<enemy.health && (after||enemy.position>c.enemies[enemy.type].speed+5))fx.push({id:'enemy'+enemy.index+':'+tick,lane:enemy.lane,position:enemy.position,label:hp===0?'':'−'+(enemy.health-hp),kind:'hit'});
    }
    for(const p of old.placed){const after=next.placed.find(q=>q.lane===p.lane&&q.depth===p.depth&&q.type===p.type),d=c.defenders[p.type];
      if(!after&&d.role==='burst'&&p.ready<=next.tick)fx.push({id:'burst'+p.lane+':'+p.depth+':'+tick,lane:p.lane,position:p.depth*100+50,label:'',kind:'burst'});
      else if(after&&after.health<p.health)fx.push({id:'attack'+p.lane+':'+p.depth+':'+tick,lane:p.lane,position:p.depth*100+50,label:'−'+(p.health-after.health),kind:'attack'});

    }
    for(const p of next.projectiles){if(Math.floor(p.id/100)===tick)fx.push({id:'muzzle'+p.id+':'+tick,lane:p.lane,position:p.position,label:'',kind:'muzzle'});}
    old.guards.forEach((v,lane)=>{if(v&&!next.guards[lane])fx.push({id:'guard'+lane+':'+tick,lane,position:40,label:'',kind:'guard'});});
    return [...this.flashes().filter(f=>Number(f.id.split(':').at(-1))>=tick-5),...fx].slice(-60);
  }
  protected visitors(lane:number,depth:number){return this.state()?.enemies.filter(e=>e.lane===lane&&Math.floor((e.position-1)/100)===depth)??[];}
  private targetTile(hit:Element|null):HTMLElement|null{
    const tile=hit?.closest<HTMLElement>('[data-tower-tile]');
    return tile&&this.host.contains(tile)?tile:null;
  }
  protected updateTray():void{
    const el=this.palette()?.nativeElement;if(!el)return;
    const max=Math.max(0,el.scrollWidth-el.clientWidth);
    this.trayOverflow.set(max>2);this.trayBack.set(el.scrollLeft>2);this.trayForward.set(el.scrollLeft<max-2);
  }
  protected scrollTray(direction:number):void{
    const el=this.palette()?.nativeElement;if(el)el.scrollBy({left:direction*Math.max(44,el.clientWidth*.8),behavior:'instant'});
  }
  protected dragStart(event:PointerEvent,index:number):void{
    const s=this.state();
    if(s&&this.canInteract()&&!this.document.hidden&&!this.unavailable(index,s))this.touchDrag.start(event,index,this.config().defenders[index].label);
  }
  protected tapDefender(event:MouseEvent,index:number):void{if(this.touchDrag.click(event,true))this.choose(index)}
  protected tilePointerDown(event:PointerEvent):void{this.touchDrag.resetClick(event);}
  protected tileClick(event:MouseEvent,lane:number,depth:number):void{
    if(this.touchDrag.click(event,true))this.tap(lane,depth);
  }
  protected choose(index:number):void{const s=this.state();if(!s||!this.canInteract()||this.unavailable(index,s))return;this.selected.set(index);this.shovel.set(false);this.inform('');this.haptic(9);}
  protected chooseShovel():void{if(!this.canInteract())return;this.touchDrag.cancel();this.shovel.set(true);this.selected.set(null);this.inform('');this.haptic(9);}
  protected unavailable(index:number,s:TowerState):string{
    const d=this.config().defenders[index];
    if((d.unlock_wave??1)>this.wave())return 'Ab Welle '+d.unlock_wave;
    if(s.phase==='running'&&s.cooldowns[index]>s.tick)return 'Lädt '+Math.ceil((s.cooldowns[index]-s.tick)/10)+' s';
    if(s.supply<d.cost)return 'Vorrat fehlt';
    return '';
  }
  protected cellLabel(lane:number,depth:number):string{
    return 'Bahn '+(lane+1)+', Feld '+(depth+1)+', '+this.ground(lane,depth)+
      this.units(lane,depth).map(p=>', '+this.config().defenders[p.type].label).join('')+
      this.visitors(lane,depth).map(e=>', '+this.config().enemies[e.type].label+', '+e.health+' Leben').join('');
  }
  protected tap(lane:number,depth:number):void{
    const s=this.state(), type=this.selected();
    if(!s||!this.canInteract()||this.document.hidden)return;
    if(this.shovel()){
      const next=remove(this.config(),s,lane,depth);
      this.update(next);if(next===s)this.inform('Hier steht keine Figur.');else{this.clearSelection();this.haptic(12);this.sound.play('tap');}return;
    }
    if(type===null){this.inform('Zuerst eine Figur wählen.');return;}
    const issue=placementProblem(this.config(),s,type,lane,depth);
    if(issue){this.inform(issue);return;}
    this.update(place(this.config(),s,type,lane,depth));this.sound.play('tap');this.haptic(16);this.inform('');
  }
  protected start():void{const s=this.state();if(s?.phase==='planning'&&this.canInteract()){this.update({...s,phase:'running'});this.haptic(12);this.inform('');}}
  protected gather():void{const s=this.state();if(s&&this.canInteract()&&s.pending){this.launchIncome(s.pending,this.supplyHud()?.nativeElement??null);this.update(collect(s));this.sound.play('collect');this.haptic(12);}}
  protected retry():void{if(this.stage.isOpen()||this.settingsOpen())return;this.touchDrag.cancel();this.flashes.set([]);this.paused.set(false);this.selected.set(null);this.shovel.set(false);this.inform('');this.update(initialState(this.config()));}
  protected roleText(index:number):string {
    const d=this.config().defenders[index];
    switch(d.role){
      case 'shooter':return 'Schuss '+d.power+' · Reichweite '+d.range;
      case 'burst':return 'Impuls '+d.power+' · Reichweite '+d.range;
      case 'generator':return '+'+d.power+' Vorrat / '+(d.interval/10)+' s';
      case 'blocker':return 'Blocker';
      case 'support':return 'Unterlage';
    }
  }
  protected done():void{if(this.state()?.phase==='won'&&!this.finished){this.finished=true;this.finish({kind:'story'});}}
  protected togglePause():void{
    this.paused.update(v=>!v);this.haptic(9);
    const s=this.state();if(s)this.saved.set(s);
  }
  private update(s:TowerState):void{this.state.set(s);this.saved.set(s);}
}
