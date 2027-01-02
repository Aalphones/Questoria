import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, from, map, mergeMap, of, reduce, startWith, switchMap } from 'rxjs';
import type { Observable } from 'rxjs';

import type { InstalledTheme, WorldContext, WorldRelease } from '../../models/content.types';
import { AchievementService } from '../../services/achievement.service';
import { ContentService } from '../../services/content.service';
import { DraftPreviewService } from '../../services/draft-preview.service';
import { GameStateService } from '../../services/game-state.service';
import { ProgressService } from '../../services/progress.service';
import { entryStep } from '../../services/world-type.rules';
import { CardFoil } from '../../ui/card-foil/card-foil';
import { Icon } from '../../ui/icon/icon';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { RoundButton } from '../../ui/round-button/round-button';
import { ArtworkGallery } from './artwork-gallery/artwork-gallery';
import { MusicGallery } from './music-gallery/music-gallery';
import { Collectible, CollectionCategory, CollectionSource, mergeCollection, normalizeSearch, projectCollection } from './collection.rules';

interface WorldAlbum { readonly current: CollectionSource; readonly historical: CollectionSource|null; readonly incomplete:boolean }
interface AlbumLoad {readonly owner:number|null;readonly status:'loading'|'ready'|'error';readonly worlds:readonly WorldAlbum[];readonly unavailable:number }
const PAGE_SIZE=12;
@Component({
  selector:'qst-collection',
  imports:[Icon,ImageSlot,RoundButton,CardFoil,ArtworkGallery,MusicGallery],
  templateUrl:'./collection.html',
  styleUrl:'./collection.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
  host:{'data-game-surface':''},
})
export class Collection {
  private readonly content=inject(ContentService);
  private readonly progress=inject(ProgressService);
  private readonly achievements=inject(AchievementService);
  private readonly game=inject(GameStateService);
  private readonly preview=inject(DraftPreviewService);
  private readonly document=inject(DOCUMENT);
  private readonly detail=viewChild<ElementRef<HTMLDialogElement>>('detail');
  readonly world=input<WorldContext|null>(null);
  protected readonly selected=signal<Collectible|null>(null);
  protected readonly tab=signal<'collection'|'artworks'|'music'>('collection');
  protected readonly query=signal('');
  protected readonly origin=signal('');
  protected readonly category=signal<''|CollectionCategory>('');
  protected readonly ownership=signal('all');
  protected readonly view=signal<'album'|'grid'>('album');
  protected readonly page=signal(0);
  private readonly reload=signal(0);
  private swipe:{x:number;y:number}|null=null;
  private lastSwipe=-Infinity;
  private readonly request=computed(()=>({owner:this.game.playerKey(),preview:this.preview.active(),world:this.world(),revision:this.reload()}));
  private readonly source=toSignal(toObservable(this.request).pipe(
    switchMap(({owner,preview,world})=>{
      const loading:AlbumLoad={owner,status:'loading',worlds:[],unavailable:0};
      if(owner===null)return of({...loading,status:'error'} as AlbumLoad);
      const load=preview
        ? (world?this.loadSource(world).pipe(map(current=>({worlds:[{current,historical:null,incomplete:false}],unavailable:0}))):of({worlds:[],unavailable:0}))
        : this.content.getInstalledThemes().pipe(
          switchMap(({installed_themes})=>from(installed_themes.filter(t=>!t.blocked&&t.relation!=='operator')).pipe(
            mergeMap(theme=>this.loadWorld(theme).pipe(catchError(()=>of(null))),4),
            reduce((acc,world)=>{if(world){acc.worlds.push(world);if(world.incomplete)acc.unavailable++;}else acc.unavailable++;return acc;},
              {worlds:[] as WorldAlbum[],unavailable:0}),
          )),
        );
      return load.pipe(
        map(result=>({owner,status:'ready',...result}) as AlbumLoad),
        catchError(()=>of({...loading,status:'error'} as AlbumLoad)),startWith(loading),
      );
    }),
  ),{initialValue:{owner:null,status:'loading',worlds:[],unavailable:0} as AlbumLoad});
  protected readonly album=computed(()=>this.source().owner===this.game.playerKey()?this.source():{owner:null,status:'loading',worlds:[],unavailable:0} as AlbumLoad);
  protected readonly entries=computed(()=>{
    const result:Collectible[]=[];
    for(const {current,historical} of this.album().worlds){
      const id=current.world.world_id,p=this.progress.worldProgressOf(id),awards=this.achievements.unlockedByTheme()[id]??new Set<string>();
      const asset=(world:WorldContext,path:string)=>this.content.assetUrl(world,path);
      result.push(...mergeCollection(projectCollection(current,p,awards,asset),historical?projectCollection(historical,p,awards,asset,true):[]));
    }
    return result.sort((a,b)=>a.worldName.localeCompare(b.worldName,'de')||a.category.localeCompare(b.category,'de')||a.name.localeCompare(b.name,'de')||a.key.localeCompare(b.key));
  });
  protected readonly origins=computed(()=>this.album().worlds.map(({current})=>({id:current.world.world_id,name:current.world.title})).sort((a,b)=>a.name.localeCompare(b.name,'de')));
  protected readonly owned=computed(()=>this.entries().filter(x=>x.earned).length);
  protected readonly categories=computed(()=> (['Sammelkarte','Medaille','Erfolg'] as const).map(name=>({
    name,total:this.entries().filter(x=>x.category===name).length,owned:this.entries().filter(x=>x.category===name&&x.earned).length,
  })));
  protected readonly filtered=computed(()=>{
    const text=normalizeSearch(this.query());
    return this.entries().filter(x=>(!this.origin()||x.worldId===this.origin())&&(!this.category()||x.category===this.category())&&
      (this.ownership()==='all'||x.earned===(this.ownership()==='owned'))&&
      (!text||normalizeSearch([x.name,x.worldName,x.category,x.hint,x.description??''].join(' ')).includes(text)));
  });
  protected readonly pages=computed(()=>Math.max(1,Math.ceil(this.filtered().length/PAGE_SIZE)));
  protected readonly currentPage=computed(()=>Math.min(this.page(),this.pages()-1));
  protected readonly displayed=computed(()=>this.view()==='grid'?this.filtered():this.filtered().slice(this.currentPage()*PAGE_SIZE,(this.currentPage()+1)*PAGE_SIZE));
  protected readonly backLink=computed(()=>this.preview.active()&&this.world()?['/theme',this.world()!.world_id,entryStep(this.world()!.world_type)]:['/']);
  constructor(){
    // Never leave previously selected art visible after a profile/access reload.
    effect(()=>{this.album();this.selected.set(null);const dialog=this.detail()?.nativeElement;if(dialog?.open)dialog.close();});
    const refreshVisible=()=>{if(this.document.visibilityState==='visible')this.refresh();};
    this.document.addEventListener('visibilitychange',refreshVisible);
    inject(DestroyRef).onDestroy(()=>this.document.removeEventListener('visibilitychange',refreshVisible));
  }
  private loadSource(world:WorldContext):Observable<CollectionSource>{
    const rules=this.content.rulesFor(world.world_id,world.release_id);
    if(!world.cards?.cards?.length||world.economy)return of({world,rules,legacySources:new Map()});
    const places=world.maps.flatMap(area=>area.nodes.flatMap(({episode_ref,name})=>episode_ref?[{id:episode_ref,name}]:[]));
    return from(places).pipe(mergeMap(place=>this.content.getEpisode(world,place.id).pipe(map(episode=>episode.events.flatMap(({type,config})=>
      type==='reward'&&config&&typeof config==='object'&&'card_id' in config&&typeof config.card_id==='string'?[{id:config.card_id,name:place.name}]:[])),
      catchError(()=>of([]))),4),reduce((sources,batch)=>{for(const {id,name} of batch)if(!sources.has(id))sources.set(id,name);return sources;},new Map<string,string>()),
      map(legacySources=>({world,rules,legacySources})));
  }
  private loadWorld(theme:InstalledTheme):Observable<WorldAlbum>{
    const saved=this.progress.worldProgressOf(theme.world_id).releaseId;
    const load=(release:WorldRelease)=>this.content.getWorldConfig(release).pipe(switchMap(world=>this.loadSource(world)));
    // No city/offline cached fallback: fresh server authorization is required for every release.
    return forkJoin({current:load(theme),historical:saved&&saved!==theme.release_id
      ?load({world_id:theme.world_id,release_id:saved}).pipe(catchError(()=>of(null))):of(null)}).pipe(
      map(({current,historical})=>({current,historical,incomplete:!!saved&&saved!==theme.release_id&&!historical})),
    );
  }
  protected refresh():void{this.reload.update(n=>n+1);}
  protected setQuery(value:string):void{this.query.set(value);this.page.set(0);}
  protected setOrigin(value:string):void{this.origin.set(value);this.page.set(0);}
  protected setCategory(value:string):void{this.category.set(value as ''|CollectionCategory);this.page.set(0);}
  protected setOwnership(value:string):void{this.ownership.set(value);this.page.set(0);}
  protected setView(value:'album'|'grid'):void{this.view.set(value);this.page.set(0);}
  protected movePage(delta:number,rail:HTMLElement):void{if(this.view()!=='album')return;this.page.set(Math.max(0,Math.min(this.pages()-1,this.currentPage()+delta)));rail.scrollTop=0;}
  protected swipeStart(event:PointerEvent):void{this.swipe=event.pointerType==='touch'?{x:event.clientX,y:event.clientY}:null;}
  protected swipeEnd(event:PointerEvent,rail:HTMLElement):void{
    const start=this.swipe;this.swipe=null;if(!start||this.view()!=='album')return;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5){this.lastSwipe=Date.now();this.movePage(dx<0?1:-1,rail);}
  }
  protected tilt(event:PointerEvent):void {
    const target=event.currentTarget as HTMLElement;
    if(!event.isPrimary || (event.pointerType==='touch' && event.buttons===0))return;
    if(this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const rect=target.getBoundingClientRect();
    const x=Math.max(-1,Math.min(1,(event.clientX-rect.left)/Math.max(1,rect.width)*2-1));
    const y=Math.max(-1,Math.min(1,(event.clientY-rect.top)/Math.max(1,rect.height)*2-1));
    target.style.setProperty('--tilt-x',(-y*8)+'deg');
    target.style.setProperty('--tilt-y',(x*10)+'deg');
    target.style.setProperty('--foil-x',((x+1)*50)+'%');
    target.style.setProperty('--foil-y',((y+1)*50)+'%');
    target.style.setProperty('--foil-angle',(115+x*30-y*15)+'deg');
    target.classList.add('tilting');
  }
  protected untilt(event:PointerEvent):void {
    const target=event.currentTarget as HTMLElement;
    target.classList.remove('tilting');
    for(const variable of ['--tilt-x','--tilt-y','--foil-x','--foil-y','--foil-angle'])target.style.removeProperty(variable);
  }
  protected open(item:Collectible,dialog:HTMLDialogElement):void{if(Date.now()-this.lastSwipe<350)return;this.selected.set(item);dialog.showModal();}
}
