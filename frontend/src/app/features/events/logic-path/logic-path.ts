import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, effect, inject, input, signal, untracked } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { capturePointer, FingerDragPreview, releasePointer, startPointer, touchSlop } from '../../../ui/pick-place/pointer-drag';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { Command, editProgram, executable, insertionBoundary, LABELS, LogicConfig, NetworkConfig, neighbor, networkHint, networkSolved, poweredCells, RobotConfig, robotSolved, RobotState, robotHint, rotatePorts, startRobot, traceRobot, traceRobotFrames } from './logic-path.rules';

@Component({
  selector: 'qst-logic-path',
  imports: [TaskCard],
  templateUrl: './logic-path.html',
  styleUrl: './logic-path.scss',
  host: { class: 'episode-stage-fill' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LogicPath {
  private readonly haptic=learningHaptic();
  private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private commandScrollFrame:number|null=null;
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly sound = inject(GameSound);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  readonly config = input.required<LogicConfig>();
  readonly context = input.required<EventContext>();
  protected readonly robot = computed(() => this.config().mode === 'network' ? null : this.config() as RobotConfig);
  protected readonly network = computed(() => this.config().mode === 'network' ? this.config() as NetworkConfig : null);
  protected readonly question = computed(() => this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly labels = LABELS;
  protected readonly commandIcons:Readonly<Record<Command,string>>={
    forward:'↑',back:'↓',left:'↶',right:'↷',north:'↑',east:'→',south:'↓',west:'←',act:'✦',twice:'2×',if_blocked:'?→',
  };
  protected readonly commands = signal<readonly Command[]>([]);
  protected readonly commandHistory = signal<readonly (readonly Command[])[]>([]);
  protected readonly rotations = signal<readonly number[]>([]);
  protected readonly turnHistory = signal<readonly (readonly number[])[]>([]);
  protected readonly mistakes = signal(0);
  protected readonly solved = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly playing = signal(false);
  private readonly frame = signal(0);
  private readonly frames = signal<readonly RobotState[]>([]);
  private readonly frameCommands=signal<readonly number[]>([]);
  protected readonly activeCommand=computed(()=>this.frameCommands()[this.frame()]??-1);
  protected readonly dropBoundary=signal<number|null>(null);
  protected readonly draggingFrom=signal<number|null>(null);
  private readonly preview=new FingerDragPreview();
  private drag:{id:number;source:HTMLElement;command:Command;from:number|null;x:number;y:number;lifted:boolean}|null=null;
  private swallowedClick=false;
  protected readonly state = computed(() => {
    const robot = this.robot();
    return robot ? this.frames()[this.frame()] ?? startRobot(robot) : null;
  });
  protected readonly robotX = computed(() => {
    const c = this.robot(), s = this.state();
    return c && s ? 100 * (s.position % c.board[0].length + .5) / c.board[0].length : 0;
  });
  protected readonly robotY = computed(() => {
    const c = this.robot(), s = this.state();
    return c && s ? 100 * (Math.floor(s.position / c.board[0].length) + .5) / c.board.length : 0;
  });
  protected readonly robotAngle = computed(() => {
    const frames = this.frames();
    if (!frames.length) return (this.state()?.heading ?? 0)*90;
    let angle = frames[0].heading*90;
    for (let i=1;i<=this.frame();i++) angle += (((frames[i].heading-frames[i-1].heading+6)%4)-2)*90;
    return angle;
  });
  protected readonly liveFlow = computed(() => {
    const c = this.network();
    return c ? poweredCells(c, this.turns()) : [];
  });
  protected readonly networkRows=computed(()=>{const n=this.network();return n?Math.ceil(n.cells.length/n.columns):1;});
  protected readonly connectedGoals = computed(() => this.network()?.cells.filter((cell, index) => cell.goal && this.liveFlow().includes(index)).length ?? 0);
  protected readonly goalCount = computed(() => this.network()?.cells.filter(cell => cell.goal).length ?? 0);
  protected readonly tiles = computed(() => this.robot()?.board.join('').split('') ?? []);
  protected readonly turns = computed(() => this.rotations().length ? this.rotations() : (this.network()?.cells.map(cell => cell.rotation ?? 0) ?? []));
  protected readonly flow = signal<readonly number[]>([]);
  private readonly renderedTurns = signal<readonly number[] | null>(null);
  protected readonly tileAngles = computed(() => this.renderedTurns() ?? this.turns());
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    learningControls(()=>{if(this.drag){this.cancelDrag();return true;}if(!this.playing())return false;this.pause();return true;});
    this.run.trackInteraction({ commands: this.commands, rotations: this.rotations, mistakes: this.mistakes, solved: this.solved });
    // The circuit itself is the check. Also handle a previously saved or initially
    // complete network without requiring a redundant confirmation button.
    effect(() => {
      const network=this.network();
      if (network && !this.solved() && networkSolved(network,this.turns())) untracked(()=>this.success());
    });
    inject(DestroyRef).onDestroy(() => {this.cancelDrag();this.pause();if(this.commandScrollFrame!==null)this.host.ownerDocument.defaultView?.cancelAnimationFrame(this.commandScrollFrame);});
  }
  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  protected commandArt():string|null {const art=this.robot()?.art?.command_block;return art?this.url(art):null;}
  protected tileArt(tile:string,index:number):string|null{
    const art=this.robot()?.art,state=this.state();
    const id=tile==='#'?art?.wall:tile==='G'?art?.goal:tile==='K'&&!state?.keys?art?.key:
      tile==='D'?(state?.keys?art?.door_open:art?.door_closed):tile==='X'?(state?.switched.includes(index)?art?.switch_on:art?.switch_off):undefined;
    return id?this.url(id):null;
  }
  protected floorArt():string|null{const id=this.robot()?.art?.floor;return id?this.url(id):null;}
  protected networkArt(index:number):string|null{
    const n=this.network(),cell=n?.cells[index],art=n?.network_art;
    const id=cell?.source?art?.source:cell?.goal?art?.goal:cell?.switch?(this.ports(index)?art?.switch_on:art?.switch_off):cell?.ports?art?.connector:undefined;
    return id?this.url(id):null;
  }
  private commitEdit(cmd:Command,from:number|null,target:number|null):void{
    const config=this.robot();
    if(!config||this.solved()||this.playing()||!config.commands.includes(cmd))return;
    const before=this.commands(),next=editProgram(before,cmd,from,target,config.max_commands);
    if(before===next)return;
    this.commandHistory.update(items=>[...items.slice(-39),before]);
    this.commands.set(next);this.haptic(10);this.sound.play('tap');this.invalidate();
  }
  protected add(cmd:Command):void{
    if(this.swallowedClick){this.swallowedClick=false;return;}
    this.commitEdit(cmd,null,this.commands().length);
    const view=this.host.ownerDocument.defaultView;
    if(view){
      if(this.commandScrollFrame!==null)view.cancelAnimationFrame(this.commandScrollFrame);
      this.commandScrollFrame=view.requestAnimationFrame(()=>{
        this.commandScrollFrame=null;
        const strip=this.host.querySelector<HTMLElement>('.command-list');
        if(strip)strip.scrollTop=strip.scrollHeight;
      });
    }
  }
  protected remove(index:number):void{
    if(this.swallowedClick){this.swallowedClick=false;return;}
    const cmd=this.commands()[index];if(cmd)this.commitEdit(cmd,index,null);
  }
  protected reorderKey(event:KeyboardEvent,index:number):void{
    if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();this.remove(index);return;}
    if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    const cmd=this.commands()[index];if(!cmd)return;
    this.commitEdit(cmd,index,index+(event.key==='ArrowLeft'?-1:2));
  }
  protected beginDrag(event:PointerEvent,command:Command,from:number|null):void{
    if(!startPointer(event)||this.playing()||this.solved()||this.drag)return;
    const source=event.currentTarget as HTMLElement;
    this.swallowedClick=false;
    if(capturePointer(source,event.pointerId))this.drag={id:event.pointerId,source,command,from,x:event.clientX,y:event.clientY,lifted:false};
  }
  private boundary(x:number,y:number):number|null{
    const strip=this.host.querySelector<HTMLElement>('.command-list');
    if(!strip)return null;
    const r=strip.getBoundingClientRect();
    if(x<r.left||x>r.right||y<r.top||y>r.bottom)return null;
    return insertionBoundary(x,y,Array.from(strip.querySelectorAll<HTMLElement>('[data-program-block]'),el=>el.getBoundingClientRect()));
  }
  protected dragMove(event:PointerEvent):void{
    const d=this.drag;if(!d||event.pointerId!==d.id)return;
    const p={x:event.clientX,y:event.clientY};
    if(!d.lifted){
      if(Math.hypot(p.x-d.x,p.y-d.y)<touchSlop(event.pointerType))return;
      d.lifted=true;this.preview.begin(d.source,{x:d.x,y:d.y});this.draggingFrom.set(d.from);
    }
    event.preventDefault();this.preview.move(p);this.dropBoundary.set(this.boundary(p.x,p.y));
  }
  protected endDrag(event:PointerEvent):void{
    const d=this.drag;if(!d||event.pointerId!==d.id)return;
    if(d.lifted){
      event.preventDefault();this.swallowedClick=true;
      const target=this.boundary(event.clientX,event.clientY);
      const palette=this.host.querySelector<HTMLElement>('.command-palette')?.getBoundingClientRect();
      if(target!==null)this.commitEdit(d.command,d.from,target);
      else if(d.from!==null&&palette&&event.clientX>=palette.left&&event.clientX<=palette.right&&event.clientY>=palette.top&&event.clientY<=palette.bottom)this.commitEdit(d.command,d.from,null);
      // A synthesized click after releasing capture must not delete/add twice.
      this.host.ownerDocument.defaultView?.setTimeout(()=>{this.swallowedClick=false;},0);
    }
    this.cancelDrag();
  }
  protected cancelDrag(event?:PointerEvent):void{
    const d=this.drag;if(!d||(event&&event.pointerId!==d.id))return;
    this.drag=null;releasePointer(d.source,d.id);this.preview.stop();this.dropBoundary.set(null);this.draggingFrom.set(null);
  }
  protected undo(): void {
    if (this.network()) {
      if (this.solved() || !this.turnHistory().length) return;
      this.rotations.set(this.turnHistory()[this.turnHistory().length - 1]);
      this.renderedTurns.set(null);
      this.turnHistory.update(h => h.slice(0, -1)); this.flow.set([]); this.notice.set(null);
    } else if (!this.playing() && !this.solved() && this.commandHistory().length) {
      this.commands.set(this.commandHistory()[this.commandHistory().length - 1]);
      this.commandHistory.update(items => items.slice(0, -1)); this.invalidate();
    }
  }
  protected pickCell(index: number): void {
    const robot = this.robot();
    if (robot?.mode !== 'path' || this.playing() || this.solved()) return;
    const trace = traceRobot(robot, this.commands());
    const pos = trace[trace.length - 1].position;
    const directions: readonly Command[] = ['north','east','south','west'];
    const direction = directions.findIndex((cmd, i) => robot.commands.includes(cmd) &&
      neighbor(pos, i, robot.board[0].length, robot.board.join('').length) === index);
    if (direction >= 0) this.add(directions[direction]);
    else this.notice.set('Wähle ein benachbartes Feld.');
  }
  protected readonly visibleCommands=computed(()=>{const r=this.robot();return r?.mode==='path'?r.commands.filter(cmd=>!['north','east','south','west'].includes(cmd)):r?.commands??[];});
  protected readonly planned = computed(() => {
    const robot = this.robot();
    return robot?.mode === 'path' ? traceRobot(robot, this.commands()).map(state => state.position) : [];
  });
  protected reset(): void {
    if (this.solved()) return;
    this.pause(); this.commands.set([]); this.commandHistory.set([]); this.rotations.set([]); this.turnHistory.set([]); this.renderedTurns.set(null); this.invalidate();
  }
  protected restart(): void {
    if (this.solved()) return;
    this.pause(); this.invalidate();
  }
  private invalidate(): void {
    this.frames.set([]); this.frameCommands.set([]); this.frame.set(0); this.flow.set([]); this.notice.set(null);
  }
  protected start(): void {
    if (this.solved() || this.playing()) return;
    if (this.network()) return;
    if (!this.prepare()) return;
    this.playing.set(true); this.timer=setTimeout(()=>this.advance(),140);
  }
  protected pause(): void {
    clearTimeout(this.timer);
    this.playing.set(false);
  }
  protected step(): void {
    if (this.playing() || this.solved() || !this.prepare()) return;
    this.advance();
  }
  private prepare(): boolean {
    const robot = this.robot();
    if (!robot || !this.commands().length || !executable(this.commands())) {
      this.notice.set('Lege eine vollständige Befehlskette.'); return false;
    }
    if (!this.frames().length || this.frame() === this.frames().length - 1) {
      const frames=traceRobotFrames(robot,this.commands());
      this.frames.set(frames.map(f=>f.state));this.frameCommands.set(frames.map(f=>f.commandIndex));
      this.frame.set(0);
    }
    return true;
  }
  private advance(): void {
    const config = this.robot();
    if (!config) return;
    if (this.frame() < this.frames().length - 1) {
      this.frame.update(x => x + 1);
      const state = this.state();
      if (state?.blocked) this.sound.play('gate_wrong');
      else this.sound.play('tap');
    }
    if (this.frame() === this.frames().length - 1) {
      const complete=()=>{
        this.pause();
        if (robotSolved(config,this.frames()[this.frame()]))this.success();
        else {this.mistakes.update(n=>n+1);this.notice.set('Noch nicht am Ziel.');}
      };
      if(this.playing())this.timer=setTimeout(complete,400);else complete();
    } else if (this.playing()) this.timer = setTimeout(() => this.advance(), 420);
  }
  protected turn(index: number): void {
    const config = this.network();
    if (!config || config.cells[index].fixed || this.solved()) return;
    this.turnHistory.update(history => [...history.slice(-39), this.turns()]);
    const turns = [...this.turns()];
    const display = [...this.tileAngles()];
    display[index]++;
    this.renderedTurns.set(display);
    turns[index] = (turns[index] + 1) % (config.cells[index].switch ? 2 : 4);
    this.rotations.set(turns);this.haptic(10); this.flow.set([]); this.notice.set(null);
    if(networkSolved(config,turns))this.success();
  }
  protected ports(index: number): number {
    const cell = this.network()?.cells[index];
    const turn = this.turns()[index] ?? 0;
    return !cell ? 0 : cell.switch ? (turn % 2 === 0 ? cell.ports : 0) : rotatePorts(cell.ports, turn);
  }
  protected basePort(index: number, direction: number): boolean {
    const cell = this.network()?.cells[index];
    const ports = cell?.switch ? this.ports(index) : cell?.ports ?? 0;
    return (ports & (1 << direction)) !== 0;
  }
  protected help(): void {
    if (this.playing() || this.solved()) return;
    const robot = this.robot();
    const network = this.network();
    if (robot) {
      const hint=robotHint(robot,this.commands());
      if(hint.kind==='ready'){this.notice.set('Starte deine Befehlskette.');return;}
      if(hint.kind==='extend'){this.mistakes.update(n=>n+1);this.narration.markAssisted();}
      this.notice.set(hint.kind==='extend'&&hint.command?'Als Nächstes versuche: '+LABELS[hint.command]:'Prüfe deinen Weg und probiere einen anderen Befehl.');
    } else if (network) {
      const index=networkHint(network,this.turns());
      if(index!==null){this.mistakes.update(n=>n+1);this.narration.markAssisted();}
      this.notice.set(index===null?'Prüfe den Fluss.':'Dreh Kachel '+(index+1)+' und prüfe ihre Anschlüsse.');
    }
  }
  private success(): void {
    this.solved.set(true); this.sound.play('gate_right'); this.notice.set('Alle Ziele erreicht!');
  }
  protected finish(): void {
    if (!this.solved()) return;
    this.finishStep({ kind: 'scored', answer: this.network() ? this.turns().map(String) : this.commands(), correctFirstTry: this.mistakes() === 0, retries: this.mistakes() });
  }
}
