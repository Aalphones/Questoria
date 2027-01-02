import {PhysicsFeedback,contactSamples,type PhysicsSample} from '../../../services/physics/contact-feedback';
import {PhysicsAudio} from '../../../services/physics/physics-audio';
import {readRallyControls} from './rally-input';
import {FloatingStick} from '../floating-stick';
import type {ControlArtKey} from '../../../services/control-art';
import {ActionPad,padButton} from '../action-pad';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef,
  inject, input, NgZone, output, signal, untracked, viewChild } from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import {VehicleAudio} from '../../../services/vehicle-audio';
import { GameSound } from '../../../services/game-sound.service';
import { InputModeService, pulseHaptic } from '../../../services/input-mode.service';
import { ProfileService } from '../../../services/profile.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { clamp, DriverInput, lapsDone, makeTrack, RallyConfig, RallyInputBatch, RallyLane, RaceState, rank, restoreRace, restoreRaceAsync,
  startRace, startRaceLegacy, stepRace, surfaceAt, TICK_MS } from './rally.rules';
import {prepareRallyPhysics,rallyPhysicsPrepared,disposeRigidRace,rigidRallyVisual} from './rally-physics';
import { RallyRenderer } from './rally-render';

@Component({
  imports:[SolvedTransition],
  selector:'qst-micro-rally',templateUrl:'./micro-rally.html',styleUrls:['./micro-rally.scss','./rally-garage.scss','./rally-controls.scss'],
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill',role:'group','[attr.aria-label]':'config().title',
    '(window:keydown)':'key($event,true)','(window:keyup)':'key($event,false)',
    '(window:blur)':'pause()','(window:orientationchange)':'pause()','(document:visibilitychange)':'visibility()',
    '(window:pointermove)':'pointerMove($event)','(window:pointerup)':'pointerUp($event)','(window:pointercancel)':'pointerCancel($event)'},
})
export class MicroRally {
  private readonly content=inject(ContentService);
  private readonly sound=inject(GameSound);
  private readonly contactFeedback=new PhysicsFeedback();
  private readonly physicsAudio=new PhysicsAudio();
  private readonly audio=new VehicleAudio(id=>this.content.assetUrl(this.context(),id));
  private readonly profile=inject(ProfileService);
  protected readonly inputMode=inject(InputModeService);
  protected readonly screenControls=computed(()=>this.inputMode.showTouchControls()||this.inputMode.device()==='mouse');
  private readonly run=inject(EpisodeRun,{optional:true});
  private readonly stagePause=inject(StagePause,{optional:true});
  private resumeAfterStage=false;
  private resumeAfterSettings=false;
  private readonly zone=inject(NgZone);
  private readonly finishStep=this.run?.bindFinish(()=>this.context().output);
  readonly config=input.required<RallyConfig>();
  readonly context=input.required<WorldRelease & Partial<EventContext>>();
  /** null = mission, empty string = direct-game ready; direct snapshots are canonical. */
  readonly externalState=input<string|null>(null);
  readonly busy=input(false);
  readonly raceStarted=output<{vehicle:number;assisted:boolean}>();
  readonly raceAdvanced=output<readonly RallyInputBatch[]>();
  readonly restartRequested = output<void>();
  private readonly canvas=viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly track=computed(()=>makeTrack(this.config()));
  protected readonly state=signal<RaceState|null>(null);
  protected readonly active=signal(false);
  protected readonly countdown=signal(0);
  private countdownStart=0;
  protected readonly pending=signal(false);
  protected readonly started=signal(false);
  protected readonly selected=signal(0);
  protected readonly assisted=signal(false);
  protected readonly autoThrottle=signal(false);
  protected readonly laneAssist=signal(false);
  protected readonly lane=signal<RallyLane>(1);
  protected readonly keyboard=signal<'arrows'|'wasd'|'both'>('both');
  protected readonly reduced=signal(false);
  protected readonly best=signal(0);
  protected readonly notice=signal('');
  protected readonly settingsOpen=signal(false);
  protected readonly haptics=signal(true);
  protected readonly vehicle=computed(()=>this.config().vehicles[this.selected()]);
  protected readonly stats=computed(()=>{
    const v=this.vehicle();return [
      {label:'Tempo',value:v.speed/18,icon:'↗'},
      {label:'Beschleunigung',value:v.acceleration/12,icon:'⚡'},
      {label:'Haftung',value:v.grip/12,icon:'◆'},
      {label:'Lenkung',value:v.steering/3.8,icon:'↔'},
    ];
  });
  private lastPulse=0;
  private readonly failedControlArt=signal<ReadonlySet<string>>(new Set());
  protected controlArtFailed(url:string):void{this.failedControlArt.update(old=>new Set([...old,url]));}
  protected controlArt(key:ControlArtKey):string|null{const id=this.config().control_art?.[key];const url=id?this.content.assetUrl(this.context(),id):null;return url&&!this.failedControlArt().has(url)?url:null;}
  protected controlBackground(key:ControlArtKey):string|null{const src=this.controlArt(key);return src?`url("${src}")`:null;}
  protected asset(id:string):string{return this.content.assetUrl(this.context(),id)}
  protected moveVehicle(delta:number):void{const n=this.config().vehicles.length;this.selectVehicle((this.selected()+delta+n)%n)}
  protected openSettings():void{this.resumeAfterSettings=this.active()||this.resumeAfterStage;this.resumeAfterStage=false;if(this.started()&&this.active())this.pause();this.settingsOpen.set(true)}
  protected closeSettings():void{this.settingsOpen.set(false);const resume=this.resumeAfterSettings;this.resumeAfterSettings=false;if(resume&&!document.hidden)this.start()}
  protected toggleHaptics():void{this.haptics.set(!this.haptics());try{localStorage.setItem('qst-rally-haptics',String(this.haptics()))}catch{/* optional */}}
  private feedback(ms=12):void{const now=performance.now();if(!this.haptics()||now-this.lastPulse<90)return;this.lastPulse=now;pulseHaptic(ms,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined)}

  protected readonly position=computed(()=>{const s=this.state();return s?rank(this.track(),s):1});
  protected readonly lap=computed(()=>{const s=this.state();return s?Math.min(this.config().laps,lapsDone(this.track(),s.cars[0])+1):1});
  protected readonly surface=computed(()=>{
    const car=this.state()?.cars[0];if(!car||car.z>.08)return '';
    const kind=surfaceAt(this.track(),car);return kind==='mud'?'MATSCH':kind==='ice'?'GLATT':kind==='boost'?'BOOST':'';
  });
  protected readonly speed=computed(()=>{const c=this.state()?.cars[0];return c?Math.round(Math.hypot(c.vx,c.vy)*3.6):0});
  protected readonly nextGate=computed(()=>{const s=this.state();return s?s.cars[0].crossed%this.track().gates.length+1:1});
  protected readonly waiting=computed(()=>this.pending()||this.busy());
  private readonly saved=signal('');
  private core:RaceState|null=null;
  private renderer:RallyRenderer|null=null;
  private frame=0;
  private previous=0;
  private accumulator=0;
  private readonly keys=new Set<string>();
  private readonly captures=new Map<number,HTMLElement>();
  private readonly stick=new FloatingStick();
  private laneStickDirection=0;
  protected readonly steerValue=signal(0);
  private readonly drivePointers=new Map<number,{direction:1|-1;originY:number;range:number;value:number}>();
  private keyboardDrive=0;
  protected readonly driveValue=signal(0);
  private swipe:{id:number;x:number;used:boolean}|null=null;
  private startWasPressed=false;
  private menuDirection=0;
  private menuAction=false;
  private readonly padGate=new ActionPad();
  private activePad:Gamepad|null=null;
  private pendingTimer:ReturnType<typeof setTimeout>|undefined;
  private batches:RallyInputBatch[]=[];
  private count=0;
  private canonical:string|null=null;
  private wantsRun=false;
  private wasBusy=false;
  private mounted=false;
  private destroyed=false;
  private readonly mountAbort=new AbortController();
  private submitted=false;
  constructor(){
    this.run?.trackInteraction({rallyState:this.saved});
    effect(()=>{
      const external=this.externalState(), busy=this.busy();
      if(external===null||!this.mounted)return;
      untracked(()=>{
        if(external!==this.canonical){
          this.canonical=external;clearTimeout(this.pendingTimer);
          this.batches=[];this.count=0;this.pending.set(false);
          this.core=external?restoreRace(this.track(),external):null;
          this.started.set(this.core!==null);
          if(this.core){
            this.selected.set(this.core.vehicle);this.laneAssist.set(this.core.assistLane!==undefined);this.lane.set(this.core.assistLane??1);this.state.set(this.core);
            if(this.core.ticks===0&&this.wantsRun){this.countdown.set(3);this.countdownStart=0;}
            this.recordBest();
          }else{
            this.state.set(startRaceLegacy(this.track(),this.selected(),this.laneAssist()));
            this.wantsRun=false;
          }
          this.active.set(!!this.core&&this.core.result==='running'&&this.wantsRun&&!busy&&!this.stagePause?.isOpen());
          this.resetClock();
        }else if(this.pending()&&this.wasBusy&&!busy){
          // Rejected or conflicted dispatch: discard speculative ticks and resume only on explicit input.
          this.rollback();
          this.notice.set('Zwischenstand nicht übernommen. Bitte fortsetzen.');
        }
        if(!busy&&!this.pending()&&this.core?.result==='running'&&this.wantsRun&&!this.stagePause?.isOpen())this.active.set(true);
        this.wasBusy=busy;
      });
    });
    effect(()=>{if(!this.screenControls())untracked(()=>this.clearTouchControls())});
    this.stagePause?.resumeAction.set(()=>this.resumeFromStage());
    effect(()=>{if(this.stagePause?.isOpen())untracked(()=>{this.resumeAfterStage=this.active();this.pause();})});
    afterNextRender(()=>{void this.prepareMount()});
    inject(DestroyRef).onDestroy(()=>{
      this.destroyed=true;this.mountAbort.abort();disposeRigidRace(this.core);
      this.stagePause?.resumeAction.set(null);
      cancelAnimationFrame(this.frame);clearTimeout(this.pendingTimer);this.renderer?.dispose();this.clearControls();
    });
  }
  private async prepareMount():Promise<void>{
    if(this.mounted||this.destroyed)return;
    if(!rallyPhysicsPrepared(this.config())){
      this.pending.set(true);this.notice.set('Physik wird geladen …');
      try{await prepareRallyPhysics(this.config())}catch{if(!this.destroyed){this.pending.set(false);this.notice.set('Physik konnte nicht geladen werden. Erneut starten.')}return;}
      if(this.destroyed)return;this.pending.set(false);this.notice.set('');
    }
    this.reduced.set(matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.renderer=new RallyRenderer(this.canvas().nativeElement,id=>this.content.assetUrl(this.context(),id));
    const external=this.externalState();this.canonical=external;
    const raw=external===null?this.saved():external;
    if(raw&&this.config().physics_profile){
      this.pending.set(true);this.notice.set('Rennstand wird wiederhergestellt …');
      const restored=await restoreRaceAsync(this.track(),raw,this.mountAbort.signal);
      if(this.destroyed)return;
      this.core=restored;this.pending.set(false);this.notice.set('');
    }else this.core=raw?restoreRace(this.track(),raw):null;
    this.mounted=true;
    if(external!==this.externalState()&&this.externalState()!==null){
      this.canonical=this.externalState();this.core=this.canonical?restoreRace(this.track(),this.canonical):null;
    }
    if(raw&&!this.core&&this.config().physics_profile)this.notice.set('Rennstand gehört nicht zu diesem Physikprofil oder ist ungültig. Neu starten.');
    this.started.set(this.core!==null);
    this.selected.set(this.core?.vehicle??0);
    let preference:string|null=null;
    try{preference=localStorage.getItem('qst-rally-mode');this.haptics.set(localStorage.getItem('qst-rally-haptics')!=='false')}catch{/* optional */}
    this.laneAssist.set(this.core?this.core.assistLane!==undefined:preference===null?this.inputMode.mode()==='touch':preference==='assist');this.lane.set(this.core?.assistLane??1);
    this.state.set(this.core??startRaceLegacy(this.track(),this.selected(),this.laneAssist()));
    this.loadBest();this.recordBest();
    this.zone.runOutsideAngular(()=>{this.frame=requestAnimationFrame(this.loop)});
  }
  protected changeKeyboard(event:Event):void{
    const value=(event.target as HTMLSelectElement).value;
    if(value==='arrows'||value==='wasd'||value==='both')this.keyboard.set(value);
  }
  protected selectVehicle(index:number):void{
    if(this.started()||this.waiting())return;
    if(index<0||index>=this.config().vehicles.length)return;
    this.feedback();this.selected.set(index);this.state.set(startRaceLegacy(this.track(),index,this.laneAssist()));this.renderer?.reset();this.loadBest();
  }
  protected chooseMode(assisted:boolean):void{
    if(this.started()||this.waiting())return;
    this.feedback();this.laneAssist.set(assisted);this.lane.set(1);try{localStorage.setItem('qst-rally-mode',assisted?'assist':'classic')}catch{/* optional */}
    this.state.set(startRaceLegacy(this.track(),this.selected(),assisted));this.renderer?.reset();this.loadBest();
  }
  protected selectLane(lane:number):void{
    if(!this.active()||this.waiting()||!this.laneAssist())return;
    const next=clamp(lane,0,2) as RallyLane;if(next!==this.lane()){this.lane.set(next);this.feedback(9)}
  }
  protected swipeDown(event:PointerEvent):void{
    if(!this.laneAssist()||!this.active()||this.swipe||!this.capture(event))return;
    this.swipe={id:event.pointerId,x:event.clientX,used:false};
  }
  protected swipeMove(event:PointerEvent):void{
    if(!this.swipe||this.swipe.id!==event.pointerId||this.swipe.used)return;
    const dx=event.clientX-this.swipe.x;if(Math.abs(dx)<18)return;
    this.swipe.used=true;this.selectLane(this.lane()+(dx>0?1:-1));
  }
  protected swipeUp(event:PointerEvent):void{
    const swipe=this.swipe;if(!swipe||swipe.id!==event.pointerId)return;
    this.swipeMove(event);
    if(!swipe.used){
      const box=this.captures.get(event.pointerId)?.getBoundingClientRect();
      if(box)this.selectLane(Math.floor((event.clientX-box.x)/Math.max(1,box.width)*3));
    }
    this.swipeCancel(event);
  }
  protected swipeCancel(event:PointerEvent):void{
    if(this.swipe?.id===event.pointerId){this.swipe=null;this.releaseCapture(event.pointerId)}
  }
  protected start():void{
    if(this.waiting()||this.stagePause?.isOpen()||this.submitted)return;
    if(!this.mounted){void this.prepareMount();return}
    this.settingsOpen.set(false);this.notice.set('');this.clearControls();this.resetClock();this.wantsRun=true;
    if(!this.core||!this.started()){
      if(this.externalState()!==null){this.pending.set(true);this.watchPending();this.raceStarted.emit({vehicle:this.selected(),assisted:this.laneAssist()});return}
      this.core=startRace(this.track(),this.selected(),this.laneAssist());this.lane.set(1);this.started.set(true);
      this.state.set(this.core);this.saved.set(JSON.stringify(this.core));this.countdown.set(3);this.countdownStart=0;
    }
    if(this.core.result==='running')this.active.set(true);
  }
  protected pause():void{
    this.audio.stop();this.physicsAudio.stop();this.audio.pauseMusic();this.wantsRun=false;this.clearControls();this.active.set(false);this.countdown.set(0);this.countdownStart=0;this.resetClock();
    if(this.core&&this.started())this.checkpoint();
  }
  private resumeFromStage():void{const resume=this.resumeAfterStage;this.resumeAfterStage=false;if(resume&&!document.hidden)this.start();}
  protected visibility():void{if(document.hidden){this.resumeAfterStage=false;this.resumeAfterSettings=false;this.pause()}}
  protected retry():void{
    if(this.waiting()||this.submitted)return;
    this.pause();this.notice.set('');this.renderer?.reset();
    if(this.externalState()!==null){
      if(this.core?.result==='running')return;
      this.restartRequested.emit();
      return;
    }
    this.started.set(false);disposeRigidRace(this.core);this.core=null;this.lane.set(1);this.state.set(startRaceLegacy(this.track(),this.selected(),this.laneAssist()));this.saved.set('');
  }
  protected finish():void{
    const s=this.core;
    if(!s||s.result!=='finished'||this.waiting()||this.submitted)return;
    if(this.externalState()!==null)return;
    const car=s.cars[0];this.submitted=true;
    const time=this.ms(car.finish),place=rank(this.track(),s);
    this.finishStep?.({kind:'story',details:{time_ms:time,best_lap_ms:this.ms(car.bestLap),rank:place,
      collisions:car.collisions,laps:this.config().laps,won:place===1&&time<=(this.config().target_ms??Number.MAX_SAFE_INTEGER)}});
  }
  protected ms(tick:number):number{return Math.round(tick*1000/60)}
  protected hudTime(tick:number):string{
    const ms=this.ms(tick);
    return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+Math.floor(ms%1000/100);
  }
  protected format(tick:number):string{
    const ms=this.ms(tick),minutes=Math.floor(ms/60000),seconds=Math.floor(ms/1000)%60;
    return minutes+':'+String(seconds).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
  }
  protected key(event:KeyboardEvent,down:boolean):void{
    const code=event.code;if(!down){this.keys.delete(code);return;}
    if(this.settingsOpen()){if(code==='Escape'){event.preventDefault();this.closeSettings()}return;}
    if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing||this.stagePause?.isOpen()||this.waiting()||document.hidden||
      event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if((code==='KeyP'||code==='Escape')&&!event.repeat&&this.started()&&this.core?.result==='running'){
      // Episode pause has its own Escape handler; standalone uses local pause.
      if(code==='Escape'&&this.stagePause)return;
      event.preventDefault();if(this.active())this.pause();else this.start();return;
    }
    if(!this.active()&&!event.repeat){
      if(!this.started()&&['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(code)){event.preventDefault();this.moveVehicle(['ArrowLeft','KeyA'].includes(code)?-1:1);return;}
      if((code==='Enter'||code==='Space')&&!(event.target instanceof HTMLButtonElement)){
        event.preventDefault();if(!this.started()||this.core?.result==='running')this.start();else if(this.core?.result==='finished'&&this.externalState()===null)this.finish();else this.retry();return;
      }
      if(this.started()&&this.core?.result==='running'&&['ArrowUp','KeyW'].includes(code)){event.preventDefault();this.start();}
    }
    if(!this.active())return;
    const control=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','Space','ShiftLeft','ShiftRight'];
    if(!control.includes(code)||code==='Space'&&event.target instanceof HTMLButtonElement)return;
    if(this.laneAssist()){
      if(['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(code)){event.preventDefault();if(!event.repeat)this.selectLane(this.lane()+(['ArrowLeft','KeyA'].includes(code)?-1:1));}
      return;
    }
    event.preventDefault();this.keys.add(code);
  }
  private capture(event:PointerEvent):boolean{
    if(event.button!==0||!(event.currentTarget instanceof HTMLElement))return false;
    event.preventDefault();
    this.captures.set(event.pointerId,event.currentTarget);
    try{event.currentTarget.setPointerCapture(event.pointerId)}catch{/* Window fallback. */}
    return true;
  }
  protected driveDown(event:PointerEvent,direction:1|-1):void{
    if(!this.active()||this.waiting()||this.laneAssist()||this.drivePointers.has(event.pointerId)||
      [...this.drivePointers.values()].some(p=>p.direction===direction)||!this.capture(event))return;
    const rect=this.captures.get(event.pointerId)?.getBoundingClientRect();
    this.drivePointers.set(event.pointerId,{direction,originY:event.clientY,range:Math.max(32,(rect?.height??64)),value:1});
    this.syncDrive();this.feedback();
  }
  protected driveMove(event:PointerEvent):void{
    const p=this.drivePointers.get(event.pointerId);if(!p)return;
    event.preventDefault();
    // Press for full input, pull down to reduce the selected pedal continuously.
    p.value=clamp(1-Math.max(0,event.clientY-p.originY)/p.range,0,1);this.syncDrive();
  }
  protected driveRelease(event:PointerEvent):void{
    if(!this.drivePointers.delete(event.pointerId))return;
    this.syncDrive();this.releaseCapture(event.pointerId);this.feedback(9);
  }
  protected driveKey(event:KeyboardEvent,direction:1|-1,down:boolean):void{
    if(!['Space','Enter'].includes(event.code))return;
    if(down&&!this.active())return;
    event.preventDefault();event.stopPropagation();
    if(down)this.keyboardDrive=direction;
    else if(this.keyboardDrive===direction)this.keyboardDrive=0;
    this.syncDrive();
  }
  protected driveBlur(direction:1|-1):void{
    if(this.keyboardDrive===direction){this.keyboardDrive=0;this.syncDrive();}
  }
  private syncDrive():void{
    let gas=Math.max(0,this.keyboardDrive),brake=Math.max(0,-this.keyboardDrive);
    for(const p of this.drivePointers.values()){
      if(p.direction===1)gas=Math.max(gas,p.value);else brake=Math.max(brake,p.value);
    }
    this.driveValue.set(brake>0?-brake:gas);
  }
  protected steerDown(event:PointerEvent):void{
    if(!this.active()||this.waiting()||this.stick.activeId!==null||!this.capture(event))return;
    const surface=this.captures.get(event.pointerId);if(!surface||!this.stick.begin(surface,event)){this.releaseCapture(event.pointerId);return;}
    this.feedback();
  }
  protected steer(event:PointerEvent):void{
    if(this.stick.activeId!==event.pointerId)return;event.preventDefault();
    const surface=this.captures.get(event.pointerId);if(!surface)return;
    this.stick.move(surface,event);const {x}=this.stick.axes();
    this.steerValue.set(x);
    if(this.laneAssist()){
      const direction=Math.abs(x)>=.45?Math.sign(x):Math.abs(x)<.2?0:this.laneStickDirection;
      if(direction!==0&&direction!==this.laneStickDirection)this.selectLane(this.lane()+direction);
      this.laneStickDirection=direction;
    }
  }
  private releaseSteer(id:number):void{
    const surface=this.captures.get(id);
    if(this.stick.activeId!==id||!surface)return;
    this.stick.end(surface,id);this.steerValue.set(0);this.laneStickDirection=0;this.releaseCapture(id);
  }
  protected steerRelease(event:PointerEvent):void{this.releaseSteer(event.pointerId);}
  protected pointerMove(event:PointerEvent):void{this.swipeMove(event);this.driveMove(event);this.steer(event);}
  protected pointerUp(event:PointerEvent):void{this.swipeUp(event);this.driveRelease(event);this.steerRelease(event);}
  protected pointerCancel(event:PointerEvent):void{this.swipeCancel(event);this.driveRelease(event);this.steerRelease(event);}
  private releaseCapture(id:number):void{
    const target=this.captures.get(id);this.captures.delete(id);
    if(target?.hasPointerCapture(id)){try{target.releasePointerCapture(id);}catch{/* Already released. */}}
  }
  private clearControls():void{this.keys.clear();this.clearTouchControls();this.padGate.block();this.activePad=null;this.startWasPressed=false;this.menuAction=false;this.menuDirection=0;}
  private clearTouchControls():void{
    if(this.stick.activeId!==null)this.releaseSteer(this.stick.activeId);
    this.drivePointers.clear();this.keyboardDrive=0;this.driveValue.set(0);this.steerValue.set(0);this.laneStickDirection=0;this.swipe=null;
    for(const id of [...this.captures.keys()])this.releaseCapture(id);
  }
  private resetClock():void{this.previous=0;this.accumulator=0}
  private bestKey():string{
    const context=this.context(),c=this.config(),vehicle=c.vehicles[this.selected()];
    return ['questoria-rally-v1',this.profile.profile()?.id??'local',context.world_id,context.release_id,c.id,c.mode,c.laps,vehicle?.id??'none',...(this.laneAssist()?['spurhilfe']:[])].join(':');
  }
  private loadBest():void{
    try{const best=Number(localStorage.getItem(this.bestKey()));this.best.set(Number.isInteger(best)&&best>0&&best<=54000?best:0)}catch{this.best.set(0)}
  }
  private recordBest():void{
    const s=this.core;if(!s||s.result!=='finished')return;
    const time=s.cars[0].finish;this.loadBest();
    if(!this.best()||time<this.best()){this.best.set(time);try{localStorage.setItem(this.bestKey(),String(time))}catch{/* local storage can be disabled */}}
  }
  private rollback():void{
    this.clearControls();
    this.core=this.canonical?restoreRace(this.track(),this.canonical):null;
    this.started.set(this.core!==null);if(this.core){this.laneAssist.set(this.core.assistLane!==undefined);this.lane.set(this.core.assistLane??1)}this.state.set(this.core??startRaceLegacy(this.track(),this.selected(),this.laneAssist()));
    this.active.set(false);this.wantsRun=false;this.pending.set(false);clearTimeout(this.pendingTimer);this.batches=[];this.count=0;this.resetClock();
  }
  private watchPending():void{
    clearTimeout(this.pendingTimer);
    this.pendingTimer=setTimeout(()=>{
      if(this.pending()&&!this.busy()){this.rollback();this.notice.set('Zwischenstand nicht übernommen. Bitte fortsetzen.')}
    },8000);
  }
  private readPad():Gamepad|undefined{return this.activePad??undefined;}
  private menuController():void{
    const sample=this.padGate.read(this.inputMode.gamepad(),this.inputMode.mode()==='gamepad');
    if(sample.lost&&(this.active()||this.wantsRun)){this.zone.run(()=>this.pause());return;}
    if(document.hidden||this.stagePause?.isOpen()||this.settingsOpen()){this.padGate.block();this.activePad=null;this.startWasPressed=false;this.menuAction=false;this.menuDirection=0;return;}
    this.activePad=sample.pad;const pad=this.readPad();
    const start = padButton(pad,9);
    const action = padButton(pad,0) || start;
    const pauseRequested = this.active() && start && !this.startWasPressed;
    this.startWasPressed = start;
    const direction=!pad?0:(pad.axes[0]??0)<-.6||pad.buttons[14]?.pressed?-1:(pad.axes[0]??0)>.6||pad.buttons[15]?.pressed?1:0;
    if (pauseRequested) {
      this.zone.run(() => this.pause());
    } else if(this.active()&&this.laneAssist()&&direction&&direction!==this.menuDirection){
      this.zone.run(()=>this.selectLane(this.lane()+direction));
    } else if(!this.active()&&!this.waiting()&&!this.stagePause?.isOpen()&&!document.hidden){
      if(this.settingsOpen())return;
      if(!this.started()&&direction&&direction!==this.menuDirection)this.zone.run(()=>this.selectVehicle((this.selected()+direction+this.config().vehicles.length)%this.config().vehicles.length));
      if(action&&!this.menuAction){
        this.zone.run(()=>{
          if(!this.started()||this.core?.result==='running')this.start();
          else if(this.core?.result==='finished'&&this.externalState()===null)this.finish();
          else this.retry();
        });
      }
    }
    this.menuAction=action;this.menuDirection=direction;
  }
  private checkpoint():void{
    if(!this.core)return;
    if(this.externalState()===null){
      this.saved.set(JSON.stringify(this.core));return;
    }
    if(!this.count||this.waiting())return;
    const batch=this.batches;this.batches=[];this.count=0;
    this.active.set(false);this.pending.set(true);this.resetClock();this.watchPending();
    this.raceAdvanced.emit(batch);
  }
  private inputFor():DriverInput{return readRallyControls({keys:this.keys,keyboard:this.keyboard(),steer:this.stick.activeId!==null?this.steerValue():null,throttle:this.driveValue(),driveHeld:this.drivePointers.size>0||this.keyboardDrive!==0,autoThrottle:this.autoThrottle(),gentle:this.assisted(),lane:this.laneAssist()?this.lane():undefined,pad:this.readPad()??null});}
  private addBatch(input:DriverInput):void{
    const last=this.batches[this.batches.length-1];
    if(last&&last.count<120&&last.input.steer===input.steer&&last.input.throttle===input.throttle&&last.input.brake===input.brake&&last.input.drift===input.drift&&last.input.assistLane===input.assistLane)
      this.batches[this.batches.length-1]={input,count:last.count+1};
    else this.batches.push({input,count:1});
    this.count++;
  }
  private readonly loop=(now:number):void=>{
    this.frame=requestAnimationFrame(this.loop);
    if(document.hidden){this.padGate.block();this.activePad=null;return;}
    this.menuController();
    this.audio.music(this.config().music_asset_id,this.started()&&this.core?.result==='running',!this.active()||this.waiting()||!!this.stagePause?.isOpen()||document.hidden);
    if(this.active()&&this.core&&!this.waiting()&&!this.stagePause?.isOpen()){
      if(this.countdown()>0){
        if(!this.countdownStart)this.countdownStart=now;
        const remaining=Math.max(0,Math.ceil(3-(now-this.countdownStart)/1000));
        if(remaining!==this.countdown())this.zone.run(()=>this.countdown.set(remaining));
        const preview=this.core;
        this.audio.update(this.config().vehicles[preview.vehicle]?.sound_profile,{active:false,speed:0,maxSpeed:1,throttle:0,brake:0,grounded:false},0);
        this.renderer?.draw(this.track(),preview,this.reduced());
        return;
      }
      if(!this.previous)this.previous=now;
      this.accumulator+=Math.min(100,now-this.previous);this.previous=now;
      while(this.active()&&this.accumulator>=TICK_MS){
        this.accumulator-=TICK_MS;const old=this.core,input=this.inputFor();
        if(!this.active())break;
        this.core=stepRace(this.track(),old,input);
        if(this.externalState()!==null)this.addBatch(input);
        const next=this.core;
        const car=next.cars[0],prior=old.cars[0],vehicle=this.config().vehicles[next.vehicle];
        const visual=rigidRallyVisual(next),physical=visual?.cars[0];
        this.audio.update(vehicle.sound_profile,{active:true,speed:Math.hypot(car.vx,car.vy),maxSpeed:vehicle.speed,throttle:input.throttle,brake:input.brake,grounded:physical?physical.wheels.some(w=>w.grounded):car.z<=0,...(physical?{contactDriven:true,load:Math.min(1,physical.wheels.reduce((v,w)=>v+w.load,0)/Math.max(.1,vehicle.mass*9.81))}:{}),slip:physical?Math.min(1,Math.max(...physical.wheels.map(w=>Math.max(w.slip,w.longitudinalSlip)))/5):input.drift?Math.abs(input.steer):0},TICK_MS/1000);
        if(physical&&visual){
          const samples:PhysicsSample[]=contactSamples(visual.contacts,'car_0');
          if(physical.landing>0)samples.push({key:'landing',kind:'landing',material:physical.wheels.find(w=>w.grounded)?.surface??'road',speed:physical.landing,point:{x:car.x,y:car.y}});
          const previousPhysical=rigidRallyVisual(old)?.cars[0];
          for(const [i,w] of physical.wheels.entries()){
            const point={x:car.x+w.anchor.x*Math.cos(car.angle)-w.anchor.y*Math.sin(car.angle),y:car.y+w.anchor.x*Math.sin(car.angle)+w.anchor.y*Math.cos(car.angle)};
            const previousWheel=previousPhysical?.wheels[i];
            const springSpeed=previousWheel?Math.abs(w.strutLength-previousWheel.strutLength)/(TICK_MS/1000):0;
            if(w.grounded&&previousWheel&&springSpeed>.4&&Math.abs(w.compression-previousWheel.compression)>.006){
              samples.push({key:'spring'+i,kind:'joint',material:'metal',speed:springSpeed,load:w.load,point});
            }
            samples.push({key:'tire'+i,kind:'slide',material:w.surface,speed:Math.hypot(car.vx,car.vy),load:w.grounded?w.load:0,slip:Math.max(w.slip,w.longitudinalSlip),point});
          }
          const cues=this.contactFeedback.consume(next.ticks,samples);
          const profile=vehicle.sound_profile;
          this.physicsAudio.play(cues,c=>{const id=c.kind==='landing'||c.kind==='joint'?profile?.landing_asset_id:c.kind==='impact'?profile?.crash_asset_id:profile?.brake_asset_id;return id?this.content.assetUrl(this.context(),id):undefined;});
          this.renderer?.physicsFeedback(cues,next.ticks);
        }else if(prior.z>0&&car.z<=0&&prior.vz< -1)this.audio.event('landing',Math.min(1,-prior.vz/10));
        if(next.cars[0].crossed!==old.cars[0].crossed)this.zone.run(()=>{this.sound.play('gate_right');this.feedback(12)});
        if(next.cars[0].collisions>old.cars[0].collisions){if(!physical)this.audio.event('crash');this.zone.run(()=>{if(!physical)this.sound.play('gate_wrong');this.feedback(30)});}
        if(next.ticks%6===0||next.result!=='running')this.zone.run(()=>this.state.set(next));
        if(next.result!=='running'){
          this.physicsAudio.stop();this.audio.finish(false);
          this.zone.run(()=>{
            this.wantsRun=false;this.active.set(false);this.clearControls();this.checkpoint();
            if(this.externalState()===null)this.recordBest();
            if(next.result==='finished'){this.sound.play('mission_done');this.feedback(25)}
          });break;
        }
        if(next.ticks%(this.externalState()===null?120:240)===0)this.zone.run(()=>this.checkpoint());
      }
    }else this.audio.update(this.config().vehicles[this.core?.vehicle??this.selected()]?.sound_profile,{active:false,speed:0,maxSpeed:1,throttle:0,brake:0,grounded:false},0);
    const state=this.core??this.state();
    if(this.started()&&state)this.renderer?.draw(this.track(),state,this.reduced());
  };
}
