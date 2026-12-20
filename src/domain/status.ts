import type { ISODate, Trip, TripStatus } from './types';

/**
 * Derives trip status from its start/end dates unless manually overridden:
 * - No dates or startDate > today => 'planned'
 * - endDate < today => 'done'
 * - Otherwise (startDate <= today <= endDate, or startDate <= today with no endDate) => 'ongoing'
 */
export function deriveTripStatus(
  trip: Pick<Trip, 'startDate' | 'endDate' | 'statusOverride'>,
  todayISO: ISODate,
): TripStatus {
  if (trip.statusOverride) {
    return trip.statusOverride;
  }

  const { startDate, endDate } = trip;
  if (!startDate && !endDate) {
    return 'planned';
  }
  if (startDate && todayISO < startDate) {
    return 'planned';
  }
  if (endDate && todayISO > endDate) {
    return 'done';
  }
  return 'ongoing';
}
