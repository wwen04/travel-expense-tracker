import { describe, expect, it } from 'vitest';
import { comparePastTrips, comparePlannedTrips, deriveTripStatus } from '../status';

describe('deriveTripStatus', () => {
  const today = '2026-12-20';

  it('handles start + end present across planned, ongoing (inclusive), and done', () => {
    expect(deriveTripStatus({ startDate: '2026-12-21', endDate: '2026-12-25' }, today)).toBe(
      'planned',
    );
    expect(deriveTripStatus({ startDate: '2026-12-20', endDate: '2026-12-25' }, today)).toBe(
      'ongoing',
    );
    expect(deriveTripStatus({ startDate: '2026-12-18', endDate: '2026-12-22' }, today)).toBe(
      'ongoing',
    );
    expect(deriveTripStatus({ startDate: '2026-12-15', endDate: '2026-12-20' }, today)).toBe(
      'ongoing',
    );
    expect(deriveTripStatus({ startDate: '2026-12-15', endDate: '2026-12-19' }, today)).toBe(
      'done',
    );
  });

  it('handles start present with no end date', () => {
    expect(deriveTripStatus({ startDate: '2026-12-21' }, today)).toBe('planned');
    expect(deriveTripStatus({ startDate: '2026-12-20' }, today)).toBe('ongoing');
    expect(deriveTripStatus({ startDate: '2026-12-18' }, today)).toBe('ongoing');
  });

  it('handles end present with no start date', () => {
    expect(deriveTripStatus({ endDate: '2026-12-25' }, today)).toBe('planned');
    expect(deriveTripStatus({ endDate: '2026-12-20' }, today)).toBe('planned');
    expect(deriveTripStatus({ endDate: '2026-12-19' }, today)).toBe('done');
  });

  it('returns planned when neither start nor end date is set', () => {
    expect(deriveTripStatus({}, today)).toBe('planned');
  });
});

describe('comparePlannedTrips', () => {
  it('orders trips ascending by startDate and pushes missing-startDate trips to the bottom', () => {
    const trips = [
      { id: 'tbd-old', createdAt: 100, updatedAt: 100 },
      { id: 'nov', startDate: '2027-11-10', endDate: '2027-11-18', createdAt: 500, updatedAt: 500 },
      { id: 'end-only', endDate: '2027-02-15', createdAt: 200, updatedAt: 200 },
      { id: 'mar-late-end', startDate: '2027-03-04', endDate: '2027-03-12', createdAt: 300, updatedAt: 300 },
      { id: 'mar-early-end', startDate: '2027-03-04', endDate: '2027-03-08', createdAt: 150, updatedAt: 150 },
      { id: 'tbd-new', createdAt: 600, updatedAt: 600 },
    ];

    const ordered = [...trips].sort(comparePlannedTrips).map((t) => t.id);
    expect(ordered).toEqual([
      'mar-early-end',
      'mar-late-end',
      'nov',
      'end-only',
      'tbd-new',
      'tbd-old',
    ]);
  });
});

describe('comparePastTrips', () => {
  it('orders past trips descending by endDate (most recent first) regardless of startDate or createdAt', () => {
    const trips = [
      { id: 'may', startDate: '2026-05-01', endDate: '2026-05-04', createdAt: 900, updatedAt: 900 },
      { id: 'aug-long', startDate: '2026-07-25', endDate: '2026-08-10', createdAt: 100, updatedAt: 100 },
      { id: 'aug-short', startDate: '2026-08-01', endDate: '2026-08-06', createdAt: 500, updatedAt: 500 },
      { id: 'aug-same-end-later-start', startDate: '2026-08-05', endDate: '2026-08-10', createdAt: 50, updatedAt: 50 },
    ];

    const ordered = [...trips].sort(comparePastTrips).map((t) => t.id);
    expect(ordered).toEqual([
      'aug-same-end-later-start',
      'aug-long',
      'aug-short',
      'may',
    ]);
  });
});
