import { describe, expect, it } from 'vitest';
import { deriveTripStatus } from '../status';

describe('deriveTripStatus', () => {
  const today = '2026-12-20';

  it('returns planned when no dates are set or startDate is in the future', () => {
    expect(deriveTripStatus({}, today)).toBe('planned');
    expect(deriveTripStatus({ startDate: '2027-04-10', endDate: '2027-04-18' }, today)).toBe(
      'planned',
    );
  });

  it('returns ongoing on startDate, between dates, and on endDate', () => {
    expect(deriveTripStatus({ startDate: '2026-12-20', endDate: '2026-12-25' }, today)).toBe(
      'ongoing',
    );
    expect(deriveTripStatus({ startDate: '2026-12-18', endDate: '2026-12-22' }, today)).toBe(
      'ongoing',
    );
    expect(deriveTripStatus({ startDate: '2026-12-15', endDate: '2026-12-20' }, today)).toBe(
      'ongoing',
    );
    expect(deriveTripStatus({ startDate: '2026-12-18' }, today)).toBe('ongoing');
  });

  it('returns done when endDate is before today', () => {
    expect(deriveTripStatus({ startDate: '2026-08-08', endDate: '2026-08-12' }, today)).toBe(
      'done',
    );
  });

  it('respects manual statusOverride regardless of dates', () => {
    expect(
      deriveTripStatus(
        { startDate: '2026-08-08', endDate: '2026-08-12', statusOverride: 'ongoing' },
        today,
      ),
    ).toBe('ongoing');
    expect(
      deriveTripStatus(
        { startDate: '2026-12-18', endDate: '2026-12-22', statusOverride: 'done' },
        today,
      ),
    ).toBe('done');
  });
});
