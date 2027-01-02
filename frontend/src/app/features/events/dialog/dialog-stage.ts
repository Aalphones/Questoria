import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { DialogConfig } from '../../../models/content.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { SceneLayerView } from '../scene-media/scene-layer';
import { sceneDecorActors,sampleStageActor } from '../storybook/cinematic-stage';
import { dialogSceneFrame,dialogActors,dialogActorPose,hasPortraitAlpha,dialogStandard,dialogCameraDuration,dialogCamera,dialogBackdropTransform,type DialogSceneSize } from './dialog-scene';

@Component({
  selector:'qst-dialog-stage',
  imports:[SceneLayerView],
  templateUrl:'./dialog-stage.html',
  styleUrl:'./dialog-stage.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
})
export class DialogStage {
  private readonly content=inject(ContentService);
  private readonly document=inject(DOCUMENT);
  readonly config=input.required<DialogConfig>();
  readonly context=input.required<EventContext>();
  readonly background=input<string|null>(null);
  readonly lineIndex=input.required<number>();
  readonly speaking=input(false);
  readonly paused=input(false);
  private readonly stage=viewChild<ElementRef<HTMLElement>>('stage');
  private readonly size=signal<DialogSceneSize>({width:0,height:0});
  private readonly natural=signal<{url:string;size:DialogSceneSize}|null>(null);
  private readonly alpha=signal(false);
  protected readonly standard=computed(()=>dialogStandard(this.config(),this.alpha()));
  protected readonly frame=computed(()=>{
    const source=this.natural(),url=this.background();
    return dialogSceneFrame(this.size(),source?.url===url?source.size:null,this.standard());
  });
  private readonly media=this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly reduced=signal(this.media?.matches??false);
  private readonly clock=signal(0);
  private readonly sceneryClock=signal(0);
  private readonly sceneryActors=computed(()=>sceneDecorActors(this.config().scene?.layers??[]).map(l=>({...l,depth:l.depth??.5})));
  protected readonly backdrop=computed(()=>dialogBackdropTransform(this.config(),this.sceneryClock(),this.reduced()));
  protected readonly sceneryViews=computed(()=>{
    const time=this.sceneryClock(),camera=dialogCamera(this.config(),time,this.reduced());
    return this.sceneryActors().map(actor=>({actor,pose:sampleStageActor(actor,time,Math.max(1,time),this.reduced(),camera,this.context().motionCatalog)}));
  });
  private readonly actors=computed(()=>dialogActors(this.config(),this.lineIndex(),this.frame(),this.size().height,this.speaking(),this.reduced(),this.standard()));
  protected readonly actorViews=computed(()=>this.actors().map(actor=>({actor,pose:dialogActorPose(actor,this.clock(),this.reduced(),this.context().motionCatalog)})));
  protected imageLoaded(event:Event,url:string):void {
    const img=event.target as HTMLImageElement;
    if(url===this.background()&&img.naturalWidth>0&&img.naturalHeight>0)this.natural.set({url,size:{width:img.naturalWidth,height:img.naturalHeight}});
  }
  protected imageFailed(url:string):void {if(url===this.background())this.natural.set(null);}
  /** Read only the already registered image URL. A tiny downsample is enough
   * to tell real alpha apart from an opaque legacy plate. No mask generation,
   * no decoding for explicitly configured scenes, no per-frame pixels. */
  private readonly verifyPortraits=effect(cleanup=>{
    const config=this.config(),context=this.context();this.alpha.set(false);
    if(config.scene_preset==='illustrated'||config.scene?.viewport)return;
    const sprites=[...new Set(config.lines.map(l=>l.sprite))];
    if(!sprites.length||sprites.length>24||typeof Image==='undefined')return;
    let active=true,index=0,current:HTMLImageElement|undefined;
    const canvas=this.document.createElement('canvas');canvas.width=32;canvas.height=32;
    const paint=canvas.getContext('2d',{willReadFrequently:true});if(!paint)return;
    const clear=()=>{if(current){current.onload=null;current.onerror=null;current.removeAttribute('src');current=undefined;}};
    const fail=()=>{active=false;clear();};
    const next=()=>{
      if(!active)return;
      if(index===sprites.length){this.alpha.set(true);return;}
      const url=this.content.assetUrl(context,sprites[index++]);if(!url){fail();return;}
      const image=new Image();current=image;
      image.onload=()=>{
        if(!active)return;
        try{
          paint.clearRect(0,0,32,32);paint.drawImage(image,0,0,32,32);
          if(!hasPortraitAlpha(paint.getImageData(0,0,32,32).data,32,32)){fail();return;}
          clear();next();
        }catch{fail();}
      };
      image.onerror=fail;image.src=url;
    };
    next();cleanup(fail);

  });
  private initialScenery=true;
  private readonly restoreScenery=effect(()=>{
    const config=this.config(),index=this.lineIndex();
    if(!this.initialScenery)return;this.initialScenery=false;
    if(config.scene?.camera)untracked(()=>this.sceneryClock.set(index/Math.max(1,config.lines.length)*dialogCameraDuration(config)));
  });
  private readonly resetClock=effect(()=>{this.lineIndex();this.standard();this.clock.set(0);});
  private readonly animate=effect(cleanup=>{
    this.lineIndex();
    const paused=this.paused(),speaking=this.speaking(),reduced=this.reduced(),standard=this.standard(),config=this.config();
    const loops=this.sceneryActors().some(l=>!!l.motion_id||!!l.frames?.length);
    const sceneryActive=()=>standard&&(loops||this.sceneryClock()<dialogCameraDuration(config));
    if(paused||reduced||!speaking&&untracked(this.clock)>=260&&!untracked(sceneryActive))return;
    let previous=performance.now(),raf=0;
    const tick=(now:number):void=>{
      const delta=Math.max(0,Math.min(100,now-previous));
      if(delta<30){raf=requestAnimationFrame(tick);return;}
      previous=now;
      this.clock.update(t=>Math.min(86400000,t+delta));
      if(sceneryActive())this.sceneryClock.update(t=>Math.min(86400000,t+delta));
      if(speaking||this.clock()<260||sceneryActive())raf=requestAnimationFrame(tick);
    };
    raf=requestAnimationFrame(tick);cleanup(()=>cancelAnimationFrame(raf));
  });
  constructor(){
    const owner=inject(DestroyRef);
    let resize:ResizeObserver|undefined;
    afterNextRender(()=>{
      const stage=this.stage()?.nativeElement;if(!stage)return;
      const measure=()=>{const {width,height}=stage.getBoundingClientRect();this.size.set({width,height});};
      measure();resize=new ResizeObserver(measure);resize.observe(stage);
    });
    const onReduced=(event:MediaQueryListEvent)=>this.reduced.set(event.matches);
    this.media?.addEventListener('change',onReduced);
    owner.onDestroy(()=>{resize?.disconnect();this.media?.removeEventListener('change',onReduced);});
  }
}
