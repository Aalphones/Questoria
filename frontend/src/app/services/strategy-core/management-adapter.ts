import type {ManagementAdapter} from './management';
import {
  availableStaffForService,reserveStaffForService,releaseStaffForService,staffReservationReady,opsUtilityReady,
  reserveInteriorForService,releaseInteriorForService,reserveRideForService,rideStatus,releaseRideForService,
} from './operations';

/** All service reservations are actual operations reservations, not parallel counters. */
export const managementAdapter:ManagementAdapter={
  availability:availableStaffForService,
  reserve:reserveStaffForService,
  release:releaseStaffForService,
  staffReady:staffReservationReady,
  utilityReady:opsUtilityReady,
  seatReserve:reserveInteriorForService,
  seatRelease:releaseInteriorForService,
  rideReserve:reserveRideForService,
  rideStatus,
  rideRelease:releaseRideForService,
};
