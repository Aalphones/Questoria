import { pulseHaptic } from '../../../services/haptics';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, InjectionToken, signal, untracked, viewChild, ElementRef } from '@angular/core';
import type { AssemblyProjectWrite } from '../../../models/world-progress.types';
import { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { EMPTY_CONTEXT, writeOutput } from '../../../services/data-context';
import { PointerInput, inRect, touchSlop } from './pointer-input';
import { lifted, scrollRail,railHorizontal,railIntent } from './palette-drag';
import { BoardNavigation } from './board-navigation';
import { photoTrayLayout } from './photo-tray-layout';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import { TaskCard } from '../../../ui/task-card/task-card';
import { BoardConfig, BoardPart, BoardSlot, Placement, arrangementAnswer, assemblyResult, availableCount, automaticBoard, completedBoard, validGridPlacements, fullBoard, cropClip, initialState, restoredBoard, projectDefinition, assemblyProjectBytes, MAX_ASSEMBLY_PROJECT_BYTES, MAX_ASSEMBLY_RESULT_BYTES, MAX_ASSEMBLY_PROJECTS,
  isAvailable, isSequence, matches, metricValue, nearestSlot, compactSequenceLayout, assemblyOutputParts, assemblyRecipeFinished, assemblyRecipeTransform, rearrangePlacement, clampFreePlacement, compositionFits, compositionState, targetCountState, parentOf, partsFor, stripIllustration, stripCropPart, pictureTrayOrder, sequenceTrayOrder, removeTree, slotPosition, slotsFor } from './assembly.rules';

/** Embedded product workbench uses the same board without claiming the episode cursor. */
export const ASSEMBLY_EMBEDDED=new InjectionToken<boolean>('assemblyEmbedded');

@Component({
  selector: 'qst-assembly', imports:[TaskCard,SolvedTransition], changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './assembly.html', styleUrls: ['./assembly.scss', './assembly-reading.scss', './assembly-scene.scss', './assembly-labelled.scss'], host: { class: 'episode-stage-fill' },
})
export class Assembly {
  readonly config = input.required<BoardConfig>();
  readonly context = input.required<EventContext>();
  protected readonly embedded=inject(ASSEMBLY_EMBEDDED,{optional:true})===true;
  readonly embeddedResult=output<string>();
  readonly embeddedDraft=output<string>();
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly pause = inject(StagePause);
  private readonly gesture = new PointerInput();
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly board = viewChild<ElementRef<HTMLElement>>('board');
  private readonly boardViewport = viewChild<ElementRef<HTMLElement>>('viewport');
  protected readonly returning = signal(false);
  private returnTimer?: ReturnType<typeof setTimeout>;
  protected readonly placed = signal<readonly Placement[]>([]);
  protected readonly cuts = signal<readonly number[]>([]);
  protected readonly attempts = signal(0);
  protected readonly assisted = signal(false);
  protected readonly done = signal(false);
  private readonly resumedSolved = signal(false);
  private submitted = false;
  protected readonly stripRows = computed(() => Math.ceil(this.partList().length / 2));
  protected readonly labelledPieces = computed(() => this.config().mode === 'contour' && this.config().labelled_pieces === true);
  protected readonly illustration = computed(() => stripIllustration(this.config(), this.run.layoutOrdinal()));
  protected readonly photoGrid = computed(() => (this.config().mode === 'grid' || this.labelledPieces()) && !!this.illustration());
  private readonly pieceRail = viewChild<ElementRef<HTMLElement>>('pieceRail');
  private readonly photoTrayBounds = signal({width:0,height:0,horizontal:false});
  protected readonly photoTray = computed(() => {
    const {width,height,horizontal}=this.photoTrayBounds();
    if(!this.photoGrid()||this.labelledPieces()||!width||!height)return null;
    const item=this.tray()[0];
    const ratio=this.displayRatio()*(item?.w??.16)/(item?.h??.19);
    return photoTrayLayout(width,height,this.tray().length,ratio,horizontal);
  });
  private readonly started = signal(false);
  protected readonly partList = computed(() => partsFor(this.config()).map(part => stripCropPart(this.config(), part)));
  protected readonly slotList = computed(() => slotsFor(this.config()));
  protected readonly activeSlots = computed(() => this.slotList().filter(slot => isAvailable(slot, this.placed()) && (!this.labelledPieces() || !this.placed().some(p=>p.slot===slot.id))));
  protected readonly tray = computed(() => {
    const parts = this.partList().filter(part => availableCount(part, this.placed()) > 0&&!assemblyOutputParts(this.config()).includes(part.id));
    // Do not lay out the puzzle in solution order. Keep the order stable as pieces disappear.
    if(this.config().mode==='sequence' && this.config().shuffle_parts)
      return sequenceTrayOrder(this.config(),this.partList(),this.run.eventSeed()??0).filter(part=>parts.includes(part));
    if (this.config().mode !== 'grid' && !this.labelledPieces()) return parts;
    return pictureTrayOrder(this.config(),this.partList(),this.run.eventSeed()??0)
      .filter(part => parts.includes(part));
  });
  protected readonly requiredSlots = computed(() => this.slotList().filter(slot => slot.required !== false));
  protected readonly filledSlots = computed(() => this.requiredSlots().filter(slot =>
    this.placed().some(p => p.slot === slot.id)).length);
  protected readonly lastInserted = signal('');
  protected readonly snapped = signal<string | null>(null);
  protected readonly ghostSize = signal({ width: 64, height: 64 });
  protected readonly ghostTransform = computed(() =>
    'translate(-50%, -50%) rotate(' + this.angle() + 'deg) scaleX(' + (this.mirrored() ? -1 : 1) + ')');
  protected readonly selected = signal<string | null>(null);
  protected readonly angle = signal(0);
  protected readonly scale = signal(1);
  protected readonly mirrored = signal(false);
  protected readonly assistance = signal<'full'|'outline'|'none'>('full');
  protected readonly notice = signal<string | null>(null);
  protected readonly preview = signal(false);
  protected readonly projectMessage = signal<string | null>(null);
  private opening: readonly Placement[] = [];
  private projectRevision = 0;
  protected mayStore = false;
  protected readonly storageBlocked = signal(false);
  protected readonly zoom = signal(1);
  protected readonly automatic = computed(() => automaticBoard(this.config(),this.embedded));
  private lastWrong = "";
  private readonly compactLayout = computed(() => compactSequenceLayout(this.config()));
  protected readonly compactSequence = computed(() => this.compactLayout() !== null);
  protected readonly sequenceArt = computed(() => this.compactSequence() ? this.config().sequence_art : undefined);
  protected readonly sequenceFrame = computed(() => this.sequenceArt() ? 'url('+this.url(this.sequenceArt()!.frame_asset_id)+')' : null);
  protected readonly sequenceTile = computed(() => this.sequenceArt() ? 'url('+this.url(this.sequenceArt()!.sprite_asset_id)+')' : null);
  protected readonly displayRatio = computed(() => this.compactLayout()?.ratio ?? (this.config().ratio ?? 1.6) * (this.labelledPieces()?4/3:1));
  protected displayWidth(item: BoardPart | BoardSlot): number { return this.compactLayout()?.width ?? item.w ?? .16; }
  protected displayHeight(item: BoardPart | BoardSlot): number { return this.compactLayout()?.height ?? item.h ?? .19; }
  protected readonly activePart = computed(() => this.partList().find(part => part.id === this.selected()));
  protected readonly metrics = computed(() => (this.config().metrics ?? []).map(metric => ({
    label: metric.label, value: metricValue(metric, this.partList(), this.placed()), unit: metric.unit,
  })));
  protected readonly free = computed(() => this.config().mode === 'free_design');
  protected readonly composition = computed(() => this.config().composition);
  protected readonly warming = computed(() => this.composition()?.finish_effect === 'warm');
  protected readonly compositionReady = computed(() => !!this.composition() && completedBoard(this.config(),this.placed(),this.cuts()));
  protected stockPictures(part:BoardPart):number[]{return Array.from({length:Math.min(4,Math.max(0,this.count(part)))},(_,i)=>i);}

  protected readonly segment = computed(() => this.config().mode === 'segment');
  protected readonly sequence = computed(() => isSequence(this.config()));
  protected readonly questionText = computed(() => this.photoGrid() && this.resumedSolved() ? '' : this.narration.textFor(this.config().question,this.config().question_simple));
  protected readonly questionAudio = computed(() => this.photoGrid() && this.resumedSolved() ? undefined : this.audio(this.config().question_audio_path));
  protected readonly cursor = signal<readonly [number, number]>([.5,.5]);
  protected readonly ghost = signal<{ x: number; y: number } | null>(null);
  private swallowClick = false;
  private drag: { x:number; y:number; offsetX:number; offsetY:number; part:BoardPart; touch:boolean; lifted:boolean; placed?:Placement; rail?:HTMLElement; horizontal?:boolean; scrolling?:boolean; scrollStart?:number } | null = null;
  private history: { placed: readonly Placement[]; cuts: readonly number[] }[] = [];
  private future: typeof this.history = [];
  private serial = 0;

  constructor() {
    if(!this.embedded)this.run.trackInteraction({ assemblyPlaced: this.placed, assemblyCuts: this.cuts, assemblyAttempts: this.attempts,
      assemblyAssisted: this.assisted, assemblyDone: this.done, assemblyStarted: this.started });
    // trackInteraction restores synchronously. An already solved image puzzle needs
    // only the visible completion dwell, not another spoken question.
    this.resumedSolved.set(this.done());
    effect(onCleanup=>{
      const rail=this.pieceRail()?.nativeElement;
      if(!rail||!this.photoGrid()||this.labelledPieces())return;
      const read=()=>{
        const style=getComputedStyle(rail);
        const horizontal=matchMedia('(orientation:portrait),(max-width:680px)').matches;
        const width=rail.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
        const height=rail.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
        this.photoTrayBounds.set({width,height,horizontal});
      };
      read();
      const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(read);
      observer?.observe(rail);window.addEventListener('resize',read);
      onCleanup(()=>{observer?.disconnect();window.removeEventListener('resize',read);});
    });
    effect(() => {
      const config = this.config();
      untracked(() => {
        const stored = !this.embedded&&config.store_slot ? this.run.project(config.store_slot) : undefined;
        this.projectRevision = stored?.revision ?? 0;
        const priorDefinition = stored && projectDefinition(stored.result);
        this.mayStore = !!config.store_slot && (!stored ||
          (priorDefinition?.definitionId === config.definition_id &&
            priorDefinition?.definitionRevision === config.definition_revision));
        const source = !this.embedded&&config.restore_slot ? this.run.project(config.restore_slot) : undefined;
        const restored = source ? restoredBoard({ ...config, restore:source.result }) : restoredBoard(config);
        this.opening = restored ?? initialState(config);
        if (source && restored) this.projectMessage.set('Projekt ' + config.restore_slot + ', Revision ' + source.revision + ', geöffnet.');
        else if (source) this.projectMessage.set('Diese Projektversion ist nicht kompatibel. Der alte Entwurf bleibt erhalten.');
        else if (config.restore_slot) this.projectMessage.set('Noch kein gespeichertes Projekt auf diesem Platz.');
        if (stored && !this.mayStore) this.projectMessage.set('Speicherplatz enthält eine andere Definitionsversion. Sie wird nicht überschrieben.');
        if (this.mayStore) {
          const info = 'Beim Weitergehen wird Projekt ' + config.store_slot + ' im Spielstand gespeichert.';
          this.projectMessage.set([this.projectMessage(), info].filter(Boolean).join(' '));
        }
        if (!this.started()) {
          this.placed.set(this.opening);
          this.started.set(true);
        }
        if(config.mode==='grid'||this.labelledPieces()) {
          if(!validGridPlacements(config,this.placed()))this.placed.set(this.opening);
          if(this.done()&&!completedBoard(config,this.placed(),this.cuts())){
            this.done.set(false);this.resumedSolved.set(false);
          }
        }
        if(config.recipe){
          if(assemblyRecipeFinished(config,this.placed()))this.done.set(true);
          else if(this.done()){this.placed.set(this.opening);this.done.set(false);}
        }
        if (config.target_counts) {
          if (!targetCountState(config,this.placed())) {this.placed.set(this.opening);this.done.set(false);}
          if (this.done()&&!completedBoard(config,this.placed(),this.cuts())) this.done.set(false);
        }
        if (config.composition) {
          if (!compositionState(config,this.placed())) {this.placed.set(this.opening);this.done.set(false);}
          if(this.done()&&!completedBoard(config,this.placed(),this.cuts()))this.done.set(false);
          this.cursor.set([config.composition.x,config.composition.y]);
        }
        this.assistance.set(config.assistance ?? (config.mode === 'free_mount' ? 'none' : 'full'));
        this.serial = this.placed().length;
      });
    });
    effect(() => {
      const config=this.config(), placed=this.placed(), cuts=this.cuts();
      if(!this.started() || this.done() || !this.automatic() || this.pause.isOpen()) return;
      untracked(() => {
        if (completedBoard(config,placed,cuts)) { this.check(); return; }
        const complete=config.mode === "segment" ? cuts.length>0 && cuts.length>=Math.max(...(config.cuts ?? []).map(c=>c.length)) : this.requiredSlots().length>0 && fullBoard(config,placed);
        const signature=JSON.stringify([placed.map(p=>[p.part,p.slot,p.angle]),cuts]);
        if(complete && signature!==this.lastWrong){this.lastWrong=signature;this.attempts.update(n=>n+1);this.notice.set("Fast! Ordne noch etwas um.");}
      });
    });
    const navigation = new BoardNavigation(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,true,()=>this.pause.isOpen());
    const detach = navigation.attach();
    const interrupt = () => { if (document.hidden) this.abortDrag(); };
    document.addEventListener('visibilitychange', interrupt);
    effect(() => { if (this.pause.isOpen()) this.abortDrag(); });
    inject(DestroyRef).onDestroy(() => { detach(); this.narration.stop(); clearTimeout(this.returnTimer);
      document.removeEventListener('visibilitychange',interrupt); this.gesture.release(); });
  }

  protected url(id: string): string { return this.content.assetUrl(this.context(), id); }
  protected audio(id?: string): string | undefined { return id ? this.url(id) : undefined; }
  protected part(id: string): BoardPart | undefined { return this.partList().find(part => part.id === id); }
  protected point(slot: BoardSlot): readonly [number, number] { return slotPosition(slot, this.placed(), this.partList()); }
  protected targetClip(slot: BoardSlot): string {
    return !this.labelledPieces() && slot.polygon ? 'polygon(' + slot.polygon.map(([x,y])=>100*x+'% '+100*y+'%').join(',') + ')' : 'none';
  }
  protected targetTransform(slot: BoardSlot): string {
    const parent=parentOf(slot,this.placed());
    return 'translate(-50%,-50%) rotate('+(parent?.angle ?? 0)+'deg) scaleX('+(parent?.mirror ? -1 : 1)+')';
  }
  protected count(part: BoardPart): number { return availableCount(part, this.placed()); }
  protected fit(slot: BoardSlot): boolean {
    const part = this.activePart();
    return !!part && matches(part, slot, this.angle()) &&
      this.placed().filter(p => p.slot === slot.id).length < (slot.capacity ?? 1);
  }
  protected select(part: BoardPart): void {
    this.selected.set(part.id);
    this.angle.set(part.angles?.[0] ?? 0);
    this.scale.set(part.scales?.[0] ?? 1);
    this.mirrored.set(false);
    const zone=this.composition();
    if(zone&&!compositionFits(this.config(),part,this.scale(),...this.cursor()))this.cursor.set([zone.x,zone.y]);
    if (part.audio_path) this.narration.speak(part.label, this.url(part.audio_path));
  }
  protected rotate(): void {
    const angles = this.activePart()?.angles ?? [0];
    const index = angles.indexOf(this.angle());
    this.angle.set(angles[(index + 1) % angles.length] ?? 0);
  }
  protected resize(): void {
    const scales = this.activePart()?.scales ?? [1];
    this.scale.set(scales[(scales.indexOf(this.scale()) + 1) % scales.length] ?? 1);
  }
  protected chooseSlot(slot: BoardSlot): void {
    const part = this.activePart();
    if (!part || this.done()) return;
    if (!isAvailable(slot, this.placed()) || (!this.sequence() && !matches(part, slot, this.angle()))) {
      this.notice.set(this.labelledPieces()?'Passt noch nicht.':'Das Teil passt hier nicht. Probier einen anderen Platz oder drehe es.');
      return;
    }
    const occupants = this.placed().filter(p => p.slot === slot.id);
    if (occupants.length >= (slot.capacity ?? 1) && !this.sequence()) {
      this.notice.set('Dieser Platz ist belegt. Entferne das alte Teil zuerst.');
      return;
    }
    const [x, y] = this.point(slot);
    this.remember();
    let state = this.placed();
    if (occupants.length >= (slot.capacity ?? 1)) {
      for (const old of occupants) state = removeTree(old.id, state, this.slotList());
    }
    this.add(part, slot.id, x, y, state);
  }
  private add(part: BoardPart, slot: string, x: number, y: number, state: readonly Placement[]): void {
    if (availableCount(part, state) < 1) return;
    let id: string;
    do { id = 'instance_' + ++this.serial; } while (state.some(row => row.id === id));
    const next=[...state,{ id, part:part.id,slot,x,y,angle:this.angle(),scale:this.scale(),mirror:this.mirrored() }];
    this.placed.set(next);
    this.selected.set(this.composition()&&availableCount(part,next)>0?part.id:null);
    this.lastInserted.set(id);
    this.notice.set(null);
    this.sound.play('collect');pulseHaptic(12);

  }
  protected usePlaced(placement: Placement,event?:MouseEvent): void {
    const slot = this.slotList().find(s => s.id === placement.slot);
    if (this.swallowClick) { this.swallowClick = false; if(event&&event.detail>0)return; }
    if (this.selected() && slot && this.sequence()) { this.chooseSlot(slot); return; }
    this.remove(placement);
  }
  protected remove(placement: Placement): void {
    if (this.done()) return;
    const before = this.placed();
    const next = removeTree(placement.id, before, this.slotList());
    this.remember(); this.placed.set(next);
    const part = this.part(placement.part);
    if (part) this.select(part);
    this.notice.set(next.length < before.length - 1 ? 'Baugruppe gelöst.' : 'Teil entfernt.');
  }
  private remember(): void {
    this.history.push({ placed: this.placed(), cuts: this.cuts() });
    if (this.history.length > 48) this.history.shift();
    this.future = [];
  }
  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.future.push({ placed: this.placed(), cuts: this.cuts() });
    this.placed.set(previous.placed); this.cuts.set(previous.cuts);
    this.selected.set(null);
  }
  protected redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.history.push({ placed: this.placed(), cuts: this.cuts() });
    this.placed.set(next.placed); this.cuts.set(next.cuts);
    this.selected.set(null);
  }
  protected reset(): void {
    this.remember(); this.placed.set(this.opening); this.cuts.set([]); this.selected.set(null);
  }
  protected toggleCut(index: number): void {
    if (this.done()) return;
    this.remember();
    this.cuts.update(cuts => cuts.includes(index) ? cuts.filter(item => item !== index) : [...cuts,index].sort((a,b) => a-b));
  }
  protected placeFree(x: number, y: number): void {
    const part = this.activePart();
    if (!part || !this.free() || this.done()) return;
    if(!compositionFits(this.config(),part,this.scale(),x,y))return;
    const [px,py]=clampFreePlacement(part,this.scale(),x,y);
    this.remember();
    this.add(part, '', px,py, this.placed());
  }
  protected moveCursor(dx: number, dy: number): void {
    this.cursor.update(([x,y]) => [Math.max(0, Math.min(1,x+dx)), Math.max(0,Math.min(1,y+dy))]);
  }
  protected boardKey(event:KeyboardEvent):void {
    if(!this.composition()||this.done())return;
    const delta:Record<string,readonly[number,number]>={ArrowLeft:[-.05,0],ArrowRight:[.05,0],ArrowUp:[0,-.05],ArrowDown:[0,.05]};
    const direction=delta[event.key];
    if(direction){event.preventDefault();event.stopPropagation();this.moveCursor(...direction);}
    else if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();this.placeFree(...this.cursor());}
  }
  private logical(event: PointerEvent | MouseEvent): readonly [number,number] | undefined {
    const rect = this.board()?.nativeElement.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return undefined;
    const x = (event.clientX - rect.left) / rect.width, y = (event.clientY-rect.top)/rect.height;
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? [x,y] : undefined;
  }
  protected clickBoard(event: MouseEvent): void {
    const pos = this.logical(event);
    if (!pos || this.pause.isOpen() || this.done() || event.target !== this.board()?.nativeElement) return;
    if (this.free()) this.placeFree(...pos);
    else {
      const part=this.activePart(), rect=this.board()?.nativeElement.getBoundingClientRect();
      if (!part || !rect) return;
      const slot=nearestSlot(...pos,part,this.angle(),this.placed(),this.config(),touchSlop(Math.min(rect.width,rect.height)));
      if (slot) this.chooseSlot(slot);
    }
  }
  protected scrollTray=scrollRail;
  protected clickPart(part: BoardPart,event?:MouseEvent): void {
    if (this.swallowClick) { this.swallowClick = false; if(event&&event.detail>0)return; }
    if (this.selected() !== part.id) this.select(part);
  }
  protected startDrag(event: PointerEvent, part: BoardPart): void {
    if (this.pause.isOpen() || this.done() || !this.gesture.start(event)) return;
    this.swallowClick = false;
    if(event.pointerType!=='touch'&&event.cancelable)event.preventDefault();
    this.stopReturn();
    const tray=(event.currentTarget as HTMLElement).closest<HTMLElement>('.tray');
    const touch=event.pointerType==='touch';
    const rect=this.board()?.nativeElement.getBoundingClientRect();
    const photo=this.photoGrid()&&!this.labelledPieces()?this.photoTray():null;
    const direct=this.labelledPieces()||!!this.sequenceArt()||photo?.fits===true;
    const horizontal=photo?.horizontal ?? (direct ? !!rect && !!tray && tray.getBoundingClientRect().top >= rect.bottom-2 : !!tray&&railHorizontal(tray));
    const offset=touch?Math.min(24,Math.max(14,(horizontal ? (rect?.height ?? 170)*(part.h??.19) : (rect?.width??250)*(part.w??.16))*.18)):0;
    this.drag = {x:event.clientX,y:event.clientY,offsetX:horizontal?0:-offset,offsetY:horizontal?-offset:0,
      touch,part,lifted:false,rail:direct?undefined:tray??undefined,horizontal,scrollStart:tray?(horizontal?tray.scrollLeft:tray.scrollTop):0};
  }
  protected startPlacedDrag(event: PointerEvent, placement: Placement): void {
    if(event.isPrimary&&!this.gesture.active)this.swallowClick=false;
    if ((!this.free() && !this.sequence()) || this.pause.isOpen() || this.done()) return;
    const part=this.part(placement.part),rect=this.board()?.nativeElement.getBoundingClientRect();
    if (!part || !rect || !this.gesture.start(event)) return;
    this.swallowClick=false; this.stopReturn();
    this.drag={x:event.clientX,y:event.clientY,part,touch:event.pointerType==='touch',lifted:false,
      offsetX:rect.left+placement.x*rect.width-event.clientX,
      offsetY:rect.top+placement.y*rect.height-event.clientY,placed:placement};
  }
  protected draggingPlacement(id: string): boolean {
    return !!this.ghost() && this.drag?.placed?.id === id;
  }
  private dragPoint(event: PointerEvent): { x: number; y: number } {
    return { x: event.clientX + (this.drag?.offsetX ?? 0), y: event.clientY + (this.drag?.offsetY ?? 0) };
  }
  private dragLogical(point: { x:number; y:number }): readonly [number, number] | undefined {
    const rect=this.board()?.nativeElement.getBoundingClientRect();
    const visible=this.boardViewport()?.nativeElement.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height || !visible ||
      !inRect(point.x,point.y,visible) || !inRect(point.x,point.y,rect)) return undefined;
    return [(point.x-rect.left)/rect.width,(point.y-rect.top)/rect.height];
  }
  protected dragMove(event: PointerEvent): void {
    if (!this.gesture.owns(event) || !this.drag || this.pause.isOpen()) return;
    const drag=this.drag;
    if (!drag.lifted) {
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(drag.rail){
        const intent=drag.scrolling?'scroll':railIntent(dx,dy,!!drag.horizontal);
        if(!intent)return;
        if(intent==='scroll'){
          drag.scrolling=true;
          if(!drag.touch){if(drag.horizontal)drag.rail.scrollLeft=(drag.scrollStart??0)-dx;else drag.rail.scrollTop=(drag.scrollStart??0)-dy;}
          return;
        }
      }else if(!lifted(dx,dy))return;
      drag.lifted=true;
      const previous=drag.placed;
      if (previous) { this.selected.set(previous.part); this.angle.set(previous.angle);
        this.scale.set(previous.scale);this.mirrored.set(previous.mirror); }
      else if (this.selected()!==drag.part.id) this.select(drag.part);
    }
    const p=this.activePart(),rect=this.board()?.nativeElement.getBoundingClientRect();
    if (!p || !rect) return;
    const raw={x:event.clientX,y:event.clientY},point=this.dragPoint(event);
    const pos=this.dragLogical(point),rawPos=drag.touch && !drag.placed?this.dragLogical(raw):undefined;
    const slop=drag.touch?touchSlop(Math.min(rect.width,rect.height)):0;
    const slot=!this.free() ? ((pos && nearestSlot(...pos,p,this.angle(),this.placed(),this.config(),slop)) ||
      (rawPos && nearestSlot(...rawPos,p,this.angle(),this.placed(),this.config(),slop)) || undefined) : undefined;
    this.snapped.set(slot?.id ?? null);
    this.ghostSize.set({ width: Math.max(12, this.displayWidth(p)*this.extent(p)*this.scale()*rect.width),
      height: Math.max(12, this.displayHeight(p)*this.extent(p)*this.scale()*rect.height) });
    if (slot) {
      const [x,y] = this.point(slot);
      this.ghost.set({ x: rect.left+x*rect.width, y: rect.top+y*rect.height });
    } else this.ghost.set(point);
  }
  protected endDrag(event: PointerEvent): void {
    if (!this.gesture.owns(event) || !this.drag) return;
    if (this.pause.isOpen()) { this.abortDrag();return; }
    this.dragMove(event);
    const drag=this.drag,moved=drag.lifted,previous=drag.placed;
    const p=this.activePart(),rawPos=this.dragLogical({x:event.clientX,y:event.clientY});
    const pos=rawPos ? (this.dragLogical(this.dragPoint(event))??rawPos) : undefined,target=this.snapped();
    this.drag=null;this.snapped.set(null);this.gesture.release();
    if(drag.scrolling){this.swallowClick=true;this.ghost.set(null);return;}
    if (!moved || !p) { this.ghost.set(null);return; }
    this.swallowClick=true;
    const slot=target && this.activeSlots().find(item=>item.id===target);
    const freeTarget=pos&&compositionFits(this.config(),p,previous?.scale??this.scale(),...pos);
    if (pos && freeTarget && previous && this.free()) {
      // Moving a built object preserves its instance, rotation and stock; undo is one move.
      const [x,y]=clampFreePlacement(p,previous.scale,pos[0],pos[1]);
      this.remember();
      this.placed.update(state=>state.map(row=>row.id===previous.id?{...row,x,y}:row));
      this.placedFeedback('Versetzt!');return;
    }
    if (pos && slot && previous && this.sequence()) {
      const current=this.placed(),next=rearrangePlacement(this.config(),current,previous.id,slot.id);
      if (next!==current) {
        this.remember(); this.placed.set(next); this.placedFeedback('Umgeordnet!');return;
      }
    } else if (pos && slot) {
      this.ghost.set(null);this.chooseSlot(slot);return;
    } else if (pos && freeTarget && this.free()) {
      this.ghost.set(null);this.placeFree(...pos);return;
    }
    this.returning.set(true);
    this.ghost.set({x:drag.x+drag.offsetX,y:drag.y+drag.offsetY});
    this.returnTimer=setTimeout(()=>this.stopReturn(),180);
    this.notice.set(this.labelledPieces() && pos ? 'Passt noch nicht.' : null);
  }
  private placedFeedback(message:string):void {
    this.ghost.set(null);this.selected.set(null);this.sound.play('collect');pulseHaptic(12);this.notice.set(message);
  }
  private stopReturn():void {
    clearTimeout(this.returnTimer);this.returning.set(false);this.ghost.set(null);
  }
  protected cancelDrag(event:PointerEvent):void {
    if (this.gesture.owns(event)){this.swallowClick=!!this.drag?.scrolling||!!this.drag?.lifted;this.abortDrag();}
  }
  private abortDrag():void {
    this.drag=null;this.snapped.set(null);this.gesture.release();
    if (!this.returning()) this.ghost.set(null);
  }
  protected hint(): void {
    this.assisted.set(true);
    if (this.config().illustration) this.preview.update(old => !old);
    const slot = this.activeSlots().find(s => !this.placed().some(p => p.slot === s.id) && s.required !== false);
    const part = slot && this.tray().find(p => matches(p,slot,slot.angle ?? p.angles?.[0] ?? 0));
    if (part && slot) {
      this.select(part); this.angle.set(slot.angle ?? part.angles?.[0] ?? 0);
      this.notice.set('Tipp: ' + part.label + ' passt zu ' + (slot.label ?? slot.id) + '.');
    } else if (this.segment()) this.notice.set('Tippe auf die Lücken zwischen den Zeichen.');
  }
  protected check(): void {
    if (this.done()) return;
    const correct = completedBoard(this.config(),this.placed(),this.cuts());
    if (!correct) {
      this.attempts.update(n => n+1); this.notice.set('Noch nicht ganz richtig. Du kannst ändern und erneut prüfen.');
      return;
    }
    if (!this.ensureStorage()) return;
    if(this.config().recipe){
      const transformed=assemblyRecipeTransform(this.config(),this.placed());
      if(!transformed)return;
      this.placed.set(transformed);
    }
    this.done.set(true);
    this.notice.set(this.config().success ?? (this.photoGrid() ? null : 'Geschafft!'));
    // A picture has its own visible completion and sound. Do not start generic
    // browser TTS on a solved puzzle: it can never hold the next step hostage.
    const feedback=this.config().feedback_correct_audio_path??this.config().audio_path;
    if(this.photoGrid() && !feedback) this.narration.stop();
    else if(this.narration.autoSpeaks())this.narration.speak(this.config().success ?? 'Geschafft!',this.audio(feedback));
    this.sound.play('gate_right');pulseHaptic(24);
  }
  protected saveDraft(): void {
    if(this.embedded&&!this.done()){this.embeddedDraft.emit(assemblyResult(this.config(),this.placed()));return;}
    if (this.done() || !this.config().allow_incomplete || !this.mayStore || !this.ensureStorage()) return;
    this.done.set(true);
    this.notice.set('Entwurf wird ohne Lagerware gespeichert.');
  }
  private ensureStorage(): boolean {
    const config=this.config();
    if (!this.mayStore || !config.store_slot) return true;
    const result=assemblyResult(config,this.placed());
    const projects={ ...this.run.projects(), [config.store_slot]: {
      revision:this.projectRevision+1,result,updatedBy:'00000000-0000-0000-0000-000000000000',
    } };
    if (assemblyProjectBytes(result)<=MAX_ASSEMBLY_RESULT_BYTES && Object.keys(projects).length<=MAX_ASSEMBLY_PROJECTS &&
      assemblyProjectBytes(projects)<=MAX_ASSEMBLY_PROJECT_BYTES) {
      this.storageBlocked.set(false);
      return true;
    }
    this.storageBlocked.set(true);
    this.notice.set('Der Projektkatalog ist voll oder dieser Entwurf zu groß. Verkleinere ihn oder beende ausdrücklich ohne Speichern.');
    return false;
  }
  protected continueWithoutProject(): void {
    if (!this.storageBlocked()) return;
    if (!this.config().allow_incomplete && !completedBoard(this.config(),this.placed(),this.cuts())) {
      this.notice.set('Prüfe zuerst die neue Zusammenstellung.');
      this.storageBlocked.set(false); return;
    }
    this.mayStore=false;
    this.storageBlocked.set(false);
    this.done.set(true);
    this.notice.set('Der aktuelle Entwurf wird nicht im Projektkatalog gespeichert.');
  }
  private projectWrite(): AssemblyProjectWrite | undefined {
    const config=this.config();
    return this.mayStore && config.store_slot ? {
      slot:config.store_slot, expectedRevision:this.projectRevision,
      result:assemblyResult(config,this.placed()),
    } : undefined;
  }
  protected finish(): void {
    if (!this.done()||this.submitted||this.composition()&&!this.compositionReady()||
      this.photoGrid()&&!completedBoard(this.config(),this.placed(),this.cuts())) return;
    this.submitted=true;
    if(this.embedded){this.narration.stop();this.embeddedResult.emit(assemblyResult(this.config(),this.placed()));return;}
    this.narration.stop();
    const retries = this.attempts() + Number(this.assisted());
    const answer = this.segment() ? this.cuts().map(String) : arrangementAnswer(this.config(),this.placed());
    if (this.free() || ['assembly','guided_assembly','configuration'].includes(this.config().mode)) {
      const output = this.context().output;
      const project = this.projectWrite();
      const fields = {...(project ? { assemblyProject: project } : {}),...(this.config().recipe?{learningEvidence:[]}:{})};
      if (output?.type.type === 'object' && Object.hasOwn(output.type.fields,'assembly_result')) {
        const previous = this.run.data() ?? { context: EMPTY_CONTEXT, draws: {} };
        const value = { assembly_result: assemblyResult(this.config(),this.placed()),
          ...(Object.hasOwn(output.type.fields,'completed') ? { completed:true } : {}) };
        try {
          const data = { ...previous, context: writeOutput(previous.context,output,value) };
          this.finishStep({ kind:'story',data,...fields });
        } catch { this.submitted=false;this.run.dataError.set(true); }
      } else this.finishStep({ kind:'story',...fields });
    } else this.finishStep({ kind:'scored',correctFirstTry:retries===0,retries,answer,...(this.labelledPieces()?{learningEvidence:[]}: {}) });
  }
  protected clip(part: BoardPart): string { return cropClip(part); }
  protected extent(part: BoardPart): number { return 1+2*(part.crop?.[4] ?? 0); }
  protected crop(part: BoardPart): string {
    if (!part.crop) return '100% 100%';
    const [, , columns, rows] = part.crop;
    return (columns ?? 1)*100/this.extent(part) + '% ' + (rows ?? 1)*100/this.extent(part) + '%';
  }
  protected cropPosition(part: BoardPart): string {
    const [x=0,y=0,c=1,r=1,t=0] = part.crop ?? [];
    const width=c-this.extent(part),height=r-this.extent(part);
    return 100*(width === 0 ? 0 : (x-t)/width)+'% '+100*(height === 0 ? 0 : (y-t)/height)+'%';
  }
  protected cropImage(part: BoardPart): string {
    const image = this.illustration();
    return part.crop && image ? 'url("' + this.url(image) + '")' : 'none';
  }
}
