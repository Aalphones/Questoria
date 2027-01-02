import { learningControls } from '../learning-controls';
import {frameImage,skinInk} from '../../../ui/learning-skin/learning-skin';
import { learningHaptic } from '../learning-haptic';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChildren } from '@angular/core';
import { EventContext } from '../../../models/event-runtime.types';
import { GameSound } from '../../../services/game-sound.service';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { EdgeDragScroll, DragPoint, startPointer, capturePointer, releasePointer, touchSlop, pointedElement, FingerDragPreview } from '../../../ui/pick-place/pointer-drag';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MainButton } from '../../../ui/main-button/main-button';
import { EpisodeRun } from '../../episode/episode-run';
import { LearningTracker } from '../../episode/learning-tracker';
import { appendLearningAttempt, type LearningAttempt } from '../../../services/learning-attempt';
import { StagePause } from '../../episode/stage-pause';
import { QuantityField } from './quantity-field';
import { questionAudioUrlOf } from '../question-audio';
import {
  GridConfig, InstrumentConfig, MathConfig, QuantityConfig, gridSolved, gridValid, instrumentSolved,
  picturedQuantity, fixedPicturedPartition, quantityPhaseInstruction, QuantityAreaArt, instrumentValid, measuredPour, isGrid, isInstrument, isQuantity, quantitySolved, quantityValid, total, pieceAmount, piecesValid, strokeCells, clockDragMinute, clockPoint, transferQuantity, distinctPartitions,
} from './math-workbench.types';

@Component({
  selector: 'qst-math-workbench',
  imports: [TaskCard, QuantityField, MainButton],
  templateUrl: './math-workbench.html',
  styleUrls: ['./math-workbench.scss', './math-instruments.scss', './math-instrument-art.scss', './quantity-scene.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MathWorkbench {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly learning=inject(LearningTracker);
  private readonly attempts=signal<readonly LearningAttempt[]>([]);

  readonly config = input.required<MathConfig>();
  readonly context = input.required<EventContext>();
  protected readonly quantity = computed(() => isQuantity(this.config()) ? this.config() as QuantityConfig : null);
  private readonly quantityFields=viewChildren(QuantityField);
  /** A large and a small flock use the same physical-sized animals. */
  protected readonly scenePieceSize=computed(()=>{
    const fields=this.quantityFields().filter(field=>field.count()>0);
    return fields.length&&fields.every(field=>field.ready())?Math.min(200,...fields.map(field=>field.layout().cell)):44;
  });
  private readonly flashFieldReady=computed(()=>this.quantityFields().length>0&&this.quantityFields().every(field=>field.ready()));
  protected readonly picturedScene=computed(()=>{const q=this.quantity();return !!q&&picturedQuantity(q);});
  protected readonly picturedStock=computed(()=>this.picturedScene()&&this.quantity()?.groups.length===1);
  protected readonly picturedPartition=computed(()=>{const q=this.quantity();return !!q&&fixedPicturedPartition(q)&&this.reserve()===0;});
  protected readonly sceneZones=computed(()=>{
    const q=this.quantity();if(!q||!this.picturedScene())return [];
    const zones:{index:number;label:string;count:number;image:string;columns:number;art?:QuantityAreaArt}[]=q.groups.map((g,index)=>({index,label:g.label,count:this.values()[index],image:g.image!,columns:g.columns??5,art:g.area_art}));
    if(!this.picturedPartition())zones.unshift({index:-1,label:q.stock_label??'Vorrat',count:this.reserve()??0,image:q.groups[0].image!,columns:q.groups[0].columns??5,art:q.stock_art});
    return zones;
  });
  protected readonly denseScene=computed(()=>this.sceneZones().length===2&&this.sceneZones().reduce((n,z)=>n+z.count,0)>10);
  protected readonly sceneConfirm=computed(()=>this.config().free_play?'Fertig':'Prüfen');
  protected readonly grid = computed(() => isGrid(this.config()) ? this.config() as GridConfig : null);
  protected readonly tool = computed(() => isInstrument(this.config()) ? this.config() as InstrumentConfig : null);
  private readonly saved = signal<readonly number[] | null>(null);
  private readonly previous = signal<readonly (readonly number[])[]>([]);
  private readonly partitions=signal<readonly (readonly number[])[]>([]);
  protected readonly partitionCount=computed(()=>{const q=this.quantity();return q?distinctPartitions(q,this.partitions()).length:0;});
  private readonly flashSeen=signal(false);
  private readonly flashReplay=signal(false);
  protected readonly flashVisible=computed(()=>!!this.quantity()?.quantity_flash&&!this.solved()&&(this.flashReplay()||(!this.flashSeen()&&this.saved()===null)));
  private readonly pause=inject(StagePause,{optional:true});
  private flashTimer:ReturnType<typeof setTimeout>|null=null;
  private flashRemaining=0;
  private flashStarted=0;
  private flashSpoken=false;
  private suspendFlash():void {
    if(this.flashTimer!==null){clearTimeout(this.flashTimer);this.flashRemaining=Math.max(0,this.flashRemaining-(Date.now()-this.flashStarted));this.flashTimer=null;}
  }
  private resumeFlash():void {
    if(!this.flashVisible()||!this.flashFieldReady()||!this.flashSpoken||this.flashTimer!==null||this.pause?.isOpen()||this.narration.spokenLine()!==null||this.host.ownerDocument.hidden)return;
    this.flashStarted=Date.now();
    this.flashTimer=setTimeout(()=>{this.flashTimer=null;this.flashSpoken=false;this.flashSeen.set(true);this.flashReplay.set(false);},this.flashRemaining);
  }
  protected flashQuestionFinished():void {
    if(!this.flashVisible()||this.flashSpoken)return;
    this.flashRemaining=this.quantity()?.quantity_flash?.duration_ms??1400;this.flashSpoken=true;this.resumeFlash();
  }
  protected replayFlash():void {
    if(!this.quantity()?.quantity_flash||this.solved()||this.gestureBusy)return;
    this.learning.markAnswerHelp('shown');this.flashSpoken=false;this.flashReplay.set(true);
  }
  protected readonly selectedGroup = signal<number | null>(null);
  protected readonly selectedOption = signal(0);
  protected readonly zoom = signal(100);
  protected readonly hand = signal<'hour' | 'minute'>('minute');
  private activePointer: number | null = null;
  private instrumentSource:HTMLElement|null=null;
  private sliderActive=false;
  private pourPointer: { id:number; x:number; y:number; steps:number; element:HTMLElement; moving?:boolean } | null = null;
  protected readonly pouring = signal(false);
  protected readonly overVessel = signal(false);
  private pourAnimation: ReturnType<typeof setTimeout> | null = null;
  private readonly dragScroll=new EdgeDragScroll();
  private readonly preview=new FingerDragPreview();
  protected readonly gridPan=signal(false);
  protected readonly paletteHover=signal<number|null>(null);
  protected readonly tapOnly=signal(false);
  protected toggleTapOnly():void{if(!this.gestureBusy)this.tapOnly.update(v=>!v);}
  private gestureRecorded = false;
  private dialPrevious: number | null = null;
  private dialRaw = 0;
  private gridPointer: number | null = null;
  private gridSource:HTMLElement|null=null;
  private gridRecorded = false;
  private suppressGridClick=false;
  private gridLast = -1;
  private gridPaletteDrag=false;
  private quantityPointer: { id: number; source: number; x: number; y: number; element:HTMLElement; threshold:number } | null = null;
  private suppressTokenClick = false;
  private piecePointer: {id:number; index:number; x:number;y:number;element:HTMLElement;threshold:number} | null = null;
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
  protected readonly questionText = computed(() => this.quantity()?.quantity_flash?quantityPhaseInstruction(this.quantity()!,this.flashVisible()).text:this.narration.textFor(this.config().question, this.config().question_simple));
  protected readonly questionAudioUrl = computed(() => questionAudioUrlOf(this.content, this.context(), this.quantity()?.quantity_flash?quantityPhaseInstruction(this.quantity()!,this.flashVisible()).audio:this.config().question_audio_path));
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
    learningControls(()=>this.cancelActiveGesture());
    inject(DestroyRef).onDestroy(()=>{this.endToken();this.endPiece();this.endPaint();this.endInstrument();this.cancelPour();if(this.pourAnimation!==null)clearTimeout(this.pourAnimation);this.dragScroll.stop();if(this.flashTimer!==null)clearTimeout(this.flashTimer);});
    const finishSlider=(event:PointerEvent):void=>{if(this.sliderActive)this.dialEnd(event);};
    this.host.ownerDocument.addEventListener('pointerup',finishSlider);
    this.host.ownerDocument.addEventListener('pointercancel',finishSlider);
    inject(DestroyRef).onDestroy(()=>{this.host.ownerDocument.removeEventListener('pointerup',finishSlider);this.host.ownerDocument.removeEventListener('pointercancel',finishSlider);});
    this.run.trackInteraction({
      mathValues: this.saved, mathUndo: this.previous, mathFirst: this.firstAnswer,
      mathMistakes: this.mistakes, mathSolved: this.solved, mathFlashSeen:this.flashSeen, mathPartitions:this.partitions,
      learningAttempts:this.attempts,learningHelp:this.learning.answerHelp, learningHearing:this.narration.taskHearingState,
    });
    const visibility=()=>{if(this.host.ownerDocument.hidden)this.suspendFlash();else this.resumeFlash();};
    this.host.ownerDocument.addEventListener('visibilitychange',visibility);
    inject(DestroyRef).onDestroy(()=>this.host.ownerDocument.removeEventListener('visibilitychange',visibility));
    effect(()=>{if(!this.flashFieldReady()||this.pause?.isOpen()||this.narration.spokenLine()!==null)this.suspendFlash();else this.resumeFlash();});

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

  /** Abandoned pointer stroke/measurement restores only that uncommitted action,
   * not the player's previous valid edits or score. */
  private rollbackGesture():void {
    if(!this.gridRecorded&&!this.gestureRecorded)return;
    const history=this.previous();if(!history.length)return;
    this.saved.set(history[history.length-1]);
    this.previous.set(history.slice(0,-1));
  }
  private cancelActiveGesture():boolean {
    if(!this.gestureBusy&&this.selectedGroup()===null)return false;
    this.rollbackGesture();
    if(this.quantityPointer)this.suppressTokenClick=true;
    if(this.piecePointer)this.suppressPieceClick=true;
    if(this.gridPointer!==null)this.suppressGridClick=true;
    this.endToken();this.endPiece();this.endPaint();this.endInstrument();this.cancelPour();this.selectedGroup.set(null);
    return true;
  }
  private get gestureBusy():boolean {
    return this.flashVisible()||this.pourPointer!==null||this.activePointer!==null||this.gridPointer!==null||this.quantityPointer!==null||this.piecePointer!==null;
  }
  private physicalClickBlocked(event:MouseEvent):boolean {
    // A native click synthesized after primary touch pointerup may itself have
    // isPrimary=false. Guard live gestures, not legitimate native activation.
    return (typeof event.button==='number'&&event.button!==0)||(event.detail>0&&this.gestureBusy);
  }
  private change(next: readonly number[], record = true): boolean {
    if (this.solved() || next.every((value, i) => value === this.values()[i])) return false;
    if (record) this.previous.update(history => [...history.slice(-9), this.values()]);
    this.saved.set(next);
    this.notice.set(null);
    return true;
  }

  protected undo(): void {
    if (this.solved()||this.gestureBusy) return;
    const history = this.previous();
    if (!history.length) return;
    this.saved.set(history[history.length - 1]);
    this.previous.set(history.slice(0, -1));
    this.notice.set(null);
  }

  protected reset(): void {
    if(this.gestureBusy)return;
    this.change(this.initial());
    this.partitions.set([]);
    this.selectedGroup.set(null);
  }

  protected adjustGroup(index: number, difference: number): void {
    const config = this.quantity();
    if (!config||this.gestureBusy) return;
    const next = [...this.values()];
    next[index] += difference;
    if (quantityValid(config, next)) { if (this.change(next)) {this.sound.play('tap');this.haptic(10);} }
    else this.notice.set('Hier ist kein weiterer Platz oder Vorrat frei.');
  }

  protected chooseGroup(index: number): void {
    if (this.solved()||this.gestureBusy) return;
    const source = this.selectedGroup();
    if (source === null) {
      if (index===-1 ? (this.reserve()??0)>0 : this.values()[index] > 0) this.selectedGroup.set(index);
      return;
    }
    this.selectedGroup.set(null);
    if (source !== index) this.transfer(source, index);
  }

  protected dropReady(target:number):boolean {
    const source=this.carrying()?.source??this.selectedGroup(),config=this.quantity();
    return source!==null&&!!config&&transferQuantity(config,this.values(),source,target)!==null;
  }
  private transfer(source: number, target: number): void {
    const config = this.quantity();
    if (!config || source === target) return;
    const next = transferQuantity(config, this.values(), source, target);
    if (next) { if(this.change(next)) {this.sound.play('collect');this.haptic(16);} }
    else this.notice.set('Dafür fehlen Stücke oder ein freier Platz.');
  }

  protected tokenDown(event: PointerEvent, index: number, slot: number): void {
    if (this.solved() || !startPointer(event) || this.gestureBusy) return;
    this.suppressTokenClick = false;
    if(this.tapOnly())return;
    if(index===-1 ? (this.reserve()??0)<=0 : slot >= this.values()[index])return;
    const element=event.currentTarget as HTMLElement;
    this.quantityPointer = { id:event.pointerId, source:index, x:event.clientX, y:event.clientY,element,threshold:touchSlop(event.pointerType) };
    if(!capturePointer(element,event.pointerId)){this.suppressTokenClick=true;this.endToken();}
  }
  private updateToken(point:DragPoint):void {
    const start=this.quantityPointer;
    if(!start)return;
    const target=pointedElement(this.host.ownerDocument,point.x,point.y,'[data-quantity-group]',this.host);
    this.preview.move(point);
    this.carrying.set({source:start.source,x:point.x,y:point.y,target:target?Number(target.dataset['quantityGroup']):null});
  }
  protected tokenMove(event: PointerEvent): void {
    const start = this.quantityPointer;
    if (!start || start.id !== event.pointerId) return;
    const point={x:event.clientX,y:event.clientY};
    if (!this.carrying()) {
      if(Math.hypot(point.x-start.x,point.y-start.y)<start.threshold)return;
      this.preview.begin(start.element,{x:start.x,y:start.y});
      this.dragScroll.begin(start.element,p=>this.updateToken(p));
    }
    this.dragScroll.move(point);
    this.updateToken(point);
  }
  protected tokenUp(event: PointerEvent): void {
    if (this.quantityPointer?.id !== event.pointerId) return;
    this.tokenMove(event);
    const held = this.carrying();
    this.endToken();
    if (!held) return;
    this.suppressTokenClick = true;
    if (held.target !== null && held.source !== held.target) this.transfer(held.source, held.target);
    this.selectedGroup.set(null);
  }
  protected cancelToken(event:PointerEvent):void {
    if(this.quantityPointer?.id!==event.pointerId)return;
    this.suppressTokenClick=true;this.endToken();
  }
  private endToken():void {
    const p=this.quantityPointer;this.quantityPointer=null;this.carrying.set(null);this.preview.stop();
    if(p){this.dragScroll.stop();releasePointer(p.element,p.id);}
  }
  protected tokenTap(event: MouseEvent, index: number, slot: number): void {
    if(this.solved()||this.flashVisible())return;
    if (this.physicalClickBlocked(event)||event.detail>0&&this.suppressTokenClick) { this.suppressTokenClick = false; return; }
    if(this.picturedStock()){this.transfer(index,index===-1?0:-1);return;}
    if(this.picturedPartition()){this.transfer(index,1-index);return;}
    if(this.picturedScene()){this.chooseGroup(index);return;}
    if(index===-1 || this.selectedGroup()!==null){this.chooseGroup(index);return;}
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
  protected paletteDown(event:PointerEvent,index:number):void {
    if(!startPointer(event)||this.gestureBusy||this.solved())return;
    const source=event.currentTarget as HTMLElement;
    this.selectedOption.set(index);
    this.gridPointer=event.pointerId;this.gridSource=source;this.gridLast=-1;this.gridRecorded=false;this.gridPaletteDrag=true;
    if(!capturePointer(source,event.pointerId)){this.endPaint();return;}
    this.preview.begin(source,{x:event.clientX,y:event.clientY});
    this.dragScroll.begin(source,p=>this.updatePaint(p));
  }
  protected toggleGridPan():void {
    if(this.gridPointer!==null){this.rollbackGesture();this.suppressGridClick=true;this.endPaint();}
    this.gridPan.update(v=>!v);
  }
  protected paintDown(event: PointerEvent, index: number): void {
    if(this.gridPan()||!startPointer(event)||this.gestureBusy||this.solved())return;
    const source=event.currentTarget as HTMLElement;
    this.suppressGridClick=false;
    this.gridPointer=event.pointerId;this.gridSource=source;this.gridLast=index;this.gridRecorded=false;
    if(!capturePointer(source,event.pointerId)){this.endPaint();return;}
    this.dragScroll.begin(source,p=>this.updatePaint(p));
    this.dragScroll.move({x:event.clientX,y:event.clientY});
    this.fillCell(index);
  }
  private updatePaint(point:DragPoint):void {
    if(this.gridPointer===null)return;
    if(this.gridPaletteDrag)this.preview.move(point);
    const element=pointedElement(this.host.ownerDocument,point.x,point.y,'[data-grid-index]',this.host);
    if(!element){this.paletteHover.set(null);return;}
    const index=Number(element.dataset['gridIndex']);
    if(this.gridPaletteDrag)this.paletteHover.set(index);
    if(index!==this.gridLast){
      const config=this.grid();
      const cells=this.gridLast>=0&&config&&config.topology!=='wall'&&!this.gridPaletteDrag?strokeCells(this.gridLast,index,config.columns):[index];
      this.gridLast=index;
      if(!this.gridPaletteDrag)for(const cell of cells)this.fillCell(cell);
    }
  }
  protected paintMove(event: PointerEvent): void {
    if(this.gridPointer!==event.pointerId)return;
    const point={x:event.clientX,y:event.clientY};
    this.dragScroll.move(point);
    this.updatePaint(point);
  }
  protected paintEnd(event:PointerEvent):void {
    if(this.gridPointer!==event.pointerId)return;
    if(event.type==='pointerup'){
      this.paintMove(event);
      if(this.gridPaletteDrag){
        const target=pointedElement(this.host.ownerDocument,event.clientX,event.clientY,'[data-grid-index]',this.host);
        if(target)this.fillCell(Number(target.dataset['gridIndex']));
      }
    }else{this.rollbackGesture();this.suppressGridClick=true;}
    this.endPaint();
  }
  private endPaint():void {
    const pointer=this.gridPointer,source=this.gridSource;
    this.gridPointer=null;this.gridSource=null;this.gridRecorded=false;this.gridLast=-1;this.gridPaletteDrag=false;this.paletteHover.set(null);this.preview.stop();
    if(pointer!==null&&source){this.dragScroll.stop();releasePointer(source,pointer);}
  }
  protected cellClick(event: MouseEvent, index: number): void {
    if(event.detail>0&&this.suppressGridClick){this.suppressGridClick=false;return;}
    if(!this.physicalClickBlocked(event))this.fillCell(index);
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
  protected readonly frameArt=computed(()=>frameImage(this.tool()?.ui_skin,id=>this.asset(id)));
  protected readonly ink=computed(()=>skinInk(this.tool()?.ui_skin));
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
    if (!config?.denominations?.length||this.gestureBusy) return;
    const next = [...this.values()];
    next[index] += difference;
    if (piecesValid(config, next)) { if(this.change(next)) {this.sound.play('collect');this.haptic(16);} }
    else this.notice.set('Diese Stücke passen nicht mehr auf die Skala.');
  }

  protected pieceDown(event: PointerEvent, index:number):void {
    if(this.solved()||!startPointer(event)||this.gestureBusy)return;
    this.suppressPieceClick=false;
    if(this.tapOnly())return;
    const element=event.currentTarget as HTMLElement;
    this.piecePointer={id:event.pointerId,index,x:event.clientX,y:event.clientY,element,threshold:touchSlop(event.pointerType)};
    if(!capturePointer(element,event.pointerId)){this.suppressPieceClick=true;this.endPiece();}
  }
  private updatePiece(point:DragPoint):void {
    const p=this.piecePointer;
    if(!p)return;
    const over=!!pointedElement(this.host.ownerDocument,point.x,point.y,'[data-piece-target]',this.host);
    this.preview.move(point);
    this.movingPiece.set({index:p.index,x:point.x,y:point.y,over});
  }
  protected pieceMove(event:PointerEvent):void {
    const p=this.piecePointer;
    if(!p||p.id!==event.pointerId)return;
    const point={x:event.clientX,y:event.clientY};
    if(!this.movingPiece()){
      if(Math.hypot(point.x-p.x,point.y-p.y)<p.threshold)return;
      this.preview.begin(p.element,{x:p.x,y:p.y});
      this.dragScroll.begin(p.element,point=>this.updatePiece(point));
    }
    this.dragScroll.move(point);this.updatePiece(point);
  }
  protected pieceUp(event:PointerEvent):void {
    if(this.piecePointer?.id!==event.pointerId)return;
    this.pieceMove(event);
    const piece=this.movingPiece();
    this.endPiece();
    if(!piece)return;
    this.suppressPieceClick=true;
    if(piece.over)this.adjustPiece(piece.index,1);
  }
  protected cancelPiece(event:PointerEvent):void{
    if(this.piecePointer?.id!==event.pointerId)return;
    this.suppressPieceClick=true;this.endPiece();
  }
  private endPiece():void {
    const p=this.piecePointer;this.piecePointer=null;this.movingPiece.set(null);this.preview.stop();
    if(p){this.dragScroll.stop();releasePointer(p.element,p.id);}
  }
  protected pieceTap(event:MouseEvent,index:number):void {
    if(this.physicalClickBlocked(event)||event.detail>0&&this.suppressPieceClick){this.suppressPieceClick=false;return;}
    this.adjustPiece(index,1);
  }
  protected instrumentStep(steps:number):void {
    const t=this.tool();
    if(!t||this.solved()||this.gestureBusy)return;
    const before=this.amount();
    this.setAmount(before+steps*t.increment);
    if(this.amount()!==before){this.sound.play('tap');this.haptic(12);}
  }
  protected pour(steps:number):void {
    const t=this.tool();
    if(!t||t.instrument!=='fill'||t.denominations?.length||this.solved()||this.gestureBusy)return;
    if(measuredPour(t,this.amount(),steps)===null)return;
    this.instrumentStep(steps);
    if(steps>0){
      this.pouring.set(true);
      if(this.pourAnimation!==null)clearTimeout(this.pourAnimation);
      this.pourAnimation=setTimeout(()=>{this.pouring.set(false);this.pourAnimation=null;},420);
    }
  }
  protected pourDown(event:PointerEvent,steps:number):void{
    if(!startPointer(event)||this.gestureBusy||this.solved())return;
    const element=event.currentTarget as HTMLElement;
    this.pourPointer={id:event.pointerId,x:event.clientX,y:event.clientY,steps,element};
    if(!capturePointer(element,event.pointerId))this.cancelPour();
  }
  protected pourMove(event:PointerEvent):void{
    const p=this.pourPointer;if(!p||p.id!==event.pointerId)return;
    if(Math.hypot(event.clientX-p.x,event.clientY-p.y)<touchSlop(event.pointerType))return;
    if(!p.moving){p.moving=true;this.preview.begin(p.element,{x:p.x,y:p.y});}
    this.preview.move({x:event.clientX,y:event.clientY});
    this.overVessel.set(!!pointedElement(this.host.ownerDocument,event.clientX,event.clientY,'[data-fill-target]',this.host));
  }
  protected pourUp(event:PointerEvent):void{
    const p=this.pourPointer;if(!p||p.id!==event.pointerId)return;
    const target=!!pointedElement(this.host.ownerDocument,event.clientX,event.clientY,'[data-fill-target]',this.host);
    const tap=Math.hypot(event.clientX-p.x,event.clientY-p.y)<touchSlop(event.pointerType);
    this.cancelPour();
    if(tap||target)this.pour(p.steps);
  }
  protected cancelPour(event?:PointerEvent):void{
    const p=this.pourPointer;if(!p||(event&&p.id!==event.pointerId))return;
    this.pourPointer=null;this.overVessel.set(false);this.preview.stop();releasePointer(p.element,p.id);
  }
  protected sliderDown(event:PointerEvent):void{
    if(!startPointer(event)||this.gestureBusy||this.solved())return;
    this.activePointer=event.pointerId;this.gestureRecorded=false;
    this.sliderActive=true;this.instrumentSource=event.currentTarget as HTMLElement;
    // Keep the browser's native capture of the slider thumb.
  }
  protected sliderChanged():void { if(this.sliderActive)this.endInstrument(); }
  protected slide(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    this.setAmount(inputElement.valueAsNumber);
  }
  protected dialStart(event: PointerEvent): void {
    if(this.solved()||!startPointer(event)||this.gestureBusy)return;
    const button=event.currentTarget as HTMLElement;
    const point=clockPoint((button.querySelector('svg')??button).getBoundingClientRect(),event.clientX,event.clientY);
    if(!point || (this.tool()?.instrument_window && Math.hypot(point.x,point.y)>100))return;
    this.gestureRecorded = false;
    this.dialPrevious = null;
    this.activePointer = event.pointerId;
    this.instrumentSource=button;
    const {x,y}=point;
    const hour=this.amount()*Math.PI/360, minute=this.amount()*Math.PI/30;
    const hourDist=Math.hypot(x-47*Math.sin(hour),y+47*Math.cos(hour));
    const minuteDist=Math.hypot(x-67*Math.sin(minute),y+67*Math.cos(minute));
    if (Math.min(hourDist,minuteDist) <= 30) this.hand.set(hourDist < minuteDist ? 'hour':'minute');
    if(!capturePointer(this.instrumentSource,event.pointerId)){this.endInstrument();return;}
    this.dialMove(event);
  }
  protected dialMove(event: PointerEvent): void {
    if (this.activePointer !== event.pointerId || this.solved()) return;
    const button=event.currentTarget as HTMLElement;
    const point=clockPoint((button.querySelector('svg')??button).getBoundingClientRect(),event.clientX,event.clientY);
    if(!point||Math.hypot(point.x,point.y)<24)return;
    const angle = (Math.atan2(point.x,-point.y) + Math.PI * 2) % (Math.PI * 2);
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
  protected dialRelease(event:PointerEvent):void{
    if(this.activePointer!==event.pointerId)return;
    this.dialMove(event);this.endInstrument();
  }
  protected scaleRelease(event:PointerEvent,vertical:boolean):void{
    if(this.activePointer!==event.pointerId)return;
    this.scaleMove(event,vertical);this.endInstrument();
  }
  protected dialEnd(event:PointerEvent):void{
    if(this.activePointer!==event.pointerId)return;
    if(event.type!=="pointerup")this.rollbackGesture();
    this.endInstrument();
  }
  private endInstrument():void{
    const source=this.instrumentSource,pointer=this.activePointer;
    this.instrumentSource=null;this.activePointer=null;this.sliderActive=false;this.gestureRecorded=false;this.dialPrevious=null;
    if(source&&pointer!==null)releasePointer(source,pointer);
  }
  protected scaleDown(event: PointerEvent, vertical: boolean): void {
    if(this.solved()||!startPointer(event)||this.gestureBusy||this.tool()?.denominations?.length)return;
    this.activePointer=event.pointerId;this.gestureRecorded=false;
    this.instrumentSource=event.currentTarget as HTMLElement;
    if(!capturePointer(this.instrumentSource,event.pointerId)){this.endInstrument();return;}
    this.scaleMove(event,vertical);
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
    const config = this.config();
    this.learning.markAnswerHelp(config.hint?'shown':'orientation');
    this.mistakes.update(count => count + 1);
    this.notice.set(config.hint ?? 'Schau dir die Aufgabe noch einmal an und ändere die passende Stelle.');
    if (this.narration.mode()==='listen') this.narration.speak(this.notice() ?? '');
  }

  /** The current state is exploration until a deliberate commit action. */
  private logAnswer(config:MathConfig,correct:boolean):void{
    const given=isInstrument(config)?config.denominations?.length?JSON.stringify({amount:this.amount(),counts:this.values()}):String(this.amount()):JSON.stringify(this.values());
    const expected=isInstrument(config)?String(config.target_value??''):
      isQuantity(config)&&config.partition?String(config.partition.target):
      config.rules?.length?JSON.stringify(config.rules):config.solution?JSON.stringify(config.solution):null;
    this.attempts.update(history=>appendLearningAttempt(history,{given,expected:expected?.slice(0,1000)??null,
      correct,help:this.learning.answerHelp(),...this.narration.taskHearing(),occurredAt:new Date().toISOString(),
      durationMs:this.run.attemptDuration()},history.length?0:(this.mistakes()&&this.learning.answerHelp()==='none'?this.mistakes():0)));
  }
  protected confirm(): void {
    if(this.solved()||this.gestureBusy)return;
    const config=this.config(),values=this.values();
    if(config.free_play){
      this.solved.set(true);this.notice.set('Gut ausprobiert!');this.sound.play('collect');return;
    }
    const correct=isQuantity(config)?quantitySolved(config,values):
      isGrid(config)?gridSolved(config,values):instrumentSolved(config,this.amount());
    this.logAnswer(config,correct);
    if(!correct){
      this.mistakes.update(n=>n+1);this.notice.set(isQuantity(config)&&config.partition?'Versuche eine passende Aufteilung.':'Versuche es noch einmal.');
      this.sound.play('gate_wrong');this.haptic(12);return;
    }
    if(isQuantity(config)&&config.partition){
      const history=distinctPartitions(config,[...this.partitions(),values]);
      if(history.length===this.partitionCount()){this.notice.set('Probiere eine andere Aufteilung.');return;}
      this.partitions.set(history);
      if(history.length<config.partition.distinct){this.notice.set('Noch eine andere Aufteilung!');this.sound.play('collect');this.haptic(16);return;}
    }
    // Preserve the established successful answer/result used by mission outputs.
    if(this.firstAnswer()===null)this.firstAnswer.set(isInstrument(config)?[this.amount()]:values);
    this.solved.set(true);this.notice.set('Das stimmt!');this.sound.play('gate_right');this.haptic(24);
  }

  protected finish(): void {
    if (!this.solved()) return;
    this.narration.stop();
    this.finishStep(this.config().free_play ? { kind:'story',learningEvidence:[] } : {
      kind:'scored',correctFirstTry:this.mistakes()===0,retries:this.mistakes(),
      answer:this.firstAnswer()??this.values(),learningEvidence:[],learningAttempts:this.attempts(),
    });
  }
}
