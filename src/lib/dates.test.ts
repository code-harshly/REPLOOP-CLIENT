import { shiftDateKey, toLocalDateKey } from './dates';

describe('toLocalDateKey', () => {
  it('formats a local date as YYYY-MM-DD', () => {
    expect(toLocalDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('zero-pads month and day', () => {
    expect(toLocalDateKey(new Date(2026, 8, 9))).toBe('2026-09-09');
  });

  it('uses the local calendar day, not the UTC day', () => {
    // 23:30 local on the 9th. toISOString() would roll to the 10th for any
    // timezone ahead of UTC, which is exactly the off-by-one this guards.
    const lateEvening = new Date(2026, 8, 9, 23, 30);
    expect(toLocalDateKey(lateEvening)).toBe('2026-09-09');
  });

  it('handles the first minute of the month', () => {
    expect(toLocalDateKey(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
});

describe('shiftDateKey', () => {
  it('moves forward', () => {
    expect(shiftDateKey('2026-03-10', 1)).toBe('2026-03-11');
  });

  it('moves backward', () => {
    expect(shiftDateKey('2026-03-10', -1)).toBe('2026-03-09');
  });

  it('rolls over a month boundary', () => {
    expect(shiftDateKey('2026-01-31', 1)).toBe('2026-02-01');
  });

  it('rolls back over a year boundary', () => {
    expect(shiftDateKey('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('handles a leap day', () => {
    expect(shiftDateKey('2024-02-28', 1)).toBe('2024-02-29');
    // 2024 is a leap year, so 29 Feb exists.
    expect(shiftDateKey('2024-02-29', 1)).toBe('2024-03-01');
  });

  it('skips 29 Feb in a non-leap year', () => {
    expect(shiftDateKey('2025-02-28', 1)).toBe('2025-03-01');
  });

  it('handles multi-day offsets in both directions', () => {
    expect(shiftDateKey('2026-03-10', 7)).toBe('2026-03-17');
    expect(shiftDateKey('2026-03-10', -7)).toBe('2026-03-03');
  });

  it('round-trips', () => {
    const key = '2026-06-15';
    expect(shiftDateKey(shiftDateKey(key, 5), -5)).toBe(key);
  });
});
