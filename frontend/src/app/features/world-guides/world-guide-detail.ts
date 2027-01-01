import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { apiError, errorStatus } from '../../services/api-error';
import { WorldGuide, WorldGuideInput, WorldGuidePayload, WorldGuideService } from '../../services/world-guide.service';
import type { UnsavedChanges } from '../../routing/unsaved-changes.guard';
import { ConfirmDialog } from '../../ui/confirm-dialog/confirm-dialog';
import { PageFrame } from '../../ui/page-frame/page-frame';

export const WORLD_GUIDE_PURPOSE_BYTES=8192, WORLD_GUIDE_RULES_BYTES=32768;
export const utf8Bytes=(text:string):number=>new TextEncoder().encode(text).length;
export function worldGuideInput(base:WorldGuide,purpose:string,rules:string,key:string):WorldGuideInput {
  return {expected_revision:base.current_revision,purpose,rules,idempotency_key:key};
}

@Component({
  selector:'qst-world-guide-detail', imports:[PageFrame,ConfirmDialog,DatePipe],
  templateUrl:'./world-guide-detail.html',styleUrl:'./world-guide-detail.scss',changeDetection:ChangeDetectionStrategy.OnPush,
  host:{'(window:beforeunload)':'warnBeforeUnload($event)'},
})
export class WorldGuideDetail implements UnsavedChanges {
  readonly worldId=input.required<string>();
  private readonly service=inject(WorldGuideService);
  private readonly destroy=inject(DestroyRef);
  private readonly confirmation=viewChild.required(ConfirmDialog);
  private requestKey:string|null=null;
  private requestBody='';
  protected readonly data=signal<WorldGuidePayload|null>(null);
  protected readonly purpose=signal('');
  protected readonly rules=signal('');
  protected readonly remote=signal<WorldGuidePayload|null>(null);
  protected readonly history=signal<WorldGuide|null>(null);
  protected readonly loading=signal(true);
  protected readonly busy=signal(false);
  protected readonly error=signal('');
  protected readonly notice=signal('');
  protected readonly purposeBytes=computed(()=>utf8Bytes(this.purpose()));
  protected readonly rulesBytes=computed(()=>utf8Bytes(this.rules()));
  protected readonly maxPurpose=WORLD_GUIDE_PURPOSE_BYTES;
  protected readonly maxRules=WORLD_GUIDE_RULES_BYTES;
  protected readonly dirty=computed(()=>{const guide=this.data()?.guide;return !!guide&&(guide.purpose!==this.purpose()||guide.rules!==this.rules());});
  protected readonly valid=computed(()=>this.purposeBytes()<=this.maxPurpose&&this.rulesBytes()<=this.maxRules);
  constructor(){effect(()=>{const id=this.worldId();untracked(()=>void this.load(id));});}
  canLeave():boolean|Promise<boolean>{return !this.dirty()||this.confirmation().ask('Ungespeicherte Weltregeln verwerfen?','Verwerfen');}
  protected warnBeforeUnload(e:BeforeUnloadEvent):void{if(this.dirty())e.preventDefault();}
  protected async load(id=this.worldId()):Promise<void>{
    this.loading.set(true);this.error.set('');this.notice.set('');this.remote.set(null);this.history.set(null);
    if(this.data()?.world.world_id!==id){this.data.set(null);this.purpose.set('');this.rules.set('');this.requestKey=null;this.requestBody='';this.busy.set(false);}
    try{
      const payload=await firstValueFrom(this.service.get(id).pipe(takeUntilDestroyed(this.destroy)));
      if(this.worldId()===id)this.install(payload);
    }catch(error){if(this.worldId()===id)this.error.set(apiError(error,'Dieses Welt-Leitbild ist nicht verfügbar.'));}
    finally{if(this.worldId()===id)this.loading.set(false);}
  }
  private install(payload:WorldGuidePayload,keepText=false):void{
    this.data.set(payload);this.remote.set(null);this.history.set(null);
    if(!keepText){this.purpose.set(payload.guide.purpose);this.rules.set(payload.guide.rules);}
    this.requestKey=null;this.requestBody='';
  }
  protected async save():Promise<void>{
    const base=this.data();if(!base?.guide.can_edit||!this.dirty()||!this.valid()||this.busy()||this.remote())return;
    const id=this.worldId();if(base.world.world_id!==id)return;
    const identity=JSON.stringify([base.guide.current_revision,this.purpose(),this.rules()]);
    if(this.requestBody!==identity||!this.requestKey){this.requestKey=crypto.randomUUID();this.requestBody=identity;}
    const request=worldGuideInput(base.guide,this.purpose(),this.rules(),this.requestKey);
    this.busy.set(true);this.error.set('');this.notice.set('');
    try{
      const payload=await firstValueFrom(this.service.save(id,request).pipe(takeUntilDestroyed(this.destroy)));
      if(this.worldId()===id){
        if(payload.guide.current_revision>request.expected_revision+1&&(payload.guide.purpose!==request.purpose||payload.guide.rules!==request.rules)){
          this.remote.set(payload);this.error.set('Inzwischen wurde erneut gespeichert. Dein Text ist erhalten; vergleiche die aktuelle Fassung.');
        }else{this.install(payload);this.notice.set('Weltregeln gespeichert. Kein Spiel-Release erforderlich.');}
      }
    }catch(error){
      if(this.worldId()!==id)return;
      if(errorStatus(error)===409){
        this.error.set('Eine neuere Fassung liegt vor. Dein Text ist unverändert. Vergleiche beide Fassungen, bevor du erneut speicherst.');
        try{const current=await firstValueFrom(this.service.get(id).pipe(takeUntilDestroyed(this.destroy)));if(this.worldId()===id)this.remote.set(current);}
        catch{this.error.set('Versionskonflikt. Dein Text ist unverändert; die aktuelle Fassung konnte nicht geladen werden. Versuche es erneut.');}
      }else this.error.set(apiError(error,'Die Weltregeln konnten nicht gespeichert werden. Dein Text bleibt erhalten.'));
    }finally{if(this.worldId()===id)this.busy.set(false);}
  }
  protected async useRemote(keepText:boolean):Promise<void>{
    const remote=this.remote();if(!remote)return;
    if(!keepText&&this.dirty()&&!await this.confirmation().ask('Deinen noch nicht gespeicherten Text verwerfen?','Neuere Fassung übernehmen'))return;
    if(this.remote()!==remote||this.worldId()!==remote.world.world_id)return;
    this.install(remote,keepText);this.error.set('');
    this.notice.set(keepText?'Dein Text bleibt erhalten. Prüfe ihn gegen die neue Fassung und speichere bewusst erneut.':'Aktuelle Fassung geladen.');
  }
  protected async showVersion(revision:number):Promise<void>{
    if(this.busy())return;
    const id=this.worldId();this.busy.set(true);this.error.set('');
    try{const payload=await firstValueFrom(this.service.get(id,revision).pipe(takeUntilDestroyed(this.destroy)));if(this.worldId()===id)this.history.set(payload.guide);}
    catch(error){if(this.worldId()===id)this.error.set(apiError(error,'Diese ältere Fassung ist nicht verfügbar.'));}
    finally{if(this.worldId()===id)this.busy.set(false);}
  }
}
