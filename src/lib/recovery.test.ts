import { recoveryColor, recoveryDisplay, recoveryProgress, RECOVERY_FULL_MS } from './recovery';

const H = 3600 * 1000;
const base = new Date('2026-09-28T10:00:00.000Z').getTime();
const iso = (ms: number) => new Date(ms).toISOString();

describe('recoveryProgress', () => {
  it('returns null when there is no completed workout', () => {
    expect(recoveryProgress(null, base)).toBeNull();
    expect(recoveryProgress(undefined, base)).toBeNull();
    expect(recoveryProgress('', base)).toBeNull();
  });

  it('starts at 0 and hits 1 exactly at 24h', () => {
    expect(recoveryProgress(iso(base), base)).toBe(0);
    expect(recoveryProgress(iso(base), base + 12 * H)).toBeCloseTo(0.5, 5);
    expect(recoveryProgress(iso(base), base + RECOVERY_FULL_MS)).toBe(1);
  });

  it('caps past 24h and clamps future timestamps', () => {
    expect(recoveryProgress(iso(base), base + 48 * H)).toBe(1);
    expect(recoveryProgress(iso(base + H), base)).toBe(0);
  });

  it('returns null for unparseable timestamps', () => {
    expect(recoveryProgress('not-a-date', base)).toBeNull();
  });
});

describe('recoveryDisplay', () => {
  it('floors the scale at 10%', () => {
    expect(recoveryDisplay(0)).toBeCloseTo(0.1, 5);
    expect(recoveryDisplay(0.5)).toBeCloseTo(0.55, 5);
    expect(recoveryDisplay(1)).toBe(1);
  });

  it('passes null through', () => {
    expect(recoveryDisplay(null)).toBeNull();
  });
});

describe('recoveryColor', () => {
  it('walks red → orange → yellow → lime → green', () => {
    expect(recoveryColor(0.1)).toBe('#EF4444');
    expect(recoveryColor(0.24)).toBe('#EF4444');
    expect(recoveryColor(0.25)).toBe('#F97316');
    expect(recoveryColor(0.49)).toBe('#F97316');
    expect(recoveryColor(0.5)).toBe('#EAB308');
    expect(recoveryColor(0.74)).toBe('#EAB308');
    expect(recoveryColor(0.75)).toBe('#84CC16');
    expect(recoveryColor(0.99)).toBe('#84CC16');
    expect(recoveryColor(1)).toBe('#22C55E');
  });
});
