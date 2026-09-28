import React from 'react';
import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { CoachScreen, AiChatScreen, AiChatModal, filterDirectory, ratingLabel, formatSuccessRate } from './CoachViews';
import { isLinkLive, programDaysLeft } from '../../types';
import type { CoachCard } from '../../types';

// The directory screen loads live data on mount (directory, links, follows,
// per-coach stats). Unit I/O is not what this smoke test is for, and the
// network stack crashes bare Jest workers — so the service is stubbed and
// the screen renders its loading/empty states.
jest.mock('../mycoach/myCoachService', () => ({
  fetchCoachDirectory: jest.fn(() => Promise.resolve([])),
  fetchMyLinks: jest.fn(() => Promise.resolve([])),
  fetchMyFollows: jest.fn(() => Promise.resolve([])),
  fetchCoachStats: jest.fn(() => Promise.resolve(null)),
  followCoach: jest.fn(() => Promise.resolve()),
  unfollowCoach: jest.fn(() => Promise.resolve()),
  requestPairing: jest.fn(() => Promise.resolve()),
  fetchReviewsForCoach: jest.fn(() => Promise.resolve([])),
  fetchMyReview: jest.fn(() => Promise.resolve(null)),
  upsertReview: jest.fn(() => Promise.resolve()),
  assertSessionValid: jest.fn(() => Promise.resolve()),
  readDirectorySnapshot: jest.fn(() => null),
  writeDirectorySnapshot: jest.fn(),
}));

// syncEngine pulls in NetInfo, whose native module crashes bare Jest workers.
// The screen only uses it for a fire-and-forget post-pairing trigger.
jest.mock('../../sync/syncEngine', () => ({
  syncEngine: { triggerSync: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })) },
}));
import { localDb } from '../../db/localDb';

/**
 * Mount smoke test for the coach screens.
 *
 * Catches broken imports and bad element references, which tsc cannot see in a
 * JSX tree this size.
 *
 * It does NOT verify styling: NativeWind resolves `className` through a runtime
 * stylesheet that is not populated under Jest, so these render with
 * unstyled-but-present className strings. Styling is covered at the build level
 * instead — see src/theme/nativewind.test.ts.
 */

// react-test-renderer 19 dropped `render`; `create` is the entry point.
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const mount = (ui: React.ReactElement) => {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>{ui}</ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree!;
};

describe('CoachViews smoke', () => {
  beforeAll(async () => {
    await localDb.init();
  });

  it('mounts the Coaches tab', () => {
    const tree = mount(<CoachScreen onManageCoach={() => {}} onOpenChat={() => {}} />);
    expect(tree.toJSON()).toBeTruthy();
    act(() => tree.unmount());
  });

  it('mounts the AI chat screen', () => {
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    expect(tree.toJSON()).toBeTruthy();
    act(() => tree.unmount());
  });

  it('mounts the AI chat sheet', () => {
    const tree = mount(<AiChatModal isOpen onClose={() => {}} />);
    expect(tree.toJSON()).toBeTruthy();
    act(() => tree.unmount());
  });
});

const card = (over: Partial<CoachCard> = {}): CoachCard => ({
  id: 'coach_1',
  name: 'Alex Morgan',
  gym: 'Iron Works',
  specialties: ['Strength', 'Conditioning'],
  bio: 'Ten years coaching.',
  inviteCode: 'ABC123',
  ...over,
});

describe('directory helpers', () => {
  const coaches = [
    card({ id: 'a', name: 'Alex Morgan', gym: 'Iron Works', specialties: ['Strength'] }),
    card({ id: 'b', name: 'Sam Lee', gym: 'Downtown Barbell', bio: 'Fat loss focus' }),
  ];

  it('filterDirectory matches name, gym, bio and specialties', () => {
    expect(filterDirectory(coaches, '')).toHaveLength(2);
    expect(filterDirectory(coaches, 'alex')).toEqual([coaches[0]]);
    expect(filterDirectory(coaches, 'barbell')).toEqual([coaches[1]]);
    expect(filterDirectory(coaches, 'fat loss')).toEqual([coaches[1]]);
    expect(filterDirectory(coaches, 'zzz')).toHaveLength(0);
  });

  it('ratingLabel shows New with zero reviews', () => {
    expect(ratingLabel(null, 0)).toBe('New');
    expect(ratingLabel(4.85, 3)).toBe('4.8');
  });

  it('formatSuccessRate handles null', () => {
    expect(formatSuccessRate(null)).toBe('—');
    expect(formatSuccessRate(0.823)).toBe('82%');
  });

  it('isLinkLive requires active status and a future expiry', () => {
    const future = new Date(Date.now() + 86400000).toISOString();
    const past = new Date(Date.now() - 86400000).toISOString();
    expect(isLinkLive({ status: 'active', expiresAt: future })).toBe(true);
    expect(isLinkLive({ status: 'active', expiresAt: past })).toBe(false);
    expect(isLinkLive({ status: 'active', expiresAt: null })).toBe(false);
    expect(isLinkLive({ status: 'pending', expiresAt: future })).toBe(false);
    expect(isLinkLive({ status: 'expired', expiresAt: future })).toBe(false);
  });

  it('programDaysLeft counts whole days, floored at zero', () => {
    const future = new Date(Date.now() + 2.2 * 86400000).toISOString();
    const past = new Date(Date.now() - 1000).toISOString();
    expect(programDaysLeft({ expiresAt: future })).toBe(3);
    expect(programDaysLeft({ expiresAt: past })).toBe(0);
    expect(programDaysLeft({ expiresAt: null })).toBe(0);
  });
});
