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
