import {vehicleCapacity} from '../../../services/strategy-core/operations.transport';
import {ChangeDetectionStrategy,Component,computed,inject,input,output,signal} from '@angular/core';
import type {AssemblyProject} from '../../../models/world-progress.types';
import {projectImportAction} from '../../../services/strategy-core/project-transfer';
import type {EventContext} from '../../../models/event-runtime.types';
import type {StrategyConfig,StrategyState} from '../../../services/strategy-core/simulation';
import type {OpsAction,OpsFurnitureRun,OpsInterior,OpsPlacement,OpsProduct} from '../../../services/strategy-core/operations.types';
import {furnitureArea,onShift,workerReady,validateInteriorLayout} from '../../../services/strategy-core/operations';
import {ContentService} from '../../../services/content.service';
import {Assembly,ASSEMBLY_EMBEDDED} from '../assembly/assembly';
import {type BoardConfig} from '../assembly/assembly.rules';
import type {Cell} from '../../../services/strategy-core/grid';

type Tab='staff'|'tasks'|'calendar'|'utility'|'transport'|'sites'|'interior'|'production';
@Component({selector:'qst-operations-panel',imports:[Assembly],providers:[{provide:ASSEMBLY_EMBEDDED,useValue:true}],
  templateUrl:'./operations-panel.html',styleUrl:'./operations-panel.scss',changeDetection:ChangeDetectionStrategy.OnPush})
export class OperationsPanel{
  readonly config=input.required<StrategyConfig>();
  readonly state=input.required<StrategyState>();
  readonly context=input.required<EventContext>();
  readonly disabled=input(false);
  readonly projects=input<Readonly<Record<string,AssemblyProject>>>({});
  readonly action=output<OpsAction>();readonly dismiss=output<void>();readonly focusMap=output<string>();readonly workspace=output<boolean>();
  private readonly content=inject(ContentService);
  protected readonly capacity=vehicleCapacity;
  protected readonly tab=signal<Tab>('tasks');
  protected readonly tabs=computed(()=>{const o=this.config().operations!;return [
    {id:'tasks' as const,icon:'⚑',label:'Einsatz',active:!!o.tasks?.length},{id:'staff' as const,icon:'♟',label:'Personal',active:!!o.staff?.length},
    {id:'calendar' as const,icon:'◷',label:'Kalender',active:!!o.calendar?.length},{id:'utility' as const,icon:'⚡',label:'Versorgung',active:!!o.utilities},
    {id:'transport' as const,icon:'⇄',label:'Fahrten',active:!!o.vehicles?.length},{id:'sites' as const,icon:'▣',label:'Filialen',active:!!o.sites?.length},
    {id:'interior' as const,icon:'▦',label:'Innenraum',active:!!o.interiors?.length},{id:'production' as const,icon:'⚒',label:'Produkte',active:!!o.products?.length},
  ].filter(x=>x.active);});
  protected readonly activeTab=computed(()=>this.tabs().some(x=>x.id===this.tab())?this.tab():this.tabs()[0]?.id??'tasks');
  protected readonly selectedSite=signal<string|null>(null);
  protected readonly staffSelected=signal<string|null>(null);
  protected readonly manualTask=signal<string|null>(null);
  protected readonly crew=signal<readonly string[]>([]);
  protected readonly interiorId=signal<string|null>(null);
  protected readonly floorId=signal<string|null>(null);
  protected readonly part=signal<string|null>(null);
  protected readonly furniture=signal<string|null>(null);
  protected readonly rotation=signal<OpsPlacement['rotation']>(0);
  protected readonly ghost=signal<Cell|null>(null);
  protected readonly editing=signal<string|null>(null);
  protected readonly price=signal(0);
  protected readonly op=computed(()=>this.state().operations!);
  protected readonly def=computed(()=>this.config().operations!);
  protected readonly roster=computed(()=>this.def().roles?.map(role=>{
    const people=this.op().workers.filter(w=>this.staffDef(w.id)?.role===role.id&&this.filtered(w.site));
    const need=(this.def().tasks??[]).filter(t=>this.filtered(t.site)&&this.op().tasks.some(run=>run.id===t.id&&!['done','cancelled','pending'].includes(run.phase))).flatMap(t=>t.staff)
      .filter(n=>n.role===role.id).reduce((n,x)=>n+x.count,0);
    const planned=people.filter(w=>onShift(this.config(),this.state(),w)).length;
    const present=people.filter(w=>workerReady(this.config(),this.state(),w)).length;
    return {role,need,planned,present,free:people.filter(w=>!w.reservedBy&&workerReady(this.config(),this.state(),w)).length};
  })??[]);
  protected readonly interior=computed<OpsInterior|undefined>(()=>this.def().interiors?.find(x=>x.building===this.interiorId())??this.def().interiors?.[0]);
  protected readonly floor=computed(()=>this.interior()?.floors.find(f=>f.id===this.floorId())??this.interior()?.floors[0]);
  protected readonly furnitureList=computed(()=>this.floor()?(this.op().furniture[this.interior()!.building]??[]).filter(p=>p.floor===this.floor()!.id):[]);
  protected readonly floorCells=computed(()=>{const f=this.floor();return f?Array.from({length:f.columns*f.rows},(_,i)=>({x:i%f.columns,y:Math.floor(i/f.columns)})):[];});
  protected readonly board=computed<BoardConfig|null>(()=>{
    const id=this.editing(),d=this.def().products?.find(p=>p.id===id);if(!d)return null;
    const restore=this.op().drafts[d.id]??this.op().revision.filter(r=>r.product===d.id).at(-1)?.result;
    return {...d.board,restore,allow_incomplete:false};
  });
  protected readonly product=computed(()=>this.def().products?.find(p=>p.id===this.editing()));
  protected setTab(tab:Tab):void{this.tab.set(tab);this.workspace.emit(tab==='interior'||tab==='production'&&!!this.editing());}
  protected leave():void{this.workspace.emit(false);this.dismiss.emit();}
  protected send(a:OpsAction):void{if(!this.disabled())this.action.emit(a);}
  protected label(site:string):string{const spawn=this.config().starting_buildings.find(b=>b.id===site);return this.config().buildings.find(b=>b.id===spawn?.type)?.label??site;}
  protected showCrew(task:string):void {this.manualTask.set(this.manualTask()===task?null:task);this.crew.set([]);}
  protected eligibleCrew(task:string){
    const definition=this.taskDef(task);if(!definition)return [];
    return this.op().workers.filter(w=>!w.reservedBy&&workerReady(this.config(),this.state(),w)&&definition.staff.some(need=>this.staffDef(w.id)?.role===need.role&&(!need.qualification||w.qualifications.includes(need.qualification))));
  }
  protected pickCrew(id:string):void {this.crew.update(rows=>rows.includes(id)?rows.filter(x=>x!==id):[...rows,id]);}
  protected crewNeed(id:string):number{return this.taskDef(id)?.staff.reduce((n,r)=>n+r.count,0)??0;}
  protected dispatchCrew(id:string):void{if(this.crew().length===this.crewNeed(id)){this.send({type:'dispatch',task:id,workers:[...this.crew()]});this.manualTask.set(null);this.crew.set([]);}}
  protected reasonLabel(reason:string):string{return ({dependency:'Vorgänger fehlt',staff:'Personal fehlt',staff_or_utility:'Personal/Versorgung',materials:'Material fehlt',materials_or_utility:'Material/Versorgung',utility:'Versorgung fehlt',vehicle:'Fahrzeug fehlt',route:'Weg gesperrt',deadline:'Frist',travel:'Anfahrt',rendezvous:'Treffpunkt',replacement:'Ersatz unterwegs',handover:'Schichtübergabe',prepared:'Vorlauf reserviert',budget:'Budget',full:'Lager voll',late:'Termin verspätet',buffer:'Pufferzeit',occupied:'Abschnitt belegt',access:'Zugang blockiert',door:'Tür blockiert',terrain:'Ungeeigneter Platz'} as Record<string,string>)[reason]??reason;}
  protected timePercent(tick:number):number{return Math.max(0,Math.min(100,tick/this.config().duration_ticks*100));}
  protected eventLength(id:string):number{const d=this.eventDef(id);return d?d.setup_ticks+d.open_ticks+d.teardown_ticks+(d.followup_ticks??0):0;}
  protected nameRole(id:string):string{return this.def().roles?.find(r=>r.id===id)?.label??id;}
  protected statusWorker(id:string):string{const w=this.op().workers.find(x=>x.id===id);return !w?'?':w.training?'✧':w.path.length?'→':!onShift(this.config(),this.state(),w)?'◷':!workerReady(this.config(),this.state(),w)?'!':w.reservedBy?'▣':'✓';}
  protected staffDef(id:string){return this.def().staff?.find(x=>x.id===id);}
  protected taskDef(id:string){return this.def().tasks?.find(x=>x.id===id);}
  protected eventDef(id:string){return this.def().calendar?.find(x=>x.id===id);}
  protected vehicleDef(id:string){return this.def().vehicles?.find(x=>x.id===id);}
  protected furnitureDef(type:string){return this.interior()?.furniture.find(x=>x.id===type);}
  protected cargoCount(id:string){return this.op().vehicles.find(v=>v.id===id)?.cargo.reduce((n,x)=>n+x.amount,0)??0;}
  protected workerLabel(id:string):string{return this.def().staff?.find(w=>w.id===id)?.label??id;}
  protected sprite(id:string|undefined):string|null{return id?this.content.assetUrl(this.context(),id):null;}
  protected seconds(ticks:number):number{return Math.max(0,Math.ceil(ticks/20));}
  protected phaseIcon(phase:string):string{return ({pending:'◷',open:'○',reserved:'▣',travel:'→',onsite:'⌖',work:'⚒',blocked:'!',done:'✓',cancelled:'×',scheduled:'◷',setup:'⚒',teardown:'↶',followup:'▣',conflict:'!',moving:'→',dwell:'◷',idle:'Ⅱ',maintenance:'⚒',running:'⚒',sold:'✓'} as Record<string,string>)[phase]??'•';}
  protected filtered(building:string):boolean{const site=this.selectedSite();return !site||this.def().sites?.find(x=>x.id===site)?.buildings.includes(building)===true;}
  protected selectSite(id:string):void {this.selectedSite.set(this.selectedSite()===id?null:id);const b=this.def().sites?.find(x=>x.id===id)?.buildings[0];if(b)this.focusMap.emit(b);}
  protected selectInterior(id:string):void {this.interiorId.set(id);this.floorId.set(null);this.furniture.set(null);this.part.set(null);this.ghost.set(null);}
  protected selectFloor(id:string):void {this.floorId.set(id);this.furniture.set(null);this.ghost.set(null);}
  protected setFurniture(p:OpsFurnitureRun):void{this.furniture.set(p.id);this.part.set(null);this.rotation.set(p.rotation);this.ghost.set(null);}
  protected choosePart(id:string):void{this.part.set(id);this.furniture.set(null);this.rotation.set(0);this.ghost.set(null);}
  protected turn():void {this.rotation.set(((this.rotation()+90)%360) as OpsPlacement['rotation']);}
  protected occupied(p:Cell):boolean{return this.furnitureList().some(row=>{const a=this.area(row);return p.x>=row.x&&p.x<row.x+a.columns&&p.y>=row.y&&p.y<row.y+a.rows;});}
  protected wall(p:Cell):boolean{return this.floor()?.walls?.some(x=>x.x===p.x&&x.y===p.y)??false;}
  protected door(p:Cell):boolean{return this.floor()?.doors?.some(x=>x.x===p.x&&x.y===p.y)||this.floor()?.entry.some(x=>x.x===p.x&&x.y===p.y)||false;}
  protected area(p:OpsFurnitureRun){return furnitureArea(p,this.interior()!.furniture.find(d=>d.id===p.type)!);}
  protected readonly preview=computed<OpsPlacement|null>(()=>{const f=this.floor(),i=this.interior(),point=this.ghost();if(!f||!i||!point)return null;const original=this.furnitureList().find(x=>x.id===this.furniture()),type=original?.type??this.part();return type?{id:original?.id??'preview',type,floor:f.id,x:point.x,y:point.y,rotation:this.rotation()}:null;});
  protected previewError=computed(()=>{const i=this.interior(),p=this.preview();if(!i||!p)return null;return validateInteriorLayout(i,[...(this.op().furniture[i.building]??[]).filter(x=>x.id!==this.furniture()),p]);});
  protected point(p:Cell):void{if(this.part()||this.furniture())this.ghost.set(p);}
  protected place():void{
    const i=this.interior(),p=this.preview();if(!i||!p||this.previewError())return;
    if(this.furniture())this.send({type:'furniture_move',building:i.building,part:this.furniture()!,floor:p.floor,x:p.x,y:p.y,rotation:p.rotation});
    else if(this.part())this.send({type:'furniture_place',building:i.building,part:this.part()!,floor:p.floor,x:p.x,y:p.y,rotation:p.rotation});
    this.ghost.set(null);this.part.set(null);this.furniture.set(null);
  }
  protected remove():void{const i=this.interior(),p=this.furniture();if(i&&p)this.send({type:'furniture_remove',building:i.building,part:p});this.furniture.set(null);}
  protected edit(p:OpsProduct):void{this.editing.set(p.id);this.price.set(p.price);this.workspace.emit(true);}
  protected closeComposer():void{this.editing.set(null);this.workspace.emit(false);}
  protected draft(result:string):void{const id=this.editing();if(id)this.send({type:'product_draft',product:id,result});this.closeComposer();}
  protected takeProduct(result:string):void{const id=this.editing();if(id)this.send({type:'product_revision',product:id,result,price:this.price()});this.closeComposer();}
  protected adjustPrice(delta:number):void{const p=this.product();if(p)this.price.update(x=>Math.max(0,Math.min(p.price_limit??p.price,x+delta)));}
  protected imported(p:OpsProduct){return projectImportAction(p,this.projects(),this.op().revision);}
  protected importProject(p:OpsProduct):void{const action=this.imported(p);if(action)this.send(action);}
  protected revisions(id:string){return this.op().revision.filter(r=>r.product===id);}
}