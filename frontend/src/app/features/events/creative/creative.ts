import { DOCUMENT } from '@angular/common';
import { ArtworkArchiveService } from '../../../services/artwork-archive.service';
import { hasArtwork, renderArtworkSnapshot } from './artwork-snapshot';
import { pulseHaptic } from '../../../services/haptics';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, OnInit, signal, computed, effect, untracked, viewChild } from '@angular/core';
import type { GesturePoint } from '../../../models/gesture.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { GameSound } from '../../../services/game-sound.service';
import { GameStateService } from '../../../services/game-state.service';
import { NarrationService } from '../../../services/narration.service';
import { StagePause } from '../../episode/stage-pause';
import { EpisodeRun } from '../../episode/episode-run';
import { TaskCard } from '../../../ui/task-card/task-card';
import { Icon } from '../../../ui/icon/icon';
import { questionAudioUrlOf } from '../question-audio';
import { PointerInput, inRect, touchSlop } from '../assembly/pointer-input';
import { lifted,scrollRail,railHorizontal,railIntent } from '../assembly/palette-drag';
import { BoardNavigation } from '../assembly/board-navigation';
import {
  Artwork, CreativeConfig, DrawStroke, blendHex, creativeScored, emptyArtwork, eraseAt, filledCorrectly,
  mixColors, readArtwork, svgPoints, paintingPage, MAX_WORK_BYTES, boundedStrokePoints, canAddStroke, quantizePoint, pointInRegion, paintRegionAt,
} from './creative.rules';

type Tool = 'brush' | 'erase' | 'fill' | 'sticker' | 'move' | 'mix';

@Component({
  selector: 'qst-creative',
  imports: [TaskCard, Icon],
  templateUrl: './creative.html',
  styleUrls: ['./creative.scss','./creative-painting-art.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'episode-stage-fill' },
})
export class Creative implements OnInit {
  readonly config = input.required<CreativeConfig>();
  readonly context = input.required<EventContext>();
  private readonly content = inject(ContentService);
  private readonly archive=inject(ArtworkArchiveService);
  private readonly document=inject(DOCUMENT);
  protected readonly savingArtwork=signal(false);
  protected readonly archiveError=signal(false);
  private archiveFinished=false;
  private destroyed=false;
  private readonly game = inject(GameStateService);
  private readonly sound = inject(GameSound);
  private readonly pause = inject(StagePause);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finish = this.run.bindFinish(() => this.context().output);
  private readonly destroy = inject(DestroyRef);
  protected readonly canvasAspect = signal(1);
  protected readonly audio = computed(() => questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path));
  protected readonly question = computed(() => this.narration.textFor(this.config().question, undefined));
  protected readonly frames = signal<readonly Artwork[]>([emptyArtwork()]);
  protected readonly frame = signal(0);
  protected readonly art = computed(() => this.frames()[this.frame()] ?? emptyArtwork());
  protected readonly color = signal('');
  protected readonly tool = signal<Tool>('brush');
  protected readonly layer = signal(0);
  protected readonly width = signal(3);
  protected readonly stickers = computed(() => this.config().stickers ?? []);
  protected readonly selectedSticker = signal('');
  protected readonly stickerIndex = signal(-1);
  protected readonly keyboardPoint = signal<GesturePoint>([.5,.5]);
  protected readonly keyboardMode = signal(false);
  protected readonly mixed = signal('');
  protected readonly ingredients = signal<readonly string[]>([]);
  protected readonly mixer = computed(() => this.config().mode === 'mix' || this.tool() === 'mix');
  protected readonly stirring = signal(0);
  protected readonly stirAngle = signal(0);
  protected readonly brushPoint = signal<GesturePoint | null>(null);
  protected readonly mixPreview = computed(() => {
    const [a,b]=this.ingredients();
    return a && b ? mixColors(this.config(),a,b) ?? (!this.scored() ? blendHex(this.hex(a),this.hex(b)) : '') : '';
  });
  protected readonly mixProgress = computed(() => Math.min(100, Math.round(this.stirring()/ (Math.PI*2) *100)));
  private readonly stirPointer=new PointerInput();
  private previousAngle: number | null = null;
  private previousPoint: GesturePoint | null = null;
  private grabOffset: GesturePoint = [0,0];
  protected readonly notice = signal<string | null>(null);
  protected readonly solved = signal(false);
  protected readonly retries = signal(0);
  protected readonly previewStroke = signal<DrawStroke | null>(null);
  protected readonly history = signal<readonly Artwork[]>([]);
  protected readonly redoHistory = signal<readonly Artwork[]>([]);
  protected readonly animate = signal(false);
  protected readonly moreTools=signal(false);
  protected readonly palettePageIndex=signal(0);
  protected readonly paintingArt=computed(()=>this.config().painting_art);
  protected readonly palettePages=computed(()=>Math.ceil(this.config().palette.length/(this.paintingArt()?.positions.length??8)));
  protected readonly paintedColors=computed(()=>paintingPage(this.config().palette,this.paintingArt()?.positions??[],this.palettePageIndex()));
  protected movePalettePage(by:number):void {
    if(this.readOnly()||this.palettePointer.active)return;
    this.palettePageIndex.update(n=>Math.max(0,Math.min(this.palettePages()-1,n+by)));
  }
  protected readonly layerNumbers = computed(() => Array.from({ length: this.config().layers ?? 3 }, (_, i) => i));
  protected readonly scored = computed(() => creativeScored(this.config()));
  protected readonly readOnly = computed(() => this.config().mode === 'gallery' || this.animate() || this.solved() || this.savingArtwork());
  private readonly placements = signal<Readonly<Record<string, string>>>({});
  private readonly value = signal('');
  private readonly pointer=new PointerInput();
  private readonly palettePointer=new PointerInput();
  private readonly canvas=viewChild<ElementRef<SVGSVGElement>>('canvas');
  private readonly pot=viewChild<ElementRef<HTMLElement>>('pot');
  private paletteDrag:{id:string;kind:'color'|'sticker';x:number;y:number;lifted:boolean;scrolling:boolean;touch:boolean;rail:HTMLElement|null;horizontal:boolean;scrollStart:number}|null=null;
  private swallowPalette=false;
  protected readonly paletteGhost=signal<{id:string;kind:'color'|'sticker';x:number;y:number;valid:boolean}|null>(null);
  protected scrollPalette=scrollRail;
  protected paletteClick(kind:'color'|'sticker',id:string,event?:MouseEvent):void {
    if(this.swallowPalette){this.swallowPalette=false;if(event&&event.detail>0)return;}
    this.pickPalette(kind,id);
  }
  private pickPalette(kind:'color'|'sticker',id:string):void {
    if(this.readOnly()||this.pause.isOpen())return;
    if(kind==='color')this.chooseColor(id);
    else {this.selectedSticker.set(id);this.setTool('sticker');}
  }
  protected paletteStart(event:PointerEvent,kind:'color'|'sticker',id:string):void {
    if(this.pause.isOpen()||this.readOnly()||this.pointer.active||this.stirPointer.active||!this.palettePointer.start(event))return;
    if(event.pointerType!=='touch'&&event.cancelable)event.preventDefault();
    this.swallowPalette=false;
    const rail=(event.currentTarget as HTMLElement).closest<HTMLElement>('.palette,.sticker-rail');
    const horizontal=!!rail&&railHorizontal(rail);
    this.paletteDrag={id,kind,x:event.clientX,y:event.clientY,lifted:false,scrolling:false,touch:event.pointerType==='touch',rail,horizontal,scrollStart:rail?(horizontal?rail.scrollLeft:rail.scrollTop):0};
  }
  private paletteTarget(event:PointerEvent,kind:'color'|'sticker'): {point?:GesturePoint;region?:string;pot?:boolean}|null {
    if(this.mixer()){
      const pot=this.pot()?.nativeElement,rect=pot?.getBoundingClientRect();
      if(kind!=='color'||!rect||!inRect(event.clientX,event.clientY,rect))return null;
      const x=(event.clientX-(rect.left+rect.width/2))/Math.max(1,rect.width/2);
      const y=(event.clientY-(rect.top+rect.height/2))/Math.max(1,rect.height/2);
      return x*x+y*y<=1 ? {pot:true}:null;
    }
    const canvas=this.canvas()?.nativeElement,rect=canvas?.getBoundingClientRect();
    if(!canvas||!rect||!inRect(event.clientX,event.clientY,rect))return null;
    const point=this.point(event,canvas);
    if(kind==='sticker')return {point};
    if(this.config().mode==='paint'||this.config().mode==='pattern'||this.tool()==='fill'){
      const region=paintRegionAt(point,this.config().regions??[],event.pointerType==='touch'?touchSlop(Math.min(rect.width,rect.height),10,.055):0);
      return region ? {point,region:region.id}:null;
    }
    return {point};
  }
  protected paletteMove(event:PointerEvent):void {
    const drag=this.paletteDrag;
    if(!drag||!this.palettePointer.owns(event)||this.pause.isOpen())return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.lifted){
      if(drag.rail){
        const intent=drag.scrolling?'scroll':railIntent(dx,dy,drag.horizontal);
        if(!intent)return;
        if(intent==='scroll'){drag.scrolling=true;if(!drag.touch){if(drag.horizontal)drag.rail.scrollLeft=drag.scrollStart-dx;else drag.rail.scrollTop=drag.scrollStart-dy;}return;}
      }else if(!lifted(dx,dy))return;
      drag.lifted=true;
    }
    this.paletteGhost.set({id:drag.id,kind:drag.kind,x:event.clientX,y:event.clientY,valid:!!this.paletteTarget(event,drag.kind)});
  }
  protected paletteEnd(event:PointerEvent):void {
    const drag=this.paletteDrag;
    if(!drag||!this.palettePointer.owns(event))return;
    if(this.pause.isOpen()||this.readOnly()){this.cancelPalette();return;}
    this.paletteMove(event);
    const target=drag.lifted?this.paletteTarget(event,drag.kind):null;
    this.cancelPalette();
    this.swallowPalette=true;
    if(drag.scrolling)return;
    if(!drag.lifted){this.pickPalette(drag.kind,drag.id);return;}
    if(!target)return;
    if(target.pot){this.chooseColor(drag.id);return;}
    if(drag.kind==='sticker'&&target.point){this.pickPalette('sticker',drag.id);this.placeSticker(target.point);return;}
    if(target.region){this.color.set(drag.id);this.setTool('fill');this.fill(target.region);pulseHaptic(12);return;}
    if(target.point){
      this.color.set(drag.id);this.setTool('brush');
      const stroke:DrawStroke={color:drag.id,size:this.width(),layer:this.layer(),points:[target.point]};
      if(canAddStroke(this.art(),stroke)){this.change({...this.art(),strokes:[...this.art().strokes,stroke]});pulseHaptic(12);}
    }
  }
  protected paletteCancel(event:PointerEvent):void {if(this.palettePointer.owns(event)){this.swallowPalette=!!this.paletteDrag?.scrolling||!!this.paletteDrag?.lifted;this.cancelPalette();}}
  private cancelPalette():void {this.paletteDrag=null;this.palettePointer.release();this.paletteGhost.set(null);}

  private drawingTool:Tool|null=null;
  private paintStart:GesturePoint|null=null;
  private keyDrawing = false;
  private beforeGesture: Artwork | null = null;
  private playback: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.run.trackInteraction({ solved: this.solved, retries: this.retries, placements: this.placements, value: this.value });
    const detach = new BoardNavigation(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, true,()=>this.pause.isOpen()).attach();
    const interrupt=()=>{if(document.hidden)this.interrupt();};
    document.addEventListener('visibilitychange',interrupt);
    effect(()=>{if(this.pause.isOpen())untracked(()=>this.interrupt());});
    this.destroy.onDestroy(() => {
      this.destroyed=true;
      detach();document.removeEventListener('visibilitychange',interrupt);
      this.interrupt();
      if (this.playback !== null) clearInterval(this.playback);
    });
  }

  ngOnInit(): void {
    this.color.set(this.config().palette[0].id);
    this.selectedSticker.set(this.stickers()[0]?.id ?? '');
    this.tool.set(this.config().mode === 'paint' || this.config().mode === 'pattern' ? 'fill' :
      this.config().mode === 'collage' ? 'sticker' : 'brush');
    this.frames.set(Array.from({ length: this.config().frames ?? 1 }, emptyArtwork));
    this.load();
    // Free drawing on illustrated paper follows its real aspect, while authored
    // region/sticker coordinates in other modes retain their existing square.
    if (this.config().mode === 'free' && this.config().background && !this.config().regions?.length) {
      const image = new Image();
      image.onload = () => {
        const ratio = image.naturalWidth / image.naturalHeight;
        if (Number.isFinite(ratio) && ratio >= .5 && ratio <= 2) this.canvasAspect.set(ratio);
      };
      image.src = this.url(this.config().background!);
      this.destroy.onDestroy(() => { image.onload = null; });
    }
    if (this.scored()) {
      // The persisted, validated attempt is authoritative for scored modes.
      const fills = Object.fromEntries(Object.entries(this.placements()).filter(([id, color]) =>
        this.config().regions?.some(r => r.id === id) && this.config().palette.some(c => c.id === color)));
      this.setArt({ ...this.art(), fills });
      this.mixed.set(this.value());
      const valid = this.config().mode === "mix" ? this.mixed() === this.config().mix_target : filledCorrectly(this.config(),this.art());
      if(valid) this.check();
    }
  }

  protected hex(id: string): string {
    return this.config().palette.find(c => c.id === id)?.hex ?? (/^#[0-9a-f]{6}$/i.test(id) ? id : '#ffffff');
  }
  protected label(id: string): string {
    return this.config().palette.find(c => c.id === id)?.label ?? (/^#[0-9a-f]{6}$/i.test(id) ? id : '');
  }
  protected url(name: string): string { return this.content.assetUrl(this.context(), name); }
  protected points(list: readonly GesturePoint[]): string { return svgPoints(list); }
  protected sticker(id: string) { return this.stickers().find(s => s.id === id); }
  protected chooseColor(id: string): void {
    if(this.pointer.active||this.stirPointer.active)return;
    this.color.set(id);
    if (this.config().mode === 'mix' || this.tool() === 'mix') this.mixIngredient(id);
  }
  protected mixIngredient(id: string): void {
    if (this.readOnly()) return;
    if (this.ingredients().length === 0) {
      this.mixed.set(''); this.value.set('');
    }
    const next = [...this.ingredients().slice(0,1), id];
    this.ingredients.set(next);
    this.stirring.set(0); this.stirAngle.set(0);
    this.notice.set(null);
    this.sound.play('collect');pulseHaptic(12);
  }
  protected resetMix(): void {
    this.ingredients.set([]); this.stirring.set(0); this.stirAngle.set(0);
    this.previousAngle = null;this.stirPointer.release();this.notice.set(null);
  }
  protected startMix(event: PointerEvent): void {
    if (this.pause.isOpen()||this.readOnly()||this.palettePointer.active||this.ingredients().length!==2||!this.stirPointer.start(event))return;
    event.preventDefault();
    this.previousAngle=this.angleAt(event);
  }
  private angleAt(event: PointerEvent): number | null {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - rect.left)/rect.width - .5, y = (event.clientY-rect.top)/rect.height - .5;
    return Math.hypot(x,y)>=.07 && Math.hypot(x,y)<=.72 ? Math.atan2(y,x) : null;
  }
  protected stir(event: PointerEvent): void {
    if(this.pause.isOpen()||!this.stirPointer.owns(event))return;
    const rect=(event.currentTarget as HTMLElement).getBoundingClientRect();
    const samples=event.getCoalescedEvents?.()??[];
    for(const sample of samples.length?[...samples,event]:[event]) {
      const x=(sample.clientX-rect.left)/rect.width-.5,y=(sample.clientY-rect.top)/rect.height-.5;
      const angle=Math.hypot(x,y)>=.07&&Math.hypot(x,y)<=.72?Math.atan2(y,x):null;
      if(angle!==null&&this.previousAngle!==null) {
        const diff=Math.atan2(Math.sin(angle-this.previousAngle),Math.cos(angle-this.previousAngle));
        this.stirring.update(v=>v+Math.abs(diff));
        this.stirAngle.update(v=>v+diff*180/Math.PI);
        if(this.mixProgress()>=100){this.finishMix();return;}
      }
      this.previousAngle=angle;
    }
  }
  protected stopMix(event:PointerEvent):void {
    if(this.stirPointer.owns(event)){this.stirPointer.release();this.previousAngle=null;}
  }
  protected finishMix(): void {
    const ingredients = this.ingredients();
    if (ingredients.length !== 2 || this.readOnly()) return;
    this.resetMix();
    const result = mixColors(this.config(), ingredients[0], ingredients[1]) ??
      (!this.scored() ? blendHex(this.hex(ingredients[0]), this.hex(ingredients[1])) : undefined);
    if (result === undefined) {
      this.notice.set('Probiere zwei andere Farben.');
      if (this.scored()) this.retries.update(n => n + 1);
      return;
    }
    this.mixed.set(result);
    this.color.set(result);
    this.value.set(result);
    this.notice.set(null);
    this.sound.play('collect');pulseHaptic(12);
    if (this.scored() && this.config().mode === 'mix') {
      if(result === this.config().mix_target) this.check();
      else {this.retries.update(n => n + 1);this.notice.set('Probiere zwei andere Farben.');}
    }
    // Keep the result visible. Return to the picture explicitly with the new pigment.
  }
  protected useMixedColor(): void {
    if (!this.mixed()) return;
    this.color.set(this.mixed());
    this.setTool('brush');
  }
  protected setTool(tool: Tool): void {
    if(this.pointer.active||this.stirPointer.active)return;
    this.tool.set(tool); this.brushPoint.set(null);
    if (tool !== 'mix') this.resetMix();
  }
  protected setWidth(event: Event): void { if(this.pointer.active)return;this.width.set(Number((event.target as HTMLInputElement).value)); }

  protected setLayer(n:number):void { if(!this.pointer.active)this.layer.set(n); }
  protected fill(id: string): void {
    if (this.pointer.active||this.readOnly()) return;
    this.change({ ...this.art(), fills: { ...this.art().fills, [id]: this.color() } });
    if(this.scored() && this.config().regions?.every(r => Object.hasOwn(this.art().fills,r.id))) this.check();
  }
  protected keyboard(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget) return;
    if (this.readOnly() || this.pointer.active || this.pause.isOpen()) return;
    if(event.key==='Escape'&&this.keyDrawing){event.preventDefault();this.cancelKeyboard();return;}
    const steps: Record<string, GesturePoint> = { ArrowLeft: [-.025,0], ArrowRight: [.025,0], ArrowUp: [0,-.025], ArrowDown: [0,.025] };
    if (steps[event.key]) {
      event.preventDefault();
      const p = this.keyboardPoint();
      const d = steps[event.key];
      const next = quantizePoint(p[0] + d[0], p[1] + d[1]);
      this.keyboardMode.set(true);
      this.keyboardPoint.set(next);
      if (event.shiftKey && this.tool() === 'brush') {
        if (!this.keyDrawing) {
          this.keyDrawing = true;
          this.previewStroke.set({ color: this.color(), size: this.width(), layer: this.layer(), points: [p] });
        }
        const stroke = this.previewStroke();
        if (stroke) this.previewStroke.set({ ...stroke, points: boundedStrokePoints([...stroke.points, next]) });
      } else {
        this.finishKeyboard();
        if (event.shiftKey && this.tool() === 'erase') this.change(eraseAt(this.art(), next, this.layer(), this.width()));
        if (event.shiftKey && this.tool() === 'move') this.transformSticker({ point: next });
      }
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.finishKeyboard();
    this.keyboardMode.set(true);
    const point = this.keyboardPoint();
    if (this.tool() === 'sticker') this.placeSticker(point);
    else if (this.tool() === 'erase') this.change(eraseAt(this.art(), point, this.layer(), this.width()));
    else if (this.tool() === 'move') this.transformSticker({ point });
    else if (this.tool() === 'fill') {
      const region = [...(this.config().regions ?? [])].reverse().find(item => pointInRegion(point, item.points));
      if (region) this.fill(region.id);
    } else if (this.tool() === 'brush') {
      const stroke = { color: this.color(), size: this.width(), layer: this.layer(), points: [point] };
      this.addStroke(stroke);
    }
  }
  protected keyReleased(event: KeyboardEvent): void {
    if (event.key === 'Shift') this.finishKeyboard();
  }
  protected cancelKeyboard():void {if(this.keyDrawing){this.keyDrawing=false;this.previewStroke.set(null);}}
  protected finishKeyboard(): void {
    if (!this.keyDrawing) return;
    this.keyDrawing = false;
    const stroke = this.previewStroke();
    this.previewStroke.set(null);
    if (stroke) this.addStroke(stroke);
  }
  private addStroke(stroke: DrawStroke): void {
    if (!canAddStroke(this.art(), stroke)) {
      this.notice.set('Das Bild ist voll. Du kannst einen Strich entfernen oder ein anderes Bild wählen.');
      return;
    }
    this.change({ ...this.art(), strokes: [...this.art().strokes, stroke] });
  }
  protected start(event:PointerEvent):void {
    if(this.pause.isOpen()||this.readOnly()||this.palettePointer.active||this.tool()==='mix'||!this.pointer.start(event))return;
    event.preventDefault();this.finishKeyboard();this.keyboardMode.set(false);
    const surface=event.currentTarget as SVGSVGElement,p=this.point(event,surface);
    this.drawingTool=this.tool();this.paintStart=p;
    this.beforeGesture=this.art();this.previousPoint=p;this.brushPoint.set(p);
    if(this.drawingTool==='brush')this.previewStroke.set({color:this.color(),size:this.width(),layer:this.layer(),points:[p]});
    else if(this.drawingTool==='erase')this.setArt(eraseAt(this.art(),p,this.layer(),this.width()));
    else if(this.drawingTool==='move'){
      // Prefer the uppermost visible sticker; small stickers have a stable CSS-pixel minimum grab area.
      const bounds=surface.getBoundingClientRect();
      const finger=event.pointerType==='touch'?touchSlop(Math.min(bounds.width,bounds.height),19,.12):0;
      const selected=this.art().stickers.map((s,i)=>({s,i}))
        .filter(({s})=>Math.hypot(s.point[0]-p[0],s.point[1]-p[1])<=s.size*.0075+finger)
        .sort((a,b)=>b.s.layer-a.s.layer||b.i-a.i)[0];
      this.stickerIndex.set(selected?.i??-1);
      if(selected)this.layer.set(selected.s.layer);
      this.grabOffset=selected?[selected.s.point[0]-p[0],selected.s.point[1]-p[1]]:[0,0];
    }
  }
  protected hover(event:PointerEvent):void {
    if(this.readOnly()||this.pointer.active||!event.isPrimary||event.pointerType==='touch')return;
    this.brushPoint.set(this.point(event,event.currentTarget as SVGSVGElement));
  }
  protected move(event:PointerEvent):void {
    if(this.pause.isOpen())return;
    if(!this.pointer.owns(event)){this.hover(event);return;}
    const element=event.currentTarget as SVGSVGElement,rect=element.getBoundingClientRect(),samples=event.getCoalescedEvents?.()??[];
    for(const sample of samples.length?[...samples,event]:[event]){
      if(!this.pointer.owns(event))break;
      const p=this.point(sample,element),previous=this.previousPoint??p;
      const stroke=this.previewStroke();
      if(stroke&&Math.hypot(previous[0]-p[0],previous[1]-p[1])>=.002)
        this.previewStroke.set({...stroke,points:boundedStrokePoints([...stroke.points,p])});
      if(this.drawingTool==='erase'){
        const n=Math.min(64,Math.max(1,Math.ceil(Math.hypot(previous[0]-p[0],previous[1]-p[1])*200/this.width())));
        let art=this.art();
        for(let i=1;i<=n;i++)art=eraseAt(art,quantizePoint(previous[0]+(p[0]-previous[0])*i/n,
          previous[1]+(p[1]-previous[1])*i/n),this.layer(),this.width());
        if(art!==this.art())this.setArt(art);
      }
      if(this.drawingTool==='move'&&this.stickerIndex()>=0)this.transformSticker({
        point:quantizePoint(p[0]+this.grabOffset[0],p[1]+this.grabOffset[1])
      },false);
      this.previousPoint=p;this.brushPoint.set(p);
      if((this.drawingTool==='brush'||this.drawingTool==='erase')&&
        (sample.clientX<rect.left-12||sample.clientX>rect.right+12||sample.clientY<rect.top-12||sample.clientY>rect.bottom+12)){
        this.finishGesture(false);return;
      }
    }
  }
  protected leave():void { if(!this.pointer.active)this.brushPoint.set(null); }
  protected end(event:PointerEvent):void {
    if(!this.pointer.owns(event))return;
    if(this.pause.isOpen()){this.finishGesture(false);return;}
    this.move(event);
    if(!this.pointer.owns(event))return;
    const p=this.previousPoint??this.paintStart;
    const surface=event.currentTarget as SVGSVGElement;
    const rect=surface.getBoundingClientRect();
    // Only commit a sticker/fill on an actual release inside the art surface.
    const inside=event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom;
    const tool=this.drawingTool;
    const tap=!!p&&!!this.paintStart&&Math.hypot((p[0]-this.paintStart[0])*rect.width,(p[1]-this.paintStart[1])*rect.height)<=18;
    this.finishGesture(true);
    if(inside&&p&&tool==='sticker')this.placeSticker(p);
    if(inside&&p&&tool==='fill'&&tap){
      const region=paintRegionAt(p,this.config().regions??[],event.pointerType==='touch'?touchSlop(Math.min(rect.width,rect.height),10,.055):0);
      if(region)this.fill(region.id);
    }
  }
  protected cancel(event:PointerEvent):void {
    if(this.pointer.owns(event))this.finishGesture(false);
  }
  private interrupt():void {
    this.cancelKeyboard();this.cancelPalette();
    if(this.pointer.active)this.finishGesture(false);
    this.stirPointer.release();this.previousAngle=null;
  }
  private finishGesture(released:boolean):void {
    this.pointer.release();this.previousPoint=null;this.paintStart=null;this.drawingTool=null;
    const stroke=this.previewStroke();
    // System interruption keeps ink already drawn or erased; no phantom dot/sticker on a cancelled tap.
    if(stroke&&(released||stroke.points.length>1)){
      if(canAddStroke(this.art(),stroke))this.setArt({...this.art(),strokes:[...this.art().strokes,stroke]});
      else this.notice.set('Das Bild ist voll. Du kannst einen Strich entfernen oder ein anderes Bild wählen.');
    }
    this.previewStroke.set(null);this.brushPoint.set(null);
    if(this.beforeGesture&&this.beforeGesture!==this.art()){this.remember(this.beforeGesture);this.save();}
    this.beforeGesture=null;
  }
  protected placeSticker(point: GesturePoint = [.5, .5]): void {
    if (this.pointer.active || this.readOnly() || !this.selectedSticker() || this.art().stickers.length >= 32) return;
    const stickers = [...this.art().stickers, { id: this.selectedSticker(), point, layer: this.layer(), rotation: 0, size: 20 }];
    this.change({ ...this.art(), stickers });
    this.stickerIndex.set(stickers.length - 1);
    this.sound.play('collect');pulseHaptic(12);
  }
  protected moveSticker(dx: number, dy: number): void {
    const active = this.art().stickers[this.stickerIndex()];
    if (active) this.transformSticker({ point: quantizePoint(active.point[0] + dx, active.point[1] + dy) });
  }
  protected rotateSticker(by: number): void {
    const active = this.art().stickers[this.stickerIndex()];
    if (active) this.transformSticker({ rotation: (active.rotation + by) % 360 });
  }
  protected resizeSticker(by: number): void {
    const active = this.art().stickers[this.stickerIndex()];
    if (active) this.transformSticker({ size: Math.max(5, Math.min(50, active.size + by)) });
  }
  protected removeSticker(): void {
    if (this.pointer.active||this.readOnly()) return;
    this.change({ ...this.art(), stickers: this.art().stickers.filter((_, i) => i !== this.stickerIndex()) });
    this.stickerIndex.set(-1);
  }
  private transformSticker(values: Partial<Artwork['stickers'][number]>, save = true): void {
    if (this.readOnly()||(save&&this.pointer.active)) return;
    const transformed = { ...this.art(), stickers: this.art().stickers.map((s, i) =>
      i === this.stickerIndex() ? { ...s, ...values } : s) };
    if (save) this.change(transformed);
    else this.setArt(transformed);
  }
  protected undo(): void {
    if(this.pointer.active)return;
    const previous = this.history().at(-1);
    if (!previous || this.readOnly()) return;
    this.redoHistory.update(history => [...history, this.art()]);
    this.history.update(history => history.slice(0, -1));
    this.setArt(previous);
    this.save();
  }
  protected redo(): void {
    if(this.pointer.active)return;
    const next = this.redoHistory().at(-1);
    if (!next || this.readOnly()) return;
    this.history.update(history => [...history, this.art()]);
    this.redoHistory.update(history => history.slice(0, -1));
    this.setArt(next);
    this.save();
  }
  protected chooseFrame(index: number): void {
    if(this.pointer.active||this.stirPointer.active)return;
    this.frame.set(index);
    this.stickerIndex.set(-1);
    this.history.set([]);
    this.redoHistory.set([]);
  }
  protected togglePlayback(): void {
    if(this.pointer.active||this.stirPointer.active)return;
    if (this.playback !== null) {
      clearInterval(this.playback);
      this.playback = null;
      this.animate.set(false);
      return;
    }
    this.animate.set(true);
    this.playback = setInterval(() => { if (!this.pause.isOpen()) this.chooseFrame((this.frame() + 1) % this.frames().length); }, 650);
  }
  protected check(): void {
    if (!this.scored() || this.readOnly() || (this.config().mode === 'mix' && this.ingredients().length)) return;
    const ok = this.config().mode === 'mix' ? this.mixed() === this.config().mix_target :
      filledCorrectly(this.config(), this.art());
    if (ok) { this.notice.set('Geschafft!'); this.solved.set(true); this.sound.play('gate_right');pulseHaptic(24); }
    else { this.notice.set('Schau noch einmal auf die Hinweise.'); this.retries.update(n => n + 1); }
  }
  protected hint(): void {
    if (!this.scored() || this.readOnly()) return;
    this.retries.update(n => n + 1);
    if (this.config().mode === 'mix') {
      const rule = this.config().mix_rules?.find(r => r.result === this.config().mix_target);
      if (rule) this.notice.set(rule.ingredients.map(id => this.label(id)).join(' + '));
    } else {
      this.notice.set(this.config().regions?.map(r => r.label + ': ' + this.label(r.target ?? '')).join(' · ') ?? '');
    }
  }
  protected async done(skipArchive=false): Promise<void> {
    if(this.savingArtwork()||this.archiveFinished||this.destroyed)return;
    if(this.pointer.active)this.finishGesture(false);
    this.finishKeyboard();
    if (this.scored() && !this.solved()) return;
    this.save();
    const profile=this.game.activeProfileId(),context=this.context(),config=this.config();
    const frames=this.frames();
    const archive=!!profile&&this.game.playerKey()===profile&&config.mode!=='mix'&&config.mode!=='gallery'&&frames.some(hasArtwork);
    if(archive&&!skipArchive){
      this.savingArtwork.set(true);this.archiveError.set(false);
      this.notice.set('Dein Kunstwerk wird ins Album gelegt …');
      try{
        for(let index=0;index<frames.length;index++){
          if(!hasArtwork(frames[index]))continue;
          const png=await renderArtworkSnapshot(this.document,config,frames[index],this.canvasAspect(),id=>this.content.assetUrl(context,id));
          if(this.destroyed||this.game.playerKey()!==profile)return;
          await this.archive.save(profile,{world_id:context.world_id,release_id:context.release_id,work_id:config.work_id??config.id,
            title:config.question.trim().slice(0,120)||'Kunstwerk',frame_index:index,frame_count:frames.length,png});
        }
      }catch(error:unknown){
        if(!this.destroyed&&this.game.playerKey()===profile){
          this.archiveError.set(true);
          this.notice.set(error&&typeof error==='object'&&'status' in error&&error.status===409?
            'Dein Kunstwerke-Album ist voll. Dein Bild bleibt auf diesem Gerät.':
            'Das Kunstwerk konnte nicht gespeichert werden. Versuche es noch einmal.');
        }
        return;
      }finally{this.savingArtwork.set(false);}
      if(this.destroyed||this.game.playerKey()!==profile)return;
    }
    this.archiveFinished=true;
    this.finish(this.scored() ? {
      kind: 'scored', correctFirstTry: this.retries() === 0, retries: Math.min(this.retries(), 999),
      answer: this.config().mode === 'mix' ? [this.mixed()] : this.config().regions?.map(r => this.art().fills[r.id] ?? '') ?? [],
    } : { kind: 'story' });
  }
  private change(art: Artwork): void {
    if (this.readOnly()) return;
    this.remember(this.art());
    this.setArt(art);
    this.save();
  }
  private remember(previous: Artwork): void {
    this.history.update(history => [...history, previous].slice(-20));
    this.redoHistory.set([]);
  }
  private setArt(art: Artwork): void {
    this.frames.update(frames => frames.map((f, index) => this.frame() === index ? art : f));
    this.placements.set(art.fills);
  }
  private key(): string | null {
    const profile = this.game.activeProfileId();
    if (profile === null || this.game.playerKey() !== profile) return null;
    return 'questoria.art.v1/' + profile + '/' + this.context().world_id + '/' + this.context().release_id + '/' + (this.config().work_id ?? this.config().id);
  }
  private save(): void {
    const key = this.key();
    if (!key || this.config().mode === 'gallery') return;
    try {
      const serialized = JSON.stringify(this.frames());
      if (serialized.length > MAX_WORK_BYTES) throw new Error('Artwork exceeds local storage bound');
      localStorage.setItem(key, serialized);
    }
    catch { this.notice.set('Dein Werk ist gerade nicht lokal speicherbar.'); }
  }
  private load(): void {
    const key = this.key();
    if (!key) return;
    try {
      const raw = localStorage.getItem(key);
      if (!raw || raw.length > MAX_WORK_BYTES) return;
      const saved: unknown = JSON.parse(raw);
      if (!Array.isArray(saved) || saved.length !== this.frames().length) return;
      const valid = saved.map(value => readArtwork(value, this.config()));
      if (valid.every((art): art is Artwork => art !== null)) this.frames.set(valid);
    } catch { /* Offline-Speicher optional. */ }
  }
  private point(event: PointerEvent, element: SVGSVGElement): GesturePoint {
    const matrix = element.getScreenCTM();
    if (matrix) {
      const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      return quantizePoint(p.x/100,p.y/100);
    }
    const rect=element.getBoundingClientRect();
    return quantizePoint((event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height);
  }
}
