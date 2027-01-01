import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { ArtworkArchiveService, ArchivedArtwork } from '../../../services/artwork-archive.service';
import { AuthService } from '../../../services/auth.service';
import { GameStateService } from '../../../services/game-state.service';
import { Icon } from '../../../ui/icon/icon';
import { RoundButton } from '../../../ui/round-button/round-button';

interface GalleryState {
  readonly profile:number|null;
  readonly status:'loading'|'ready'|'error';
  readonly artworks:readonly ArchivedArtwork[];
  readonly limit:number;
}
const PAGE_SIZE=12;
@Component({
  selector:'qst-artwork-gallery',
  imports:[Icon,RoundButton],
  templateUrl:'./artwork-gallery.html',
  styleUrl:'./artwork-gallery.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
})
export class ArtworkGallery {
  private readonly archive=inject(ArtworkArchiveService);
  private readonly auth=inject(AuthService);
  private readonly game=inject(GameStateService);
  private readonly document=inject(DOCUMENT);
  private readonly detail=viewChild<ElementRef<HTMLDialogElement>>('artDetail');
  readonly origins=input<readonly {id:string;name:string}[]>([]);
  protected readonly owner=computed(()=>{
    const profile=this.game.activeProfileId();
    return this.auth.currentUser()&&profile&&this.game.playerKey()===profile?profile:null;
  });
  private readonly reload=signal(0);
  private readonly request=computed(()=>({profile:this.owner(),revision:this.reload()}));
  private readonly data=toSignal(toObservable(this.request).pipe(switchMap(({profile})=>{
    const loading:GalleryState={profile,status:'loading',artworks:[],limit:0};
    if(profile===null)return of({...loading,status:'error'} as GalleryState);
    return this.archive.list(profile).pipe(map(result=>({...result,profile,status:'ready'} as GalleryState)),
      catchError(()=>of({...loading,status:'error'} as GalleryState)),startWith(loading));
  })),{initialValue:{profile:null,status:'loading',artworks:[],limit:0} as GalleryState});
  protected readonly state=computed(()=>this.data().profile===this.owner()?this.data():{profile:null,status:'loading',artworks:[],limit:0} as GalleryState);
  protected readonly page=signal(0);
  protected readonly pages=computed(()=>Math.max(1,Math.ceil(this.state().artworks.length/PAGE_SIZE)));
  protected readonly currentPage=computed(()=>Math.min(this.page(),this.pages()-1));
  protected readonly items=computed(()=>this.state().artworks.slice(this.currentPage()*PAGE_SIZE,(this.currentPage()+1)*PAGE_SIZE));
  protected readonly selected=signal<ArchivedArtwork|null>(null);
  protected readonly deleting=signal(false);
  protected readonly confirmingDelete=signal(false);
  protected readonly error=signal('');
  constructor(){
    effect(()=>{this.owner();this.selected.set(null);this.confirmingDelete.set(false);this.error.set('');
      const dialog=this.detail()?.nativeElement;if(dialog?.open)dialog.close();});
    const visible=()=>{if(this.document.visibilityState==='visible')this.refresh();};
    this.document.addEventListener('visibilitychange',visible);
    inject(DestroyRef).onDestroy(()=>this.document.removeEventListener('visibilitychange',visible));
  }
  protected refresh():void{this.reload.update(n=>n+1);}
  protected name(item:ArchivedArtwork):string{return this.origins().find(w=>w.id===item.world_id)?.name??'Kunstwerk';}
  protected image(item:ArchivedArtwork):string{
    const owner=this.owner();return owner===null?'':this.archive.image(owner,item.id);
  }
  protected label(item:ArchivedArtwork):string{return item.title+(item.frame_count>1?' · Bild '+(item.frame_index+1)+'/'+item.frame_count:'');}
  protected date(item:ArchivedArtwork):string{return item.created_at.slice(0,10).split('-').reverse().join('.');}
  protected move(delta:number,rail:HTMLElement):void{this.page.set(Math.max(0,Math.min(this.pages()-1,this.currentPage()+delta)));rail.scrollTop=0;}
  protected open(item:ArchivedArtwork,dialog:HTMLDialogElement):void{
    if(this.owner()===null)return;this.selected.set(item);this.confirmingDelete.set(false);this.error.set('');dialog.showModal();
  }
  protected close():void{this.selected.set(null);this.confirmingDelete.set(false);this.error.set('');}
  protected async remove(dialog:HTMLDialogElement):Promise<void>{
    const item=this.selected(),owner=this.owner();if(!item||owner===null||this.deleting()||!this.confirmingDelete())return;
    this.deleting.set(true);
    try{
      await this.archive.remove(owner,item.id);
      if(this.owner()===owner){dialog.close();this.refresh();}
    }catch{if(this.owner()===owner)this.error.set('Das Kunstwerk konnte nicht gelöscht werden.');}
    finally{this.deleting.set(false);}
  }
}
