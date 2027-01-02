import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { WorldContext } from '../../models/content.types';
import { InputModeService } from '../../services/input-mode.service';
import { ContentService } from '../../services/content.service';
import { ProgressService } from '../../services/progress.service';
import { missingText, missionBlocker } from '../../services/progression.rules';
import { SavegameService } from '../../services/savegame.service';
import { WorldActions } from '../../services/world-actions';
import { ContentError } from '../../ui/content-error/content-error';
import { pulseHaptic } from '../../services/haptics';
import { FormationDrag, formationDrop, type FormationTarget } from '../events/squad-battle/formation-drag';
import { BoardNavigation } from '../events/assembly/board-navigation';
import { ActionOwnership } from '../events/scene-media/action-input';
import { Ability, abilityDescription, Gear, Hero, heroStats, prepare, Purchase } from '../events/squad-battle/squad.rules';
import { rpgCampaign, rpgRosterUnlocked } from './hero-rpg.rules';
import { isHeroRpgConfig, rosterUnlockMission } from './hero-rpg.types';

type Tab='campaign'|'heroes'|'team'|'equipment'|'inventory';

@Component({
  selector:'qst-hero-rpg',imports:[RouterLink,ContentError],
  templateUrl:'./hero-rpg.html',styleUrls:['./hero-rpg.scss','./hero-rpg-roster.scss','../events/squad-battle/formation-drag.scss'],changeDetection:ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '' },
})
export class HeroRpg {
  private readonly content=inject(ContentService);
  protected readonly inputMode=inject(InputModeService);
  private readonly progress=inject(ProgressService);
  private readonly savegame=inject(SavegameService);
  private readonly actions=inject(WorldActions);
  private readonly host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly actionOwner=new ActionOwnership();

  readonly themeId=input.required<string>();
  readonly world=input<WorldContext|null>(null);
  protected readonly selected=signal<Tab>('campaign');
  protected readonly busy=signal(false);
  protected readonly heroFilter=signal('all');
  protected readonly roleFilter=signal('all');
  protected readonly detailHero=signal<string|null>(null);
  protected readonly openChapter=signal<string|null>(null);
  protected readonly notice=signal('');
  protected readonly tabs:readonly {id:Tab;name:string;icon:string}[]=[
    {id:'campaign',name:'Kampagne',icon:'◈'},{id:'heroes',name:'Helden',icon:'✦'},{id:'team',name:'Team',icon:'♟'},
    {id:'equipment',name:'Ausrüstung',icon:'⚙'},{id:'inventory',name:'Inventar',icon:'▣'},
  ];
  protected readonly config=computed(()=>{
    const w=this.world();
    return w?.world_type==='hero_rpg'&&isHeroRpgConfig(w.hero_rpg)?w.hero_rpg:null;
  });
  protected readonly state=computed(()=>this.progress.worldProgressOf(this.themeId()));
  protected readonly activeRun=computed(()=>this.savegame.stateFor(this.themeId()).run);
  protected readonly ready=computed(()=>this.state().releaseId===this.world()?.release_id);
  protected readonly complete=(id:string)=>this.progress.isEpisodeCompleted(this.themeId(),id);
  protected readonly rosterUnlocked=computed(()=>{
    const w=this.world();
    return !!w&&rpgRosterUnlocked(w,this.state(),this.complete);
  });
  protected readonly unlockNotice=computed(()=>{
    const w=this.world(),c=this.config();
    if(!w||!c||this.rosterUnlocked())return '';
    const mission=rosterUnlockMission(w,c);
    const name=mission?w.maps.flatMap(m=>m.nodes).find(n=>n.episode_ref===mission)?.name:null;
    return name?'Das Team wird nach „'+name+'“ freigeschaltet.':'Das Team wird nach der nächsten Pflichtmission freigeschaltet.';
  });
  protected readonly owned=computed(()=>{
    const c=this.config(),s=this.state();
    if(!c||!this.rosterUnlocked())return null;
    return prepare(c,s.heroRosters?.[c.roster_id],s.resources,s.items,[]);
  });
  protected readonly campaign=computed(()=>{
    const world = this.world();
    if (!world) return [];
    const rules = this.content.rulesFor(world.world_id, world.release_id);
    const progress = this.state();
    const active = this.activeRun()?.episodeId;
    const chapters = rpgCampaign(world, progress, this.complete);
    return chapters.map(chapter => ({
      ...chapter,
      missions: chapter.missions.map(mission => {
        const missing = rules?.progression && mission.state === 'current' && mission.id !== active
          ? missionBlocker(progress, rules, mission.id)
          : null;
        return { ...mission, requirement: missing ? missingText(missing, world) : null };
      }),
    }));
  });
  protected readonly cleared=computed(()=>this.campaign().flatMap(c=>c.missions).filter(m=>m.state==='done').length);
  protected readonly total=computed(()=>this.campaign().flatMap(c=>c.missions).length);
  protected readonly team=computed(()=>this.owned()?.roster.team.flatMap(id=>this.config()?.heroes.filter(h=>h.id===id)??[])??[]);
  protected readonly teamSlots=computed(()=>Array.from({length:this.config()?.team_size??0},(_,i)=>this.team()[i]??null));
  protected readonly selectedReserve=signal<string|null>(null);
  protected readonly selectedMember=signal<string|null>(null);
  protected readonly member=computed(()=>this.team().find(h=>h.id===this.selectedMember()));
  protected readonly drag=new FormationDrag(this.host,{
    canStart:id=>this.selected()==='team'&&this.ready()&&!this.busy()&&!!this.owned()?.roster.levels[id],
    canDrop:(id,target)=>this.teamDrop(id,target)!==null,
    drop:(id,target)=>this.dropHero(id,target),
  });
  protected readonly dragHero=computed(()=>this.config()?.heroes.find(h=>h.id===this.drag.ghost()?.id));
  protected readonly heroList=computed(()=>{
    const c=this.config();
    if(!c)return [];
    if(!this.rosterUnlocked())return [];
    return c.heroes.filter(h=>
      (this.heroFilter()==='all'||(this.heroFilter()==='owned'?this.level(h)>0:this.level(h)===0))&&
      (this.roleFilter()==='all'||this.roleFilter()===h.role));
  });
  protected readonly ownedCount=computed(()=>this.config()?.heroes.filter(h=>this.level(h)>0).length??0);
  protected readonly teamAttack=computed(()=>this.team().reduce((sum,h)=>sum+this.stats(h).attack,0));
  protected readonly nextMission=computed(()=>{
    const open=this.campaign().flatMap(c=>c.missions).filter(m=>m.state==='current'&&!m.requirement);
    return open.find(m=>!m.optional)??open[0];
  });
  protected readonly teamHealth=computed(()=>this.team().reduce((sum,h)=>sum+this.stats(h).hp,0));
  protected encounter(id:string){
    const w=this.world(),mission=w?.economy?.mission[id];
    const battles=Object.values(mission?.heroBattles??{}).filter(b=>b.waves.length>0);
    const waves=battles.reduce((n,b)=>n+b.waves.length,0);
    const enemies=battles.flatMap(b=>b.waves.flat()).length;
    const bonus=battles.flatMap(b=>b.synergy?[b.synergy]:[]);
    const synergy=bonus.map(b=>({
      tag:b.tag,active:this.team().filter(h=>h.tags?.includes(b.tag)).length>=b.count,count:b.count,shield:b.shield,
    }));
    const ids=this.progress.isEpisodeCompleted(this.themeId(),id)?mission?.repeat_reward_ids:mission?.first_clear_reward_ids;
    const rewards=(ids??[]).map(reward=>w?.economy?.reward[reward]?.name??reward);
    return {waves,enemies,synergy,rewards};
  }
  protected readonly resourceRows=computed(()=>this.inventory('resources'));
  protected readonly itemRows=computed(()=>this.inventory('items'));
  constructor(){
    this.actionOwner.claim('focus');
    const detach=new BoardNavigation(this.host,true).attach();
    inject(DestroyRef).onDestroy(detach);
    inject(DestroyRef).onDestroy(this.drag.attach());
    inject(DestroyRef).onDestroy(()=>this.actionOwner.release('focus'));
    const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape'&&(this.selectedReserve()||this.selectedMember())){this.clearPick();e.preventDefault();e.stopPropagation();}};
    this.host.addEventListener('keydown',cancel);
    inject(DestroyRef).onDestroy(()=>this.host.removeEventListener('keydown',cancel));
  }
  protected select(tab:Tab){this.drag.cancel();this.selectedReserve.set(null);this.selectedMember.set(null);this.selected.set(tab);this.notice.set('');this.detailHero.set(null);}
  protected toggleHero(h:Hero){this.detailHero.set(this.detailHero()===h.id?null:h.id);}
  protected chapterOpen(id:string){return this.openChapter()===id||(this.openChapter()===null&&this.campaign().find(c=>c.state==='current')?.id===id);}
  protected toggleChapter(id:string){this.openChapter.set(this.chapterOpen(id)?'closed':id);}
  protected picture(id?:string){const w=this.world();return w&&id?this.content.assetUrl(w,id):null;}
  protected description(a:Ability){return abilityDescription(a);}
  protected role(h:Hero){return ({tank:'Schutz',attacker:'Angriff',healer:'Heilung',support:'Unterstützung',controller:'Störung'})[h.role];}
  protected level(h:Hero){return this.rosterUnlocked()?this.owned()?.roster.levels[h.id]??0:0;}
  protected rank(h:Hero){return this.owned()?.roster.ranks?.[h.id]??1;}
  protected stats(h:Hero){return heroStats(h,this.level(h)||1,this.rank(h),this.owned()?.roster.equipment?.[h.id]);}
  protected amount(kind:'resources'|'items',id?:string){return id?this.state()[kind][id]??0:0;}
  protected label(kind:'resources'|'items',id?:string){
    const w=this.world();if(!id||!w)return '';
    return (kind==='items'?w.economy?.item[id]?.name:w.economy?.resource[id]?.name)??id;
  }
  protected equipped(h:Hero){return Object.entries(this.owned()?.roster.equipment?.[h.id]??{});}
  protected isEquipped(h:Hero,g:Gear){return this.owned()?.roster.equipment?.[h.id]?.[g.slot]===g.item_id;}
  protected rankFunds(h:Hero){return this.amount(h.rank_item_id?'items':'resources',h.rank_item_id??h.rank_resource_id);}
  protected recruit(h:Hero){void this.change([{kind:'recruit',hero:h.id}]);}
  protected train(h:Hero){void this.change([{kind:'train',hero:h.id}]);}
  protected upgrade(h:Hero){void this.change([{kind:'rank',hero:h.id}]);}
  protected equip(h:Hero,g:Gear){void this.change([{kind:'equip',hero:h.id,slot:g.slot,item:g.item_id}]);}
  protected unequip(h:Hero,slot:string){void this.change([{kind:'unequip',hero:h.id,slot}]);}
  protected selectReserve(id:string){this.selectedMember.set(null);this.selectedReserve.set(this.selectedReserve()===id?null:id);}
  protected clearPick(){this.drag.cancel();this.selectedMember.set(null);this.selectedReserve.set(null);}
  protected validSlot(index:number){const id=this.selectedReserve()??this.selectedMember();return !!id&&this.teamDrop(id,index)!==null;}
  protected tapSlot(index:number){
    const id=this.selectedReserve()??this.selectedMember(),hero=this.teamSlots()[index];
    if(id&&this.validSlot(index)){this.dropHero(id,index);return;}
    this.selectedReserve.set(null);this.selectedMember.set(hero&&hero.id!==this.selectedMember()?hero.id:null);
  }
  private teamDrop(id:string,target:FormationTarget):string[]|null{
    const p=this.owned(),c=this.config();
    return p&&c&&this.selected()==='team'&&this.ready()&&!this.busy()?formationDrop(p.roster.team,c.team_size,p.roster.levels,id,target):null;
  }
  private dropHero(id:string,target:FormationTarget):void{
    const team=this.teamDrop(id,target);if(!team)return;
    this.selectedReserve.set(null);this.selectedMember.set(null);pulseHaptic(18,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);void this.change([],team);
  }
  protected toggle(h:Hero){
    const current=this.owned()?.roster.team,c=this.config();
    if(!current||!c)return;
    const candidate=current.includes(h.id)?current.filter(id=>id!==h.id):[...current,h.id];
    if(this.selectedMember()===h.id)this.selectedMember.set(null);
    if(!candidate.length||candidate.length>c.team_size){this.notice.set('Mindestens eine Figur; entferne bei vollem Team zuerst einen Platz.');return;}
    void this.change([],candidate);
  }
  private async change(purchases:Purchase[],team=this.owned()?.roster.team){
    const r=this.owned()?.roster,c=this.config();if(!r||!c||!team||this.busy()||!this.ready())return;
    if(!prepare(c,r,this.state().resources,this.state().items,purchases,[...team])){this.notice.set('Die Materialien oder Voraussetzungen fehlen.');return;}
    this.busy.set(true);this.actionOwner.lock();this.notice.set('');
    try{
      const result=await this.actions.dispatch(this.themeId(),{type:'hero_prepared',expectedRevision:r.revision,purchases,team});
      this.notice.set(result.ok?'Heldenteam gespeichert.':result.error==='run'?'Der Bestand wurde gleichzeitig geändert. Bitte versuche es erneut.':'Die Änderung konnte nicht gespeichert werden.');
    }catch{this.notice.set('Die Änderung konnte nicht gespeichert werden.');}
    finally{this.busy.set(false);this.actionOwner.unlock();}
  }
  private inventory(kind:'resources'|'items'){
    const w=this.world(),data=w?.economy;
    const catalog=kind==='items'?data?.item:data?.resource, amounts=this.state()[kind];
    return Object.entries(amounts).filter(([,n])=>n>0).map(([id,n])=>({id,name:catalog?.[id]?.name??id,amount:n,icon:catalog?.[id]?.icon_asset_id}));
  }
}
