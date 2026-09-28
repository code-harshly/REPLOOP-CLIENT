import { fillWeightSeries } from './weight';

describe('fillWeightSeries', () => {
  it('returns empty when there are no points', () => {
    expect(fillWeightSeries([], '2026-09-28')).toEqual([]);
  });

  it('extends a single point flat through the end date', () => {
    expect(
      fillWeightSeries([{ date: '2026-09-25', weightKg: 80 }], '2026-09-28')
    ).toEqual([
      { date: '2026-09-25', value: 80 },
      { date: '2026-09-26', value: 80 },
      { date: '2026-09-27', value: 80 },
      { date: '2026-09-28', value: 80 },
    ]);
  });

  it('fills skipped days with the last known weight', () => {
    expect(
      fillWeightSeries(
        [
          { date: '2026-09-25', weightKg: 80 },
          { date: '2026-09-28', weightKg: 79 },
        ],
        '2026-09-28'
      )
    ).toEqual([
      { date: '2026-09-25', value: 80 },
      { date: '2026-09-26', value: 80 },
      { date: '2026-09-27', value: 80 },
      { date: '2026-09-28', value: 79 },
    ]);
  });

  it('sorts unsorted input and ignores invalid points', () => {
    expect(
      fillWeightSeries(
        [
          { date: '2026-09-28', weightKg: 79 },
          { date: '', weightKg: 80 },
          { date: '2026-09-25', weightKg: 0 },
          { date: '2026-09-25', weightKg: 80 },
        ],
        '2026-09-26'
      )
    ).toEqual([
      { date: '2026-09-25', value: 80 },
      { date: '2026-09-26', value: 80 },
    ]);
  });

  it('returns empty when the end date precedes the first point', () => {
    expect(
      fillWeightSeries([{ date: '2026-09-28', weightKg: 80 }], '2026-09-20')
    ).toEqual([]);
  });
});
