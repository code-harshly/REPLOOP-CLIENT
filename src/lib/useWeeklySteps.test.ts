import { mergeLiveStepReading } from './useWeeklySteps';

describe('mergeLiveStepReading', () => {
  it('adds the delta from the last observed step count without double-counting', () => {
    expect(mergeLiveStepReading(1200, 1215, 1200)).toEqual({
      total: 1215,
      previousLiveSteps: 1215,
    });

    expect(mergeLiveStepReading(1215, 1227, 1215)).toEqual({
      total: 1227,
      previousLiveSteps: 1227,
    });
  });

  it('ignores a lower step reading that would roll the count backwards', () => {
    expect(mergeLiveStepReading(2000, 1985, 2000)).toEqual({
      total: 2000,
      previousLiveSteps: 1985,
    });
  });
});
