import type {StrategyConfig,StrategyState} from './simulation';
import {cloneStrategyForOps} from './operations.shared';
import {handoverCrew} from './operations.staff';
import type {ManagementAdapter} from './management';
import {
  availableStaffForService,reserveStaffForService,releaseStaffForService,staffReservationReady,opsUtilityReady,
  reserveInteriorForService,releaseInteriorForService,reserveRideForService,rideStatus,releaseRideForService,
} from './operations';

/** All service reservations are actual operations reservations, not parallel counters. */
export const managementAdapter:ManagementAdapter&{handover:(c:StrategyConfig,s:StrategyState,site:string,role:string,owner:string)=>{state:StrategyState;ready:boolean}}={
  availability:availableStaffForService,
  reserve:reserveStaffForService,
  release:releaseStaffForService,
  staffReady:staffReservationReady,
  handover:(c,s,site,role,owner)=>{if(!c.operations?.handover_ticks||!s.operations)return {state:s,ready:staffReservationReady(c,s,owner,1)};const next=cloneStrategyForOps(s);return {state:next,ready:handoverCrew(c,next,site,[{role,count:1}],owner,true).ready};},
  utilityReady:opsUtilityReady,
  seatReserve:reserveInteriorForService,
  seatRelease:releaseInteriorForService,
  rideReserve:reserveRideForService,
  rideStatus,
  rideRelease:releaseRideForService,
};
