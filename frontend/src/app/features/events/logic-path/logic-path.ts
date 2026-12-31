import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, effect, inject, input, signal, untracked } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { GameSound } from '../../../services/game-sound.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { Command, executable, LABELS, LogicConfig, NetworkConfig, neighbor, networkSolved, poweredCells, RobotConfig, robotSolved, RobotState, rotatePorts, startRobot, traceRobot } from './logic-path.rules';

@Component({
  selector: 'qst-logic-path',
  imports: [TaskCard],
  templateUrl: './logic-path.html',
  styleUrl: './logic-path.scss',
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
    learningControls(()=>{if(!this.playing())return false;this.pause();return true;});
    this.run.trackInteraction({ commands: this.commands, rotations: this.rotations, mistakes: this.mistakes, solved: this.solved });
    // The circuit itself is the check. Also handle a previously saved or initially
    // complete network without requiring a redundant confirmation button.
    effect(() => {
      const network=this.network();
      if (network && !this.solved() && networkSolved(network,this.turns())) untracked(()=>this.success());
    });
    inject(DestroyRef).onDestroy(() => {this.pause();if(this.commandScrollFrame!==null)this.host.ownerDocument.defaultView?.cancelAnimationFrame(this.commandScrollFrame);});
  }
  protected url(asset: string): string { return this.content.assetUrl(this.context(), asset); }
  protected add(cmd: Command): void {
    const config = this.robot();
    if (!config || this.solved() || this.playing() || this.commands().length >= config.max_commands) return;
    this.commandHistory.update(items => [...items.slice(-39), this.commands()]);
    this.commands.update(items => [...items, cmd]);this.haptic(10);
    this.invalidate();
    const view=this.host.ownerDocument.defaultView;
    if(view){
      if(this.commandScrollFrame!==null)view.cancelAnimationFrame(this.commandScrollFrame);
      this.commandScrollFrame=view.requestAnimationFrame(()=>{
        this.commandScrollFrame=null;
        const strip=this.host.querySelector<HTMLElement>('.command-list');
        if(strip)strip.scrollLeft=strip.scrollWidth;
      });
    }
  }
  protected remove(index: number): void {
    if (this.playing() || this.solved()) return;
    if (index < 0 || index >= this.commands().length) return;
    this.commandHistory.update(items => [...items.slice(-39), this.commands()]);
    this.commands.update(items => items.filter((_, i) => i !== index));
    this.invalidate();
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
    this.frames.set([]); this.frame.set(0); this.flow.set([]); this.notice.set(null);
  }
  protected start(): void {
    if (this.solved() || this.playing()) return;
    if (this.network()) return;
    if (!this.prepare()) return;
    this.playing.set(true); this.advance();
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
      this.frames.set(traceRobot(robot, this.commands()));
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
      this.pause();
      if (robotSolved(config, this.frames()[this.frame()])) this.success();
      else {
        this.mistakes.update(n => n + 1);
        this.notice.set('Noch nicht am Ziel. Tausche die Pfeile aus oder starte neu.');

      }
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
    this.mistakes.update(n => n + 1);
    this.narration.markAssisted();
    const robot = this.robot();
    const network = this.network();
    if (robot) {
      const wrong = this.commands().findIndex((cmd, index) => cmd !== robot.solution[index]);
      if (wrong >= 0) {
        this.notice.set('Prüfe Befehl ' + (wrong + 1) + '.'); return;
      }
      const next = robot.solution[this.commands().length];
      this.notice.set(next ? 'Als Nächstes versuche: ' + LABELS[next] : 'Starte die Kette.');
    } else if (network) {
      const diff = network.solution.findIndex((value, i) => value !== this.turns()[i]);
      this.notice.set(diff >= 0 ? 'Dreh Kachel ' + (diff + 1) + ' und prüfe ihre Anschlüsse.' : 'Prüfe den Fluss.');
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
