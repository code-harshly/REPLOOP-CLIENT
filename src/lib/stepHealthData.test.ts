import { buildLocalStepWeek } from './stepHealthData';

describe('buildLocalStepWeek', () => {
  it('returns seven consecutive local calendar days ending today', () => {
    const today = new Date(2026, 9, 25, 15, 30);
    const week = buildLocalStepWeek(today);

    expect(week).toHaveLength(7);
    expect(week[6]).toEqual({ day: 'Sun', date: '2026-10-25', steps: 0 });
    expect(week.map((day) => day.date)).toEqual([
      '2026-10-19',
      '2026-10-20',
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
    ]);
  });

  it('handles month and year boundaries', () => {
    const week = buildLocalStepWeek(new Date(2026, 0, 3, 12));

    expect(week[0].date).toBe('2025-12-28');
    expect(week[6].date).toBe('2026-01-03');
  });
});
