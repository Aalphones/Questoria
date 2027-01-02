import {PhysicsFeedback} from '../../../services/physics/contact-feedback';
import {PhysicsAudio} from '../../../services/physics/physics-audio';
import {readHillControls} from './hill-input';
import {FloatingStick} from '../floating-stick';
import type {ControlArtKey} from '../../../services/control-art';
import {ActionPad,padButton} from '../action-pad';
import { afterNextRender,ChangeDetectionStrategy,Component,computed,DestroyRef,effect,ElementRef,inject,input,NgZone,output,signal,untracked,viewChild } from '@angular/core';
import type { EventContext,EventOutcome } from '../../../models/event-runtime.types';
import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import { InputModeService } from '../../../services/input-mode.service';
import { pulseHaptic } from '../../../services/haptics';
import {VehicleAudio} from '../../../services/vehicle-audio';
import type {DrivingSoundFrame} from '../../../services/vehicle-audio.rules';
import {HillPresentation,hillFrameDebt,hillTickAllowed} from './hill-presentation';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { VisibleDelay } from '../../../ui/reward-stage/visible-delay';
import { StagePause } from '../../episode/stage-pause';
import { appendHillTick,applyHillAction,encodeHillSession,HillAction,HillConfig,HillGarage,HillInput,HillPart,HillState,HILL_MAX_ACTIONS,HILL_MAX_DRIVE_TICKS,HILL_MAX_RAW,HILL_SAILING_PROFILE,HILL_TICK_MS,hillUpgradesAllowed,replayHill,sailingPaddle,stepHill,upgradeCost } from './hill.rules';
import { HillRenderer } from './hill-render';
import {prepareHillPhysics,restoreHillRigidSessionAsync,replayHillRigidAsync,hillRigidMaxSpeed,type HillPreparedSession} from './hill-rigid';

type Pedal=keyof HillInput;
const PARTS:readonly {id:HillPart;label:string;icon:string}[]=[{id:'engine',label:'Motor',icon:'⚙'},{id:'tires',label:'Reifen',icon:'◉'},{id:'nitro',label:'Nitro',icon:'⚡'}];

@Component({
  selector:'qst-hill-climb',templateUrl:'./hill-climb.html',styleUrl:'./hill-climb.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill',role:'group','[attr.aria-label]':'config().question','(window:keydown)':'key($event,true)',
    '(window:keyup)':'key($event,false)','(window:pointermove)':'stickMove($event)','(window:pointerup)':'release($event)','(window:pointercancel)':'release($event)','(window:orientationchange)':'pause()','(window:blur)':'pause()','(document:visibilitychange)':'visibility()'},
})
export class HillClimb {
  readonly config=input.required<HillConfig>();
  readonly context=input.required<WorldRelease & Partial<EventContext>>();
  readonly externalGarage=input<HillGarage|undefined>();
  /** null = Adventure, empty string = new direct round, JSON = checkpoint. */
  readonly externalSession=input<string|null>(null);
  readonly externalPaused=input(false);
  readonly sessionCheckpoint=output<{session:string}>();
  readonly sessionFinished=output<{session:string;distance:number}>();
  private readonly sound=inject(GameSound);
  private readonly zone=inject(NgZone);
  private readonly content=inject(ContentService);
  private readonly contactFeedback=new PhysicsFeedback();
  private readonly physicsAudio=new PhysicsAudio();
  private readonly audio=new VehicleAudio(id=>this.content.assetUrl(this.context(),id));
  private readonly run=inject(EpisodeRun,{optional:true});
  private readonly stage=inject(StagePause,{optional:true});
  private readonly finishStep=this.run?.bindFinish(()=>this.context().output);
  protected readonly inputMode=inject(InputModeService);
  protected readonly screenControls=computed(()=>this.inputMode.showTouchControls()||this.inputMode.device()==='mouse');
  private readonly canvas=viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly garage=signal<HillGarage>({coins:0,engine:0,tires:0,nitro:0});
  protected readonly state=signal<HillState|null>(null);
  private readonly saved=signal('');
  protected readonly paused=signal(false);
  protected readonly optionsOpen=signal(false);
  private resumeAfterOptions=false;
  private resumeAfterStage=false;
  protected readonly autoGas=signal(false);
  protected readonly busy=signal(false);
  protected readonly fault=signal(false);
  protected readonly loading=signal(false);
  protected readonly loadFailure=signal(false);
  protected readonly pedalGas=signal(false);
  protected readonly pedalBrake=signal(false);
  protected readonly pedalNitro=signal(false);
  protected readonly sailing=computed(()=>this.config().physics_profile===HILL_SAILING_PROFILE);
  protected readonly sailChargePercent=computed(()=>{const frame=this.state()?.sailing;if(!frame)return 0;const total=sailingPaddle(this.config()).charge_ticks;return Math.max(0,Math.min(100,100*frame.charge/total));});
  protected readonly sailBoostActive=computed(()=>(this.state()?.sailing?.boostLeft??0)>0);
  protected readonly trailMarks=computed(()=>{const markX=this.state()?.sailing?.safeMarkX??0;const goal=this.config().goal;
    return [...(this.config().sailing?.safe_marks??[]).map(mark=>({id:mark.id,x:Math.max(0,Math.min(100,100*mark.x/goal)),kind:'mark' as const})),{id:'goal',x:100,kind:'goal' as const},{id:'boat',x:Math.max(0,Math.min(100,100*markX/goal)),kind:'boat' as const}];});
  protected readonly parts=computed(()=>PARTS.map(part=>({...part,label:this.config().upgrade_labels?.[part.id]??(this.config().vehicle_kind==='mount'?({engine:'Kondition',tires:'Hufe',nitro:'Galopp'} as const)[part.id]:part.label),level:this.garage()[part.id],cost:upgradeCost(this.garage(),part.id)})));
  protected readonly canUpgrade=computed(()=>hillUpgradesAllowed(this.config()));
  protected readonly endless=computed(()=>this.config().mode==='endless');
  protected readonly vehicleLabel=computed(()=>this.config().vehicle_label??(this.sailing()?'Boot':this.config().vehicle_kind==='mount'?'Pferd':'Traktor'));
  protected readonly gasLabel=computed(()=>this.config().gas_label??(this.sailing()?'Segel anziehen':this.config().vehicle_kind==='mount'?'Reiten':'Gas'));
  protected readonly boostLabel=computed(()=>this.config().boost_label??(this.sailing()?'Paddel':this.config().vehicle_kind==='mount'?'Galopp':'Nitro'));
  protected readonly brakeLabel=computed(()=>this.sailing()?'Segel lösen':this.config().vehicle_kind==='mount'?'Zügel':'Bremse');
  protected readonly sceneBackground=computed(()=>{const id=this.config().background_asset_id;return id?'url('+JSON.stringify(this.content.assetUrl(this.context(),id))+')':null;});
  protected readonly speed=computed(()=>Math.round(Math.abs(this.state()?.vx??0)*3.6));
  protected readonly distance=computed(()=>Math.floor(this.state()?.distance??0));
  protected readonly percent=computed(()=>Math.min(100,100*this.distance()/this.config().goal));
  protected readonly boostPercent=computed(()=>Math.max(0,100*(this.state()?.nitroLeft??0)/Math.max(1,60+this.garage().nitro*66)));
  private actions:HillAction[]=[];
  private driveTicks=0;
  private core:HillState|null=null;
  private rigid:HillPreparedSession|null=null;
  private sailLatch:'gas'|'brake'|null=null;
  private pedalDownAt=0;
  private loadEpoch=0;private restoreAbort?:AbortController;
  private preparing=false;
  private destroyed=false;
  private loadRaw='';
  private loadPrior?:HillGarage;
  private wallet:HillGarage|null=null;
  private baseline?:HillGarage;
  private renderer:HillRenderer|null=null;
  private frame=0;private last=0;private accumulator=0;
  private lastHud=0;private lastSave='';
  private presentation=new HillPresentation();private lastDrawn:HillState|null=null;
  private canonical:string|null=null;
  private mounted=false;private submitted=false;
  private readonly keys=new Set<string>();
  private readonly pointers=new Map<number,{pedal:Pedal;el:HTMLElement}>();
  private readonly stick=new FloatingStick();
  private stickSurface:HTMLElement|null=null;
  protected readonly stickValue=signal(0);
  private gamepadAction=false;
  private gamepadPause=false;
  private readonly padGate=new ActionPad();
  private activePad:Gamepad|null=null;
  private resultArmed=false;
  private readonly resultDelay=new VisibleDelay(()=>{
    if(document.hidden||this.externalPaused()||this.stage?.isOpen()||this.optionsOpen()||this.fault())return false;
    void this.complete();return true;
  });
  constructor(){
    const destroy=inject(DestroyRef);
    this.run?.trackInteraction({hillState:this.saved});

    effect(()=>{
      const external=this.externalSession();
      if(external===null||!this.mounted)return;
      untracked(()=>{
        // Checkpoint props may echo a prefix of our live input batches. Never
        // destructively restore that echo over more recent local simulation.
        if(external===this.canonical)return;
        this.canonical=external;
        if(external===''&&(this.submitted||this.core?.phase!=='ready')){
          this.resetFrom(external,this.externalGarage());
          return;
        }
        if(this.submitted&&external!==this.lastSave)this.resetFrom(external,this.externalGarage());
      });
    });
    this.stage?.resumeAction.set(()=>this.resumeFromStage());
    effect(()=>{if(this.stage?.isOpen())untracked(()=>{this.resumeAfterStage=this.core?.phase==='driving'&&!this.paused();this.pause();});});
    effect(()=>{if(this.externalPaused())untracked(()=>{this.resumeAfterStage=false;this.pause();});});
    effect(()=>{if(!this.screenControls())untracked(()=>this.clearPointers());});
    afterNextRender(()=>{
      this.mounted=true;this.canonical=this.externalSession();
      if(this.stage&&!this.endless())this.stage.ways.set([{label:'Von vorne starten',icon:'back',run:()=>this.restart()}]);
      const raw=this.externalSession()??this.saved();
      // The integrated WorldProgress type exports this field; structural view
      // also lets the rule/component package build independently.
      const prior=this.externalSession()!==null?this.externalGarage():(this.run?.rosterProgress() as {hillGarages?:Readonly<Record<string,HillGarage>>}|undefined)?.hillGarages?.[this.config().garage_id];
      this.renderer=new HillRenderer(this.canvas().nativeElement,this.config(),id=>this.content.assetUrl(this.context(),id),!!this.config().background_asset_id);
      const device=navigator as Navigator&{deviceMemory?:number};
      this.presentation=new HillPresentation((device.deviceMemory??8)<=4||device.hardwareConcurrency>0&&device.hardwareConcurrency<=4);
      this.renderer.setEconomy(this.presentation.economy);
      this.resetFrom(raw,prior);this.zone.runOutsideAngular(()=>{this.frame=requestAnimationFrame(this.loop);});
    });
    destroy.onDestroy(()=>{this.destroyed=true;this.loadEpoch++;this.restoreAbort?.abort();this.rigid?.dispose();this.rigid=null;this.stage?.ways.set([]);this.stage?.resumeAction.set(null);cancelAnimationFrame(this.frame);this.resultDelay.destroy();this.clearControls();this.renderer?.dispose();this.renderer=null;if(!this.submitted&&this.externalSession()===null)this.checkpoint();});
  }
  private resetFrom(raw:string,prior?:HillGarage):void {
    this.baseline=prior;this.loadRaw=raw;this.loadPrior=prior;
    const epoch=++this.loadEpoch;this.restoreAbort?.abort();this.restoreAbort=new AbortController();
    const signal=this.restoreAbort.signal;
    if(this.config().physics_profile){
      this.preparing=true;this.loading.set(true);this.loadFailure.set(false);this.fault.set(false);this.paused.set(true);this.clearControls();
      void prepareHillPhysics(this.config()).then(async()=>{
        if(this.destroyed||epoch!==this.loadEpoch)return;
        const restored=await restoreHillRigidSessionAsync(this.config(),prior,raw,signal);
        if(this.destroyed||epoch!==this.loadEpoch){restored?.session.dispose();return;}
        this.preparing=false;
        if(!restored){this.loading.set(false);this.fault.set(true);return;}
        this.rigid?.dispose();this.rigid=restored.session;
        this.installRestore(restored.actions,restored.session.state,restored.session.garage);
        this.loading.set(!this.renderer?.rigidArtReady());
      }).catch(()=>{if(!this.destroyed&&epoch===this.loadEpoch){this.preparing=false;this.loading.set(false);this.loadFailure.set(true);this.fault.set(true);}});
      return;
    }
    const restored=replayHill(this.config(),prior,raw);
    if(!restored){this.fault.set(true);this.paused.set(true);return;}
    this.rigid?.dispose();this.rigid=null;this.loading.set(false);this.loadFailure.set(false);
    this.installRestore(restored.actions,restored.state,restored.garage);
  }
  protected retryLoad():void{
    if(!this.config().physics_profile||!this.mounted)return;
    this.renderer?.dispose();this.renderer=new HillRenderer(this.canvas().nativeElement,this.config(),id=>this.content.assetUrl(this.context(),id),!!this.config().background_asset_id);
    this.renderer.setEconomy(this.presentation.economy);this.lastDrawn=null;
    this.resetFrom(this.loadRaw,this.loadPrior);
  }
  private installRestore(actions:readonly HillAction[],state:HillState,garage:HillGarage):void{
    this.actions=[...actions];this.driveTicks=this.actions.reduce((n,a)=>n+(a.type==='drive'?a.ticks:0),0);
    this.core=state;this.wallet=garage;this.lastSave=encodeHillSession(this.config(),this.actions);
    this.resultDelay.reset(1500);this.resultArmed=false;this.submitted=false;this.busy.set(false);this.fault.set(false);this.paused.set(this.core.phase==='driving');
    this.clearControls();this.publish();this.renderer?.reset();this.lastDrawn=null;this.last=0;this.accumulator=0;
  }
  private publish():void {if(this.core&&this.wallet){this.state.set(this.core);this.garage.set(this.wallet);}}
  private readonly failedControlArt=signal<ReadonlySet<string>>(new Set());
  protected controlArtFailed(url:string):void{this.failedControlArt.update(old=>new Set([...old,url]));}
  protected controlArt(key:ControlArtKey):string|null{const id=this.config().control_art?.[key];const url=id?this.content.assetUrl(this.context(),id):null;return url&&!this.failedControlArt().has(url)?url:null;}
  protected controlBackground(key:ControlArtKey):string|null{const src=this.controlArt(key);return src?`url("${src}")`:null;}
  protected upgrade(part:HillPart):void{if(this.apply({type:'upgrade',part})){this.feedback(28);this.sound.play('collect');}}
  private apply(action:HillAction):boolean{
    if(!this.core||!this.wallet||this.busy()||this.fault()||this.loading()||this.actions.length>=HILL_MAX_ACTIONS)return false;
    let next:{state:HillState;garage:HillGarage}|null;
    try{if(this.rigid){if(!this.rigid.apply(action))return false;next={state:this.rigid.state,garage:this.rigid.garage};}else next=applyHillAction(this.config(),this.wallet,this.core,action);}catch{this.fault.set(true);this.pause();return false;}
    if(!next)return false;
    this.actions.push(action);this.core=next.state;this.wallet=next.garage;this.publish();this.checkpoint();return true;
  }
  protected optionsChanged(open:boolean):void{
    this.optionsOpen.set(open);
    if(open){this.resumeAfterOptions=(this.core?.phase==='driving'&&!this.paused())||this.resumeAfterStage;this.resumeAfterStage=false;this.pause();}
    else if(this.resumeAfterOptions){this.resumeAfterOptions=false;if(!document.hidden&&!this.stage?.isOpen())this.resume();}
  }
  protected start():void{
    if(this.optionsOpen()||this.externalPaused()||this.loading())return;
    if(this.core?.phase==='driving'){this.resume();return;}
    if(this.driveTicks>=HILL_MAX_DRIVE_TICKS-600){this.fault.set(true);return;}
    const action=this.core?.phase==='ready'?'start':this.core?.phase==='crashed'&&!this.endless()?'retry':null;
    if(action&&this.apply({type:action})){this.clearControls(false);this.paused.set(false);this.renderer?.reset();this.last=0;this.sound.play('tap');this.feedback();}
  }
  protected restart():void{
    if(this.endless()||this.busy()||this.submitted||this.loading()||this.core?.phase==='won')return;
    this.resumeAfterOptions=false;
    this.autoGas.set(false);this.audio.stop();this.physicsAudio.stop();this.clearControls();
    if((this.fault()||this.driveTicks>=HILL_MAX_DRIVE_TICKS-600||this.actions.length>=1250)&&this.externalSession()===null){
      this.resetFrom('',this.baseline);
      this.saved.set(encodeHillSession(this.config(),[]));this.run?.flushInteraction();
      if(this.config().physics_profile)return;
    }else if(this.core?.phase==='driving'||this.core?.phase==='crashed'){
      if(!this.apply({type:'retry'}))return;
    }else if(this.core?.phase!=='ready')return;
    this.resultDelay.reset(1500);this.resultArmed=false;
    this.paused.set(false);this.renderer?.reset();this.last=0;this.accumulator=0;
    this.feedback();this.sound.play('tap');
  }
  protected toggleAuto():void {this.autoGas.update(v=>!v);this.feedback();}
  protected toggleTouch():void {this.inputMode.toggleTouchControls();}
  private feedback(ms=12):void{pulseHaptic(ms,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);}
  protected hold(event:PointerEvent,pedal:Pedal):void{
    if(event.button!==0||this.loading()||this.externalPaused()||this.stage?.isOpen()||this.optionsOpen()||this.busy()||this.pointers.has(event.pointerId))return;
    if(this.core?.phase==='ready'&&pedal==='gas')this.start();
    if(this.core?.phase!=='driving'||this.paused())return;
    event.preventDefault();
    const el=event.currentTarget as HTMLElement;
    try{el.setPointerCapture(event.pointerId);}catch{/* Window-level pointerup/cancel still releases this pedal. */}
    this.pointers.set(event.pointerId,{pedal,el});this.pedalDownAt=performance.now();if(this.sailing()&&(pedal==='gas'||pedal==='brake'))this.sailLatch=null;
    this.syncPedals();this.feedback();
  }
  protected stickDown(event:PointerEvent):void{
    if(event.button!==0||!(event.currentTarget instanceof HTMLElement)||this.stick.activeId!==null||this.loading()||this.externalPaused()||this.stage?.isOpen()||this.optionsOpen()||this.busy()||this.fault())return;
    if(this.core?.phase==='ready')this.start();
    if(this.core?.phase!=='driving'||this.paused()||!this.stick.begin(event.currentTarget,event))return;
    event.preventDefault();this.stickSurface=event.currentTarget;
    try{this.stickSurface.setPointerCapture(event.pointerId);}catch{/* Window-level fallback. */}
    this.feedback();
  }
  protected stickMove(event:PointerEvent):void{
    const surface=this.stickSurface;
    if(!surface||this.stick.activeId!==event.pointerId)return;
    event.preventDefault();this.stick.move(surface,event);
    const {x,y}=this.stick.axes(),axis=Math.abs(x)>=Math.abs(y)?x:-y;
    // Hill replays have no steering axis: the stick controls genuine forward/brake input.
    const value=axis>.22?1:axis<-.22&&(this.sailing()||this.config().brake_control===true)?-1:0;
    if(value!==0&&this.sailing())this.sailLatch=null;
    if(value!==this.stickValue()){this.stickValue.set(value);this.syncPedals();}
  }
  private releaseStick(id:number):void{
    const surface=this.stickSurface;
    if(!surface||this.stick.activeId!==id)return;
    this.stickSurface=null;this.stick.end(surface,id);this.stickValue.set(0);
    try{if(surface.hasPointerCapture(id))surface.releasePointerCapture(id);}catch{/* OS cancellation */}
    this.syncPedals();
  }
  protected release(event:PointerEvent):void{
    if(this.stick.activeId===event.pointerId){this.releaseStick(event.pointerId);return;}
    const p=this.pointers.get(event.pointerId);if(!p)return;
    this.pointers.delete(event.pointerId);try{if(p.el.hasPointerCapture(event.pointerId))p.el.releasePointerCapture(event.pointerId);}catch{/* OS cancellation */}
    if(this.sailing()&&(p.pedal==='gas'||p.pedal==='brake')&&performance.now()-this.pedalDownAt<260&&this.core?.phase==='driving'&&!this.paused()){
      this.sailLatch=this.sailLatch===p.pedal?null:p.pedal;
    }
    this.syncPedals();
  }
  private clearPointers():void {
    if(this.stick.activeId!==null)this.releaseStick(this.stick.activeId);
    for(const [id,p] of this.pointers){try{if(p.el.hasPointerCapture(id))p.el.releasePointerCapture(id);}catch{/* OS cancellation */}}
    this.pointers.clear();this.syncPedals();
  }
  private clearControls(blockPad=true):void {this.keys.clear();this.clearPointers();this.sailLatch=null;if(blockPad){this.padGate.block();this.activePad=null;this.gamepadAction=false;this.gamepadPause=false;}}
  private syncPedals():void{
    const has=(p:Pedal)=>[...this.pointers.values()].some(v=>v.pedal===p);
    this.pedalGas.set(has('gas')||this.stickValue()>0);this.pedalBrake.set(has('brake')||this.stickValue()<0);this.pedalNitro.set(has('nitro'));
  }
  protected key(event:KeyboardEvent,down:boolean):void{
    const code=event.code;if(!down){this.keys.delete(code);return;}
    if(event.altKey||event.metaKey||event.ctrlKey||event.isComposing||this.externalPaused()||this.stage?.isOpen()||this.busy()||this.fault()||this.optionsOpen())return;
    if(event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    if(code==='KeyP'&&!event.repeat&&this.core?.phase==='driving'){event.preventDefault();if(this.paused())this.resume();else this.pause();return;}
    const controls=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','KeyW','KeyD','KeyS','KeyA','Space','ShiftLeft','ShiftRight'];
    if(!controls.includes(code)||code==='Space'&&event.target instanceof HTMLButtonElement)return;
    const gas=['ArrowUp','ArrowRight','KeyW','KeyD'].includes(code);
    if(!event.repeat&&gas&&(this.core?.phase==='ready'||this.core?.phase==='driving'&&this.paused()))this.start();
    if(this.core?.phase!=='driving'||this.paused())return;
    event.preventDefault();this.keys.add(code);
  }
  protected pause():void{
    this.audio.stop();this.physicsAudio.stop();this.audio.pauseMusic();this.clearControls();if(this.core?.phase==='driving'){this.paused.set(true);this.checkpoint();}
    this.last=0;this.accumulator=0;
  }
  private resumeFromStage():void{const resume=this.resumeAfterStage;this.resumeAfterStage=false;if(resume&&!document.hidden)this.resume();}
  protected resume():void{if(!this.optionsOpen()&&!this.externalPaused()&&this.core?.phase==='driving'&&!this.stage?.isOpen()&&!this.busy()){this.paused.set(false);this.last=0;this.accumulator=0;}}
  protected visibility():void{if(document.hidden){this.resumeAfterOptions=false;this.resumeAfterStage=false;this.pause();}}
  private inputFor():HillInput{
    if(this.sailing())return readHillControls(this.keys,{gas:this.pedalGas()||this.sailLatch==='gas',brake:this.pedalBrake()||this.sailLatch==='brake',nitro:this.pedalNitro()},false,this.activePad,true);
    return readHillControls(this.keys,{gas:this.pedalGas(),brake:this.pedalBrake(),nitro:this.pedalNitro()},this.autoGas(),this.activePad);
  }
  private loop=(time:number):void=>{
    if(this.config().physics_profile&&this.rigid&&!this.preparing&&this.loading()&&this.renderer){
      if(this.renderer.rigidArtFailed()){this.loading.set(false);this.loadFailure.set(true);this.fault.set(true);this.pause();}
      else if(this.renderer.rigidArtReady())this.loading.set(false);
    }
    const sample=this.padGate.read(this.inputMode.gamepad(),this.inputMode.mode()==='gamepad');
    if(sample.lost&&this.core?.phase==='driving'&&!this.paused())this.pause();
    const blocked=document.hidden||this.externalPaused()||!!this.stage?.isOpen()||this.optionsOpen()||this.busy()||this.fault()||this.loading();
    if(blocked){this.padGate.block();this.activePad=null;this.gamepadAction=false;this.gamepadPause=false;}
    else{
      this.activePad=sample.pad;
      const action=padButton(this.activePad,0)||padButton(this.activePad,7),start=padButton(this.activePad,9);
      if(start&&!this.gamepadPause&&this.core?.phase==='driving'){if(this.paused())this.resume();else this.pause();}
      else if(action&&!this.gamepadAction){
        if(this.core?.phase==='ready'||this.paused())this.start();
        else if(this.externalSession()===null&&this.core?.phase==='crashed')this.start();
      }
      this.gamepadAction=action;this.gamepadPause=start;
    }
    this.audio.music(this.config().music_asset_id,this.core?.phase==='driving',this.paused()||!!this.stage?.isOpen()||document.hidden||this.busy());
    const elapsed=this.last?Math.max(0,time-this.last):0;this.last=time;
    const frameStart=performance.now();let ticks=0,soundFrame:DrivingSoundFrame|undefined,landingStrength=0;
    if(this.core?.phase==='driving'&&this.wallet&&!this.paused()&&!this.externalPaused()&&!this.stage?.isOpen()&&!document.hidden&&!this.busy()&&!this.loading()){
      // A stalled display must not monopolize the event loop by replaying
      // seconds of old input at once. Keep bounded debt; every consumed tick
      // is still exact and journaled; overload deliberately slows wall time.
      this.accumulator=hillFrameDebt(this.accumulator,elapsed);
      while(this.accumulator>=HILL_TICK_MS&&this.core.phase==='driving'&&hillTickAllowed(ticks,performance.now()-frameStart,this.presentation.economy)){
        if(this.driveTicks>=HILL_MAX_DRIVE_TICKS||this.actions.length>=1250){this.fault.set(true);this.pause();break;}
        const input=this.inputFor();
        const length=this.actions.length,tail=this.actions.at(-1);
        if(!appendHillTick(this.actions,input)){this.fault.set(true);this.pause();break;}
        this.accumulator-=HILL_TICK_MS;
        const before=this.core,coins=this.wallet.coins;
        try{
          if(this.rigid){this.rigid.step(input);this.core=this.rigid.state;this.wallet=this.rigid.garage;}
          else{const next=stepHill(this.config(),this.wallet,this.core,input);this.core=next.state;this.wallet=next.garage;}
        }catch{
          this.actions.length=length;if(tail&&length)this.actions[length-1]=tail;
          this.fault.set(true);this.pause();break;
        }
        this.driveTicks++;ticks++;
        const rigid=this.core.rigid,mount=this.core.mount;
        const speed=rigid?Math.max(Math.abs(this.core.vx),Math.abs(rigid.front.omega*rigid.front.radius),Math.abs(rigid.rear.omega*rigid.rear.radius)):this.core.vx;
        const load=rigid?Math.min(1,(rigid.front.load+rigid.rear.load)/((this.config().rigid_tuning?.mass??14)+3.35)/9.81):mount?Math.min(1,mount.legs.reduce((n,l)=>n+l.load,0)/180):Math.max(0,Math.sin(this.core.angle))*Number(input.gas);
        const topSpeed=this.sailing()?Math.max(4,Math.abs(this.core.vx)+2):rigid?hillRigidMaxSpeed(this.config(),this.wallet):mount?5:14+this.wallet.engine*1.5;
        soundFrame={active:true,speed,maxSpeed:topSpeed,throttle:Number(input.gas),brake:Number(input.brake),grounded:this.core.grounded,boost:this.core.boost,load,...(rigid&&!this.sailing()?{contactDriven:true,slip:Math.min(1,Math.max(rigid.rear.slip,rigid.front.slip)/6)}:mount?{contactDriven:true}:{})};
        if(this.wallet.coins>coins){this.sound.play('collect');this.feedback(18);this.publish();}
        if(rigid&&!this.sailing()){
          const wheels=[rigid.rear,rigid.front,...(rigid.trailer?[rigid.trailer.wheel]:[])];
          const cues=this.contactFeedback.consume(this.core.ticks,wheels.flatMap((wheel,i)=>{
            const point={x:wheel.x,y:wheel.y-wheel.radius};
            return [{key:'wheel'+i,kind:'landing' as const,material:'soil',speed:Math.max(Math.abs(before.vy),wheel.landingImpulse/3),impulse:wheel.landingImpulse,point},
              {key:'wheel'+i,kind:'slide' as const,material:'soil',speed:Math.abs(this.core!.vx),slip:wheel.slip,load:wheel.grounded?wheel.load:0,point}];
          }));
          const profile=this.config().sound_profile;
          if(cues.length)this.physicsAudio.play(cues,c=>{const id=c.kind==='landing'?profile?.landing_asset_id:profile?.brake_asset_id;return id?this.content.assetUrl(this.context(),id):undefined;});
          if(cues.some(c=>c.kind==='landing'&&c.gain>.16))this.feedback(9);
          if(cues.length)this.renderer?.physicsFeedback(cues,this.core.ticks);
        }
        else if(this.sailing()){/* Segelprofil: Wasser und Gefahren liefern die gemeinsamen Kerne, kein Radkontakt. */}
        else if(mount){
          const profile=this.config().sound_profile;
          const cues=this.contactFeedback.consume(this.core.ticks,mount.legs.map(l=>({key:l.id,kind:'impact' as const,material:'soil',speed:Math.max(Math.abs(this.core!.vx),Math.abs(before.vy),l.impulse/2),impulse:l.impulse,point:{x:l.hoof.x,y:l.hoof.y}})));
          if(cues.length)this.physicsAudio.play(cues,()=>profile?.step_asset_id?this.content.assetUrl(this.context(),profile.step_asset_id):undefined);
          if(cues.length)this.renderer?.physicsFeedback(cues,this.core.ticks);
          if(!before.grounded&&mount.grounded&&Math.abs(before.vy)>2){this.feedback(9);landingStrength=Math.max(landingStrength,Math.min(1,Math.abs(before.vy)/8));}
        }
        else if(!before.grounded&&this.core.grounded&&Math.abs(before.vy)>3){this.feedback(9);landingStrength=Math.max(landingStrength,Math.min(1,Math.abs(before.vy)/10));}
        if(this.core.ticks%120===0)this.checkpoint();
        if(this.core.phase!=='driving'){
          this.physicsAudio.stop();this.audio.finish(this.core.phase==='crashed');this.publish();this.checkpoint();this.clearControls();this.sound.play(this.core.phase==='won'?'gate_right':'gate_wrong');this.feedback(32);break;
        }
      }
      if(soundFrame&&this.core.phase==='driving'){this.audio.update(this.config().sound_profile,soundFrame,ticks*HILL_TICK_MS/1000);if(landingStrength>0)this.audio.event('landing',landingStrength);}
      if(time-this.lastHud>=85){this.lastHud=time;this.publish();}
    }else{this.accumulator=0;this.audio.update(this.config().sound_profile,{active:false,speed:0,maxSpeed:1,throttle:0,brake:0,grounded:false},0);}
    const terminal=this.core?.phase==='won'||(this.core?.phase==='crashed'&&this.externalSession()!==null);
    if(terminal&&!this.submitted&&!this.busy()&&!this.fault()){
      if(!this.resultArmed){this.resultDelay.reset(1500);this.resultArmed=true;}
      if(document.hidden||this.stage?.isOpen()||this.optionsOpen())this.resultDelay.pause();else this.resultDelay.resume();
    }else if(!terminal&&this.resultArmed){this.resultDelay.pause();this.resultArmed=false;}
    const driving=this.core?.phase==='driving'&&!this.paused()&&!blocked;
    if(this.renderer&&this.core){
      this.renderer.setEconomy(this.presentation.economy);
      if(this.presentation.shouldPaint(time,driving,this.lastDrawn!==this.core,this.renderer.needsRedraw())){
        this.renderer.draw(this.rigid?this.rigid.renderState(driving?this.accumulator/HILL_TICK_MS:1):this.core);
        this.lastDrawn=this.core;this.presentation.painted(time);
      }
    }
    this.presentation.observe(elapsed,performance.now()-frameStart,driving);
    this.frame=requestAnimationFrame(this.loop);
  };
  private checkpoint():void{
    const raw=encodeHillSession(this.config(),this.actions);if(raw===this.lastSave||raw.length>HILL_MAX_RAW)return;
    this.lastSave=raw;
    if(this.externalSession()!==null)this.sessionCheckpoint.emit({session:raw});
    else{this.saved.set(raw);this.run?.flushInteraction();}
  }
  protected async complete():Promise<void>{
    if(this.busy()||this.submitted||!this.core||!this.wallet)return;
    const direct=this.externalSession()!==null;
    if(this.core.phase!=='won'&&!(direct&&this.core.phase==='crashed'))return;
    const raw=encodeHillSession(this.config(),this.actions),epoch=this.loadEpoch;
    this.busy.set(true);
    const verified=this.config().physics_profile?await replayHillRigidAsync(this.config(),this.baseline,raw,this.restoreAbort?.signal):replayHill(this.config(),this.baseline,raw);
    if(this.destroyed||epoch!==this.loadEpoch)return;
    if(!verified||verified.state.phase!==this.core.phase){this.busy.set(false);this.fault.set(true);return;}
    this.checkpoint();
    if(direct){this.submitted=true;this.sessionFinished.emit({session:raw,distance:verified.state.distance});return;}
    const run=this.run;if(!run){this.busy.set(false);return;}
    // Ensure the exact terminal replay is journaled before advancing the cursor.
    let committed=false;
    for(let i=0;i<20;i++){
      if(run.cursor()?.interaction?.['hillState']===raw||await run.commitInteraction({hillState:raw})){committed=true;break;}
      await new Promise<void>(resolve=>setTimeout(resolve,80));
    }
    if(!committed){this.busy.set(false);this.fault.set(true);return;}
    run.flushInteraction();this.submitted=true;
    const outcome:EventOutcome&{hillGarage:{garage_id:string;session:string}}={kind:'story',
      details:{distance:Math.floor(verified.state.distance),coins:verified.state.earned,ticks:verified.state.ticks},
      hillGarage:{garage_id:this.config().garage_id,session:raw}};
    this.finishStep?.(outcome);
  }
}
