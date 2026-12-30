import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { TaskCard } from '../../../ui/task-card/task-card';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { BoardNavigation } from '../assembly/board-navigation';
import {
  GridConfig, InstrumentConfig, MathConfig, QuantityConfig, gridSolved, gridValid, instrumentSolved,
  instrumentValid, isGrid, isInstrument, isQuantity, quantitySolved, quantityValid, total, weight, pieceAmount, piecesValid,
} from './math-workbench.types';

@Component({
  selector: 'qst-math-workbench',
  imports: [TaskCard],
  templateUrl: './math-workbench.html',
  styleUrl: './math-workbench.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MathWorkbench {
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
  private firstAnswer = signal<readonly number[] | null>(null);
  protected readonly mistakes = signal(0);
  protected readonly solved = signal(false);
  protected readonly notice = signal<string | null>(null);

  protected readonly values = computed(() => this.saved() ?? this.initial());
  protected readonly questionText = computed(() => this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudioUrl = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly tag = computed(() => this.quantity() ? 'Aufgabe · Mengen' : this.grid() ? 'Aufgabe · Raster' : 'Aufgabe · Instrument');
  protected readonly canUndo = computed(() => this.previous().length > 0);
  protected readonly amount = computed(() => {
    const config = this.tool();
    return config?.denominations?.length ? pieceAmount(config, this.values()) : this.values()[0] ?? 0;
  });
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
    const navigation = new BoardNavigation(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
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

  private change(next: readonly number[]): void {
    if (this.solved() || next.every((value, i) => value === this.values()[i])) return;
    this.previous.update(history => [...history.slice(-9), this.values()]);
    this.saved.set(next);
    this.notice.set(null);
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
    if (quantityValid(config, next)) this.change(next);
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
    const a = weight(config.groups[source]);
    const b = weight(config.groups[target]);
    let take = 1;
    while ((take * a) % b !== 0 && take <= config.groups[source].capacity) take++;
    const next = [...this.values()];
    next[source] -= take;
    next[target] += take * a / b;
    if (quantityValid(config, next)) this.change(next);
    else this.notice.set('Dafür fehlen Stücke oder ein freier Platz.');
  }

  protected startDrag(event: DragEvent, index: number): void {
    if (this.solved() || this.values()[index] < 1) return event.preventDefault();
    event.dataTransfer?.setData('text/plain', String(index));
  }
  protected allowDrop(event: DragEvent): void {
    event.preventDefault();
  }
  protected drop(event: DragEvent, index: number): void {
    event.preventDefault();
    const raw = event.dataTransfer?.getData('text/plain');
    if (raw !== undefined && /^\d+$/.test(raw)) this.transfer(Number(raw), index);
    this.selectedGroup.set(null);
  }

  protected changeZoom(delta: number): void {
    this.zoom.update(zoom => Math.min(175, Math.max(100, zoom + delta)));
  }

  protected fillCell(index: number): void {
    const config = this.grid();
    if (!config || this.solved() || config.cells[index].locked) return;
    const next = [...this.values()];
    next[index] = this.selectedOption();
    if (gridValid(config, next)) this.change(next);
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
    if (instrumentValid(config, next)) this.change([next]);
  }
  protected adjustPiece(index: number, difference: number): void {
    const config = this.tool();
    if (!config?.denominations?.length) return;
    const next = [...this.values()];
    next[index] += difference;
    if (piecesValid(config, next)) this.change(next);
    else this.notice.set('Diese Stücke passen nicht mehr auf die Skala.');
  }

  protected slide(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    this.setAmount(inputElement.valueAsNumber);
  }
  protected dialStart(event: PointerEvent): void {
    if (this.solved()) return;
    this.activePointer = event.pointerId;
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
      this.setAmount(Math.floor(value / 60) * 60 + minute);
    }
  }
  protected dialEnd(): void {
    this.activePointer = null;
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
      return;
    }
    if (this.firstAnswer() === null) this.firstAnswer.set(isInstrument(config) ? [this.amount()] : values);
    const correct = isQuantity(config) ? quantitySolved(config, values) :
      isGrid(config) ? gridSolved(config, values) : instrumentSolved(config, this.amount());
    if (correct) {
      this.solved.set(true);
      this.notice.set('Das stimmt!');
    } else {
      this.mistakes.update(count => count + 1);
      this.notice.set('Noch nicht ganz. Du kannst alles weiter verändern.');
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
