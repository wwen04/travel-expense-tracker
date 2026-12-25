import type { ISODate, Trip, TripStatus } from './types';

/**
 * Derives trip status purely from start/end dates relative to today:
 * - endDate < today => 'done' (Past)
 * - No startDate, or today < startDate => 'planned'
 * - Otherwise (startDate <= today <= endDate, or startDate <= today with no endDate) => 'ongoing'
 */
export function deriveTripStatus(
  trip: Pick<Trip, 'startDate' | 'endDate'>,
  todayISO: ISODate,
): TripStatus {
  const { startDate, endDate } = trip;
  if (endDate && todayISO > endDate) {
    return 'done';
  }
  if (!startDate || todayISO < startDate) {
    return 'planned';
  }
  return 'ongoing';
}

type SortableTrip = Pick<Trip, 'startDate' | 'endDate' | 'createdAt' | 'updatedAt'>;

/**
 * Chronological comparator for Ongoing & Upcoming trips on the Planned tab:
 * - Trips with a startDate come first, sorted ascending (closest to today at top).
 * - Trips without a startDate (Dates TBD / endDate-only) sort to the bottom,
 *   with endDate-only trips ordered ascending by endDate before completely undated trips.
 * - Tie-breakers: earlier endDate first (open-ended last), then newer createdAt.
 */
export function comparePlannedTrips(a: SortableTrip, b: SortableTrip): number {
  const aHasStart = Boolean(a.startDate);
  const bHasStart = Boolean(b.startDate);
  if (aHasStart !== bHasStart) {
    return aHasStart ? -1 : 1;
  }
  if (a.startDate && b.startDate && a.startDate !== b.startDate) {
    return a.startDate < b.startDate ? -1 : 1;
  }

  const aHasEnd = Boolean(a.endDate);
  const bHasEnd = Boolean(b.endDate);
  if (aHasEnd !== bHasEnd) {
    return aHasEnd ? -1 : 1;
  }
  if (a.endDate && b.endDate && a.endDate !== b.endDate) {
    return a.endDate < b.endDate ? -1 : 1;
  }

  return b.createdAt - a.createdAt;
}

/**
 * Chronological comparator for Past (done) trips:
 * - Every 'done' trip is guaranteed by deriveTripStatus to have an endDate < today.
 * - Sorted descending by endDate (most recently finished trip at top).
 * - Defensive fallback puts any missing endDate last.
 * - Tie-breakers: later startDate first, then newer createdAt.
 */
export function comparePastTrips(a: SortableTrip, b: SortableTrip): number {
  const aHasEnd = Boolean(a.endDate);
  const bHasEnd = Boolean(b.endDate);
  if (aHasEnd !== bHasEnd) {
    return aHasEnd ? -1 : 1;
  }
  if (a.endDate && b.endDate && a.endDate !== b.endDate) {
    return a.endDate > b.endDate ? -1 : 1;
  }

  const aHasStart = Boolean(a.startDate);
  const bHasStart = Boolean(b.startDate);
  if (aHasStart !== bHasStart) {
    return aHasStart ? -1 : 1;
  }
  if (a.startDate && b.startDate && a.startDate !== b.startDate) {
    return a.startDate > b.startDate ? -1 : 1;
  }

  return b.createdAt - a.createdAt;
}
