import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { GameSound } from '../../../services/game-sound.service';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { BoardNavigation } from '../assembly/board-navigation';
import {
  GridConfig, InstrumentConfig, MathConfig, QuantityConfig, gridSolved, gridValid, instrumentSolved,
  instrumentValid, isGrid, isInstrument, isQuantity, quantitySolved, quantityValid, total, pieceAmount, piecesValid, strokeCells, clockDragMinute, transferQuantity,
} from './math-workbench.types';

@Component({
  selector: 'qst-math-workbench',
  imports: [TaskCard],
  templateUrl: './math-workbench.html',
  styleUrl: './math-workbench.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MathWorkbench {
  private readonly sound = inject(GameSound);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);

  readonly config = input.required<MathConfig>();
  readonly context = input.required<EventContext>();
  protected readonly quantity = computed(() => isQuantity(this.config()) ? this.config() as QuantityConfig : null);
  protected readonly grid = computed(() => isGrid(this.config()) ? this.config() as GridConfig : null);
  protected readonly tool = computed(() => isInstrument(this.config()) ? this.config() as InstrumentConfig : null);
  private readonly saved = signal<readonly number[] | null>(null);
  private readonly previous = signal<readonly (readonly number[])[]>([]);
  protected readonly selectedGroup = signal<number | null>(null);
  protected readonly selectedOption = signal(0);
  protected readonly zoom = signal(100);
  protected readonly hand = signal<'hour' | 'minute'>('minute');
  private activePointer: number | null = null;
  private gestureRecorded = false;
  private dialPrevious: number | null = null;
  private dialRaw = 0;
  private gridPointer: number | null = null;
  private gridRecorded = false;
  private gridLast = -1;
  private quantityPointer: { id: number; source: number; x: number; y: number } | null = null;
  private suppressTokenClick = false;
  private piecePointer: {id:number; index:number; x:number;y:number} | null = null;
  private suppressPieceClick = false;
  protected readonly movingPiece = signal<{ index:number;x:number;y:number;over:boolean } | null>(null);
  protected readonly carrying = signal<{ source: number; x: number; y: number; target: number | null } | null>(null);
  protected readonly groupTotal = computed(() => { const config=this.quantity(); return config ? total(config, this.values()) : 0; });
  protected readonly filledCount = computed(() => this.grid() ? this.values().filter(value => value >= 0).length : 0);
  private firstAnswer = signal<readonly number[] | null>(null);
  protected readonly mistakes = signal(0);
  protected readonly solved = signal(false);
  protected readonly notice = signal<string | null>(null);

  protected readonly values = computed(() => this.saved() ?? this.initial());
  protected readonly questionText = computed(() => this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudioUrl = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly tag = computed(() => this.quantity() ? 'Mengenwerkstatt' : this.grid() ? 'Steinewerkstatt' : 'Messstation');
  protected readonly canUndo = computed(() => this.previous().length > 0);
  protected readonly amount = computed(() => {
    const config = this.tool();
    return config?.denominations?.length ? pieceAmount(config, this.values()) : this.values()[0] ?? 0;
  });
  protected readonly balanceAngle = computed(() => { const t=this.tool(); return t ? Math.max(-14,Math.min(14,-45*(this.amount()-(t.reference ?? t.min))/(t.max-t.min))) : 0; });
  protected readonly reserve = computed(() => {
    const quantity = this.quantity();
    return quantity?.inventory === undefined ? null : quantity.inventory - total(quantity, this.values());
  });
  protected readonly gridRows = computed(() => {
    const config = this.grid();
    if (!config) return [];
    let offset = 0;
    return Array.from({ length: config.rows }, (_, row) => {
      const length = config.topology === 'wall' ? row + 1 : config.columns;
      const cells = Array.from({ length }, (_, col) => offset + col);
      offset += length;
      return cells;
    });
  });
  protected readonly clockTicks = Array.from({length:60}, (_, i) => ({
    x1: 100 + (i % 5 === 0 ? 85 : 90) * Math.sin(i*Math.PI/30), y1:100-(i % 5 === 0 ? 85 : 90)*Math.cos(i*Math.PI/30),
    x2:100+94*Math.sin(i*Math.PI/30),y2:100-94*Math.cos(i*Math.PI/30), major:i%5===0,
  }));
  protected readonly clockHours = Array.from({ length: 12 }, (_, i) => ({
    label: i === 0 ? 12 : i,
    x: 100 + 72 * Math.sin(i * Math.PI / 6),
    y: 100 - 72 * Math.cos(i * Math.PI / 6),
  }));
  protected readonly calendarDays = computed(() => {
    const config = this.tool();
    if (config?.instrument !== 'calendar' || !config.calendar_start) return [];
    return Array.from({ length: (config.max - config.min) / config.increment + 1 },
      (_, i) => config.min + i * config.increment);
  });
  protected readonly calendarMonthView = computed(() => this.tool()?.instrument === 'calendar' && this.tool()?.increment === 1);
  protected readonly calendarOffset = computed(() => {
    const config=this.tool();
    if (!config?.calendar_start || !this.calendarMonthView()) return 0;
    return (new Date(Date.parse(config.calendar_start)+config.min*86400000).getUTCDay()+6)%7;
  });
  protected readonly weekdays = ['Mo','Di','Mi','Do','Fr','Sa','So'];
  protected readonly ticks = computed(() => {
    const config = this.tool();
    if (!config) return [];
    const count = (config.max - config.min) / config.increment;
    const every = Math.max(1, Math.ceil(count / 10));
    const result = Array.from({ length: Math.floor(count / every) + 1 }, (_, index) =>
      config.min + index * every * config.increment);
    if (result[result.length - 1] !== config.max) result.push(config.max);
    return result;
  });

  constructor() {
    const navigation = new BoardNavigation(this.host);
    inject(DestroyRef).onDestroy(navigation.attach());
    this.run.trackInteraction({
      mathValues: this.saved, mathUndo: this.previous, mathFirst: this.firstAnswer,
      mathMistakes: this.mistakes, mathSolved: this.solved,
    });
  }

  private initial(): readonly number[] {
    const config = this.config();
    if (isQuantity(config)) return config.groups.map(group => group.initial);
    if (isGrid(config)) return config.cells.map(cell => cell.initial ?? -1);
    return config.denominations?.length ? config.denominations.map(() => 0) : [config.initial];
  }

  protected indexes(count: number): readonly number[] {
    return Array.from({ length: count }, (_, index) => index);
  }

  protected asset(id: string): string {
    return this.content.assetUrl(this.context(), id);
  }

  private change(next: readonly number[], record = true): boolean {
    if (this.solved() || next.every((value, i) => value === this.values()[i])) return false;
    if (record) this.previous.update(history => [...history.slice(-9), this.values()]);
    this.saved.set(next);
    this.notice.set(null);
    return true;
  }

  protected undo(): void {
    if (this.solved()) return;
    const history = this.previous();
    if (!history.length) return;
    this.saved.set(history[history.length - 1]);
    this.previous.set(history.slice(0, -1));
    this.notice.set(null);
  }

  protected reset(): void {
    this.change(this.initial());
    this.selectedGroup.set(null);
  }

  protected adjustGroup(index: number, difference: number): void {
    const config = this.quantity();
    if (!config) return;
    const next = [...this.values()];
    next[index] += difference;
    if (quantityValid(config, next)) { if (this.change(next)) this.sound.play('tap'); }
    else this.notice.set('Hier ist kein weiterer Platz oder Vorrat frei.');
  }

  protected chooseGroup(index: number): void {
    if (this.solved()) return;
    const source = this.selectedGroup();
    if (source === null) {
      if (this.values()[index] > 0) this.selectedGroup.set(index);
      return;
    }
    this.selectedGroup.set(null);
    if (source !== index) this.transfer(source, index);
  }

  private transfer(source: number, target: number): void {
    const config = this.quantity();
    if (!config || source === target || !config.groups[source] || !config.groups[target]) return;
    const next = transferQuantity(config, this.values(), source, target);
    if (next) { if(this.change(next)) this.sound.play('collect'); }
    else this.notice.set('Dafür fehlen Stücke oder ein freier Platz.');
  }

  protected tokenDown(event: PointerEvent, index: number, slot: number): void {
    this.suppressTokenClick = false;
    if (this.solved() || event.button !== 0 || !event.isPrimary || slot >= this.values()[index]) return;
    this.quantityPointer = { id: event.pointerId, source: index, x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  protected tokenMove(event: PointerEvent): void {
    const start = this.quantityPointer;
    if (!start || start.id !== event.pointerId) return;
    if (!this.carrying() && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
    const target = Array.from(this.host.querySelectorAll<HTMLElement>('[data-quantity-group]')).find(el => {
      const rect = el.getBoundingClientRect();
      return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    });
    this.carrying.set({ source: start.source, x: event.clientX, y: event.clientY, target: target ? Number(target.dataset['quantityGroup']) : null });
  }
  protected tokenUp(event: PointerEvent): void {
    if (this.quantityPointer?.id !== event.pointerId) return;
    this.tokenMove(event);
    const held = this.carrying();
    this.cancelToken();
    if (!held) return;
    this.suppressTokenClick = true;
    if (held.target !== null && held.source !== held.target) this.transfer(held.source, held.target);
    this.selectedGroup.set(null);
  }
  protected cancelToken(): void { this.quantityPointer = null; this.carrying.set(null); }
  protected tokenTap(event: MouseEvent, index: number, slot: number): void {
    if (event.detail > 0 && this.suppressTokenClick) { this.suppressTokenClick = false; return; }
    this.adjustGroup(index, slot < this.values()[index] ? -1 : 1);
  }

  protected changeZoom(delta: number): void {
    this.zoom.update(zoom => Math.min(175, Math.max(100, zoom + delta)));
  }

  protected fillCell(index: number): void {
    const config = this.grid();
    if (!config || !config.cells[index] || this.solved() || config.cells[index].locked) return;
    const next = [...this.values()];
    next[index] = this.selectedOption();
    if (gridValid(config, next) && this.change(next, this.gridPointer === null || !this.gridRecorded)) {
      if (this.gridPointer !== null) this.gridRecorded = true;
      this.sound.play('tap');
    }
  }
  protected paintDown(event: PointerEvent, index: number): void {
    if (event.button !== 0 || !event.isPrimary || this.solved()) return;
    this.gridPointer = event.pointerId; this.gridLast = index; this.gridRecorded = false;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.fillCell(index);
  }
  protected paintMove(event: PointerEvent): void {
    if (this.gridPointer !== event.pointerId) return;
    const element = this.host.ownerDocument.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-grid-index]');
    if (!element || !this.host.contains(element)) return;
    const index = Number(element.dataset['gridIndex']);
    if (index !== this.gridLast) {
      const config = this.grid();
      const cells = config && config.topology !== 'wall' ? strokeCells(this.gridLast, index, config.columns) : [index];
      this.gridLast = index;
      for (const cell of cells) this.fillCell(cell);
    }
  }
  protected paintEnd(): void { this.gridPointer = null; this.gridRecorded = false; this.gridLast = -1; }
  protected cellClick(event: MouseEvent, index: number): void {
    if (event.detail === 0) this.fillCell(index);
  }
  protected countOption(option: number): number {
    return this.values().filter(value => value === option).length;
  }

  protected quantityText(units: number): string {
    const quantity = this.quantity();
    const scale = quantity?.weight_scale ?? 1;
    const value = units % scale === 0 ? String(units / scale) : units + '/' + scale;
    return value + (quantity?.unit ? ' ' + quantity.unit : '');
  }

  protected dayNumber(day:number): string {
    const config=this.tool();
    return config?.calendar_start ? String(new Date(Date.parse(config.calendar_start)+day*86400000).getUTCDate()) : this.format(day);
  }
  protected rulerPercent(value: number): number {
    const config = this.tool();
    return config ? 100 * (value - config.min) / (config.max - config.min) : 0;
  }
  protected format(value: number): string {
    const config = this.tool();
    if (!config) return String(value);
    if (config.instrument === 'calendar' && config.calendar_start) {
      return new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })
        .format(new Date(Date.parse(config.calendar_start) + value * 86400000));
    }
    if (config.instrument === 'clock') return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
    return Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(value / (config.scale ?? 1)) + (config.unit ? ' ' + config.unit : '');
  }

  protected setAmount(value: number): void {
    const config = this.tool();
    if (!config || config.denominations?.length || !Number.isFinite(value)) return;
    const bounded = Math.min(config.max, Math.max(config.min, value));
    const next = config.min + Math.round((bounded - config.min) / config.increment) * config.increment;
    if (instrumentValid(config, next) && this.change([next], this.activePointer === null || !this.gestureRecorded) && this.activePointer !== null) this.gestureRecorded = true;
  }
  protected adjustPiece(index: number, difference: number): void {
    const config = this.tool();
    if (!config?.denominations?.length) return;
    const next = [...this.values()];
    next[index] += difference;
    if (piecesValid(config, next)) { if(this.change(next)) this.sound.play('collect'); }
    else this.notice.set('Diese Stücke passen nicht mehr auf die Skala.');
  }

  protected pieceDown(event: PointerEvent, index:number):void {
    this.suppressPieceClick = false;
    if (this.solved() || event.button!==0 || !event.isPrimary) return;
    this.piecePointer={id:event.pointerId,index,x:event.clientX,y:event.clientY};
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  protected pieceMove(event:PointerEvent):void {
    const p=this.piecePointer;
    if (!p || p.id!==event.pointerId) return;
    if(!this.movingPiece() && Math.hypot(event.clientX-p.x,event.clientY-p.y)<8) return;
    const r=this.host.querySelector('[data-piece-target]')?.getBoundingClientRect();
    const over=!!r && event.clientX>=r.left && event.clientX<=r.right && event.clientY>=r.top && event.clientY<=r.bottom;
    this.movingPiece.set({index:p.index,x:event.clientX,y:event.clientY,over});
  }
  protected pieceUp(event:PointerEvent):void {
    if(this.piecePointer?.id!==event.pointerId)return;
    this.pieceMove(event);
    const piece=this.movingPiece();
    this.cancelPiece();
    if(!piece)return;
    this.suppressPieceClick=true;
    if(piece.over)this.adjustPiece(piece.index,1);
  }
  protected cancelPiece():void {this.piecePointer=null;this.movingPiece.set(null);}
  protected pieceTap(event:MouseEvent,index:number):void {
    if(event.detail>0 && this.suppressPieceClick){this.suppressPieceClick=false;return;}
    this.adjustPiece(index,1);
  }
  protected slide(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    this.setAmount(inputElement.valueAsNumber);
  }
  protected dialStart(event: PointerEvent): void {
    if (this.solved()) return;
    if (event.button !== 0 || !event.isPrimary) return;
    this.gestureRecorded = false;
    this.dialPrevious = null;
    this.activePointer = event.pointerId;
    const rect=(event.currentTarget as HTMLElement).getBoundingClientRect();
    const x=(event.clientX-rect.left)*200/rect.width-100,y=(event.clientY-rect.top)*200/rect.height-100;
    const hour=this.amount()*Math.PI/360, minute=this.amount()*Math.PI/30;
    const hourDist=Math.hypot(x-47*Math.sin(hour),y+47*Math.cos(hour));
    const minuteDist=Math.hypot(x-67*Math.sin(minute),y+67*Math.cos(minute));
    if (Math.min(hourDist,minuteDist) <= 16) this.hand.set(hourDist < minuteDist ? 'hour':'minute');
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.dialMove(event);
  }
  protected dialMove(event: PointerEvent): void {
    if (this.activePointer !== event.pointerId || this.solved()) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const angle = (Math.atan2(event.clientX - rect.left - rect.width / 2, rect.top + rect.height / 2 - event.clientY) + Math.PI * 2) % (Math.PI * 2);
    const value = this.amount();
    if (this.hand() === 'hour') {
      const hour = Math.round(angle / (Math.PI * 2) * 12) % 12;
      this.setAmount(Math.floor(value / 720) * 720 + hour * 60 + value % 60);
    } else {
      const minute = Math.round(angle / (Math.PI * 2) * 60) % 60;
      const config = this.tool();
      if (!config) return;
      this.dialRaw = this.dialPrevious === null ? Math.max(config.min, Math.min(config.max, Math.floor(value / 60)*60+minute)) :
        clockDragMinute(this.dialRaw, this.dialPrevious, minute, config.min, config.max);
      this.dialPrevious = minute;
      this.setAmount(this.dialRaw);
    }
  }
  protected dialEnd(): void {
    this.activePointer = null; this.gestureRecorded = false; this.dialPrevious = null;
  }
  protected scaleDown(event: PointerEvent, vertical: boolean): void {
    if (this.solved() || event.button !== 0 || !event.isPrimary || this.tool()?.denominations?.length) return;
    this.activePointer = event.pointerId;
    this.gestureRecorded = false;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.scaleMove(event, vertical);
  }
  protected scaleMove(event: PointerEvent, vertical: boolean): void {
    if (this.activePointer !== event.pointerId || this.solved()) return;
    const config = this.tool();
    if (!config) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const fraction = vertical ? (rect.bottom - event.clientY)/rect.height : (event.clientX - rect.left)/rect.width;
    this.setAmount(config.min + Math.max(0, Math.min(1,fraction))*(config.max - config.min));
  }
  protected dialClick(event: MouseEvent): void {
    // Tastatur- und Gamepad-Aktivierung des Zeigers; Maus/Touch dreht bereits
    // über Pointer-Ereignisse und darf nicht noch einen Schritt machen.
    if (event.detail === 0) this.clockStep(1);
  }
  protected clockStep(direction: number): void {
    const config = this.tool();
    if (config) this.setAmount(this.amount() + direction * (this.hand() === 'hour' ? 60 : config.increment));
  }

  protected hint(): void {
    this.mistakes.update(count => count + 1);
    const config = this.config();
    this.notice.set(config.hint ?? 'Schau dir die Aufgabe noch einmal an und ändere die passende Stelle.');
    if (this.config().question) this.narration.speak(this.notice() ?? '');
  }

  protected confirm(): void {
    if (this.solved()) return;
    const config = this.config(), values = this.values();
    if (config.free_play) {
      this.solved.set(true);
      this.notice.set('Gut ausprobiert!');
      this.sound.play('collect');
      return;
    }
    if (this.firstAnswer() === null) this.firstAnswer.set(isInstrument(config) ? [this.amount()] : values);
    const correct = isQuantity(config) ? quantitySolved(config, values) :
      isGrid(config) ? gridSolved(config, values) : instrumentSolved(config, this.amount());
    if (correct) {
      this.solved.set(true);
      this.notice.set('Das stimmt!');
      this.sound.play('gate_right');
    } else {
      this.mistakes.update(count => count + 1);
      this.notice.set('Noch nicht ganz. Du kannst alles weiter verändern.');
      this.sound.play('gate_wrong');
    }
  }

  protected finish(): void {
    if (!this.solved()) return;
    this.narration.stop();
    this.finishStep(this.config().free_play ? { kind: 'story' } : {
      kind: 'scored', correctFirstTry: this.mistakes() === 0,
      retries: this.mistakes(), answer: this.firstAnswer() ?? this.values(),
    });
  }
}
