import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { MusicArchiveService, ArchivedMusic } from '../../../services/music-archive.service';
import { MusicService } from '../../../services/music.service';
import { AuthService } from '../../../services/auth.service';
import { GameStateService } from '../../../services/game-state.service';

interface MusicState {
  readonly profile:number|null;
  readonly status:'loading'|'ready'|'error';
  readonly music:readonly ArchivedMusic[];
  readonly limit:number;
}
const loadState=(profile:number|null):MusicState=>({profile,status:'loading',music:[],limit:0});

@Component({
  selector:'qst-music-gallery',
  templateUrl:'./music-gallery.html',
  styleUrl:'./music-gallery.scss',
  changeDetection:ChangeDetectionStrategy.OnPush,
})
export class MusicGallery {
  private readonly archive=inject(MusicArchiveService);
  private readonly background=inject(MusicService);
  private releaseBackground:(()=>void)|undefined;
  private readonly auth=inject(AuthService);
  private readonly game=inject(GameStateService);
  private readonly document=inject(DOCUMENT);
  private readonly player=viewChild<ElementRef<HTMLAudioElement>>('player');
  readonly origins=input<readonly {id:string;name:string}[]>([]);
  protected readonly owner=computed(()=>{
    const profile=this.game.activeProfileId();
    return this.auth.currentUser()&&profile&&this.game.playerKey()===profile?profile:null;
  });
  private readonly reload=signal(0);
  private readonly request=computed(()=>({profile:this.owner(),revision:this.reload()}));
  private readonly data=toSignal(toObservable(this.request).pipe(switchMap(({profile})=>{
    const loading=loadState(profile);
    if(profile===null)return of({...loading,status:'error'} as MusicState);
    return this.archive.list(profile).pipe(map(result=>({...result,profile,status:'ready'} as MusicState)),
      catchError(()=>of({...loading,status:'error'} as MusicState)),startWith(loading));
  })),{initialValue:loadState(null)});
  protected readonly state=computed(()=>this.data().profile===this.owner()?this.data():loadState(null));
  protected readonly active=signal<ArchivedMusic|null>(null);
  protected readonly confirmingDelete=signal<string|null>(null);
  protected readonly busy=signal(false);
  protected readonly error=signal('');
  private generation=0;
  constructor(){
    effect(()=>{this.owner();untracked(()=>{this.stop();this.confirmingDelete.set(null);this.error.set('');});});
    const visible=()=>{if(this.document.visibilityState==='visible')this.refresh();else this.stop();};
    this.document.addEventListener('visibilitychange',visible);
    inject(DestroyRef).onDestroy(()=>{this.document.removeEventListener('visibilitychange',visible);this.stop();});
  }
  protected refresh():void{this.reload.update(n=>n+1);}
  protected origin(item:ArchivedMusic):string{return this.origins().find(w=>w.id===item.world_id)?.name??'Musikstudio';}
  protected date(item:ArchivedMusic):string{return item.created_at.slice(0,10).split('-').reverse().join('.');}
  protected async play(item:ArchivedMusic):Promise<void>{
    const profile=this.owner(),audio=this.player()?.nativeElement;
    if(profile===null||!audio||!this.state().music.some(song=>song.id===item.id))return;
    if(this.active()?.id===item.id){this.stop();return;}
    this.stop();this.error.set('');this.active.set(item);
    const token=++this.generation;
    this.releaseBackground=this.background.suspendForPlayback();
    audio.src=this.archive.audio(profile,item.id);
    try{await audio.play();}
    catch{if(this.generation===token){this.stop();this.error.set('Das Musikstück konnte nicht abgespielt werden.');}}
  }
  protected stop():void{
    this.generation++;
    const audio=this.player()?.nativeElement;
    if(audio){audio.pause();audio.removeAttribute('src');audio.load();}
    this.active.set(null);
    this.releaseBackground?.();this.releaseBackground=undefined;
  }
  protected failed():void{
    if(!this.active())return;this.stop();this.error.set('Das Musikstück konnte nicht abgespielt werden.');
  }
  protected async remove(item:ArchivedMusic):Promise<void>{
    const owner=this.owner();
    if(owner===null||this.busy()||this.confirmingDelete()!==item.id||!this.state().music.some(song=>song.id===item.id))return;
    if(this.active()?.id===item.id)this.stop();
    this.busy.set(true);this.error.set('');
    try{await this.archive.remove(owner,item.id);if(this.owner()===owner){this.confirmingDelete.set(null);this.refresh();}}
    catch{if(this.owner()===owner)this.error.set('Das Musikstück konnte nicht gelöscht werden.');}
    finally{this.busy.set(false);}
  }
}
