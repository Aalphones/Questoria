import {readHillControls} from './hill-input';
import type {ControlArtKey} from '../../../services/control-art';
import {ActionPad,padButton} from '../action-pad';
import { afterNextRender,ChangeDetectionStrategy,Component,computed,DestroyRef,effect,ElementRef,inject,input,output,signal,untracked,viewChild } from '@angular/core';
import type { EventContext,EventOutcome } from '../../../models/event-runtime.types';
import type { WorldRelease } from '../../../models/content.types';
import { ContentService } from '../../../services/content.service';
import { InputModeService } from '../../../services/input-mode.service';
import { pulseHaptic } from '../../../services/haptics';
import {VehicleAudio} from '../../../services/vehicle-audio';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { VisibleDelay } from '../../../ui/reward-stage/visible-delay';
import { StagePause } from '../../episode/stage-pause';
import { appendHillTick,applyHillAction,HillAction,HillConfig,HillGarage,HillInput,HillPart,HillState,HILL_MAX_ACTIONS,HILL_MAX_DRIVE_TICKS,HILL_MAX_RAW,HILL_TICK_MS,hillUpgradesAllowed,replayHill,stepHill,upgradeCost } from './hill.rules';
import { HillRenderer } from './hill-render';

type Pedal=keyof HillInput;
const PARTS:readonly {id:HillPart;label:string;icon:string}[]=[{id:'engine',label:'Motor',icon:'⚙'},{id:'tires',label:'Reifen',icon:'◉'},{id:'nitro',label:'Nitro',icon:'⚡'}];

@Component({
  selector:'qst-hill-climb',templateUrl:'./hill-climb.html',styleUrl:'./hill-climb.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill',role:'group','[attr.aria-label]':'config().question','(window:keydown)':'key($event,true)',
    '(window:keyup)':'key($event,false)','(window:pointerup)':'release($event)','(window:pointercancel)':'release($event)','(window:orientationchange)':'pause()','(window:blur)':'pause()','(document:visibilitychange)':'visibility()'},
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
  private readonly content=inject(ContentService);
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
  protected readonly pedalGas=signal(false);
  protected readonly pedalBrake=signal(false);
  protected readonly pedalNitro=signal(false);
  protected readonly parts=computed(()=>PARTS.map(part=>({...part,label:this.config().upgrade_labels?.[part.id]??(this.config().vehicle_kind==='mount'?({engine:'Kondition',tires:'Hufe',nitro:'Galopp'} as const)[part.id]:part.label),level:this.garage()[part.id],cost:upgradeCost(this.garage(),part.id)})));
  protected readonly canUpgrade=computed(()=>hillUpgradesAllowed(this.config()));
  protected readonly endless=computed(()=>this.config().mode==='endless');
  protected readonly vehicleLabel=computed(()=>this.config().vehicle_label??(this.config().vehicle_kind==='mount'?'Pferd':'Traktor'));
  protected readonly gasLabel=computed(()=>this.config().gas_label??(this.config().vehicle_kind==='mount'?'Reiten':'Gas'));
  protected readonly boostLabel=computed(()=>this.config().boost_label??(this.config().vehicle_kind==='mount'?'Galopp':'Nitro'));
  protected readonly speed=computed(()=>Math.round(Math.abs(this.state()?.vx??0)*3.6));
  protected readonly distance=computed(()=>Math.floor(this.state()?.distance??0));
  protected readonly percent=computed(()=>Math.min(100,100*this.distance()/this.config().goal));
  protected readonly boostPercent=computed(()=>Math.max(0,100*(this.state()?.nitroLeft??0)/Math.max(1,60+this.garage().nitro*66)));
  private actions:HillAction[]=[];
  private driveTicks=0;
  private core:HillState|null=null;
  private wallet:HillGarage|null=null;
  private baseline?:HillGarage;
  private renderer:HillRenderer|null=null;
  private frame=0;private last=0;private accumulator=0;
  private lastHud=0;private lastSave='';
  private canonical:string|null=null;
  private mounted=false;private submitted=false;
  private readonly keys=new Set<string>();
  private readonly pointers=new Map<number,{pedal:Pedal;el:HTMLElement}>();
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
      this.renderer=new HillRenderer(this.canvas().nativeElement,this.config(),id=>this.content.assetUrl(this.context(),id));
      this.resetFrom(raw,prior);this.loop(0);
    });
    destroy.onDestroy(()=>{this.stage?.ways.set([]);this.stage?.resumeAction.set(null);cancelAnimationFrame(this.frame);this.resultDelay.destroy();this.clearControls();this.renderer=null;if(!this.submitted&&this.externalSession()===null)this.checkpoint();});
  }
  private resetFrom(raw:string,prior?:HillGarage):void {
    this.baseline=prior;const restored=replayHill(this.config(),prior,raw);
    if(!restored){this.fault.set(true);this.paused.set(true);return;}
    this.actions=[...restored.actions];this.driveTicks=this.actions.reduce((n,a)=>n+(a.type==='drive'?a.ticks:0),0);
    this.core=restored.state;this.wallet=restored.garage;this.lastSave=JSON.stringify(this.actions);
    this.resultDelay.reset(1500);this.resultArmed=false;this.submitted=false;this.busy.set(false);this.fault.set(false);this.paused.set(this.core.phase==='driving');
    this.clearControls();this.publish();this.renderer?.reset();this.last=0;this.accumulator=0;
  }
  private publish():void {if(this.core&&this.wallet){this.state.set(this.core);this.garage.set(this.wallet);}}
  private readonly failedControlArt=signal<ReadonlySet<string>>(new Set());
  protected controlArtFailed(url:string):void{this.failedControlArt.update(old=>new Set([...old,url]));}
  protected controlArt(key:ControlArtKey):string|null{const id=this.config().control_art?.[key];const url=id?this.content.assetUrl(this.context(),id):null;return url&&!this.failedControlArt().has(url)?url:null;}
  protected controlBackground(key:ControlArtKey):string|null{const src=this.controlArt(key);return src?`url("${src}")`:null;}
  protected upgrade(part:HillPart):void{if(this.apply({type:'upgrade',part})){this.feedback(28);this.sound.play('collect');}}
  private apply(action:HillAction):boolean{
    if(!this.core||!this.wallet||this.busy()||this.fault()||this.actions.length>=HILL_MAX_ACTIONS)return false;
    const next=applyHillAction(this.config(),this.wallet,this.core,action);if(!next)return false;
    this.actions.push(action);this.core=next.state;this.wallet=next.garage;this.publish();this.checkpoint();return true;
  }
  protected optionsChanged(open:boolean):void{
    this.optionsOpen.set(open);
    if(open){this.resumeAfterOptions=(this.core?.phase==='driving'&&!this.paused())||this.resumeAfterStage;this.resumeAfterStage=false;this.pause();}
    else if(this.resumeAfterOptions){this.resumeAfterOptions=false;if(!document.hidden&&!this.stage?.isOpen())this.resume();}
  }
  protected start():void{
    if(this.optionsOpen()||this.externalPaused())return;
    if(this.core?.phase==='driving'){this.resume();return;}
    if(this.driveTicks>=HILL_MAX_DRIVE_TICKS-600){this.fault.set(true);return;}
    const action=this.core?.phase==='ready'?'start':this.core?.phase==='crashed'&&!this.endless()?'retry':null;
    if(action&&this.apply({type:action})){this.clearControls(false);this.paused.set(false);this.renderer?.reset();this.last=0;this.sound.play('tap');this.feedback();}
  }
  protected restart():void{
    if(this.endless()||this.busy()||this.submitted||this.core?.phase==='won')return;
    this.resumeAfterOptions=false;
    this.autoGas.set(false);this.audio.stop();this.clearControls();
    if((this.fault()||this.driveTicks>=HILL_MAX_DRIVE_TICKS-600||this.actions.length>=1250)&&this.externalSession()===null){
      this.resetFrom('',this.baseline);
      this.saved.set('[]');this.run?.flushInteraction();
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
    if(event.button!==0||this.externalPaused()||this.stage?.isOpen()||this.optionsOpen()||this.busy()||this.pointers.has(event.pointerId))return;
    if(this.core?.phase==='ready'&&pedal==='gas')this.start();
    if(this.core?.phase!=='driving'||this.paused())return;
    event.preventDefault();
    const el=event.currentTarget as HTMLElement;
    try{el.setPointerCapture(event.pointerId);}catch{/* Window-level pointerup/cancel still releases this pedal. */}
    this.pointers.set(event.pointerId,{pedal,el});this.syncPedals();this.feedback();
  }
  protected release(event:PointerEvent):void{
    const p=this.pointers.get(event.pointerId);if(!p)return;
    this.pointers.delete(event.pointerId);try{if(p.el.hasPointerCapture(event.pointerId))p.el.releasePointerCapture(event.pointerId);}catch{/* OS cancellation */}
    this.syncPedals();
  }
  private clearPointers():void {
    for(const [id,p] of this.pointers){try{if(p.el.hasPointerCapture(id))p.el.releasePointerCapture(id);}catch{/* OS cancellation */}}
    this.pointers.clear();this.syncPedals();
  }
  private clearControls(blockPad=true):void {this.keys.clear();this.clearPointers();if(blockPad){this.padGate.block();this.activePad=null;this.gamepadAction=false;this.gamepadPause=false;}}
  private syncPedals():void{
    const has=(p:Pedal)=>[...this.pointers.values()].some(v=>v.pedal===p);
    this.pedalGas.set(has('gas'));this.pedalBrake.set(has('brake'));this.pedalNitro.set(has('nitro'));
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
    this.audio.stop();this.audio.pauseMusic();this.clearControls();if(this.core?.phase==='driving'){this.paused.set(true);this.checkpoint();}
    this.last=0;this.accumulator=0;
  }
  private resumeFromStage():void{const resume=this.resumeAfterStage;this.resumeAfterStage=false;if(resume&&!document.hidden)this.resume();}
  protected resume():void{if(!this.optionsOpen()&&!this.externalPaused()&&this.core?.phase==='driving'&&!this.stage?.isOpen()&&!this.busy()){this.paused.set(false);this.last=0;this.accumulator=0;}}
  protected visibility():void{if(document.hidden){this.resumeAfterOptions=false;this.resumeAfterStage=false;this.pause();}}
  private inputFor():HillInput{return readHillControls(this.keys,{gas:this.pedalGas(),brake:this.pedalBrake(),nitro:this.pedalNitro()},this.autoGas(),this.activePad);}
  private loop=(time:number):void=>{
    const sample=this.padGate.read(this.inputMode.gamepad(),this.inputMode.mode()==='gamepad');
    if(sample.lost&&this.core?.phase==='driving'&&!this.paused())this.pause();
    const blocked=document.hidden||this.externalPaused()||!!this.stage?.isOpen()||this.optionsOpen()||this.busy()||this.fault();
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
    const elapsed=this.last?Math.min(120,time-this.last):0;this.last=time;
    if(this.core?.phase==='driving'&&this.wallet&&!this.paused()&&!this.externalPaused()&&!this.stage?.isOpen()&&!document.hidden&&!this.busy()){
      this.accumulator+=elapsed;
      while(this.accumulator>=HILL_TICK_MS&&this.core.phase==='driving'){
        if(this.driveTicks>=HILL_MAX_DRIVE_TICKS||this.actions.length>=1250){this.fault.set(true);this.pause();break;}
        const input=this.inputFor();
        if(!appendHillTick(this.actions,input)){this.fault.set(true);this.pause();break;}
        this.accumulator-=HILL_TICK_MS;this.driveTicks++;
        const before=this.core,coins=this.wallet.coins;
        const next=stepHill(this.config(),this.wallet,this.core,input);this.core=next.state;this.wallet=next.garage;
        this.audio.update(this.config().sound_profile,{active:true,speed:this.core.vx,maxSpeed:14+this.wallet.engine*1.5,throttle:Number(input.gas),brake:Number(input.brake),grounded:this.core.grounded,boost:this.core.boost,load:Math.max(0,Math.sin(this.core.angle))*Number(input.gas)},HILL_TICK_MS/1000);
        if(this.wallet.coins>coins){this.sound.play('collect');this.feedback(18);this.publish();}
        if(!before.grounded&&this.core.grounded&&Math.abs(before.vy)>3){this.feedback(9);this.audio.event('landing',Math.min(1,Math.abs(before.vy)/10));}
        if(this.core.ticks%120===0)this.checkpoint();
        if(this.core.phase!=='driving'){
          this.audio.finish(this.core.phase==='crashed');this.publish();this.checkpoint();this.clearControls();this.sound.play(this.core.phase==='won'?'gate_right':'gate_wrong');this.feedback(32);break;
        }
      }
      if(time-this.lastHud>=85){this.lastHud=time;this.publish();}
    }else{this.accumulator=0;this.audio.update(this.config().sound_profile,{active:false,speed:0,maxSpeed:1,throttle:0,brake:0,grounded:false},0);}
    const terminal=this.core?.phase==='won'||(this.core?.phase==='crashed'&&this.externalSession()!==null);
    if(terminal&&!this.submitted&&!this.busy()&&!this.fault()){
      if(!this.resultArmed){this.resultDelay.reset(1500);this.resultArmed=true;}
      if(document.hidden||this.stage?.isOpen()||this.optionsOpen())this.resultDelay.pause();else this.resultDelay.resume();
    }else if(!terminal&&this.resultArmed){this.resultDelay.pause();this.resultArmed=false;}
    if(this.core)this.renderer?.draw(this.core);
    this.frame=requestAnimationFrame(this.loop);
  };
  private checkpoint():void{
    const raw=JSON.stringify(this.actions);if(raw===this.lastSave||raw.length>HILL_MAX_RAW)return;
    this.lastSave=raw;
    if(this.externalSession()!==null)this.sessionCheckpoint.emit({session:raw});
    else{this.saved.set(raw);this.run?.flushInteraction();}
  }
  protected async complete():Promise<void>{
    if(this.busy()||this.submitted||!this.core||!this.wallet)return;
    const direct=this.externalSession()!==null;
    if(this.core.phase!=='won'&&!(direct&&this.core.phase==='crashed'))return;
    const raw=JSON.stringify(this.actions),verified=replayHill(this.config(),this.baseline,raw);
    if(!verified||verified.state.phase!==this.core.phase){this.fault.set(true);return;}
    this.checkpoint();this.busy.set(true);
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
