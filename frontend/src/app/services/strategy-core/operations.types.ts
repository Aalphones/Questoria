import type {Material} from '../../models/economy.types';
import type {Cell} from './grid';
import type {BoardConfig} from '../../features/events/assembly/assembly.rules';

export interface OpsRole {id:string;label:string}
export interface OpsShift {start:number;end:number;breaks?:{start:number;end:number}[]}
export interface OpsStaff {id:string;label:string;role:string;qualifications?:string[];home:string;shifts:OpsShift[];wage?:number;pay_ticks?:number;move_ticks?:number;max_fatigue?:number;sprite_asset_id?:string}
export interface OpsTraining {qualification:string;duration_ticks:number;cost:number;roles?:string[]}
export interface OpsNeed {role:string;count:number;qualification?:string}
export interface OpsHandover {owner:string;site:string;outgoing:string[];incoming:string[];remaining:number}
export interface OpsTask {id:string;label:string;site:string;source?:string;release_tick:number;deadline_tick?:number;priority:number;duration_ticks:number;requires?:string[];staff:OpsNeed[];materials?:Material[];vehicle?:string;auto?:boolean;utility?:boolean;replace_staff?:boolean;escalate_after_ticks?:number;escalated_priority?:number}
export interface OpsCalendar {id:string;label:string;site:string;start_tick:number;repeat_ticks?:number;occurrences?:number;setup_ticks:number;open_ticks:number;teardown_ticks:number;followup_ticks?:number;lead_ticks?:number;requires?:string[];buffer_ticks?:number;fixed?:boolean;staff?:OpsNeed[];materials?:Material[];budget?:number;replace_staff?:boolean}
export interface OpsUtilityNode {id:string;building:string;medium:string;production?:number;demand?:number;priority?:number;storage?:number;initial?:number;required?:boolean}
export interface OpsUtilityLink {id:string;from:string;to:string;capacity:number;bidirectional?:boolean;enabled?:boolean}
export interface OpsSite {id:string;label:string;buildings:string[];rent?:number;rent_ticks?:number;demand?:number;budget?:number}
export interface OpsSegment {speed_ticks?:number;clearance_ticks?:number;max_grade?:number;rail?:boolean}
export interface OpsRoute {id:string;label:string;stations:string[];circular?:boolean;dwell_ticks:number;departure_ticks:number;scheduled?:boolean;segments?:OpsSegment[];waypoints?:Cell[][];cargo?:{source:string;target:string;resource_id:string;amount:number}[]}
export interface OpsVehicle {id:string;label:string;route?:string;home:string;capacity:number;move_ticks:number;maintenance_after?:number;maintenance_ticks?:number;sprite_asset_id?:string;departure_offset_ticks?:number;carriages?:{capacity:number;sprite_asset_id?:string}[]}
export interface OpsFloor {id:string;columns:number;rows:number;entry:Cell[];walls?:Cell[];doors?:Cell[];surface_asset_id?:string}
export interface OpsStair {from:{floor:string;cell:Cell};to:{floor:string;cell:Cell}}
export interface OpsFurniture {id:string;label:string;width:number;height:number;capacity:number;access:'north'|'east'|'south'|'west';costs?:Material[];clean_ticks?:number;utility?:boolean;sprite_asset_id?:string}
export interface OpsPlacement extends Cell {id:string;type:string;floor:string;rotation:0|90|180|270;group?:string}
export interface OpsInterior {building:string;floors:OpsFloor[];stairs?:OpsStair[];furniture:OpsFurniture[];initial:OpsPlacement[]}
export interface OpsProduct {id:string;label:string;site:string;board:BoardConfig;project_slot?:string;ingredients:{part:string;resource_id:string;amount:number;cost:number}[];output:{resource_id:string;amount:number};duration_ticks:number;staff?:OpsNeed[];replace_staff?:boolean;price:number;price_limit?:number;currency?:string}
export interface OpsBranchPolicy {id:string;site:string;label:string;every_ticks:number;budget:number;staff?:{building:string;role:string;count:number;priority:number;cost:number;qualification?:string}[];inventory?:{source:string;target:string;resource_id:string;minimum:number;reserve:number;batch:number;priority:number;cost:number}[];purchases?:{building:string;offer:string;minimum:number;max_price:number;priority:number}[]}
export interface OpsBranchRun {next:number;spent:number;staffMoves:number;orders:number;purchases:number;reason:string|null}
export interface OperationsConfig {
  calendar_plan?:boolean;handover_ticks?:number;branches?:OpsBranchPolicy[];day_ticks?:number;currency?:string;roles?:OpsRole[];qualifications?:string[];training?:OpsTraining[];staff?:OpsStaff[];tasks?:OpsTask[];
  calendar?:OpsCalendar[];utilities?:{nodes:OpsUtilityNode[];links:OpsUtilityLink[]};sites?:OpsSite[];
  routes?:OpsRoute[];vehicles?:OpsVehicle[];interiors?:OpsInterior[];products?:OpsProduct[];
}
export interface OpsWorker extends Cell {x:number;y:number;id:string;site:string;home:string;qualifications:string[];reservedBy:string|null;carriedBy:string|null;fatigue:number;paid:boolean;payDue:number;path:Cell[];nextMove:number;training:{qualification:string;remaining:number}|null}
export type OpsTaskPhase='pending'|'open'|'reserved'|'travel'|'onsite'|'work'|'blocked'|'done'|'cancelled';
export interface OpsTaskRun {id:string;phase:OpsTaskPhase;reason:string|null;workers:string[];vehicle:string|null;materials:Material[];remaining:number;path:Cell[];nextMove:number;completed:number|null;waitSince?:number;escalated?:boolean}
export type OpsEventPhase='scheduled'|'setup'|'open'|'teardown'|'followup'|'done'|'conflict'|'blocked'|'cancelled';
export interface OpsEventRun {id:string;occurrence:number;planned:number;phase:OpsEventPhase;actualStart:number|null;actualEnd:number|null;remaining:number;workers:string[];materials:Material[];reason:string|null;prepared?:boolean;completedRuns?:{occurrence:number;end:number}[]}
export interface OpsUtilityState {links:Record<string,boolean>;enabled:Record<string,boolean>;stored:Record<string,number>;supplied:Record<string,number>;flow:Record<string,number>}
export interface OpsRide {id:string;owner:string;route:string;from:string;to:string;passengers:string[];vehicle:string|null;state:'waiting'|'onboard'|'arrived'|'cancelled'}
export interface OpsCargo {source:string;target:string;resource_id:string;amount:number}
export interface OpsVehicleRun extends Cell {x:number;y:number;id:string;station:string;stationIndex:number;direction:1|-1;phase:'idle'|'dwell'|'moving'|'blocked'|'maintenance'|'reserved'|'returning';reservedBy:string|null;path:Cell[];nextMove:number;due:number;distance:number;cargo:OpsCargo[];rides:string[];reason:string|null;segment?:number;clearanceUntil?:number;track?:Cell[];trail?:Cell[]}
export interface OpsFurnitureRun extends OpsPlacement {uses:{owner:string;count:number}[];cleanUntil:number}
export interface OpsProductRevision {product:string;revision:number;result:string;materials:Material[];unitCost:number;price:number;source?:{slot:string;revision:number}}
export interface OpsProduction {id:string;product:string;revision:number;remaining:number;materials:Material[];price:number;state:'running'|'done'|'sold'|'cancelled';reason:string|null}
export interface OperationsState {
  handovers?:OpsHandover[];branches?:Record<string,OpsBranchRun>;
  workers:OpsWorker[];tasks:OpsTaskRun[];calendar:OpsEventRun[];utility:OpsUtilityState;vehicles:OpsVehicleRun[];rides:OpsRide[];
  furniture:Record<string,OpsFurnitureRun[]>;revision:OpsProductRevision[];production:OpsProduction[];expenses:Record<string,number>;sales:Record<string,number>;
  /** Bounded receipts distinguish unique authored/explicit actions from retries. */
  receipts:string[];drafts:Record<string,string>;nextId:number;
}
export type OpsAction=
  | {type:'dispatch';task:string;workers?:string[]}
  | {type:'cancel_task';task:string}
  | {type:'staff_site';worker:string;site:string}
  | {type:'train';worker:string;qualification:string}
  | {type:'calendar_delay';event:string;tick:number}
  | {type:'calendar_cancel';event:string}
  | {type:'utility_link';link:string;enabled:boolean}
  | {type:'utility_source';node:string;enabled:boolean}
  | {type:'vehicle_hold';vehicle:string;held:boolean}
  | {type:'furniture_place';building:string;part:string;floor:string;x:number;y:number;rotation:0|90|180|270}
  | {type:'furniture_move';building:string;part:string;floor:string;x:number;y:number;rotation:0|90|180|270}
  | {type:'furniture_remove';building:string;part:string}
  | {type:'product_draft';product:string;result:string}
  | {type:'product_revision';product:string;result:string;price:number}
  | {type:'product_import';product:string;slot:string;revision:number;result:string;price:number}
  | {type:'produce';product:string;revision:number}
  | {type:'cancel_production';id:string}
  | {type:'sell';id:string};
export interface OperationsCommand{kind:'operations';seq:number;action:OpsAction}
