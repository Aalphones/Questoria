import {actionAmbience} from '../action-ambience';
import type {ControlArtKey} from '../../../services/control-art';
import {ActionPad} from '../action-pad';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { RunnerPointers } from './runner-pointer';
import { InputModeService, pulseHaptic } from '../../../services/input-mode.service';
import { activeModule } from './runner.rules';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, NgZone, signal, untracked, viewChild } from '@angular/core';
import type { DataObject } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { EpisodeRun } from '../../episode/episode-run';
import { StagePause } from '../../episode/stage-pause';
import { advance, Command, RunnerAuthoringConfig, RunnerState, compileRunnerConfig, startRunner, TICK_MS, validTroopRestore, runnerEncounter } from './runner.rules';
import { RunnerMotion } from './runner-projection';
import { RunnerRenderer } from './runner-render';

@Component({
  imports:[SolvedTransition],
  selector: 'qst-runner',
  templateUrl: './runner.html',
  styleUrl: './runner.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill', role: 'group', '[attr.aria-label]': 'compiledConfig().title',
    '(window:keydown)': 'key($event)', '(window:blur)': 'freeze()', '(document:visibilitychange)': 'visibility()',
    '(window:pointermove)': 'pointerMove($event)', '(window:pointerup)': 'pointerUp($event)', '(window:pointercancel)': 'cancelPointer($event)' },
})
export class Runner {
  private readonly content = inject(ContentService);
  protected readonly inputMode = inject(InputModeService);
  private readonly zone = inject(NgZone);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly motion = new RunnerMotion();
  private renderer: RunnerRenderer | null = null;
  private previous: RunnerState | null = null;
  private reduced = false;
  private paintedAt = 0;
  private readonly sound = inject(GameSound);
  private readonly run = inject(EpisodeRun);
  private readonly stagePause = inject(StagePause);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  readonly config = input.required<RunnerAuthoringConfig>();
  readonly compiledConfig = computed(()=>compileRunnerConfig(this.config())!);
  readonly context = input.required<EventContext>();
  private readonly saved = signal<DataObject | null>(null);
  protected readonly active = signal(false);
  protected readonly optionsOpen=signal(false);
  protected readonly awaitingFirstInput=computed(()=>this.state()?.result==='running' && this.state()?.distance===0 && !this.active());
  private resumeAfterOptions=false;
  private resumeAfterStage=false;
  protected readonly state = signal<RunnerState | null>(null);
  protected readonly feedback = signal('');
  protected readonly currentModule=computed(()=>{const s=this.state();return s?activeModule(this.compiledConfig(),s):undefined;});
  protected readonly currentModuleArt=computed(()=>{const id=this.currentModule()?.sprite,src=id?this.content.assetUrl(this.context(),id):null;return src&&!this.failedControlArt().has(src)?src:null;});
  protected readonly progress = computed(() => Math.floor((this.state()?.distance ?? 0) / this.compiledConfig().length));
  protected readonly remaining = computed(() => Math.max(0, Math.ceil(this.compiledConfig().length-(this.state()?.distance??0)/100)));
  private commands: Command[] = [];
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private frame = 0;
  private lastFrame = 0;
  private accum = 0;
  private readonly pointers = new RunnerPointers();
  private previousGamepad: readonly boolean[] = [];
  private readonly padGate=new ActionPad();
  private submitted = false;
  constructor() {
    actionAmbience(()=>{const id=this.config().ambience_asset_id;return id?this.content.assetUrl(this.context(),id):null;},()=>this.active()&&!this.stagePause.isOpen()&&!this.optionsOpen()&&!this.submitted);
    this.run.trackInteraction({ runnerState: this.saved });
    this.stagePause.resumeAction.set(()=>this.resumeFromStage());
    effect(() => {
      if (this.stagePause.isOpen()) untracked(() => {this.resumeAfterStage=this.active();this.freeze();});
    });
    afterNextRender(() => {
      const restored = this.saved();
      const state = restored as unknown as RunnerState | null;
      const config = this.compiledConfig();
      // The decoder checks fields; configuration-specific bounds protect a restored course too.
      const initial=state && state.distance <= config.length * 100 && state.row <= config.rows.length &&
        state.health <= config.health && state.troop <= (config.max_troop ?? 200) && validTroopRestore(config,state) &&
        state.row === config.rows.filter(row => row.at * 100 <= state.distance).length &&
        (state.result === 'running' ? state.health > 0 && state.distance < config.length * 100 :
          state.result === 'success' ? state.health > 0 && state.distance === config.length * 100 &&
            state.pickups >= (config.required_collect ?? 0) && (config.profile!=='troop'||state.enemies>=(config.required_enemies??0)) : state.health === 0 || state.distance === config.length * 100)
          ? state : startRunner(config);
      this.state.set(initial);this.previous=initial;this.motion.reset(initial);
      this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.renderer=new RunnerRenderer(this.canvas().nativeElement,id=>this.content.assetUrl(this.context(),id));
      this.zone.runOutsideAngular(()=>{this.frame=requestAnimationFrame(this.loop)});

    });
    inject(DestroyRef).onDestroy(() => {
      this.stagePause.resumeAction.set(null);
      cancelAnimationFrame(this.frame);this.renderer?.dispose();
      this.commands = [];
      this.pointers.clear();
      this.clearFeedback();
    });
  }
  private readonly failedControlArt=signal<ReadonlySet<string>>(new Set());
  protected controlArtFailed(url:string):void{this.failedControlArt.update(old=>new Set([...old,url]));}
  protected controlArt(key:ControlArtKey):string|null{const id=this.compiledConfig().control_art?.[key];const url=id?this.content.assetUrl(this.context(),id):null;return url&&!this.failedControlArt().has(url)?url:null;}
  protected controlBackground(key:ControlArtKey):string|null{const src=this.controlArt(key);return src?`url("${src}")`:null;}
  protected move(command: Command): void {
    if(this.awaitingFirstInput())this.start();
    if (!this.active() || this.stagePause.isOpen() || this.state()?.result !== 'running') return;
    if (this.commands.length < 4) this.commands.push(command);
  }
  protected key(event: KeyboardEvent): void {
    const keys: Record<string, Command> = { ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down',
      a:'left', d:'right', w:'up', s:'down', ' ':'action', x:'boost' };
    if(event.key==='p'&&!event.repeat&&!this.stagePause.isOpen()&&this.state()?.result==='running'){
      event.preventDefault();if(this.active())this.freeze();else this.start();return;
    }
    const cmd = keys[event.key];
    if (!cmd || (!this.active()&&!this.awaitingFirstInput()) || this.stagePause.isOpen() || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))) return;
    if (event.key === ' ' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (!event.repeat) this.move(cmd);
  }
  protected pressControl(event:PointerEvent,command:Command):void{
    if(event.button!==0)return;
    // Touch commands are immediate. Preserve focus by not cancelling mouse presses.
    if(event.pointerType==='touch')event.preventDefault();
    this.move(command);
    if(event.pointerType!=='mouse')pulseHaptic();
  }
  protected activateControl(event:MouseEvent,command:Command):void{
    // Keyboard/assistive clicks have no pointer press; pointer clicks must not double-fire.
    if(event.detail===0)this.move(command);
  }
  protected pointerDown(event: PointerEvent): void {
    // First actual swipe/tap starts the run; an OS-cancelled press never does.
    if ((!this.active()&&!this.awaitingFirstInput()) || this.stagePause.isOpen() || this.optionsOpen()) return;
    if(this.pointers.begin(event,event.currentTarget as HTMLElement) && event.pointerType!=='mouse')event.preventDefault();
  }
  protected pointerMove(event:PointerEvent):void{
    if(!this.pointers.owns(event.pointerId))return;
    if(event.pointerType!=='mouse' && event.cancelable)event.preventDefault();
    const command=this.pointers.move(event);
    if(command){this.move(command);if(event.pointerType!=='mouse')pulseHaptic();}
  }
  protected pointerUp(event: PointerEvent): void {
    const command=this.pointers.finish(event);
    if(command==='action'&&this.compiledConfig().profile==='troop'){
      const box=this.canvas().nativeElement.getBoundingClientRect(),lane=Math.max(0,Math.min(2,Math.floor((event.clientX-box.left)/Math.max(1,box.width)*3)));
      if(this.awaitingFirstInput())this.start();const current=this.state()?.lane??1;
      for(let i=0;i<Math.abs(lane-current);i++)this.move(lane<current?'left':'right');
      if(event.pointerType!=='mouse')pulseHaptic();return;
    }
    if(command){this.move(command);if(event.pointerType!=='mouse')pulseHaptic();}
  }
  protected cancelPointer(event:PointerEvent):void{this.pointers.cancel(event.pointerId)}
  protected optionsChanged(open:boolean):void {
    this.optionsOpen.set(open);
    if(open){this.resumeAfterOptions=this.active()||this.resumeAfterStage;this.resumeAfterStage=false;this.freeze();}
    else if(this.resumeAfterOptions){this.resumeAfterOptions=false;if(!document.hidden&&!this.stagePause.isOpen())this.start();}
  }
  private resumeFromStage():void {const resume=this.resumeAfterStage;this.resumeAfterStage=false;if(resume&&!document.hidden)this.start();}
  protected start(): void {
    if (this.optionsOpen() || this.stagePause.isOpen() || this.state()?.result !== 'running') return;
    this.clearFeedback();
    this.padGate.block();this.previousGamepad=[];this.commands = []; this.pointers.clear(); this.previous=this.state(); this.lastFrame = 0; this.accum = 0;
    this.active.set(true);
  }
  protected freeze(): void {
    const wasActive=this.active();this.padGate.block();this.previousGamepad=[];this.active.set(false);this.clearFeedback();this.commands=[];this.pointers.clear();this.accum=0;this.lastFrame=0;if(wasActive)this.save();
  }
  protected visibility(): void { if (document.hidden) {this.resumeAfterOptions=false;this.resumeAfterStage=false;this.freeze();} }
  protected retry(): void {
    if (this.submitted||this.optionsOpen()) return;
    const initial=startRunner(this.compiledConfig());this.active.set(false); this.state.set(initial);this.previous=initial;this.motion.reset(initial);this.paintedAt=0;this.renderer?.clearCollects();
    this.commands = []; this.clearFeedback(); this.save();
  }
  private clearFeedback():void {
    if(this.feedbackTimer!==null)clearTimeout(this.feedbackTimer);
    this.feedbackTimer=null;this.feedback.set('');
  }
  private showFeedback(message:string):void {
    this.clearFeedback();this.feedback.set(message);
    this.feedbackTimer=setTimeout(()=>{this.feedbackTimer=null;this.feedback.set('');},1100);
  }
  private save(): void {
    const state = this.state();
    if (state) this.saved.set({ ...state });
  }
  private controller(): void {
    const sample=this.padGate.read(this.inputMode.gamepad(),this.inputMode.mode()==='gamepad');
    if(sample.lost&&this.active()){this.zone.run(()=>this.freeze());return;}
    const pad=sample.pad;if(this.optionsOpen()||this.stagePause.isOpen()){this.padGate.block();this.previousGamepad=[];return;}
    if (!pad) { this.previousGamepad = []; return; }
    const pressed = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
    const values = [(pad.axes[0] ?? 0) < -0.5 || pressed(14), (pad.axes[0] ?? 0) > 0.5 || pressed(15),
      (pad.axes[1] ?? 0) < -0.5 || pressed(12), (pad.axes[1] ?? 0) > 0.5 || pressed(13), pressed(0), pressed(1), pressed(9)];
    const commands: Command[] = ['left','right','up','down','action','boost'];
    values.forEach((value,i) => {
      if (value && !this.previousGamepad[i] && this.inputMode.mode()==='gamepad') {
        pulseHaptic(12,pad);
        if(this.active()){
          if(i===6)this.zone.run(()=>this.freeze());else this.move(commands[i]);
        }else if(this.awaitingFirstInput()&&i<6&&!this.stagePause.isOpen())this.zone.run(()=>this.move(commands[i]));
        else if((i===4||i===6)&&!this.stagePause.isOpen())this.zone.run(()=>{
          if(this.state()?.result==='running')this.start();
          else if(this.state()?.result!=='success')this.retry();
        });
      }
    });
    this.previousGamepad = values;
  }
  private readonly loop = (now: number): void => {
    this.frame=requestAnimationFrame(this.loop);
    if(document.hidden){this.padGate.block();return;}
    this.controller();
    const active=this.active()&&!this.stagePause.isOpen();
    const elapsed=active&&this.lastFrame?Math.min(150,now-this.lastFrame):0;
    if(active){
      this.lastFrame=now;this.accum+=elapsed;
      while(this.active()&&this.accum>=TICK_MS){
        this.accum-=TICK_MS;
        const state=this.state();if(!state)break;
        this.previous=state;
        const config=this.compiledConfig(),next=advance(config,state,this.commands);this.commands=[];
        for(let row=state.row;row<next.row;row++){
          const piece=runnerEncounter(config,state,next.lane,next.altitude,next.distance,row);
          if(piece&&['pickup','ring','ally','module'].includes(piece.kind))this.renderer?.retireCollected(row,piece);
        }
        this.zone.run(()=>{
          this.state.set(next);
          if(next.pickups>state.pickups){this.sound.play('collect');pulseHaptic(8)}
          else if(next.hits>state.hits){this.sound.play('gate_wrong');this.showFeedback('Treffer!')}
          else if(activeModule(this.compiledConfig(),next)?.id!==activeModule(this.compiledConfig(),state)?.id){this.sound.play('collect');this.showFeedback('✦ '+(activeModule(this.compiledConfig(),next)?.label??''));}
          else if(next.gates>state.gates||next.troop>state.troop){this.sound.play('gate_right');this.showFeedback('Trupp: '+next.troop)}
          else if(next.enemies>state.enemies){this.sound.play('gate_right');this.showFeedback(this.compiledConfig().profile==='troop'?'Gegner besiegt!':'Geschafft!')}
          if(next.result!=='running'){
            this.motion.reset(next);this.freeze();
            if(next.result==='success')this.sound.play('mission_done');
          }else if(next.row!==state.row||(this.compiledConfig().checkpoints??[]).some(at=>state.distance<at*100&&next.distance>=at*100))this.save();
        });
      }
    }
    const state=this.state();
    if(!state||!this.renderer)return;
    // Keep an inactive frame available for late protected image loads and resize, but no moving track.
    if(this.active()||now-this.paintedAt>120){
      const pose=this.active()?this.motion.frame(state,this.previous??state,this.accum/TICK_MS):this.motion.frozen();
      this.renderer.draw(this.compiledConfig(),state,pose,this.reduced,this.active());
      this.paintedAt=now;
    }
  };
  protected finish(): void {
    const state = this.state();
    if (!state || state.result !== 'success' || this.submitted) return;
    this.submitted = true;
    this.finishStep({ kind:'story', collected:state.collected, details: {
      team_power:state.troop, troop_count:state.troop, score:state.score, distance:Math.floor(state.distance/100),
      hits:state.hits, gates_passed:state.gates, enemies_defeated:state.enemies,
    }});
  }
}
