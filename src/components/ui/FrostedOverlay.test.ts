import { frostedScrim } from './FrostedOverlay';
import { getContrastRatio } from '../../lib/calc';

/**
 * A frosted overlay has to do two things at once: let the screen behind read
 * through, and keep body text legible on top of whatever shows through. These
 * tests pin the second half, because the scrim is tuned by eye and a later tweak
 * could quietly break contrast.
 */

/** Blend `fg` over `bg` at `alpha`, as the scrim composites over the blur. */
const over = (fg: string, bg: string, alpha: number): string => {
  const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [fr, fgc, fb] = parse(fg);
  const [br, bgc, bb] = parse(bg);
  const mix = (f: number, b: number) => Math.round(f * alpha + b * (1 - alpha));
  return `#${[mix(fr, br), mix(fgc, bgc), mix(fb, bb)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
};

/** Last comma-separated channel in a `rgb()`/`rgba()` string is the alpha. */
const ALPHA = (scrim: string) => {
  const channels = scrim.slice(scrim.indexOf('(') + 1, scrim.lastIndexOf(')')).split(',');
  return parseFloat(channels[channels.length - 1]);
};

const WHITE = '#FFFFFF';
const BLACK = '#000000';
/** tokens.textPrimary */
const TEXT_DARK = '#FFFFFF';
const TEXT_LIGHT = '#0A0A0A';

describe('frostedScrim', () => {
  it('keeps more transparency when a real blur is available', () => {
    expect(ALPHA(frostedScrim('dark', true))).toBeLessThan(ALPHA(frostedScrim('dark', false)));
    expect(ALPHA(frostedScrim('light', true))).toBeLessThan(ALPHA(frostedScrim('light', false)));
  });

  it('falls back to nearly opaque on Android without native blur', () => {
    // Otherwise the sharp screen shows through and the overlay looks broken.
    expect(ALPHA(frostedScrim('dark', false))).toBeGreaterThan(0.9);
    expect(ALPHA(frostedScrim('light', false))).toBeGreaterThan(0.9);
  });

  describe('contrast against the worst case behind the blur', () => {
    // The most hostile thing behind a blur is a large flat patch at the
    // opposite extreme from the scrim.
    it('dark theme: white text survives a white patch behind', () => {
      const worst = over(BLACK, WHITE, ALPHA(frostedScrim('dark', true)));
      expect(getContrastRatio(worst, TEXT_DARK)).toBeGreaterThanOrEqual(4.5);
    });

    it('light theme: dark text survives a black patch behind', () => {
      const worst = over(WHITE, BLACK, ALPHA(frostedScrim('light', true)));
      expect(getContrastRatio(worst, TEXT_LIGHT)).toBeGreaterThanOrEqual(4.5);
    });

    it('dark theme on the no-blur fallback', () => {
      const worst = over(BLACK, WHITE, ALPHA(frostedScrim('dark', false)));
      expect(getContrastRatio(worst, TEXT_DARK)).toBeGreaterThanOrEqual(4.5);
    });

    it('light theme on the no-blur fallback', () => {
      const worst = over(WHITE, BLACK, ALPHA(frostedScrim('light', false)));
      expect(getContrastRatio(worst, TEXT_LIGHT)).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('is far more transparent than the fallback, so the blur actually shows', () => {
    // If these ever converge, the frosted effect is doing nothing.
    const withBlur = ALPHA(frostedScrim('dark', true));
    const without = ALPHA(frostedScrim('dark', false));
    expect(without - withBlur).toBeGreaterThan(0.15);
  });
});
