import { describe, expect, it } from 'vitest';
import { deriveTripStatus } from '../status';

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
