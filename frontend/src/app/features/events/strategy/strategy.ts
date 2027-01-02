import {mobaTargetAllowed} from '../../../services/strategy-core/moba';
import { EMPTY_POSES, poseDuration, poseFrame, unitFrames, updatePoses, type UnitPose } from './unit-frames';
import { STOP, equalDirection, keyDirection, stickDirection } from './moba-input';
import {FloatingStick} from '../floating-stick';
import {ActionPad,padButton} from '../action-pad';
import type { ControlArtKey } from '../../../services/control-art';
import {appendPaintStroke,paintAnchors,paintEntities} from '../../../services/strategy-core/grid-paint';
import {transportPose} from '../../../services/strategy-core/operations-curve';
import type {OpsVehicleRun} from '../../../services/strategy-core/operations.types';
import {activeHazards} from '../../../services/strategy-core/scenario-hazards';
import {partyRelation,factionGoalHostile,type FactionSide} from '../../../services/strategy-core/factions';
import { SolvedTransition } from '../../../ui/solved-transition/solved-transition';
import {PullTab, pullDirectionFor} from '../../../ui/pull-tab/pull-tab';
import {anchoredOffset} from '../../../services/strategy-core/viewport-geometry';

import {tacticalOrder,type Stance} from '../../../services/strategy-core/tactics';
import {isLarge,largeVisibleTiles,largeOverviewSvg,LARGE_ZOOM} from '../../../services/strategy-core/large-battlefield';
import {shellDisclosure,toggleDisclosure} from '../../../ui/pull-tab/disclosure';
import {ProjectilePresentation,collectProjectileBatch,type ProjectileBatch} from './projectile-presentation';
import type {AbilityAreaVisual} from '../../../services/strategy-core/projectile-visuals';
import {GameSound} from '../../../services/game-sound.service';
import {orientedSprite,rotationOptions,structureDimensions,buildingDimensions,type BuildingRotation} from '../../../services/strategy-core/structure-geometry';
import {refundMaterials,constructionRules,type ConstructionCommand} from '../../../services/strategy-core/construction';
import {campaignFor,type StrategyCampaign} from '../../../services/strategy-core/campaign';
import {managementAdapter} from '../../../services/strategy-core/management-adapter';
import {ManagementPanel} from './management/management-panel';
import {ManagementMap} from './management/management-map';
import {managementMetric,type ManagementOrder} from '../../../services/strategy-core/management';
import {OperationsPanel} from './operations-panel';
import type {OpsAction} from '../../../services/strategy-core/operations';
import {scenarioCellBlocked} from '../../../services/strategy-core/scenario';
import {effectiveHousing, housingServicesReady, jobFor, marketPrice, supplierLabel, tierLabel, workforce} from '../../../services/strategy-core/economy';
import type {RoutePlan} from '../../../services/strategy-core/logistics';
import {abilitiesFor, abilityReason, abilityAreaReason, canSee, explored, factionUnlocked, factionTypeAllowed, heroLevel, modernOptions, modernSprite, visibleCells, hostile, resolvedModernType, type AbilityDef, type Relation, type Modernization, type HeroLoot, type Talent,type Encounter,type EncounterChoice,type DroppedEquipment} from '../../../services/strategy-core/development';
import { combatProfile } from '../../../services/strategy-core/terrain-combat';
import { canOccupy, fortFor, movementRoute, effectiveTerrain, terrainAt, terrainArtAsset, wallLine, terrainOperationReason, profileFor, passengerIds, usedSeats, embarkReason, isEmbarked, troopWidth, terrainTroopOccupies, type Heading, type FormationPattern, type NavCell } from '../../../services/strategy-core/terrain';
import {housingFor, population, tradeReason, type TradeOffer} from '../../../services/strategy-core/civic';
import { reservedInbound, siteRecipeStatus, logisticsRouteStatus, type DeliveryRoute, type LocalStorage } from '../../../services/strategy-core/logistics';
import { pulseHaptic } from '../../../services/haptics';
import { InputModeService } from '../../../services/input-mode.service';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import { ContentService } from '../../../services/content.service';
import { type Cell, contains, footprintAt } from '../../../services/strategy-core/grid';
import {
  type Command, type StrategyConfig, type StrategyState, type Structure, type Troop, type StrategyResearch,
  researchAvailability, readyResearchFacility,
  command, initialStrategy, readStrategySnapshot, restoreStrategy, strategyBatch, previewStrategyBuild, previewStrategyDemolish,
} from '../../../services/strategy-core/simulation';
import {actionsLeft, nextWorldRound, roundOf} from '../../../services/strategy-core/session';
import { EpisodeRun } from '../../episode/episode-run';
import { StrategyGestures, type PointerInput, type Marquee } from './strategy-gestures';
import { MAX_GROUP, rectangleSelection, extendSelection, toggleSelection, brushSelection, cleanControlGroups } from './strategy-selection';
import { approachTarget, assistedTarget } from './strategy-target';
import { BoardNavigation } from '../assembly/board-navigation';
import { StagePause } from '../../episode/stage-pause';

@Component({
  selector: 'qst-strategy',imports:[SolvedTransition,PullTab,OperationsPanel,ManagementPanel,ManagementMap],
  templateUrl: './strategy.html',
  styleUrls: ['./strategy.scss','./strategy-board.scss','./strategy-mobile.scss','./strategy-research.scss','./strategy-logistics.scss','./strategy-civic.scss','./strategy-economy.scss','./strategy-development.scss','./strategy-terrain.scss','./strategy-controls.scss','./strategy-projectile.scss','./strategy-construction.scss','./strategy-large.scss','./strategy-tactics.scss','./strategy-factions.scss','./strategy-paint.scss','./strategy-clean.scss','./strategy-moba.scss'],
  host: { class: 'episode-stage-fill' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Strategy {
  readonly config = input.required<StrategyConfig>();
  readonly context = input.required<EventContext>();
  /** Direct worlds use the same rendered simulation and a local canonical journal adapter. */
  readonly externalState=input<string|null>(null);
  readonly externalCommit=input<((next:string,notify:boolean,expected:number)=>Promise<boolean>)|null>(null);
  readonly externalFlush=input<(()=>void)|null>(null);
  readonly directFresh=input(false);
  readonly externalCampaign=input<StrategyCampaign|undefined>(undefined);
  protected readonly direct=computed(()=>this.externalState()!==null);
  protected readonly turnBased=computed(()=>this.config().flow?.mode==='turn_based');
  protected readonly round=computed(()=>this.state()?roundOf(this.config(),this.state()!):1);
  protected readonly roundActions=computed(()=>this.state()?actionsLeft(this.config(),this.state()!):0);

  private readonly content = inject(ContentService);
  private readonly inputMode = inject(InputModeService);
  private readonly run = inject(EpisodeRun,{optional:true});
  private readonly doc = inject(DOCUMENT);
  private readonly sharedStage = inject(StagePause,{optional:true});
  protected readonly stage = this.sharedStage??new StagePause();
  private readonly finish = this.run?.bindFinish();
  protected readonly state = signal<StrategyState | null>(null);
  protected readonly hazards=computed(()=>{const s=this.state();return s?activeHazards(this.config(),s):[];});
  protected readonly paused = signal(true);
  protected readonly writing = signal(false);
  protected readonly fault = signal('');
  protected readonly notice = signal('');
  protected readonly buildRotation=signal<BuildingRotation>(0);
  protected readonly constructionOpen=signal(false);
  protected readonly escortPicking=signal<readonly string[]|null>(null);
  protected readonly disbandConfirm=signal<string|null>(null);
  protected readonly rallyPicking=signal<string|null>(null);
  protected readonly demolishConfirm=signal<string|null>(null);
  protected readonly buildKind = signal<string | null>(null);
  protected readonly upperLayer=signal(false);
  protected readonly wallStart=signal<Cell|null>(null);
  protected readonly wallEnd=signal<Cell|null>(null);
  protected readonly gateKind=signal<string|null>(null);
  protected readonly grouping=signal(false);
  protected readonly mapCursor=signal<Cell|null>(null);
  protected readonly mobaConfig=computed(()=>this.config().moba);
  protected readonly mobaSetup=computed(()=>!!this.mobaConfig()?.selection&&this.state()?.moba?.selection===null);
  protected readonly mobaHero=computed(()=>this.state()?.troops.find(u=>u.id===this.mobaConfig()?.player_hero));
  protected readonly mobaPassive=computed(()=>this.mobaConfig()?.passives?.find(p=>p.unit===this.mobaHero()?.type));
  protected readonly mobaRole=computed(()=>this.mobaConfig()?.selection?.positions.find(p=>p.id===this.state()?.moba?.selection?.position));
  protected readonly mobaCharacter=signal<string|null>(null);
  protected readonly mobaPosition=signal<string|null>(null);
  protected readonly mobaShop=signal(false);
  protected readonly mobaStick=signal<Cell>(STOP);
  protected readonly mobaAim=signal<{point:Cell;valid:boolean}|null>(null);
  private mobaSkillPointer:{id:number;start:Cell;ability:AbilityDef;el:HTMLElement;moved:boolean}|null=null;
  private mobaSkillGuard=0;
  private mobaIntent:Cell=STOP;
  private mobaPointer:number|null=null;
  private readonly floatingMobaStick=new FloatingStick();
  private mobaStickElement:HTMLElement|null=null;
  private mobaKeys=new Set<string>();
  private mobaPad=new Set<number>();
  private readonly mobaPadGate=new ActionPad();
  private mobaSource:'touch'|'keyboard'|'pad'|null=null;
  private mobaPlaying():boolean{return !!this.mobaConfig()&&!this.mobaSetup()&&!this.paused()&&!this.stage.isOpen()&&!this.fault()&&this.state()?.phase==='active'&&!this.mobaShop()&&!this.doc.hidden;}
  protected mobaArt(key:ControlArtKey):string|null{const image=this.config().control_art?.[key];return image?this.content.assetUrl(this.context(),image):null;}
  protected mobaRespawn():number{const s=this.state(),id=this.mobaConfig()?.player_hero;return s&&id?Math.max(0,(s.moba?.respawns[id]??0)-s.tick):0;}
  protected mobaPick():void{
    const s=this.state(),m=this.mobaConfig(),type=this.mobaCharacter(),position=this.mobaPosition();if(!s||!m||!type||!position||this.writing()||!this.mobaSetup())return;
    const next=command(this.config(),s,{kind:'moba_pick',seq:s.sequence+1,troop:m.player_hero,type,position});if(!next.ok){this.notice.set('Held oder Rolle nicht verfügbar');return;}
    this.selected.set(m.player_hero);void this.save(next.state,true).then(()=>{if(this.state()?.moba?.selection)this.paused.set(false);});
  }
  protected mobaStickDown(event:PointerEvent):void{
    if(this.mobaPointer!==null||event.button!==0||!this.mobaPlaying())return;const el=event.currentTarget;if(!(el instanceof HTMLElement))return;
    if(!this.floatingMobaStick.begin(el,event))return;
    event.preventDefault();this.mobaSource='touch';this.mobaPointer=event.pointerId;this.mobaStickElement=el;try{el.setPointerCapture(event.pointerId);}catch{/* document fallback */}this.mobaStickMove(event);
  }
  protected mobaStickMove(event:PointerEvent):void{
    if(this.mobaPointer!==event.pointerId||!this.mobaStickElement)return;event.preventDefault();
    this.floatingMobaStick.move(this.mobaStickElement,event);const {x,y}=this.floatingMobaStick.axes();
    this.mobaStick.set({x,y});this.setMobaIntent(stickDirection(x,y),'touch');
  }
  protected mobaStickUp(event:PointerEvent):void{if(this.mobaPointer!==event.pointerId)return;this.resetMobaInput();this.flushMobaIntent();}
  private resetMobaInput():void{
    const el=this.mobaStickElement,id=this.mobaPointer;this.mobaPointer=null;this.mobaStickElement=null;
    if(el&&id!==null){this.floatingMobaStick.end(el,id);try{if(el.hasPointerCapture(id))el.releasePointerCapture(id);}catch{/* lost */}}
    this.mobaKeys.clear();this.mobaPad.clear();this.mobaPadGate.block();this.mobaSource=null;this.mobaStick.set(STOP);this.mobaIntent=STOP;
  }
  private setMobaIntent(p:Cell,source:'touch'|'keyboard'|'pad'):void{if(!this.mobaPlaying())return;this.mobaSource=source;if(!equalDirection(p,this.mobaIntent)){this.mobaIntent=p;this.flushMobaIntent();}}
  private flushMobaIntent():boolean{
    const s=this.state(),u=this.mobaHero();if(!s?.moba||s.phase!=='active'||!u||this.paused()||this.stage.isOpen()||this.doc.hidden||this.fault()||this.writing()||equalDirection(s.moba.direction,this.mobaIntent))return false;
    this.apply({kind:'moba_direction',seq:s.sequence+1,troop:u.id,dx:this.mobaIntent.x,dy:this.mobaIntent.y});return true;
  }
  private mobaKey(event:KeyboardEvent,down:boolean,host:HTMLElement):boolean{
    if(!this.mobaConfig()||!this.mobaPlaying()||event.ctrlKey||event.metaKey||event.altKey||event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable=true]'))return false;
    if(this.doc.activeElement!==this.doc.body&&!host.contains(this.doc.activeElement))return false;
    const key=event.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
      if(key.startsWith('arrow')&&event.target!==this.viewport().nativeElement&&this.doc.activeElement!==this.doc.body)return false;
      if(down)this.mobaKeys.add(key);else this.mobaKeys.delete(key);this.setMobaIntent(keyDirection(this.mobaKeys),'keyboard');event.preventDefault();return true;
    }
    if(!down||event.repeat)return false;
    const index=['q','w','e','r'].indexOf(key);if(index>=0||['1','2','3','4'].includes(key)){const a=this.troopAbilities()[index>=0?index:Number(key)-1];if(a)this.mobaSkill(a,false);event.preventDefault();return true;}
    return false;
  }
  private pollMobaPad():void{
    if(!this.mobaConfig())return;
    if(!this.mobaPlaying())this.mobaPadGate.block();
    const sample=this.mobaPadGate.read(this.inputMode.gamepad(),this.inputMode.mode()==='gamepad');
    if(!this.mobaPlaying()){this.mobaPadGate.block();this.mobaPad.clear();return;}
    if(sample.lost&&this.mobaPlaying()){this.resetMobaInput();this.menu();return;}
    const pad=sample.pad;if(!pad||!this.mobaPlaying()){if(this.mobaSource==='pad'){this.resetMobaInput();this.flushMobaIntent();}this.mobaPad.clear();return;}
    const next=new Set(pad.buttons.flatMap((_,i)=>padButton(pad,i)?[i]:[]));
    const [x=0,y=0]=pad.axes;this.setMobaIntent(stickDirection(x,y,.38),'pad');
    for(const [i,button] of [0,2,3,1].entries())if(next.has(button)&&!this.mobaPad.has(button)){const a=this.troopAbilities()[i];if(a)this.mobaSkill(a,true);}
    if(next.has(5)&&!this.mobaPad.has(5))this.toggleMobaShop();
    if(next.has(7)&&!this.mobaPad.has(7))this.mobaAttack();
    if(next.has(9)&&!this.mobaPad.has(9))this.menu();
    this.mobaPad=next;
  }
  protected toggleMobaShop():void{this.resetMobaInput();this.flushMobaIntent();this.mobaShop.update(v=>!v);if(!this.mobaShop()&&this.mobaHero())this.selected.set(this.mobaHero()!.id);}
  protected mobaBuy(type:string):void{const s=this.state(),u=this.mobaHero();if(s&&u&&!this.writing())this.apply({kind:'moba_buy',seq:s.sequence+1,troop:u.id,type});}
  protected mobaBuyReady(type:string):boolean{const s=this.state(),u=this.mobaHero();return !!s&&!!u&&!this.writing()&&command(this.config(),s,{kind:'moba_buy',seq:s.sequence+1,troop:u.id,type}).ok;}
  private mobaSetTarget(target:string|null):void{
    const s=this.state(),u=this.mobaHero();if(!s||!u||!this.mobaPlaying()||this.writing())return;
    if(s.moba?.lockedTarget===target)return;
    this.apply({kind:'moba_attack',seq:s.sequence+1,troop:u.id,target});
  }
  protected mobaAttack():void{
    const s=this.state(),u=this.mobaHero();if(!s||!u||!this.mobaPlaying()||this.writing())return;
    if(s.moba?.lockedTarget){this.mobaSetTarget(null);return;}
    const hit=[...this.mapTroops(s),...s.structures].filter(e=>e.side!==u.side&&e.hp>0&&this.entityVisible(e)&&mobaTargetAllowed(this.config(),s,u,e)).sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y)||a.id.localeCompare(b.id))[0];
    if(hit)this.mobaSetTarget(hit.id);else this.notice.set('Kein sichtbares Angriffsziel');
  }
  private neutralMobaWhilePaused():void{
    const s=this.state(),u=this.mobaHero();if(!s?.moba||!u||s.phase!=='active'||this.writing()||this.fault()||equalDirection(s.moba.direction,STOP))return;
    const result=command(this.config(),s,{kind:'moba_direction',seq:s.sequence+1,troop:u.id,dx:0,dy:0});if(result.ok)void this.save(result.state,true);
  }
  protected mobaSkillTap(a:AbilityDef,event:MouseEvent):void{if(event.detail!==0&&performance.now()<this.mobaSkillGuard)return;this.mobaSkill(a,this.touchControls()||this.padControls());}
  protected skillAimDown(event:PointerEvent,a:AbilityDef):void{
    if(event.pointerType==='mouse'||a.target==='self'||!this.mobaPlaying()||this.mobaSkillPointer||event.button!==0)return;
    const el=event.currentTarget;if(!(el instanceof HTMLElement))return;this.mobaSkillPointer={id:event.pointerId,start:{x:event.clientX,y:event.clientY},ability:a,el,moved:false};try{el.setPointerCapture(event.pointerId);}catch{/* fallback via window */}
  }
  private skillAimPoint(event:PointerEvent):Cell|null{const r=this.viewport().nativeElement.getBoundingClientRect();return this.mapCell({x:event.clientX-r.left,y:event.clientY-r.top});}
  private aimTarget(point:Cell,a:AbilityDef):Troop|Structure|null{const s=this.state(),u=this.mobaHero();if(!s||!u)return null;return [...this.mapTroops(s),...s.structures].find(e=>this.entityVisible(e)&&('ready' in e?contains(footprintAt(e,this.width(e as Structure),this.height(e as Structure)),point):terrainTroopOccupies(this.config(),e,point))&&abilityReason(this.config(),s,u,a,e)===null)??null;}
  private aimCan(point:Cell,a:AbilityDef):boolean{const s=this.state(),u=this.mobaHero();return !!s&&!!u&&(a.area_radius?!abilityAreaReason(this.config(),s,u,a,point):!!this.aimTarget(point,a));}
  protected skillAimMove(event:PointerEvent):void{const aim=this.mobaSkillPointer;if(!aim||aim.id!==event.pointerId)return;if(!aim.moved&&Math.hypot(event.clientX-aim.start.x,event.clientY-aim.start.y)<12)return;aim.moved=true;if(event.cancelable)event.preventDefault();const p=this.skillAimPoint(event);this.mobaAim.set(p?{point:p,valid:this.aimCan(p,aim.ability)}:null);}
  protected skillAimUp(event:PointerEvent):void{const aim=this.mobaSkillPointer;if(!aim||aim.id!==event.pointerId)return;if(aim.moved){const p=this.skillAimPoint(event),s=this.state(),u=this.mobaHero();this.mobaSkillGuard=performance.now()+450;if(event.cancelable)event.preventDefault();if(p&&s&&u&&!this.writing()&&this.mobaPlaying()&&this.aimCan(p,aim.ability)){if(aim.ability.area_radius)this.apply({kind:'ability_area',seq:s.sequence+1,troop:u.id,type:aim.ability.id,x:p.x,y:p.y});else{const hit=this.aimTarget(p,aim.ability);if(hit)this.apply({kind:'ability',seq:s.sequence+1,troop:u.id,type:aim.ability.id,target:hit.id});}}}this.clearSkillAim();}
  protected skillAimCancel(event:PointerEvent):void{if(this.mobaSkillPointer?.id===event.pointerId){this.mobaSkillGuard=performance.now()+450;this.clearSkillAim();}}
  private clearSkillAim():void{const aim=this.mobaSkillPointer;this.mobaSkillPointer=null;this.mobaAim.set(null);if(aim)try{if(aim.el.hasPointerCapture(aim.id))aim.el.releasePointerCapture(aim.id);}catch{/* already lost */}}
  protected mobaSkill(a:AbilityDef,assist=false):void{
    const s=this.state(),u=this.mobaHero();if(!s||!u||!this.mobaPlaying()||this.writing()||this.cooldown(a)>0)return;this.selected.set(u.id);
    if(a.target==='self'){this.selectAbility(a);return;}
    if(assist&&a.effect==='dash'){
      const nearest=[...this.mapTroops(s),...s.structures].filter(e=>e.hp>0&&this.entityVisible(e)&&hostile(s,u.side,e.side)&&mobaTargetAllowed(this.config(),s,u,e)).sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y)||a.id.localeCompare(b.id))[0];
      const direction=equalDirection(this.mobaIntent,STOP)?nearest?{x:nearest.x-u.x,y:nearest.y-u.y}:STOP:this.mobaIntent;
      const limit=Math.min(a.amount,a.range),length=Math.hypot(direction.x,direction.y),points:{point:Cell;alignment:number;distance:number}[]=[];
      if(length)for(let dy=-limit;dy<=limit;dy++)for(let dx=-limit;dx<=limit;dx++){
        const distance=Math.hypot(dx,dy),dot=dx*direction.x+dy*direction.y;
        if(!distance||dot<=0)continue;
        const point={x:u.x+dx,y:u.y+dy};if(!abilityAreaReason(this.config(),s,u,a,point))points.push({point,alignment:dot/(distance*length),distance});
      }
      points.sort((p,q)=>q.alignment-p.alignment||q.distance-p.distance||p.point.y-q.point.y||p.point.x-q.point.x);
      if(points.length){const p=points[0].point;this.apply({kind:'ability_area',seq:s.sequence+1,troop:u.id,type:a.id,x:p.x,y:p.y});return;}
      this.selectAbility(a);return;
    }
    if(assist){const candidates=[...this.mapTroops(s),...s.structures].filter(e=>this.entityVisible(e)&&(a.area_radius?!abilityAreaReason(this.config(),s,u,a,e)&&((a.target==='enemy')===hostile(s,u.side,e.side)):abilityReason(this.config(),s,u,a,e)===null)).sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y)||a.id.localeCompare(b.id));const hit=candidates[0];if(hit){if(a.area_radius){if(!abilityAreaReason(this.config(),s,u,a,hit)){this.apply({kind:'ability_area',seq:s.sequence+1,troop:u.id,type:a.id,x:hit.x,y:hit.y});return;}}else{this.apply({kind:'ability',seq:s.sequence+1,troop:u.id,type:a.id,target:hit.id});return;}}}
    this.selectAbility(a);
  }

  protected readonly touchControls=computed(()=>this.inputMode.showTouchControls());
  protected readonly padControls=computed(()=>this.inputMode.mode()==='gamepad');
  protected readonly mapCommandHint=computed(()=>this.padControls()?'A · Ziel':this.touchControls()?'↗ Ziel':this.inputMode.device()==='keyboard'?'Enter · Ziel':'↗ Rechtsklick');
  protected readonly band=signal<Marquee|null>(null);
  protected readonly brushMode=signal(false);
  private readonly brushPreview=signal<readonly string[]>([]);
  protected readonly pullDirectionFor=pullDirectionFor;
  protected readonly toggleDisclosure=toggleDisclosure;
  protected readonly quickGroupsOpen=signal(false);
  protected readonly assigningGroup=signal(false);
  protected readonly controlGroups=signal<Record<string,string[]>>({});
  protected readonly slots=['1','2','3','4','5','6','7','8','9'];
  protected readonly groupUnits=computed(()=>{const s=this.state();return s?this.mapTroops(s).filter(u=>u.side==='player'&&this.group().includes(u.id)):[];});

  protected readonly formationPattern=signal<FormationPattern>('spread');
  protected readonly formationHeading=signal<Heading>('north');
  protected readonly editingRoute=signal(false);
  protected readonly plannedRoute=signal<NavCell[]>([]);
  protected readonly boarding=signal(false);
  protected readonly terrainAction=signal<string|null>(null);
  protected readonly group=signal<readonly string[]>([]);
  protected readonly demolishPaint=signal(false);
  private readonly paintStroke=signal<readonly Cell[]>([]);
  private readonly paintPreview=computed(()=>{
    const s=this.state(),c=this.config(),stroke=this.paintStroke(),type=this.buildKind();if(!s||!stroke.length)return null;
    if(this.demolishPaint()){
      const ids=paintEntities(stroke,p=>s.structures.find(b=>b.side==='player'&&contains(footprintAt(b,this.width(b),this.height(b)),p))?.id);
      const result=previewStrategyDemolish(c,s,ids);
      return {accepted:result.accepted.length,rejected:result.rejected.length,resources:result.state.resources,build:[] as Cell[],remove:result.accepted,segments:[] as {type:string;x:number;y:number}[],marks:ids.flatMap(id=>{const b=s.structures.find(b=>b.id===id);return b?[{...footprintAt(b,this.width(b),this.height(b)),valid:result.accepted.includes(id),remove:true}]:[];})};
    }
    if(!type)return null;const def=c.buildings.find(b=>b.id===resolvedModernType(c,s,'player','building',type));if(!def)return null;
    const size=buildingDimensions(def,this.buildRotation());const wall=this.fortification(type)?.kind==='wall';
    const points=paintAnchors(stroke,size.width,size.height,wall?20:32);
    if(wall){const gate=this.gateKind(),segments=points.map((p,i)=>({...p,type:gate&&points.length>=3&&i===Math.floor(points.length/2)?gate:type}));const result=command(c,s,{kind:'fortify',seq:s.sequence+1,segments});
      return {accepted:result.ok?points.length:0,rejected:result.ok?0:points.length,resources:result.ok?result.state.resources:s.resources,build:[] as Cell[],remove:[] as string[],segments:result.ok?segments:[],marks:points.map(p=>({...footprintAt(p,size.width,size.height),valid:result.ok,remove:false}))};}
    const result=previewStrategyBuild(c,s,type,points,this.buildRotation()||undefined);
    return {accepted:result.accepted.length,rejected:result.rejected.length,resources:result.state.resources,build:result.accepted,remove:[] as string[],segments:[] as {type:string;x:number;y:number}[],marks:points.map(p=>({...footprintAt(p,size.width,size.height),valid:result.accepted.includes(p),remove:false}))};
  });
  protected readonly paintMarks=computed(()=>this.paintPreview()?.marks??[]);
  protected readonly paintAccepted=computed(()=>this.paintPreview()?.accepted??0);
  protected readonly paintRejected=computed(()=>this.paintPreview()?.rejected??0);
  protected readonly paintCost=computed(()=>{const s=this.state(),next=this.paintPreview()?.resources;if(!s||!next)return '';return this.config().resources.map(r=>({id:r.id,delta:(next[r.id]??0)-(s.resources[r.id]??0)})).filter(r=>r.delta!==0).map(r=>`${r.delta>0?'+':''}${r.delta} ${this.resourceLabel(r.id)}`).join(' · ');});
  protected startDemolishPaint():void{this.clearSelection();this.demolishPaint.set(true);this.closeShellDrawer();this.notice.set('Gebäude markieren und Rückbau bestätigen.');}
  protected cancelPaint():void{this.paintStroke.set([]);this.demolishPaint.set(false);this.notice.set('');}
  protected confirmDemolishPaint():void{const s=this.state(),ids=this.paintPreview()?.remove??[];if(!s||!ids.length||this.writing())return;this.apply({kind:'building_demolish_batch',seq:s.sequence+1,structures:ids});}
  private paintGesture(segment:{from:Cell;to:Cell}|null,complete:boolean):void{
    if(!segment){this.paintStroke.set([]);return;}const s=this.state();if(!s||this.writing()||this.paused()||this.stage.isOpen())return;
    const from=this.mapCell(segment.from),to=this.mapCell(segment.to);if(!from||!to){this.paintStroke.set([]);return;}
    // Start of a new stroke replaces the previous selection; movement extends
    // it by every interpolated map cell, independent of input sampling rate.
    if(segment.from.x===segment.to.x&&segment.from.y===segment.to.y&&!complete)this.paintStroke.set([from]);else this.paintStroke.update(cells=>appendPaintStroke(cells,from,to));
    if(!complete||this.demolishPaint())return;const p=this.paintPreview(),type=this.buildKind();
    if(p&&type){if(p.segments.length)this.apply({kind:'fortify',seq:s.sequence+1,segments:p.segments});else if(p.build.length)this.apply({kind:'build_batch',seq:s.sequence+1,type,points:p.build,...this.buildRotation()?{rotation:this.buildRotation()}:{} });else this.notice.set('Keine freie Baufläche oder Material fehlt.');}this.paintStroke.set([]);
  }
  protected readonly lineCells=computed(()=>{
    const a=this.wallStart(),b=this.wallEnd();return a&&b?wallLine(a,b):a?[a]:[];
  });
  protected readonly lineSegments=computed(()=>{
    const type=this.buildKind(),points=this.lineCells(),gate=this.gateKind();
    return type?points.map((p,i)=>({...p,type:gate&&points.length>=3&&i===Math.floor(points.length/2)?gate:type})):[];
  });
  protected readonly lineIssue=computed(()=>{
    const s=this.state(),segments=this.lineSegments();
    if(!s||!this.wallEnd()||!segments.length)return '';
    const checked=command(this.config(),s,{kind:'fortify',seq:s.sequence+1,segments});
    return checked.ok?'':checked.reason;
  });
  protected readonly lineCost=computed(()=>{
    const sum=new Map<string,number>();
    for(const p of this.lineSegments())for(const m of this.config().buildings.find(b=>b.id===p.type)?.costs??[])sum.set(m.resource_id,(sum.get(m.resource_id)??0)+m.amount);
    return [...sum].map(([id,n])=>n+' '+this.resourceLabel(id)).join(' · ')||'Gratis';
  });
  protected readonly routeCells=computed(()=>{
    const s=this.state(),u=this.entity();if(!s||!u||!('targetX' in u)||!this.config().terrain)return [];
    return [...(movementRoute(this.config(),s,u,{x:u.targetX,y:u.targetY,level:u.targetLevel??0})??[]),...(u.waypointOrder?.points??[]),...this.plannedRoute()];
  });
  protected readonly selected = signal<string | null>(null);
  protected readonly operationsOpen=signal(false);
  protected readonly operationsWorkspace=signal(false);
  protected readonly managementOpen=signal(true);
  protected readonly shellDrawerOpen=signal(false);
  protected readonly shellToolsOpen=signal(false);
  protected readonly shellHasTools=computed(()=>!!(this.config().management||this.config().operations||this.config().development?.diplomacy||this.config().factions||this.config().research?.length||this.config().logistics||this.eraName()));
  protected readonly managementAdapter=managementAdapter;
  protected readonly managementProgress=computed(()=>{const s=this.state();return s?managementMetric(s,this.config().goal.metric??'served'):0;});
  protected readonly researchOpen=signal(false);
  protected readonly diplomacyOpen=signal(false);
  protected readonly selectedAbility=signal<string|null>(null);
  protected readonly visible=computed(()=>{const s=this.state();return s?visibleCells(this.config(),s,'player'):new Set<number>();});
  protected readonly visibleStructures=computed(()=>this.state()?.structures.filter(e=>this.entityVisible(e))??[]);
  protected readonly visibleTroops=computed(()=>this.state()?.troops.filter(e=>this.entityVisible(e))??[]);
  protected readonly fogMemory=computed(()=>this.state()?.development?.fog?.player.memory.filter(e=>!this.visible().has(e.y*this.config().columns+e.x))??[]);
  protected readonly eraName=computed(()=>this.config().development?.eras?.find(e=>e.id===this.state()?.development?.eras.player)?.label??null);
  protected readonly relationName=computed(()=>this.relationLabel(this.state()?.development?.relation??'hostile'));
  protected readonly selectedTroop=computed(()=>{const e=this.entity();return e&&'targetX' in e?e as Troop:null;});
  protected readonly troopAbilities=computed(()=>{const u=this.selectedTroop();return u?.side==='player'?abilitiesFor(this.config(),u):[];});
  protected readonly heroDefinition=computed(()=>{const u=this.selectedTroop();return u?.side==='player'?this.config().development?.heroes?.find(h=>h.unit===u.type):undefined;});
  protected readonly selectedHeroProgress=computed(()=>{const u=this.selectedTroop();return u?this.state()?.development?.heroes[u.id]:undefined;});
  protected readonly modernizationOptions=computed(()=>{const e=this.entity(),s=this.state();return e&&s&&e.side==='player'?modernOptions(this.config(),s,e):[];});
  protected readonly selectedEncounter=signal<Encounter|null>(null);
  protected readonly visibleEncounters=computed(()=>this.config().development?.encounters?.filter(e=>!this.state()?.development?.encountered?.includes(e.id)&&this.visiblePoint(e))??[]);
  protected readonly visibleDrops=computed(()=>this.state()?.development?.dropped?.filter(e=>this.visiblePoint(e))??[]);
  private campaign(){return this.direct()?this.externalCampaign():campaignFor(this.config(),this.run?.rosterProgress()?.strategyCampaigns);}
  protected readonly visibleLoot=computed(()=>this.config().development?.loot?.filter(l=>!this.state()?.development?.claimed.includes(l.id)&&this.visiblePoint(l))??[]);

  protected readonly routesOpen=signal(false);
  protected readonly shipping=signal<{source:string;resource_id:string;amount:number;reserve?:number;fallback?:boolean}|null>(null);
  protected readonly globalHudResources=computed(()=>{
    const c=this.config();if(!c.logistics)return c.resources;
    const local=new Set(c.buildings.flatMap(b=>b.storage?.map(r=>r.resource_id)??[]));
    const global=new Set([...c.buildings.flatMap(b=>[...b.costs.map(m=>m.resource_id),...(b.produces?[b.produces.resource_id]:[])]),...c.units.flatMap(u=>u.costs.map(m=>m.resource_id)),...(c.research??[]).flatMap(t=>t.costs.map(m=>m.resource_id))]);
    return c.resources.filter(r=>!local.has(r.id)||global.has(r.id)||c.civic?.currency===r.id||c.management?.currency===r.id||c.operations?.currency===r.id);
  });
  protected readonly scenarioTitle=computed(()=>this.config().scenario?.goals.find(g=>g.id===this.config().scenario?.win)?.label??null);
  protected readonly scenarioProgress=computed(()=>this.state()?.scenario?.goals[this.config().scenario?.win??'']);
  protected readonly goalDelivered=computed(()=>this.state()?.logistics?.delivered[this.config().goal.destination??'']?.[this.config().goal.resource??'']??0);
  protected readonly selectedTech=signal<string|null>(null);
  protected readonly researchDetail=computed(()=>this.config().research?.find(t=>t.id===this.selectedTech())??null);
  protected readonly completedTech=computed(()=>this.state()?.research?.completed??[]);
  protected readonly researchQueue=computed(()=>this.state()?.research?.queue??[]);
  protected readonly techTiers=computed(()=>{
    const tech=this.config().research??[];const levels=new Map<string,number>();
    const depth=(t:StrategyResearch):number=>{const before=levels.get(t.id);if(before!==undefined)return before;const facility=this.config().buildings.find(b=>b.id===t.facility);const startsReady=this.config().starting_buildings.some(b=>b.side==='player'&&b.type===t.facility);const requires=[...(t.requires??[]),...(startsReady?[]:facility?.requires_research??[])];const level=1+Math.max(-1,...requires.map(id=>depth(tech.find(x=>x.id===id)!)));levels.set(t.id,level);return level;};
    return Array.from({length:tech.length?Math.max(...tech.map(depth))+1:0},(_,i)=>tech.filter(t=>depth(t)===i));
  });
  protected readonly camera = signal({zoom:1,x:0,y:0});
  protected readonly largeMap=computed(()=>isLarge(this.config() as StrategyConfig&{scale?:unknown}));
  private readonly boardMetrics=signal({vw:0,vh:0,bw:0,bh:0});
  protected readonly largeCell=computed(()=>Math.min(this.boardMetrics().bw/this.config().columns,this.boardMetrics().bh/this.config().rows));
  private readonly overviewSeen=computed(()=>this.state()?.development?.fog?.player.seenBits);
  // The registered board uses the same nibble-order explored mask as the sparse overview.
  private readonly registeredSeen=computed(()=>{
    const c=this.config();
    if(!c.terrain_art?.board)return undefined;
    if(c.factions){
      if(!c.factions.vision)return undefined;
      const bytes=this.state()?.factions?.explored?.player??'';
      return bytes.replace(/(.)(.)/g,'$2$1');
    }
    if(!c.development?.fog)return undefined;
    const fog=this.state()?.development?.fog?.player;
    if(fog?.seenBits!==undefined)return fog.seenBits;
    const nibbles=new Uint8Array(Math.ceil(c.columns*c.rows/4));
    for(const i of fog?.seen??[])if(i>=0&&i<c.columns*c.rows)nibbles[i>>2]|=1<<(i&3);
    return Array.from(nibbles,n=>n.toString(16)).join('');
  });
  private readonly registeredChanges=computed(()=>{
    const c=this.config();
    if(!c.terrain_art?.board)return [];
    const s=this.state();
    const changes=new Map<number,Cell>();
    for(const patch of s?.terrainRuntime?.permanent??[])changes.set(patch.x+patch.y*c.columns,patch);
    for(const patch of s?.terrainRuntime?.temporary??[])if((patch.until??0)>(s?.tick??0))changes.set(patch.x+patch.y*c.columns,patch);
    return [...changes.values()].flatMap(p=>{
      const tile=effectiveTerrain(c,s??undefined,p);
      return tile.surface!==terrainAt(c,p).surface?[{x:p.x,y:p.y,surface:tile.surface}]:[];
    });
  },{equal:(a,b)=>a.length===b.length&&a.every((p,i)=>p.x===b[i].x&&p.y===b[i].y&&p.surface===b[i].surface)});
  private readonly registeredBlocks=computed(()=>{
    if(!this.config().terrain_art?.board)return [];
    const s=this.state();
    return (s?.scenario?.blocked??[]).filter(p=>p.until>(s?.tick??0));
  },{equal:(a,b)=>a.length===b.length&&a.every((p,i)=>p.x===b[i].x&&p.y===b[i].y)});
  protected readonly largeBackground=computed(()=>{
    const c=this.config(),board=c.terrain_art?.board;
    if(board){
      // Base art already contains all authored terrain. Only runtime changes and
      // fog need the sparse overlay, even when individual tile buttons are culled.
      const overlay=largeOverviewSvg(c.columns,c.rows,this.registeredBlocks(),this.registeredChanges(),this.registeredSeen(),true,true);
      return overlay+',url('+this.content.assetUrl(this.context(),board)+')';
    }
    if(!this.largeMap())return null;
    const land=c.terrain_art?.land;
    const overview=largeOverviewSvg(c.columns,c.rows,c.blocked,c.terrain?.tiles,c.development?.fog?this.overviewSeen()??'':undefined,!!land);
    return land?overview+',url('+this.content.assetUrl(this.context(),land)+')':overview;
  });
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  protected readonly canRetry = signal(false);
  protected readonly hits = signal<ReadonlySet<string>>(new Set());
  private readonly poseClock=signal(0);
  private readonly poses=signal(EMPTY_POSES);
  protected readonly deathFrames=computed(()=>{const clock=this.poseClock(),c=this.config();return this.poses().deaths.flatMap(d=>{const animation=unitFrames(c,d.type);if(!animation||clock-d.since>=poseDuration(animation,'death',d.facing))return [];const frame=poseFrame(animation,d,clock);return frame?[{...d,src:this.content.assetUrl(this.context(),frame)}]:[];});});
  private unitFrame(u:Troop):string|null{const animation=unitFrames(this.config(),u.type);if(!animation)return null;const clock=this.poseClock(),fallback:UnitPose={type:u.type,facing:u.side==='player'?'right':'left',motion:'idle',since:0};const pose=this.poses().live[u.id]??fallback;const frame=poseFrame(animation,pose,clock);return frame?this.content.assetUrl(this.context(),frame):null;}

  private readonly sound=inject(GameSound);
  protected readonly projectiles=new ProjectilePresentation(()=>this.config(),p=>this.visiblePoint(p),id=>this.sound.playFile(this.content.assetUrl(this.context(),id)),id=>{
    const s=this.state(),e=s&&[...s.troops,...s.structures].find(e=>e.id===id);return e&&this.entityVisible(e)?e:undefined;
  },()=>this.context().motionCatalog);
  protected readonly projectileAreas=computed(()=>[...this.projectiles.areas(),...this.projectiles.abilityAreas()]);
  protected readonly otherImpacts=signal<readonly (Cell & {id:string})[]>([]);
  protected projectileAsset(id:string):string{return this.content.assetUrl(this.context(),id);}
  protected meleePose(id:string):string|null{const u=this.state()?.troops.find(u=>u.id===id);if(u&&this.unitFrame(u))return null;const p=this.projectiles.poses().get(id);return p?'translate('+p.x+'%,'+p.y+'%) rotate('+p.angle+'deg)':null;}
  protected readonly orderMarker=signal<Cell|null>(null);
  private markerTimer:ReturnType<typeof setTimeout>|null=null;
  protected readonly tiles = computed(() => {
    const { rows, columns } = this.config();
    if(this.largeMap()){const {vw,vh,bw,bh}=this.boardMetrics();return largeVisibleTiles(columns,rows,vw,vh,bw,bh,this.camera());}
    return Array.from({ length: rows * columns }, (_, index) => ({x:index%columns,y:Math.floor(index/columns)}));
  });
  private readonly largeBounds=computed(()=>{if(!this.largeMap())return null;const p=this.tiles();if(!p.length)return null;return {x0:p[0].x,y0:p[0].y,x1:p[p.length-1].x,y1:p[p.length-1].y};});
  private inLargeView(p:Cell,width=1,height=1):boolean{const b=this.largeBounds();return !b||p.x+width>b.x0&&p.x<=b.x1&&p.y+height>b.y0&&p.y<=b.y1;}
  protected readonly renderBuildings=computed(()=>this.visibleStructures().filter(b=>this.inLargeView(b,this.width(b),this.height(b))));
  protected renderTroops(s:StrategyState):Troop[]{return this.mapTroops(s).filter(u=>this.inLargeView(u,this.troopSize(u),this.troopSize(u)));}
  protected renderProjectile<T extends Cell>(list:readonly T[]):T[]{return list.filter(p=>this.inLargeView({x:Math.floor(p.x),y:Math.floor(p.y)}));}
  protected readonly entity = computed(() => {
    const s = this.state();
    return s && [...s.structures,...s.troops.filter(u=>!isEmbarked(u))].find(e=>e.id===this.selected()&&this.entityVisible(e)) || null;
  });
  protected readonly selectedBuilding = computed(() => {
    const entity=this.entity();
    return entity && 'ready' in entity ? entity as Structure : null;
  });
  protected readonly training = computed(() => {
    const b=this.selectedBuilding();
    return b?.side==='player' ? this.config().buildings.find(d=>d.id===b.type)?.trains ?? [] : [];
  });
  protected readonly seconds = computed(() => Math.ceil(Math.max(0,this.config().duration_ticks-(this.state()?.tick??0))/20));
  protected readonly protectedEntity = computed(() => this.state()?.structures.find(b=>b.id===this.config().protect));
  protected readonly opponents = computed(() => this.state() ? [...this.state()!.structures,...this.state()!.troops].filter(e=>(this.config().factions?factionGoalHostile(this.config(),e.side):e.side==='enemy')&&this.entityVisible(e)).length : 0);
  private pending: StrategyState | null = null;
  private lastExternal:string|null=null;
  private destroyed = false;
  private completed = false;
  private lastSync = 0;
  private gestures:StrategyGestures|null=null;
  private queuedInput:{run:()=>void;selected:string|null;build:string|null;group:string}|null=null;

  constructor(){
    const destroy=inject(DestroyRef);
    const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    destroy.onDestroy(new BoardNavigation(host,true,{blocked:()=>this.mobaPlaying(),cancel:()=>{if(this.mobaShop()){this.toggleMobaShop();return true;}return false;}}).attach());
    effect(()=>{if(this.stage.isOpen())untracked(()=>{this.saveView();this.flush();});});
    effect(()=>{if(this.stage.isOpen()||this.paused())untracked(()=>{this.resetMobaInput();this.clearSkillAim();this.gestures?.reset();this.queuedInput=null;this.projectiles.clear();this.neutralMobaWhilePaused();});});
    effect(()=>{const s=this.state();if(s)untracked(()=>{this.pruneSelection(s);if(this.mobaHero()&&this.selected()!==this.mobaHero()!.id)this.selected.set(this.mobaHero()!.id);});});
    const keys=(event:KeyboardEvent)=>{if(!this.mobaKey(event,true,host))this.controlKey(event,host);};
    const keyup=(event:KeyboardEvent)=>{this.mobaKey(event,false,host);};this.doc.addEventListener('keydown',keys);this.doc.addEventListener('keyup',keyup);
    const resetMoba=()=>{this.resetMobaInput();this.clearSkillAim();};this.doc.defaultView?.addEventListener('blur',resetMoba);const endStick=(e:PointerEvent)=>{this.mobaStickUp(e);this.skillAimUp(e);};const cancelStick=(e:PointerEvent)=>{this.mobaStickUp(e);this.skillAimCancel(e);};const moveStick=(e:PointerEvent)=>{this.mobaStickMove(e);this.skillAimMove(e);};this.doc.defaultView?.addEventListener('pointerup',endStick);this.doc.defaultView?.addEventListener('pointercancel',cancelStick);this.doc.defaultView?.addEventListener('pointermove',moveStick,{passive:false});
    const padTimer=setInterval(()=>this.pollMobaPad(),60);
    const visualTimer=setInterval(()=>{if(!this.doc.hidden&&!this.paused()&&!this.stage.isOpen()&&this.state()?.phase==='active'&&this.config().units.some(u=>!!unitFrames(this.config(),u.id)))this.poseClock.update(t=>t+1);},50);
    destroy.onDestroy(()=>{this.doc.removeEventListener('keydown',keys);this.doc.removeEventListener('keyup',keyup);this.doc.defaultView?.removeEventListener('blur',resetMoba);this.doc.defaultView?.removeEventListener('pointerup',endStick);this.doc.defaultView?.removeEventListener('pointercancel',cancelStick);this.doc.defaultView?.removeEventListener('pointermove',moveStick);clearInterval(padTimer);clearInterval(visualTimer);this.resetMobaInput();});
    const hide=()=>{if(this.doc.hidden){this.paused.set(true);this.saveView();this.flush();}};
    this.doc.addEventListener('visibilitychange',hide);
    const timer=setInterval(()=>{
      const s=this.state();
      if(this.turnBased()||this.mobaSetup()||this.operationsWorkspace()||!s||s.phase!=='active'||this.paused()||this.writing()||this.fault()||this.doc.hidden||this.stage.isOpen())return;
      if(this.flushMobaIntent())return;
      const batch=collectProjectileBatch(s),next=strategyBatch(this.config(),s,5,batch.observe);void this.save(next,false,batch.finish(next));
    },250);
    destroy.onDestroy(()=>{this.destroyed=true;this.projectiles.clear();this.flush();clearInterval(timer);if(this.markerTimer!==null)clearTimeout(this.markerTimer);this.doc.removeEventListener('visibilitychange',hide);});
    effect(()=>{
      const external=this.externalState(),writing=this.writing();
      if(external===null||writing||external===this.lastExternal)return;
      untracked(()=>{
        const current=this.state();
        if(!current||this.pending)return; // initial load and in-flight writes have their own path
        this.lastExternal=external;
        const next=restoreStrategy(this.config(),external,this.campaign());
        if(!next){this.paused.set(true);this.fault.set('Der gespeicherte Partiestand passt nicht zur Regelversion.');return;}
        if(JSON.stringify(next)===JSON.stringify(current))return;
        this.paused.set(true);this.poses.set(EMPTY_POSES);this.poseClock.set(0);this.state.set(next);this.queuedInput=null;
        if(next.view){this.selected.set(next.view.selected);this.buildKind.set(next.view.build);this.camera.set({zoom:next.view.zoom,x:next.view.x,y:next.view.y});this.researchOpen.set(next.view.research_open??false);this.routesOpen.set(next.view.routes_open??false);this.selectedTech.set(next.view.selected_tech??null);this.restoreGroups(next);}
      });
    });
    afterNextRender(()=>{
      const view=this.viewport().nativeElement;
      if(this.largeMap()){
        const map=this.board().nativeElement;
        const update=()=>{const old=this.boardMetrics(),next={vw:view.clientWidth,vh:view.clientHeight,bw:map.offsetWidth,bh:map.offsetHeight};if(next.bw<=0||next.bh<=0)return;this.boardMetrics.set(next);
          if(old.bw>0&&old.bh>0){const c=this.camera();this.camera.set(this.constrain(c.zoom,c.x*next.bw/old.bw,c.y*next.bh/old.bh));}};
        update();if(typeof ResizeObserver!=='undefined'){const resize=new ResizeObserver(update);resize.observe(view);resize.observe(map);destroy.onDestroy(()=>resize.disconnect());}
      }
      const gestures=new StrategyGestures({
        tap:(point,input)=>{const p=this.mapCell(point);if(p){this.mapCursor.set(null);this.pointerTap(p,input,this.mapPoint(point));}},
        order:point=>{const p=this.mapCell(point);if(p)this.issueOrder(p);},
        marquee:(box,complete)=>this.marqueeSelection(box,complete),
        touchMarquee:()=>this.brushMode(),
        paintMode:()=>!!this.buildKind()||this.demolishPaint(),
        paint:(segment,complete)=>this.paintGesture(segment,complete),
        brush:(segment,complete)=>this.brushSelection(segment,complete),
        mode:mouse=>{if(mouse)this.brushMode.set(false);},
        pan:(x,y)=>this.shiftCamera(x,y),
        zoom:(factor,anchor)=>this.zoomCamera(factor,anchor),
      });
      this.gestures=gestures;
      const dispose=gestures.attach(view);
      destroy.onDestroy(dispose);
      const external=this.externalState();this.lastExternal=external;
      const prior=external??this.run?.cursor()?.interaction?.['strategyState'];
      if(prior!==undefined){
        const restored=restoreStrategy(this.config(),prior,this.campaign());
        if(!restored){this.fault.set('Der gespeicherte Partiestand passt nicht zur Regelversion. Er bleibt unverändert.');return;}
        this.state.set(restored);
        this.selected.set(restored.view?.selected??null);
        this.buildKind.set(restored.view?.build??null);
        if(restored.view){
          this.camera.set({zoom:restored.view.zoom,x:restored.view.x,y:restored.view.y});
          this.researchOpen.set(restored.view.research_open??false);this.routesOpen.set(restored.view.routes_open??false);this.selectedTech.set(restored.view.selected_tech??null);
        }else if(this.largeMap())this.openLargeView();
        if(this.direct()&&this.directFresh())this.paused.set(false);

      }else{
        // On a small touch screen open with practical tile size; the overview
        // button restores the whole map without changing the saved simulation.
        const map=this.board().nativeElement;
        if(this.largeMap())this.openLargeView();
        else if(matchMedia('(pointer:coarse)').matches && view.clientWidth<700){
          const tile=Math.min(map.offsetWidth/this.config().columns,map.offsetHeight/this.config().rows);
          this.camera.set(this.constrain(Math.min(2.5,Math.max(1,36/Math.max(1,tile))),0,0));
        }
        void this.save(initialStrategy(this.config(),this.campaign()));
      }
    });
  }
  protected name(type:string):string{return this.config().buildings.find(b=>b.id===type)?.label??this.config().units.find(u=>u.id===type)?.label??type;}
  protected symbol(entity:Structure|Troop):string{
    if('ready' in entity){const d=this.config().buildings.find(b=>b.id===entity.type)!;return d.produces?'🌾':d.trains?.length?'⚒':'🏛';}
    return entity.side==='player'?'✦':'◆';
  }
  protected sprite(type:string):string|null{
    const d=this.config().buildings.find(b=>b.id===type)??this.config().units.find(u=>u.id===type);
    return d?.sprite_asset_id?this.content.assetUrl(this.context(),d.sprite_asset_id):null;
  }
  protected entitySprite(e:Structure|Troop):string|null{
    if(!('ready' in e)){const frame=this.unitFrame(e);if(frame)return frame;}
    if('ready' in e&&e.rotation!==undefined){const oriented=orientedSprite(this.config().buildings.find(b=>b.id===e.type),e.rotation);if(oriented)return this.content.assetUrl(this.context(),oriented);}
    const s=this.state(),asset=s&&modernSprite(this.config(),s,e.side,'ready' in e?'building':'unit',e.type);
    return asset?this.content.assetUrl(this.context(),asset):this.sprite(e.type);
  }
  protected visiblePoint(p:Cell):boolean{return !(this.config().development?.fog||this.config().factions?.vision)||this.visible().has(p.y*this.config().columns+p.x);}
  protected knownPoint(p:Cell):boolean{const s=this.state();return !!s&&explored(this.config(),s,'player',p);}
  protected entityVisible(e:Structure|Troop):boolean{const s=this.state();return !!s&&canSee(this.config(),s,'player',e);}
  protected relationLabel(r:Relation):string{return ({hostile:'Feindlich',neutral:'Neutral',allied:'Verbündet'})[r];}
  protected width(b:Structure):number{return structureDimensions(this.config(),b).width;}
  protected height(b:Structure):number{return structureDimensions(this.config(),b).height;}
  protected hp(e:Structure|Troop):number{
    const max=('ready' in e?this.config().buildings:this.config().units).find(d=>d.id===e.type)?.health??1;
    return Math.max(0,e.hp/max*100);
  }
  protected blocked(p:Cell):boolean{const s=this.state();return this.config().blocked.some(b=>b.x===p.x&&b.y===p.y)||!!s&&scenarioCellBlocked(s,p);}
  protected mapTile(p:Cell){return effectiveTerrain(this.config(),this.state()??undefined,p);}
  protected tileDescription(p:Cell):string{
    const t=this.mapTile(p),base='Feld '+(p.x+1)+', '+(p.y+1);
    return this.config().terrain?base+' · '+({land:'Land',water:'Wasser',rock:'Fels'} as const)[t.surface]+
      ' · Höhe '+t.height+(t.biome?' · '+t.biome:'')+(t.tunnel?' · Tunnel':'')+(t.buildable===false?' · kein Baugrund':'')+(t.owner&&t.owner!=='neutral'?' · '+(t.owner==='player'?'Eigenes Gebiet':'Gegnerisches Gebiet'):'')+(t.cover?' · Deckung '+t.cover:'')+(t.blocks_sight?' · Sichtblockade':''):base;
  }
  protected clearSelection():void{this.selected.set(null);this.group.set([]);this.grouping.set(false);this.brushMode.set(false);this.brushPreview.set([]);this.clearTools();}
  protected clearTools():void{this.paintStroke.set([]);this.demolishPaint.set(false);this.escortPicking.set(null);this.disbandConfirm.set(null);this.constructionOpen.set(false);this.rallyPicking.set(null);this.demolishConfirm.set(null);this.editingRoute.set(false);this.plannedRoute.set([]);this.boarding.set(false);this.terrainAction.set(null);}
  protected operationsFor(u:Troop){return this.config().terrain?.operations?.filter(o=>o.units.includes(u.type))??[];}
  protected chooseTerrainAction(id:string):void{
    const previous=this.terrainAction();this.clearTools();this.grouping.set(false);this.group.set([]);
    this.terrainAction.set(previous===id?null:id);this.notice.set(this.terrainAction()?'Zielfeld für Geländearbeit wählen.':'');
  }
  protected terrainActionPossible(p:Cell):boolean{
    const s=this.state(),actor=this.entity(),action=this.config().terrain?.operations?.find(o=>o.id===this.terrainAction());
    return !!s&&!!actor&&'targetX' in actor&&!!action&&!terrainOperationReason(this.config(),s,actor,action,p);
  }
  protected operationCost(id:string):string{
    return this.config().terrain?.operations?.find(o=>o.id===id)?.costs.map(m=>m.amount+' '+this.resourceLabel(m.resource_id)).join(' · ')||'Gratis';
  }
  protected mapTroops(s:StrategyState):Troop[]{return s.troops.filter(u=>!isEmbarked(u)&&this.entityVisible(u));}
  protected troopSize(u:Troop):number{return troopWidth(this.config(),u.type);}
  protected magazine(u:Troop){return combatProfile(this.config(),u.type)?.magazine;}
  protected ammoLabel(u:Troop):string{
    const m=this.magazine(u);if(!m)return '';
    return u.reloadReady?'Lädt '+Math.max(0,Math.ceil((u.reloadReady-(this.state()?.tick??0))/20))+' s':
      (u.ammo??0)<m.shot_cost&&m.supply?'Nachschubstation nötig':(u.ammo??0)+'/'+m.capacity;
  }
  protected transportFor(u:Troop){return this.config().terrain?profileFor(this.config(),u.type).transport:undefined;}
  protected aboard(u:Troop):string[]{const s=this.state();return s?passengerIds(s,u.id):[];}
  protected passengerName(id:string):string{return this.name(this.state()?.troops.find(u=>u.id===id)?.type??id);}
  protected transportSeats(u:Troop):number{const s=this.state();return s?usedSeats(this.config(),s,u.id):0;}
  protected boardingReason(u:Troop):string|null{
    const s=this.state(),carrier=this.entity();return s&&carrier&&'targetX' in carrier?embarkReason(this.config(),s,carrier,u):'unavailable';
  }
  protected toggleBoarding():void{this.terrainAction.set(null);this.editingRoute.set(false);this.plannedRoute.set([]);this.grouping.set(false);this.group.set([]);this.boarding.update(v=>!v);this.notice.set(this.boarding()?'Eine erreichbare Figur antippen.':'');}
  protected disembark(carrier:Troop,passengers:string[]):void{const s=this.state();if(s&&passengers.length)this.apply({kind:'disembark',seq:s.sequence+1,carrier:carrier.id,passengers});}
  protected stanceLabel():string{const s=this.state(),ids=this.currentSelection();if(!s||!ids.length)return 'Verhalten';const labels=ids.map(id=>s.tactics?.orders[id]?.kind??'normal');if(!labels.every(x=>x===labels[0]))return 'Gemischtes Verhalten';return ({normal:'Frei',hold:'Halten',defend:'Verteidigen',retreat:'Rückzug',escort:'Begleiten'})[labels[0]];}
  protected casting(id:string):boolean{return !!this.state()?.development?.casts?.some(c=>c.caster===id);}
  protected tacticBadge(u:Troop):string{const s=this.state(),o=s&&u.side==='player'?tacticalOrder(s,u):undefined;return o?o.status==='blocked'?'!':({hold:'■',defend:'⛨',retreat:'⇤',escort:'↝'})[o.kind]:'';}
  protected stanceAction(stance:Stance):void{const s=this.state(),troops=this.currentSelection();if(!s||!troops.length||this.paused()||this.writing())return;this.clearTools();this.apply({kind:'stance',seq:s.sequence+1,troops,stance});}
  protected beginEscort():void{const troops=this.currentSelection();if(!troops.length||this.paused()||this.writing())return;if(this.escortPicking()){this.escortPicking.set(null);this.notice.set('');return;}this.clearTools();this.escortPicking.set(troops);this.notice.set('Begleitziel antippen');if(this.compactShell())this.closeShellDrawer();}
  private selectEscortTarget(s:StrategyState,target:Troop|Structure):void{const troops=this.escortPicking();if(!troops)return;if(troops.includes(target.id)||target.side!=='player'&&s.development?.relation!=='allied'){this.notice.set('Eigene oder verbündete Figur wählen');return;}this.apply({kind:'escort',seq:s.sequence+1,troops:[...troops],target:target.id});}
  protected disbandPending():boolean{return this.disbandConfirm()===this.currentSelection().join(',');}
  protected disbandUnits():void{const s=this.state(),troops=this.currentSelection();if(!s||!troops.length||this.paused()||this.writing())return;if(!this.disbandPending()){this.disbandConfirm.set(troops.join(','));return;}this.apply({kind:'disband',seq:s.sequence+1,troops});}
  protected formationPatterns():FormationPattern[]{return this.config().terrain?.formations??['spread','line','column','wedge','square'];}
  protected formationLabel(kind:FormationPattern):string{return ({spread:'Fächer',line:'Reihe',column:'Kolonne',wedge:'Keil',square:'Block'})[kind];}
  protected headings():Heading[]{return ['north','east','south','west'];}
  protected routeEdit():void{this.terrainAction.set(null);this.boarding.set(false);this.grouping.set(false);this.group.set([]);this.editingRoute.update(v=>!v);this.plannedRoute.set([]);this.notice.set(this.editingRoute()?'Bis zu 8 Wegpunkte auf der Karte wählen.':'');}
  protected removeWaypoint():void{this.plannedRoute.update(p=>p.slice(0,-1));}
  protected sendRoute(loop:boolean):void{
    const s=this.state(),e=this.entity(),points=this.plannedRoute();if(!s||!e||!('targetX' in e)||!points.length)return;
    this.apply({kind:'waypoints',seq:s.sequence+1,troop:e.id,points,loop});
  }
  protected stopRoute(e:Troop):void{const s=this.state();if(s)this.apply({kind:'move',seq:s.sequence+1,troop:e.id,x:e.x,y:e.y,level:e.level??0});}

  protected tileSprite(p:Cell):string|null{
    const c=this.config(),tile=this.mapTile(p),blocked=this.blocked(p);
    // Per-cell art must never repeat the registered map. Explicit sprites and
    // tiles changed at runtime may still override their own ground cell.
    const changed=!!c.terrain_art?.board&&(tile.surface!==terrainAt(c,p).surface||blocked&&!c.blocked.some(b=>b.x===p.x&&b.y===p.y));
    const asset=c.terrain_art?.board&&!changed?tile.sprite_asset_id:terrainArtAsset(c.terrain_art,tile,blocked);
    return asset?this.content.assetUrl(this.context(),asset):null;
  }
  protected fortification(type:string){return fortFor(this.config(),type);}
  protected gateTypes(){return this.config().terrain?.fortifications.filter(f=>f.kind==='gate').map(f=>f.building)??[];}
  protected wallAt(p:Cell):boolean{return this.lineCells().some(a=>a.x===p.x&&a.y===p.y);}
  protected routeAt(p:Cell):boolean{return this.routeCells().some(a=>a.x===p.x&&a.y===p.y);}
  protected toggleLayer():void{this.upperLayer.update(v=>!v);}
  protected cancelLine():void{this.wallStart.set(null);this.wallEnd.set(null);this.gateKind.set(null);}
  protected confirmLine():void{
    const s=this.state();if(!s||this.paused()||this.writing()||!this.wallEnd()||this.lineIssue())return;
    this.apply({kind:'fortify',seq:s.sequence+1,segments:this.lineSegments()});
  }
  protected gate(b:Structure):void{const s=this.state();if(s)this.apply({kind:'gate',seq:s.sequence+1,structure:b.id,open:!b.open});}
  protected repair(b:Structure):void{const s=this.state();if(s)this.apply({kind:'repair',seq:s.sequence+1,structure:b.id});}
  private ownUnits(s:StrategyState):Troop[]{return this.mapTroops(s).filter(u=>u.side==='player'&&u.hp>0);}
  private eligible(s:StrategyState):Set<string>{return new Set(this.ownUnits(s).map(u=>u.id));}
  private currentSelection():string[]{const s=this.state();if(!s)return [];const valid=this.eligible(s);return (this.group().length?this.group():[this.selected()??'']).filter(id=>valid.has(id));}
  private pruneSelection(s:StrategyState):void{
    const valid=this.eligible(s),next=this.group().filter(id=>valid.has(id));if(next.length!==this.group().length){this.group.set(next);if(this.grouping())this.selected.set(next[0]??null);}
    const cleaned=cleanControlGroups(this.controlGroups(),valid);if(JSON.stringify(cleaned)!==JSON.stringify(this.controlGroups()))this.controlGroups.set(cleaned);
  }
  private restoreGroups(s:StrategyState):void{
    const valid=this.eligible(s);this.controlGroups.set(cleanControlGroups(s.view?.groups??{},valid));
    const ids=extendSelection([],s.view?.selection?.filter(id=>valid.has(id))??[],false);this.group.set(ids);this.grouping.set(ids.length>0);if(ids.length)this.selected.set(ids[0]);
  }
  protected rotationChoices(type:string|null){return rotationOptions(this.config().buildings.find(b=>b.id===type));}
  protected cycleBuildRotation():void{const angles=this.rotationChoices(this.buildKind());this.buildRotation.set(angles[(angles.indexOf(this.buildRotation())+1)%angles.length]);}
  protected construction(b:Structure){return constructionRules(this.config(),b);}
  protected nextRotation(b:Structure):BuildingRotation{const angles=this.rotationChoices(b.type);return angles[(angles.indexOf(b.rotation??0)+1)%angles.length];}
  protected refund(b:Structure){const s=this.state();return s?refundMaterials(this.config(),s,b):[];}
  protected changeBuilding(b:Structure,kind:ConstructionCommand['kind'],target?:string):void{
    const s=this.state();if(!s||this.writing()||this.paused())return;
    if(kind==='building_rotate')this.apply({kind,seq:s.sequence+1,structure:b.id,rotation:this.nextRotation(b)});
    if(kind==='building_upgrade'&&target)this.apply({kind,seq:s.sequence+1,structure:b.id,to:target});
    if(kind==='building_demolish'){if(this.demolishConfirm()!==b.id){this.demolishConfirm.set(b.id);return;}this.apply({kind,seq:s.sequence+1,structure:b.id});this.demolishConfirm.set(null);}
    if(kind==='building_rally'){if(target==='clear')this.apply({kind,seq:s.sequence+1,structure:b.id,point:null});else {this.rallyPicking.set(b.id);if(this.compactShell())this.closeShellDrawer();this.notice.set('Sammelpunkt wählen');}}
  }
  private selection(ids:readonly string[],group=true):void{
    this.clearTools();this.cancelLine();this.selectedEncounter.set(null);this.researchOpen.set(false);this.routesOpen.set(false);this.diplomacyOpen.set(false);this.selectedAbility.set(null);this.shipping.set(null);this.buildKind.set(null);
    if(!this.formationPatterns().includes(this.formationPattern()))this.formationPattern.set(this.formationPatterns()[0]??'spread');
    this.group.set(group?ids.slice(0,MAX_GROUP):[]);this.grouping.set(group&&ids.length>0);this.selected.set(ids[0]??null);this.notice.set('');
  }
  protected beginGroup(u?:Troop):void{
    if(this.grouping()){this.clearSelection();return;}
    const ids=this.currentSelection();this.selection(u?[u.id]:ids,true);this.grouping.set(true);this.notice.set('Einheiten wählen, dann Ziel antippen.');
  }
  protected groupSelected(id:string):boolean{return this.group().includes(id)||this.brushPreview().includes(id);}
  protected groupToggle(id:string):void{const ids=toggleSelection(this.currentSelection(),id);this.selection(ids,true);this.grouping.set(true);if(ids.length===MAX_GROUP)this.notice.set(MAX_GROUP+' Einheiten gewählt.');}
  protected toggleBrush():void{
    this.brushPreview.set([]);const next=!this.brushMode();this.brushMode.set(next);if(next){const ids=this.currentSelection();this.selection(ids,true);this.grouping.set(true);this.notice.set('Über eigene Einheiten streichen.');}
  }
  protected selectSame():void{const s=this.state(),u=this.selectedTroop();if(!s||!u||u.side!=='player')return;this.selection(this.ownUnits(s).filter(x=>x.type===u.type).map(x=>x.id),true);}
  protected toggleQuickGroups():void{this.quickGroupsOpen.update(toggleDisclosure);this.assigningGroup.set(false);}
  protected assignMode():void{this.assigningGroup.update(x=>!x);}
  protected groupSlot(slot:string):void{if(this.assigningGroup()){this.assignSlot(slot);this.assigningGroup.set(false);}else this.recallSlot(slot,false);}
  private assignSlot(slot:string):void{
    const ids=this.currentSelection();if(!ids.length){this.notice.set('Zuerst Einheiten auswählen.');return;}
    this.controlGroups.update(g=>({...g,[slot]:ids}));this.notice.set('Gruppe '+slot+' · '+ids.length);this.saveView();
  }
  private recallSlot(slot:string,extend:boolean):void{
    const s=this.state();if(!s)return;const valid=this.eligible(s),ids=(this.controlGroups()[slot]??[]).filter(id=>valid.has(id));if(!ids.length){this.notice.set('Gruppe '+slot+' ist leer.');return;}
    this.selection(extendSelection(this.currentSelection(),ids,extend),true);this.brushMode.set(false);this.quickGroupsOpen.set(false);this.notice.set('Gruppe '+slot+' · '+ids.length);
  }
  private controlKey(event:KeyboardEvent,host:HTMLElement):void{
    const s=this.state(),target=event.target;if(!s||s.phase!=='active'||this.paused()||this.stage.isOpen()||event.repeat||event.isComposing||event.altKey||event.metaKey||!host.isConnected)return;
    if(target instanceof Element&&target.closest('input,textarea,select,[contenteditable=true]'))return;
    const active=this.doc.activeElement;if(active&&active!==this.doc.body&&!host.contains(active))return;
    const code=event.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1];
    if(code){event.preventDefault();if(event.ctrlKey)this.assignSlot(code);else this.recallSlot(code,event.shiftKey);return;}
    if(event.ctrlKey)return;
    if(event.key==='+'||event.key==='='){event.preventDefault();this.zoomBy(1.3);}else if(event.key==='-'){event.preventDefault();this.zoomBy(1/1.3);}else if(event.key==='0'){event.preventDefault();this.overview();}
    else if(event.key==='Escape'){this.clearSelection();this.quickGroupsOpen.set(false);this.gestures?.reset();}
    else if(event.key.toLowerCase()==='g'){event.preventDefault();this.beginGroup();}
    else if(event.key.toLowerCase()==='t'){event.preventDefault();this.selectSame();}
  }
  private mapPoint(point:Cell):Cell{
    const rect=this.viewport().nativeElement.getBoundingClientRect(),map=this.board().nativeElement.getBoundingClientRect();return {x:(rect.left+point.x-map.left)/map.width*this.config().columns,y:(rect.top+point.y-map.top)/map.height*this.config().rows};
  }
  private mapCell(point:Cell):Cell|null{const q=this.mapPoint(point),p={x:Math.floor(q.x),y:Math.floor(q.y)};return p.x>=0&&p.y>=0&&p.x<this.config().columns&&p.y<this.config().rows?p:null;}
  private marqueeSelection(box:Marquee|null,complete:boolean):void{
    if(!box){this.band.set(null);return;}this.band.set(box);if(!complete)return;const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;
    const ids=rectangleSelection(this.config(),this.mapTroops(s),{from:this.mapPoint(box.from),to:this.mapPoint(box.to)});
    this.selection(extendSelection(this.currentSelection(),ids,box.extend),true);if(ids.length>MAX_GROUP)this.notice.set('Maximal '+MAX_GROUP+' Einheiten pro Gruppe.');
  }
  private brushSelection(segment:{from:Cell;to:Cell}|null,complete:boolean):void{
    if(!segment){this.brushPreview.set([]);return;}const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;
    this.brushPreview.update(v=>extendSelection(v,brushSelection(this.config(),this.mapTroops(s),this.mapPoint(segment.from),this.mapPoint(segment.to)),true));
    if(complete){this.selection(extendSelection(this.currentSelection(),this.brushPreview(),true),true);this.brushMode.set(false);this.brushPreview.set([]);}
  }
  protected mapKey(event:KeyboardEvent):void{
    if(this.mobaConfig()&&!this.mobaSetup())return;
    const s=this.state();if(!s||s.phase!=='active'||this.paused()||this.stage.isOpen()||event.altKey||event.ctrlKey||event.metaKey)return;
    const arrows:Record<string,Cell>={ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}};
    const delta=arrows[event.key];
    const c=this.config(),base=this.entity()??s.structures.find(b=>b.id===c.protect)??{x:Math.floor(c.columns/2),y:Math.floor(c.rows/2)};
    const last=this.mapCursor()??{x:base.x,y:base.y};
    if(delta){event.preventDefault();event.stopPropagation();const next={x:Math.max(0,Math.min(c.columns-1,last.x+delta.x)),y:Math.max(0,Math.min(c.rows-1,last.y+delta.y))};this.mapCursor.set(next);this.revealMapCursor(next);return;}
    if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();if(event.repeat)return;this.mapCursor.set(last);this.tap(last);return;}
    if(event.key==='Escape'&&(this.selected()!==null||this.group().length||this.buildKind()||this.shellDrawerOpen())){event.preventDefault();event.stopPropagation();this.mapCursor.set(null);this.clearSelection();this.closeShellDrawer();}
  }
  protected focusMapCursor():void{const s=this.state(),p=this.entity()??s?.structures.find(b=>b.id===this.config().protect);if(p&&!this.mapCursor()){const next={x:p.x,y:p.y};this.mapCursor.set(next);this.revealMapCursor(next);}}
  private revealMapCursor(p:Cell):void{
    const map=this.board().nativeElement.getBoundingClientRect(),view=this.viewport().nativeElement.getBoundingClientRect(),c=this.config();
    if(!map.width||!map.height)return;
    if(this.largeMap()&&Math.min(map.width/c.columns,map.height/c.rows)<24){const board=this.board().nativeElement,tile=Math.min(board.offsetWidth/c.columns,board.offsetHeight/c.rows);if(tile>0){const zoom=Math.min(LARGE_ZOOM,Math.max(1,36/tile));this.camera.set(this.constrain(zoom,(c.columns/2-p.x-.5)*board.offsetWidth/c.columns*zoom,(c.rows/2-p.y-.5)*board.offsetHeight/c.rows*zoom));return;}}
    const m=this.board().nativeElement.getBoundingClientRect(),x=m.left+(p.x+.5)*m.width/c.columns,y=m.top+(p.y+.5)*m.height/c.rows,margin=32;
    if(x<view.left+margin||x>view.right-margin||y<view.top+margin||y>view.bottom-margin)this.shiftCamera(view.left+view.width/2-x,view.top+view.height/2-y);
  }
  private touchAssist(p:Cell,point:Cell):boolean{
    const s=this.state();if(!s||this.paused()||this.stage.isOpen()||this.writing()||this.buildKind()||this.demolishPaint()||this.rallyPicking()||this.shipping()||this.grouping()||this.boarding()||this.editingRoute()||this.terrainAction()||this.escortPicking())return false;
    const selected=this.entity(),ability=this.selectedAbility();if(selected&&!ability)return false; // normal move is always literal
    const visible=this.mapTroops(s).filter(u=>this.entityVisible(u)&&(u.level??0)===(this.upperLayer()?1:0));
    if(visible.some(u=>terrainTroopOccupies(this.config(),u,p))||s.structures.some(b=>this.entityVisible(b)&&contains(footprintAt(b,this.width(b),this.height(b)),p)))return false;
    const map=this.board().nativeElement.getBoundingClientRect(),c=this.config(),tile=Math.min(map.width/c.columns,map.height/c.rows);if(tile<=0)return false;
    const candidates=visible.filter(u=>ability?this.abilityTarget(u):u.side==='player').map(u=>({entity:u,center:{x:u.x+this.troopSize(u)/2,y:u.y+this.troopSize(u)/2}}));
    const target=assistedTarget(point,candidates,Math.min(.75,15/tile));if(!target)return false;this.chooseEntity(target.id);return true;
  }
  private pointerTap(p:Cell,input:PointerInput,point:Cell):void{
    if(this.mobaConfig()){this.tap(p);return;}
    if(!input.mouse){if(!this.brushMode()&&this.touchAssist(p,point))return;if(this.brushMode()){const s=this.state(),u=s&&this.ownUnits(s).find(u=>terrainTroopOccupies(this.config(),u,p));if(u)this.groupToggle(u.id);return;}this.tap(p);return;}
    const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;
    if(this.escortPicking()||this.buildKind()||this.demolishPaint()||this.terrainAction()||this.editingRoute()||this.boarding()||this.selectedAbility()||this.shipping()||this.rallyPicking()){this.tap(p);return;}
    const own=this.ownUnits(s).find(u=>terrainTroopOccupies(this.config(),u,p)&&(u.level??0)===(this.upperLayer()?1:0));
    if(input.shift){if(own)this.groupToggle(own.id);return;}
    const hit=own??this.mapTroops(s).find(u=>terrainTroopOccupies(this.config(),u,p))??s.structures.find(b=>this.entityVisible(b)&&contains(footprintAt(b,this.width(b),this.height(b)),p));
    if(hit)this.select(hit.id);else this.clearSelection();
  }
  private issueOrder(p:Cell):void{
    const s=this.state();if(!s||s.phase!=='active'||this.paused()||this.stage.isOpen())return;
    if(this.writing()){this.queueInput(()=>this.issueOrder(p));return;}if(this.mobaConfig()||this.escortPicking()){this.tap(p);return;}const ids=this.currentSelection();if(!ids.length)return;
    const enemy=[...this.mapTroops(s),...s.structures].find(e=>hostile(s,'player',e.side)&&this.entityVisible(e)&&('ready' in e?contains(footprintAt(e,this.width(e as Structure),this.height(e as Structure)),p):terrainTroopOccupies(this.config(),e,p)));
    if(ids.length===1){const u=s.troops.find(x=>x.id===ids[0])!;const target=enemy?approachTarget(this.config(),s,u,enemy):{...p,...(this.config().terrain?{level:this.upperLayer()?1 as const:0 as const}:{})};if(!target){this.notice.set('Kein freier Weg zum Gegner.');return;}this.apply({kind:'move',seq:s.sequence+1,troop:u.id,...target});return;}
    this.apply({kind:'formation',seq:s.sequence+1,troops:ids,...p,...(this.config().terrain?{level:this.upperLayer()?1 as const:0 as const}:{}),pattern:this.formationPattern(),heading:this.formationHeading(),...(enemy?{target:enemy.id}:{})});
  }
  protected build(type:string):void{this.buildRotation.set(0);this.brushMode.set(false);this.clearTools();this.cancelLine();this.grouping.set(false);this.group.set([]);this.shipping.set(null);this.routesOpen.set(false);this.diplomacyOpen.set(false);this.selectedAbility.set(null);if(this.locked(type,'building')){this.showResearchFor(type,'building');return;}this.buildKind.set(this.buildKind()===type?null:type);this.selected.set(null);this.notice.set('Antippen oder über freie Felder ziehen');}
  protected select(id:string):void{this.brushMode.set(false);this.selectedEncounter.set(null);this.clearTools();this.cancelLine();this.grouping.set(false);this.group.set([]);this.researchOpen.set(false);this.routesOpen.set(false);this.diplomacyOpen.set(false);this.selectedAbility.set(null);this.selected.set(id);this.buildKind.set(null);this.notice.set('');const building=this.state()?.structures.find(b=>b.id===id&&b.side==='player');if(building){this.managementOpen.set(false);this.operationsOpen.set(false);this.shellDrawerOpen.set(true);}}
  protected tap(p:Cell):void{
    const s=this.state();if(!s||s.phase!=='active'||this.paused()||this.stage.isOpen())return;
    if(this.writing()){this.queueInput(()=>this.tap(p));return;}
    if(this.mobaConfig()){
      const u=this.mobaHero();if(!u||this.mobaSetup()||this.mobaShop())return;this.selected.set(u.id);
      if(this.tryAreaAbility(s,p))return;
      const hit=[...this.mapTroops(s),...s.structures].find(e=>this.entityVisible(e)&&('ready' in e?contains(footprintAt(e,this.width(e as Structure),this.height(e as Structure)),p):terrainTroopOccupies(this.config(),e,p)));
      const ability=this.selectedAbility();if(ability){if(hit&&this.abilityTarget(hit)){this.apply({kind:'ability',seq:s.sequence+1,troop:u.id,type:ability,target:hit.id});this.selectedAbility.set(null);}else this.notice.set('Gültiges Ziel wählen');return;}
      if(this.mobaPointer!==null)return;this.mobaIntent=STOP;
      if(hit&&hit.side!==u.side&&mobaTargetAllowed(this.config(),s,u,hit)){this.mobaSetTarget(hit.id);return;}
      if(!hit)this.apply({kind:'move',seq:s.sequence+1,troop:u.id,...p});return;
    }
    if(this.escortPicking()){const hit=[...this.mapTroops(s),...s.structures].find(e=>this.entityVisible(e)&&('ready' in e?contains(footprintAt(e,this.width(e as Structure),this.height(e as Structure)),p):terrainTroopOccupies(this.config(),e,p)));if(hit)this.selectEscortTarget(s,hit);else this.notice.set('Eigene oder verbündete Figur wählen');return;}
    if(this.demolishPaint()){this.paintStroke.set([p]);return;}
    if(this.tryAreaAbility(s,p))return;
    if(this.rallyPicking()){this.apply({kind:'building_rally',seq:s.sequence+1,structure:this.rallyPicking()!,point:{x:p.x,y:p.y,...(this.config().terrain?{level:0 as const}:{})}});return;}
    if(this.buildKind()){
      if(this.fortification(this.buildKind()!)?.kind==='wall'){
        if(!this.wallStart()||this.wallEnd()){this.wallStart.set(p);this.wallEnd.set(null);this.notice.set('Ende der Mauerlinie wählen.');}
        else{this.wallEnd.set(p);this.notice.set('Linie prüfen und bestätigen.');}
        return;
      }
      this.apply({kind:'build',seq:s.sequence+1,type:this.buildKind()!,...p,...(this.buildRotation()!==0?{rotation:this.buildRotation()}:{})});return;
    }
    if(this.terrainAction()){
      const actor=this.entity();if(actor&&'targetX' in actor)this.apply({kind:'terrain_action',seq:s.sequence+1,troop:actor.id,operation:this.terrainAction()!,...p});
      return;
    }
    if(this.editingRoute()){
      if(this.plannedRoute().length<8)this.plannedRoute.update(points=>[...points,{...p,level:this.upperLayer()?1:0}]);
      return;
    }
    if(this.boarding()){
      const carrier=this.entity(),passenger=this.mapTroops(s).find(u=>terrainTroopOccupies(this.config(),u,p)&&u.side==='player'&&u.id!==carrier?.id);
      if(carrier&&'targetX' in carrier&&passenger){this.apply({kind:'embark',seq:s.sequence+1,carrier:carrier.id,passengers:[passenger.id]});}
      else this.notice.set('Eine erreichbare eigene Figur wählen.');
      return;
    }
    if(this.grouping()){
      const own=this.mapTroops(s).find(u=>terrainTroopOccupies(this.config(),u,p)&&u.side==='player'&&(u.level??0)===(this.upperLayer()?1:0));
      if(own){this.groupToggle(own.id);return;}
      if(this.group().length){this.issueOrder(p);return;}
    }
    const unit=this.entity();
    if(this.config().terrain&&unit&&'targetX' in unit&&unit.side==='player'){
      const to:NavCell={...p,level:this.upperLayer()?1:0};
      if(this.upperLayer()||canOccupy(this.config(),s,unit,to)&&s.structures.some(b=>contains(footprintAt(b,this.width(b),this.height(b)),p))){
        this.apply({kind:'move',seq:s.sequence+1,troop:unit.id,...to});return;
      }
    }
    const npc=this.visibleEncounters().find(e=>e.x===p.x&&e.y===p.y);if(npc&&this.selectedTroop()){this.openEncounter(npc);return;}
    const dropped=this.visibleDrops().find(e=>e.x===p.x&&e.y===p.y);if(dropped&&this.selectedTroop()){this.pickup(dropped);return;}
    const loot=this.visibleLoot().find(e=>e.x===p.x&&e.y===p.y);if(loot&&this.selectedTroop()&&this.lootReachable(loot)){this.collectLoot(loot);return;}
    const hit=[...this.mapTroops(s),...s.structures].find(e=>this.entityVisible(e)&&('ready' in e?contains(footprintAt(e,this.width(e as Structure),this.height(e as Structure)),p):terrainTroopOccupies(this.config(),e,p)));
    if(hit){this.targetEntity(s,hit);return;}
    const entity=this.entity();
    if(entity&&'targetX' in entity&&entity.side==='player'){
      this.apply({kind:'move',seq:s.sequence+1,troop:entity.id,...p,...(this.config().terrain?{level:this.upperLayer()?1 as const:0 as const}:{})});return;
    }
    if(this.shipping()){this.notice.set('Ziellager antippen');return;}
    this.selected.set(null);
  }
  protected train(type:string):void{
    const s=this.state(),b=this.selectedBuilding();
    if(this.locked(type,'unit')){this.showResearchFor(type,'unit');return;}
    if(s&&b)this.apply({kind:'train',seq:s.sequence+1,structure:b.id,type});
  }
  protected locked(type:string,kind:'building'|'unit'):boolean{
    const d=(kind==='building'?this.config().buildings:this.config().units).find(b=>b.id===type);
    const s=this.state();return !!s&&(!factionUnlocked(this.config(),s,'player',d?.requires_research,d?.requires_era)||!factionTypeAllowed(this.config(),'player',kind,type));
  }
  protected showResearchFor(type:string,kind:'building'|'unit'):void{
    const d=(kind==='building'?this.config().buildings:this.config().units).find(b=>b.id===type);
    const missing=d?.requires_research?.find(id=>!this.completedTech().includes(id));
    this.researchOpen.set(true);this.selectedTech.set(missing??this.config().research?.[0]?.id??null);
  }
  protected toggleResearch():void{this.managementOpen.set(false);this.operationsOpen.set(false);this.operationsWorkspace.set(false);this.diplomacyOpen.set(false);this.selectedAbility.set(null);this.routesOpen.set(false);this.shipping.set(null);
    this.researchOpen.update(v=>!v);
    if(this.researchOpen()&&!this.selectedTech())this.selectedTech.set(this.config().research?.[0]?.id??null);
  }
  protected secondsFor(ticks:number):number{return Math.ceil(ticks/20);}
  protected techById(id:string):StrategyResearch|null{return this.config().research?.find(t=>t.id===id)??null;}
  protected techIcon(t:StrategyResearch):string{return t.unit_damage_bonus?'⚡':this.config().units.some(u=>u.requires_research?.includes(t.id))?'⚔':this.config().buildings.some(b=>b.requires_research?.includes(t.id))?'⚒':'✦';}
  protected techSprite(t:StrategyResearch):string|null{return t.sprite_asset_id?this.content.assetUrl(this.context(),t.sprite_asset_id):null;}
  protected techCosts(t:StrategyResearch):string{return t.costs.map(m=>m.amount+' '+(this.config().resources.find(r=>r.id===m.resource_id)?.label??'')).join(' · ')||'Gratis';}
  protected techStatus(t:StrategyResearch):string{
    if(this.completedTech().includes(t.id))return 'completed';
    if(this.researchQueue().some(j=>j.id===t.id))return 'queued';
    return this.state()&&researchAvailability(this.config(),this.state()!,t)===null?'available':'locked';
  }
  protected techReason(t:StrategyResearch):string{
    const s=this.state();if(!s)return '';
    const reason=researchAvailability(this.config(),s,t);
    return ({already:this.completedTech().includes(t.id)?'Erforscht':'In Warteschlange',queue:'Warteschlange voll',research_locked:'Voraussetzung fehlt',facility:'Forschungsgebäude fehlt',insufficient:'Vorrat fehlt',unavailable:'Nicht verfügbar',invalid:'Nicht verfügbar',unknown:'Nicht verfügbar',excluded:'Alternativer Zweig gewählt',era:'Epoche fehlt'} as Record<string,string>)[reason??'']??'';
  }
  protected techUnlocks(t:StrategyResearch):string[]{
    return [...this.config().buildings,...this.config().units].filter(d=>d.requires_research?.includes(t.id)).map(d=>d.label);
  }
  protected stalled(t:StrategyResearch):boolean{return !!this.state()&&!readyResearchFacility(this.state()!,t);}
  protected queueTech(tech:StrategyResearch):void{
    const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;
    if(this.writing()){this.queueInput(()=>this.queueTech(tech));return;}
    this.apply({kind:'research',seq:s.sequence+1,type:tech.id});
  }
  protected researchControl(type:string,kind:'research_cancel'|'research_pause'):void{
    const s=this.state();if(!s||this.paused()||this.writing())return;
    this.apply({kind,seq:s.sequence+1,type});
  }
  protected equipmentLabel(id:string):string{return this.config().development?.equipment?.find(e=>e.id===id)?.label??id;}
  protected equipmentCommand(type:string,kind:'hero_equip'|'hero_drop'):void{const s=this.state(),u=this.selectedTroop();if(s&&u&&!this.paused()&&!this.writing())this.apply({kind,seq:s.sequence+1,troop:u.id,type});}
  protected pickup(d:DroppedEquipment):void{const s=this.state(),u=this.selectedTroop();if(s&&u&&!this.paused()&&!this.writing())this.apply({kind:'hero_pickup',seq:s.sequence+1,troop:u.id,type:d.id});}
  protected openEncounter(e:Encounter):void{const u=this.selectedTroop();if(u&&u.side==='player'&&Math.abs(u.x-e.x)+Math.abs(u.y-e.y)<=1)this.selectedEncounter.set(e);else this.notice.set('Held zur Figur bewegen');}
  protected encounterChoice(e:Encounter,choice:EncounterChoice):void{const s=this.state(),u=this.selectedTroop();if(s&&u&&!this.paused()&&!this.writing()){this.apply({kind:'encounter',seq:s.sequence+1,troop:u.id,type:e.id,choice:choice.id});this.selectedEncounter.set(null);}}
  protected toggleDiplomacy():void{this.managementOpen.set(false);this.operationsOpen.set(false);this.operationsWorkspace.set(false);this.researchOpen.set(false);this.routesOpen.set(false);this.shipping.set(null);this.selectedAbility.set(null);this.diplomacyOpen.update(x=>!x);}
  protected partyColor(side:FactionSide):string|null{return this.config().factions?.parties.find(p=>p.side===side)?.color??null;}
  protected partyName(side:FactionSide):string{return this.config().factions?.parties.find(p=>p.side===side)?.label??(side==='player'?'Eigen':'Gegner');}
  protected factionRelation(side:FactionSide):Relation{return this.state()?partyRelation(this.state()!,'player',side):'hostile';}
  protected offerFaction(side:FactionSide,relation:Relation):void{const s=this.state();if(s&&!this.paused()&&!this.writing())this.apply({kind:'faction_pact',seq:s.sequence+1,target:side,relation});}
  protected offerRelation(relation:Relation):void{const s=this.state();if(s&&!this.paused()&&!this.writing())this.apply({kind:'diplomacy',seq:s.sequence+1,relation});}
  protected modernize(m:Modernization):void{const s=this.state(),e=this.entity();if(s&&e&&!this.paused()&&!this.writing())this.apply({kind:'modernize',seq:s.sequence+1,entity:e.id,type:m.id});}
  protected selectAbility(a:AbilityDef):void{
    const s=this.state(),u=this.selectedTroop();if(!s||!u||this.paused()||this.writing())return;
    if(a.target==='self'){this.apply({kind:'ability',seq:s.sequence+1,troop:u.id,type:a.id,target:u.id});return;}
    this.selectedAbility.set(this.selectedAbility()===a.id?null:a.id);this.notice.set(a.area_radius?'Fläche wählen':'Ziel wählen');if(this.compactShell())this.closeShellDrawer();
  }
  private tryAreaAbility(s:StrategyState,p:Cell):boolean{
    const u=this.selectedTroop(),a=this.troopAbilities().find(a=>a.id===this.selectedAbility()&&a.area_radius);
    if(!u||!a)return false;
    if(abilityAreaReason(this.config(),s,u,a,p)){this.notice.set('Fläche nicht erreichbar');return true;}
    this.apply({kind:'ability_area',seq:s.sequence+1,troop:u.id,type:a.id,x:p.x,y:p.y});this.selectedAbility.set(null);
    return true;
  }
  protected cooldown(a:AbilityDef):number{const s=this.state(),u=this.selectedTroop();return s&&u?Math.max(0,(s.development?.cooldowns[u.id]?.[a.id]??0)-s.tick):0;}
  protected abilityTarget(e:Structure|Troop):boolean{
    const s=this.state(),u=this.selectedTroop(),a=this.troopAbilities().find(a=>a.id===this.selectedAbility());
    return !!s&&!!u&&!!a&&abilityReason(this.config(),s,u,a,e)===null;
  }
  protected selectedHeroLevel():number{const s=this.state(),u=this.selectedTroop();return s&&u?heroLevel(this.config(),s,u):1;}
  protected talentAvailable(t:Talent):boolean{return this.selectedHeroLevel()>=t.level&&!this.heroDefinition()?.talents.some(x=>x.level===t.level&&this.selectedHeroProgress()?.talents.includes(x.id));}
  protected chooseTalent(t:Talent):void{const s=this.state(),u=this.selectedTroop();if(s&&u&&!this.paused()&&!this.writing())this.apply({kind:'hero_talent',seq:s.sequence+1,troop:u.id,type:t.id});}
  protected lootReachable(l:HeroLoot):boolean{const u=this.selectedTroop();return !!u&&!!this.heroDefinition()&&Math.abs(u.x-l.x)+Math.abs(u.y-l.y)<=1;}
  protected collectLoot(l:HeroLoot):void{const s=this.state(),u=this.selectedTroop();if(s&&u&&this.lootReachable(l)&&!this.writing()&&!this.paused())this.apply({kind:'hero_loot',seq:s.sequence+1,troop:u.id,type:l.id});}
  protected resourceLabel(key:string):string{return this.config().resources.find(r=>r.id===key)?.label??key;}
  protected resourceImage(key:string):string|null{const asset=this.config().resources.find(r=>r.id===key)?.icon_asset_id;return asset?this.content.assetUrl(this.context(),asset):null;}
  protected resourceIcon(key:string):string|null{
    const v=(key+' '+this.resourceLabel(key)).toLocaleLowerCase('de-DE');
    const icons:[RegExp,string][]=[[/\b(coin|coins|geld|münze|münzen|gold|money|cash|credits|euro)\b/u,'🪙'],[/\b(water|wasser)\b/u,'💧'],[/\b(bread|brot|brote)\b/u,'🍞'],[/\b(grain|korn|getreide|weizen|wheat|bran|kleie)\b/u,'🌾'],[/\b(flour|mehl)\b/u,'🥣'],[/\b(wood|timber|holz|logs)\b/u,'🪵'],[/\b(stone|stein|steine|erz|ore)\b/u,'🪨'],[/\b(energy|energie|power|strom)\b/u,'⚡'],[/\b(food|essen|nahrung|apple|apfel)\b/u,'🍎'],[/\b(iron|metal|metall|eisen|stahl)\b/u,'⚙'],[/\b(clay|ton|brick|ziegel)\b/u,'🧱'],[/\b(thread|garn|wool|wolle)\b/u,'🧶'],[/\b(supply|supplies|vorrat|vorräte|material)\b/u,'📦']];
    return icons.find(([pattern])=>pattern.test(v))?.[1]??null;
  }
  protected readonly hasOwnTroops=computed(()=>!!this.state()?.troops.some(u=>u.side==='player'&&u.hp>0));
  protected automaticTrade():boolean{return this.automaticSupply()&&this.config().logistics?.trade_automation!=='manual';}

  protected storageFor(b:Structure|Troop):LocalStorage[]{return this.config().buildings.find(d=>d.id===b.type)?.storage??[];}
  protected residents():number{const s=this.state();return s?population(s):0;}
  protected household(b:Structure){return this.state()?.civic?.homes[b.id];}
  private housingDetails(b:Structure){const d=housingFor(this.config(),b),s=this.state();return d&&s?effectiveHousing(this.config(),s,b,d):d;}
  protected homeCapacity(b:Structure):number{return this.housingDetails(b)?.capacity??0;}
  protected homeNeeds(b:Structure){return this.housingDetails(b)?.needs??[];}
  protected homeTier(b:Structure):string{const s=this.state();return s?tierLabel(this.config(),s,b):'';}
  protected hasServices(b:Structure):boolean{const s=this.state();return !s||housingServicesReady(this.config(),s,b);}
  protected jobsFor(b:Structure){return b.side==='player'?jobFor(this.config(),b):undefined;}
  protected opponentHousehold(b:Structure){const s=this.state();return b.side==='player'?undefined:s?.factions?.bots[b.side]?.local?.civic?.homes[b.id]??s?.opponentLocal?.civic?.homes[b.id];}
  protected visibleOpponentCarriers(){const s=this.state();const carriers=s?.factions?Object.entries(s.factions.bots).flatMap(([side,b])=>(b.local?.logistics.carriers??[]).map(p=>({...p,id:side+'-'+p.id}))):s?.opponentLocal?.logistics.carriers??[];return carriers.filter(p=>this.visiblePoint(p));}
  protected automaticSupply():boolean{return this.state()?.logistics?.automation==='automatic';}
  protected activeSupplyTrips():number{return this.state()?.logistics?.carriers.length??0;}
  protected automaticBlocked():number{return this.state()?.logistics?.carriers.filter(p=>p.stalled).length??0;}
  protected workersAt(b:Structure):number{return this.state()?.economy?.jobs[b.id]?.workers??0;}
  protected freeWorkers():number{const s=this.state();return s?workforce(s).free:0;}
  protected maintaining(b:Structure):boolean{return this.state()?.economy?.maintenance[b.id]?.paid!==false;}
  protected changeWorkers(b:Structure,delta:number):void{const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;if(this.writing()){this.queueInput(()=>this.changeWorkers(b,delta));return;}this.apply({kind:'workforce',seq:s.sequence+1,site:b.id,workers:this.workersAt(b)+delta});}
  protected priceFor(o:TradeOffer):number{const s=this.state();return s?marketPrice(this.config(),s,o):o.price;}
  protected supplierName(o:TradeOffer):string{return supplierLabel(this.config(),o);}
  protected routePlans(){return (this.config().logistics?.plans??[]).filter(p=>!this.state()?.logistics?.routes.some(r=>r.plan?.id===p.id));}
  protected startPlan(p:RoutePlan):void{const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;if(this.writing()){this.queueInput(()=>this.startPlan(p));return;}this.apply({kind:'itinerary',seq:s.sequence+1,plan:p.id});}
  protected idlePlanRoutes(){const l=this.state()?.logistics;return l?.routes.filter(r=>!!r.plan&&r.plan.x!==null&&r.plan.y!==null&&!l.carriers.some(p=>p.route===r.id))??[];}
  protected routePlanStops(r:DeliveryRoute):number{return this.config().logistics?.plans?.find(p=>p.id===r.plan?.id)?.stops.length??0;}
  protected totalNeed(b:Structure,n:number):number{return n*Math.max(1,this.household(b)?.residents??0);}
  protected tradeOffers(b:Structure):TradeOffer[]{return b.side==='player'?this.config().civic?.offers.filter(o=>o.market===b.type)??[]:[];}
  protected tradesLeft(o:TradeOffer):number{return o.lots-(this.state()?.civic?.trades[o.id]??0);}
  protected tradeStatus(b:Structure,o:TradeOffer):string{const s=this.state();return s?tradeReason(this.config(),s,o,b.id)??'':'';}
  protected tradeStatusLabel(b:Structure,o:TradeOffer):string{return ({supplier_stock:'Händler ohne Ware',supplier_storage:'Händlerlager voll',supplier_cash:'Händlerkasse',contract_done:'Erfüllt',wallet_full:'Kasse voll',storage_full:'Lager voll',insufficient:'Vorrat fehlt',unavailable:'Nicht bereit'} as Record<string,string>)[this.tradeStatus(b,o)]??'Tauschen';}
  protected executeTrade(b:Structure,o:TradeOffer):void{const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;if(this.writing()){this.queueInput(()=>this.executeTrade(b,o));return;}if(this.tradeStatus(b,o))return;this.apply({kind:'trade',seq:s.sequence+1,site:b.id,offer:o.id});}
  protected stockAmount(b:Structure,key:string):number{return this.state()?.logistics?.sites[b.id]?.stock[key]??0;}
  protected stockReserved(b:Structure,key:string):number{const l=this.state()?.logistics;return l?reservedInbound(l,b.id,key):0;}
  protected siteStatus(b:Structure):string{const s=this.state();return s?siteRecipeStatus(this.config(),s,b):'none';}
  protected recipeDuration(b:Structure):number{return this.config().buildings.find(d=>d.id===b.type)?.recipe?.duration_ticks??1;}
  protected recipeRemaining(b:Structure):number{return this.state()?.logistics?.sites[b.id]?.remaining??0;}
  protected siteName(id:string):string{const b=this.state()?.structures.find(b=>b.id===id);return b?this.name(b.type):id;}
  protected carrierSprite():string|null{const src=this.config().logistics?.carrier_sprite_asset_id;return src?this.content.assetUrl(this.context(),src):null;}
  protected toggleRoutes():void{this.managementOpen.set(false);this.operationsOpen.set(false);this.operationsWorkspace.set(false);this.diplomacyOpen.set(false);this.selectedAbility.set(null);this.researchOpen.set(false);this.shipping.set(null);this.routesOpen.update(v=>!v);}
  protected chooseShipment(b:Structure,key:string):void{
    if(b.side!=='player'||this.paused())return;
    this.shipping.set({source:b.id,resource_id:key,amount:1});this.notice.set('Ziellager antippen');
  }
  protected adjustShipment(delta:number):void{
    const ship=this.shipping(),b=this.selectedBuilding();if(!ship||!b)return;
    const max=this.storageFor(b).find(r=>r.resource_id===ship.resource_id)?.capacity??1;
    this.shipping.set({...ship,amount:Math.max(1,Math.min(max-(ship.reserve??0),ship.amount+delta))});
  }
  protected adjustReserve(delta:number):void{const ship=this.shipping(),b=this.selectedBuilding();if(!ship||!b)return;const max=this.storageFor(b).find(r=>r.resource_id===ship.resource_id)?.capacity??1;this.shipping.set({...ship,reserve:Math.max(0,Math.min(max-ship.amount,(ship.reserve??0)+delta))});}
  protected toggleFallback():void{const ship=this.shipping();if(ship)this.shipping.set({...ship,fallback:!ship.fallback});}
  protected clearShipment():void{this.shipping.set(null);this.notice.set('');}
  protected cancelRoute(route:DeliveryRoute):void{
    const s=this.state();if(!s||this.paused())return;
    if(this.writing()){this.queueInput(()=>this.cancelRoute(route));return;}
    this.apply({kind:'cancel_route',seq:s.sequence+1,route:route.id});
  }
  protected routeStatus(r:DeliveryRoute):string{
    const s=this.state();if(!s?.logistics)return '';
    return ({moving:'→',returning:'↶',blocked:'⏸',source:'◈',full:'▣',waiting:'◷',ready:'✓'})[logisticsRouteStatus(this.config(),s,r)];
  }
  protected routeStatusLabel(r:DeliveryRoute):string{
    const s=this.state();if(!s?.logistics)return '';
    return ({moving:'Unterwegs',returning:'Rückkehr',blocked:'Weg blockiert',source:'Ware fehlt',full:'Ziellager voll',waiting:'Träger wartet',ready:'Versandbereit'})[logisticsRouteStatus(this.config(),s,r)];
  }
  protected costs(type:string,kind:'building'|'unit'):string{
    const d=(kind==='building'?this.config().buildings:this.config().units).find(b=>b.id===type);
    return (d?.costs??[]).map(m=>m.amount+' '+(this.config().resources.find(r=>r.id===m.resource_id)?.label??'')).join(' · ')||'Gratis';
  }
  protected pointerTile(event:MouseEvent,p:Cell):void{if(event.detail===0)this.tap(p);}
  protected pointerEntity(event:MouseEvent,id:string):void{
    if(event.detail!==0)return;
    this.chooseEntity(id);
  }
  private chooseEntity(id:string):void{
    const s=this.state(),hit=s&&[...s.structures,...s.troops].find(e=>e.id===id);
    if(!s||!hit||!this.entityVisible(hit)||this.paused()||this.stage.isOpen())return;
    if(this.writing()){this.queueInput(()=>this.chooseEntity(id));return;}
    if(this.mobaConfig()){this.tap(hit);return;}
    if(this.escortPicking()){this.selectEscortTarget(s,hit);return;}
    if(this.rallyPicking()||this.buildKind()||this.demolishPaint()||this.grouping()||this.boarding()||this.editingRoute()||this.terrainAction()||(this.upperLayer()&&this.entity()&&'targetX' in this.entity()!)){this.tap(hit);return;}
    this.targetEntity(s,hit);
  }
  private queueInput(run:()=>void):void{
    // One explicit input while a short local journal write is in flight.
    // Never replay it against a different selection or after pause/failure.
    this.queuedInput={run,selected:this.selected(),build:this.buildKind(),group:this.group().join(',')};
  }
  private flushInput():void{
    const pending=this.queuedInput;this.queuedInput=null;
    if(pending&&!this.paused()&&!this.stage.isOpen()&&!this.fault()&&
      pending.group===this.group().join(',')&&pending.selected===this.selected()&&pending.build===this.buildKind()&&(!pending.selected||!!this.entity()))pending.run();
  }
  private targetEntity(s:StrategyState,hit:Troop|Structure):void{
    if(this.tryAreaAbility(s,hit))return;
    const ability=this.selectedAbility(),unit=this.selectedTroop();
    if(ability&&unit){if(this.abilityTarget(hit)){this.apply({kind:'ability',seq:s.sequence+1,troop:unit.id,type:ability,target:hit.id});this.selectedAbility.set(null);}else this.notice.set('Ziel nicht erreichbar');return;}
    const shipping=this.shipping();
    if(shipping){
      if(!('ready' in hit)||hit.side!=='player'||hit.id===shipping.source||!this.storageFor(hit).some(r=>r.resource_id===shipping.resource_id&&r.capacity>=shipping.amount)){this.notice.set('Passendes Ziellager wählen');return;}
      const alternatives=shipping.fallback?s.structures.filter(b=>b.side==='player'&&b.id!==shipping.source&&b.id!==hit.id&&b.ready<=s.tick&&this.storageFor(b).some(r=>r.resource_id===shipping.resource_id&&r.capacity>=shipping.amount)).sort((a,b)=>Math.abs(a.x-hit.x)+Math.abs(a.y-hit.y)-Math.abs(b.x-hit.x)-Math.abs(b.y-hit.y)||a.id.localeCompare(b.id)).slice(0,3).map(b=>b.id):[];this.apply({kind:'route',seq:s.sequence+1,source:shipping.source,resource_id:shipping.resource_id,amount:shipping.amount,target:hit.id,...(shipping.reserve?{reserve:shipping.reserve}:{}),...(alternatives.length?{fallbacks:alternatives}:{})});return;
    }
    const selected=this.entity();
    if(selected&&'targetX' in selected&&selected.side==='player'&&hostile(s,selected.side,hit.side)){
      const point=approachTarget(this.config(),s,selected as Troop,hit);
      if(!point){this.notice.set('Kein freier Weg zum Gegner.');return;}
      if(point.x===selected.x&&point.y===selected.y&&(!this.config().terrain||(point.level??0)===(selected.level??0))&&selected.targetX===selected.x&&selected.targetY===selected.y){this.markOrder(point);return;}
      this.apply({kind:'move',seq:s.sequence+1,troop:selected.id,...point});return;
    }
    this.select(hit.id);
  }
  protected overview():void{this.camera.set({zoom:1,x:0,y:0});}
  protected openLargeView():void{
    const c=this.config(),map=this.board().nativeElement,base=c.starting_buildings.find(b=>b.id===c.protect),tile=Math.min(map.offsetWidth/c.columns,map.offsetHeight/c.rows);
    if(!base||tile<=0)return;const zoom=Math.min(LARGE_ZOOM,Math.max(1,36/tile));
    this.camera.set(this.constrain(zoom,(c.columns/2-base.x-.5)*map.offsetWidth/c.columns*zoom,(c.rows/2-base.y-.5)*map.offsetHeight/c.rows*zoom));
  }

  protected zoomBy(factor:number):void{
    const rect=this.viewport().nativeElement.getBoundingClientRect();
    this.zoomCamera(factor,{x:rect.width/2,y:rect.height/2});
  }
  private constrain(zoom:number,x:number,y:number):{zoom:number;x:number;y:number}{
    const view=this.viewport().nativeElement.getBoundingClientRect(),map=this.board().nativeElement;
    const maxX=Math.max(0,(map.offsetWidth*zoom-view.width)/2),maxY=Math.max(0,(map.offsetHeight*zoom-view.height)/2);
    return {zoom,x:Math.round(Math.max(-maxX,Math.min(maxX,x))),y:Math.round(Math.max(-maxY,Math.min(maxY,y)))};
  }
  private shiftCamera(dx:number,dy:number):void{
    const c=this.camera();this.camera.set(this.constrain(c.zoom,c.x+dx,c.y+dy));
  }
  private zoomCamera(factor:number,anchor:Cell):void{
    const c=this.camera(),view=this.viewport().nativeElement.getBoundingClientRect(),zoom=Math.max(1,Math.min(this.largeMap()?LARGE_ZOOM:3,c.zoom*factor)),d=zoom/c.zoom;
    const offset=anchoredOffset(c,{x:anchor.x-view.width/2,y:anchor.y-view.height/2},d);
    this.camera.set(this.constrain(zoom,offset.x,offset.y));
  }
  private saveView():void{
    const s=this.state();if(s&&s.phase==='active'&&!this.writing()&&!this.fault())void this.save(s,true);
  }
  private flush():void{if(this.direct())this.externalFlush()?.();else this.run?.flushInteraction();}
  protected menu():void{if(this.sharedStage){this.stage.isOpen.set(true);return;}this.paused.set(true);this.saveView();this.flush();}
  protected endRound():void{const s=this.state();if(!s||!this.turnBased()||this.writing()||this.paused()||this.fault()||this.stage.isOpen())return;const batch=collectProjectileBatch(s),next=nextWorldRound(this.config(),s,batch.observe);if(next!==s)void this.save(next,false,batch.finish(next));}
  protected toggle():void{if(this.state()?.phase==='active'&&!this.fault()){this.paused.update(v=>!v);if(this.paused()){this.saveView();this.flush();}this.notice.set('');}}
  protected retrySave():void{if(this.pending&&!this.writing())void this.save(this.pending);}
  protected retry():void{
    if(this.direct()||this.writing()||!['lost','draw'].includes(this.state()?.phase??'active'))return;
    this.paused.set(true);this.selected.set(null);this.buildKind.set(null);this.cancelLine();this.grouping.set(false);this.group.set([]);this.controlGroups.set({});this.brushMode.set(false);this.clearTools();
    void this.save(initialStrategy(this.config(),this.campaign()));
  }
  protected done():void{if(this.state()?.phase==='won'&&!this.writing()&&!this.completed){this.completed=true;this.finish?.({kind:'story'});}}
  private markOrder(cell:Cell):void{
    if(this.markerTimer!==null)clearTimeout(this.markerTimer);
    this.orderMarker.set(cell);
    this.markerTimer=setTimeout(()=>{this.orderMarker.set(null);this.markerTimer=null;},850);
  }
  /** Shell disclosure only: game input, selection and camera stay unchanged. */
  private compactShell():boolean{return this.doc.defaultView?.matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1024px), (pointer: coarse) and (max-height: 650px)').matches??false;}
  protected shellPanel(panel:'management'|'operations'|'diplomacy'|'research'|'routes'):void{
    const current={management:this.managementOpen(),operations:this.operationsOpen(),diplomacy:this.diplomacyOpen(),research:this.researchOpen(),routes:this.routesOpen()}[panel];
    const disclosure=shellDisclosure(this.compactShell(),current,this.shellDrawerOpen());
    if(disclosure.togglePanel){
      switch(panel){case 'management':this.toggleManagement();break;case 'operations':this.toggleOperations();break;case 'diplomacy':this.toggleDiplomacy();break;case 'research':this.toggleResearch();break;case 'routes':this.toggleRoutes();break;}
    }
    this.shellToolsOpen.set(false);this.shellDrawerOpen.set(disclosure.drawerOpen);
  }
  protected closeShellDrawer():void{if(this.operationsWorkspace())return;this.shellDrawerOpen.set(false);this.shellToolsOpen.set(false);}
  protected shellActionDrawer(build:boolean):void{
    const auxiliary=this.managementOpen()||this.operationsOpen()||this.diplomacyOpen()||this.researchOpen()||this.routesOpen();
    const switching=auxiliary||(build&&(this.selected()!==null||this.group().length>0));
    if(this.shellDrawerOpen()&&!switching){this.closeShellDrawer();return;}
    this.managementOpen.set(false);this.operationsOpen.set(false);this.operationsWorkspace.set(false);this.diplomacyOpen.set(false);this.researchOpen.set(false);this.routesOpen.set(false);
    this.shellToolsOpen.set(false);if(build&&(this.selected()!==null||this.group().length>0))this.clearSelection();this.shellDrawerOpen.set(true);
  }
  protected closeDrawerForPlacement():void{if(this.compactShell()&&this.buildKind()&&!this.researchOpen())this.closeShellDrawer();}
  protected toggleManagement():void{this.operationsOpen.set(false);this.operationsWorkspace.set(false);this.researchOpen.set(false);this.routesOpen.set(false);this.diplomacyOpen.set(false);this.shipping.set(null);this.managementOpen.update(v=>!v);}
  protected toggleOperations():void{this.managementOpen.set(false);this.researchOpen.set(false);this.routesOpen.set(false);this.diplomacyOpen.set(false);this.shipping.set(null);this.operationsOpen.update(v=>!v);if(!this.operationsOpen())this.operationsWorkspace.set(false);}
  protected managementOrder(order:ManagementOrder):void{const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;if(this.writing()){this.queueInput(()=>this.managementOrder(order));return;}this.apply({...order,seq:s.sequence+1});}
  protected projectCatalog(){return this.run?.projects()??{};}
  protected operationAction(action:OpsAction):void{const s=this.state();if(!s||this.paused()||this.stage.isOpen())return;if(this.writing()){this.queueInput(()=>this.operationAction(action));return;}if(action.type==='product_import'){
      const source=this.projectCatalog()[action.slot];
      if(!source||source.revision!==action.revision||source.result!==action.result){this.notice.set('Projekt wurde geändert. Bitte erneut auswählen.');return;}
    }this.apply({kind:'operations',seq:s.sequence+1,action});}
  protected operationFocus(id:string):void {const b=this.state()?.structures.find(b=>b.id===id);if(b){this.selected.set(id);this.markOrder(b);}}
  protected operationsStaffSprite(id:string):string|null {const a=this.config().operations?.staff?.find(w=>w.id===id)?.sprite_asset_id;return a?this.content.assetUrl(this.context(),a):null;}
  protected operationsVehiclePoint(vehicle:OpsVehicleRun,offset=0):Cell{const s=this.state();return s?transportPose(this.config(),s,vehicle,offset):vehicle;}
  protected operationsCarriageSprite(id:string,index:number):string|null{const a=this.config().operations?.vehicles?.find(v=>v.id===id)?.carriages?.[index]?.sprite_asset_id;return a?this.content.assetUrl(this.context(),a):null;}
  protected operationsVehicleSprite(id:string):string|null {const a=this.config().operations?.vehicles?.find(v=>v.id===id)?.sprite_asset_id;return a?this.content.assetUrl(this.context(),a):null;}
  private apply(cmd:Command):void{
    const s=this.state();if(!s||this.writing()||this.paused()||this.stage.isOpen()||this.fault())return;
    const result=command(this.config(),s,cmd);
    if(!result.ok){this.notice.set(({turn_budget:'Keine Aktionen übrig. Runde beenden.',terrain:'Hier ist kein Baugrund.',rotation:'Drehung nicht verfügbar.',protected:'Dieser Standort ist fest eingeplant.',active_reservation:'Auftrag zuerst abschließen.',stock_reserved:'Lager oder Lieferung noch belegt.',people_present:'Personen oder Fahrzeuge befinden sich hier.',occupied:'Feld belegt.',insufficient:'Vorrat fehlt.',route:'Kein freier Weg.',unavailable:'Gebäude noch nicht bereit.',limit:'Einheitenlimit erreicht.',workforce:'Keine freien Arbeitskräfte.',research_locked:'Forschung fehlt.',facility:'Forschungsgebäude fehlt.',queue:'Warteschlange voll.',already:'Schon eingereiht.',excluded:'Forschungszweig ausgeschlossen.',era:'Epoche fehlt.',cooldown:'Noch nicht bereit.',casting:'Fähigkeit wird vorbereitet.',moving:'Zum Wirken anhalten.',range:'Ziel außer Reichweite.',target:'Falsches Ziel.'} as Record<string,string>)[result.reason]??'Befehl nicht möglich.');return;}
    if(cmd.kind!=='moba_direction')pulseHaptic(12,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
    this.notice.set('');if(cmd.kind==='escort')this.escortPicking.set(null);if(cmd.kind==='disband'){this.clearSelection();this.closeShellDrawer();}if(cmd.kind==='building_rally')this.rallyPicking.set(null);if(cmd.kind==='building_demolish'||cmd.kind==='building_demolish_batch'){this.selected.set(null);this.clearTools();}if(cmd.kind==='route'){this.shipping.set(null);this.routesOpen.set(true);}if(cmd.kind==='move'||cmd.kind==='build')this.markOrder(cmd);if(cmd.kind==='build'||cmd.kind==='fortify'){this.buildKind.set(null);this.cancelLine();}if(cmd.kind==='build_batch'){this.paintStroke.set([]);this.cancelLine();}if(cmd.kind==='formation'){this.brushMode.set(false);this.markOrder(cmd);}if(cmd.kind==='waypoints'){this.editingRoute.set(false);this.plannedRoute.set([]);}if(cmd.kind==='embark')this.notice.set('An Bord.');if(cmd.kind==='terrain_action'){this.markOrder(cmd);this.terrainAction.set(null);}
    void this.save(result.state,false,undefined,cmd.kind==='build'||cmd.kind==='build_batch'||cmd.kind==='fortify');
  }
  private async save(next:StrategyState,forceNotify=false,projectileBatch?:ProjectileBatch,buildFeedback=false):Promise<void>{
    if(this.writing()||this.destroyed)return;
    next={...next,view:{...this.camera(),selected:this.selected(),build:this.buildKind(),research_open:this.researchOpen(),routes_open:this.routesOpen(),selected_tech:this.selectedTech(),selection:[...this.group()],groups:this.controlGroups()}};
    const encoded=JSON.stringify(next);
    if(!readStrategySnapshot(encoded,this.config())){this.paused.set(true);this.fault.set('Dieser Stand konnte nicht sicher gelesen werden.');return;}
    this.writing.set(true);this.pending=next;this.canRetry.set(true);
    // Strict local journal every displayed batch; server sync at most every two seconds plus commands and final state.
    const notify=forceNotify||next.phase!=='active'||next.tick===0||next.sequence!==this.state()?.sequence||performance.now()-this.lastSync>=2000;
    const callback=this.externalCommit();
    const previous=this.state();
    const saved=this.direct()?await callback?.(encoded,notify,previous?previous.tick+previous.sequence:0)===true:await this.run?.commitInteraction({strategyState:encoded},notify)===true;
    if(saved&&this.direct())this.lastExternal=this.externalState();
    if(saved&&notify)this.lastSync=performance.now();
    if(saved&&this.doc.hidden)this.flush();
    if(this.destroyed)return;
    this.writing.set(false);
    if(saved){
      if(buildFeedback)this.sound.play('build');
      const previous=this.state();
      if(previous&&next.tick!==previous.tick){
        const goal=this.config().goal;
        const delivered=goal.kind==='delivery'&&(next.logistics?.delivered[goal.destination!]?.[goal.resource!]??0)>(previous.logistics?.delivered[goal.destination!]?.[goal.resource!]??0);
        const researched=(next.research?.completed.length??0)>(previous.research?.completed.length??0);
        if(delivered||researched){this.sound.play('collect');pulseHaptic(researched?22:18,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);}
        const prior=[...previous.structures,...previous.troops],now=[...next.structures,...next.troops];
        const damaged=prior.filter(e=>(now.find(n=>n.id===e.id)?.hp??0)<e.hp);
        this.hits.set(new Set(damaged.map(e=>e.id)));
        const targets=new Set(projectileBatch?.shots.filter(b=>b.arrives>previous.tick&&b.arrives<=next.tick).map(b=>b.target));
        this.otherImpacts.set(damaged.filter(e=>!targets.has(e.id)).map(e=>({x:e.x,y:e.y,id:e.id+':'+next.tick})));
        if(next.phase!==previous.phase)pulseHaptic(32,this.inputMode.mode()==='gamepad'?this.inputMode.gamepad():undefined);
      }
      if(previous&&this.config().units.some(u=>!!unitFrames(this.config(),u.id)))this.poses.set(updatePoses(this.config(),previous,next,this.poses(),this.poseClock(),projectileBatch?.shots??[],u=>canSee(this.config(),previous,'player',u),u=>this.troopSize(u)));
      this.state.set(next);
      // Only after a successful authoritative journal commit. The same saved area
      // command is not replayed for audiovisual side effects on resume/retry.
      const last=next.history.at(-1) as unknown as ({kind:string;seq:number;type:string;x:number;y:number;troop:string}|undefined);
      if(previous&&last?.kind==='ability_area'&&next.sequence>previous.sequence){
        const troop=previous.troops.find(u=>u.id===last.troop),ability=this.config().development?.abilities?.find(a=>a.id===last.type&&a.unit===troop?.type) as (AbilityDef & {area_radius?:number;visual?:AbilityAreaVisual})|undefined;
        if(ability?.area_radius&&this.visiblePoint({x:last.x,y:last.y}))this.projectiles.castArea(String(last.seq),{x:last.x,y:last.y},{...(ability.visual??{style:'ring'}),radius:ability.area_radius},ability.visual?.sound_asset_id);
      }
      if(projectileBatch&&!this.paused()&&!this.stage.isOpen())this.projectiles.play(projectileBatch);else if(next.tick===0)this.projectiles.reset();this.pending=null;this.canRetry.set(false);this.fault.set('');if(this.paused()||this.stage.isOpen()||this.doc.hidden)this.neutralMobaWhilePaused();else this.flushInput();
    }
    else{this.queuedInput=null;this.paused.set(true);this.fault.set('Speichern fehlgeschlagen. Letzter sicherer Stand bleibt erhalten.');}
  }
}
