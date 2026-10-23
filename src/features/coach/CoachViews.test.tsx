import React from 'react';
import { create, act } from 'react-test-renderer';
import { Alert, Keyboard, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { CoachScreen, AiChatScreen, AiChatModal, AI_MEMBERSHIP_PROMPT, filterDirectory, ratingLabel, formatSuccessRate } from './CoachViews';
import { PremiumSheet } from '../explore/PremiumSheet';
import { safeStorage } from '../../storage/storageAdapter';
import { isLinkLive, programDaysLeft } from '../../types';
import type { CoachCard, User } from '../../types';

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
  checkFollowBackend: jest.fn(() => null),
  requestPairing: jest.fn(() => Promise.resolve()),
  fetchCoachUnreadCount: jest.fn(() => Promise.resolve(0)),
  subscribeMyMessages: jest.fn(() => () => {}),
  fetchReviewsForCoach: jest.fn(() => Promise.resolve([])),
  fetchMyReview: jest.fn(() => Promise.resolve(null)),
  upsertReview: jest.fn(() => Promise.resolve()),
  assertSessionValid: jest.fn(() => Promise.resolve()),
  readDirectorySnapshot: jest.fn(() => null),
  writeDirectorySnapshot: jest.fn(),
  describeCloudError: jest.fn((e: any, what: string) => {
    const msg = String(e?.message || e || '');
    if (/relation .* does not exist|Could not find the table|schema cache/i.test(msg))
      return 'Coach backend tables are missing. Run COACH/supabase/coach_schema.sql then coach_schema_v2.sql in order in your Supabase project SQL Editor, then retry.';
    if (/row-level security|permission denied|not authorized|JWT/i.test(msg))
      return 'Cloud blocked the request (RLS/policy). Re-run the coach migrations so all policies exist, then retry.';
    if (/Failed to fetch|Network request failed/i.test(msg)) return 'Network error. Check your connection and retry.';
    return `${what} failed (${msg || 'unknown error'}). Retry when online.`;
  }),
}));

// syncEngine pulls in NetInfo, whose native module crashes bare Jest workers.
// The screen only uses it for a fire-and-forget post-pairing trigger.
jest.mock('../../sync/syncEngine', () => ({
  syncEngine: { triggerSync: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })) },
}));
// The chat handler dynamically imports apiConfig; force it configured so the
// member path reaches fetch instead of the missing-URL branch.
jest.mock('../../lib/apiConfig', () => ({
  apiUrl: jest.fn((p: string) => `http://test${p}`),
  authHeaders: jest.fn(() => ({})),
  isApiConfigured: jest.fn(() => true),
}));
jest.mock('../auth/authService', () => ({
  ensureSupabaseSession: jest.fn(() => Promise.resolve({
    client: null,
    userId: 'u1',
    accessToken: 'test-access-token',
  })),
}));
import { ensureSupabaseSession } from '../auth/authService';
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
  description: '',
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
  });
});

describe('AI chat membership gate', () => {
  function makeUser(premium: boolean): User {
    const now = new Date().toISOString();
    return {
      id: 'u1',
      email: 'u1@example.com',
      name: 'Alex',
      dob: '1995-04-01',
      sex: 'male',
      heightCm: 180,
      weightKg: 80,
      unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
      createdAt: now,
      updatedAt: now,
      ...(premium ? { premiumPlan: 'lifetime' as const } : {}),
    };
  }

  /** Type into the composer and tap send (walk up from the send icon). */
  async function sendMessage(tree: ReturnType<typeof create>, text: string) {
    const input = tree.root.findByType(TextInput);
    act(() => {
      input.props.onChangeText(text);
    });
    const sendIcon = tree.root.findByProps({ accessibilityLabel: 'Send message' });
    let node: any = sendIcon.parent;
    while (node && typeof node.props?.onPress !== 'function') node = node.parent;
    expect(node).toBeTruthy();
    await act(async () => {
      await node.props.onPress();
    });
  }

  beforeEach(async () => {
    await localDb.wipe();
    // Chat history outlives localDb.wipe (separate storage key) — clear it so
    // each gate test starts from a clean thread.
    await safeStorage.removeItem('reploop_ai_chat_v1:u1');
    await safeStorage.removeItem('reploop_ai_chat_v1:guest');
    (global.fetch as any) = jest.fn(() =>
      Promise.resolve({ json: () => Promise.resolve({ content: 'AI says hi' }) })
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('replies with the membership prompt and never calls the API for non-members', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => tree.unmount());
  });

  it('the paywall reply opens the membership modal', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    const getMembershipBtn = tree.root
      .findAll((n) => (n.props as any)?.accessibilityLabel === 'Get Membership')
      .find((n) => typeof (n.props as any)?.onPress === 'function');
    expect(getMembershipBtn).toBeTruthy();
    act(() => {
      getMembershipBtn!.props.onPress();
    });
    expect(tree.root.findByType(PremiumSheet).props.isOpen).toBe(true);
    act(() => tree.unmount());
  });

  it('members reach the API and get a real reply', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Agree and continue')?.onPress?.();
    });
    localDb.setUser(makeUser(true));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(tree.toJSON())).toContain('AI says hi');
    expect(JSON.stringify(tree.toJSON())).not.toContain(AI_MEMBERSHIP_PROMPT);
    expect(localDb.getConsents()).toEqual(expect.arrayContaining([
      expect.objectContaining({ userId: 'u1', type: 'data_processing', documentVersion: 'ai-coach-gemini-1.0' }),
    ]));
    act(() => tree.unmount());
  });

  it('reports a native fetch cancellation separately from a connection failure', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Agree and continue')?.onPress?.();
    });
    global.fetch = jest.fn(() =>
      Promise.reject(new Error('fetch failed: Fetch request has been canceled.'))
    ) as any;
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(JSON.stringify(tree.toJSON())).toContain('request was cancelled before a reply arrived');
    act(() => tree.unmount());
  });

  it('does not send data when the user declines AI data sharing', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, message, buttons) => {
      expect(message).toContain('Google Gemini');
      buttons?.find((button) => button.text === 'Not now')?.onPress?.();
    });
    localDb.setUser(makeUser(true));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(localDb.getConsents()).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).toContain('No data was sent');
    act(() => tree.unmount());
  });

  it('asks members to sign in again when the session is unavailable', async () => {
    jest.mocked(ensureSupabaseSession).mockResolvedValueOnce(null);
    localDb.setUser(makeUser(true));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain('Please sign in again to use the AI Coach');
    act(() => tree.unmount());
  });

  it('keeps the first exchange after close and reopen', async () => {
    localDb.setUser(makeUser(false));
    const first = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(first, 'best chest workout?');
    expect(JSON.stringify(first.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => first.unmount());

    // Remount (reopen / refresh): history, including the first user message
    // and the paywall reply, must still be there — not just the greeting.
    const second = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {});
    const text = JSON.stringify(second.toJSON());
    expect(text).toContain('best chest workout?');
    expect(text).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => second.unmount());
  });

  it('shows just the greeting with no stored history', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {});
    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('Hello! I am your REPLOOP AI Coach');
    expect(text).not.toContain(AI_MEMBERSHIP_PROMPT);
    act(() => tree.unmount());
  });

  it('a suggestion chip sends its prompt', async () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    const chip = tree.root.findByProps({ accessibilityLabel: 'Ask: Plan a push day' });
    await act(async () => {
      await chip.props.onPress();
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(tree.toJSON())).toContain('Plan a push day');
    act(() => tree.unmount());
  });

  it('keeps the composer above the keyboard and multiline', () => {
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    expect(tree.root.findByType(TextInput).props.multiline).toBe(true);
    // Splash brand kept on the send tile.
    const sendIcon = tree.root.findByProps({ accessibilityLabel: 'Send message' });
    expect(JSON.stringify(sendIcon.props.source)).toContain('splash.png');
    act(() => tree.unmount());
  });

  it('lifts the chat body by the measured keyboard height', () => {
    // Multiple components subscribe (the hidden PremiumSheet too) — fan out
    // to every subscriber like the native emitter would.
    const handlers: Record<string, ((e?: any) => void)[]> = {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, cb: (e?: any) => void) => {
      handlers[event] = [...(handlers[event] || []), cb];
      return { remove: jest.fn() };
    }) as any);
    try {
      const tree = mount(<AiChatScreen onBack={() => {}} />);
      const body = () => tree.root.findByProps({ testID: 'ai-chat-body' });
      const closedPadding = body().props.style.paddingBottom as number;
      const showEvent = handlers.keyboardDidShow?.length ? 'keyboardDidShow' : 'keyboardWillShow';
      const hideEvent = handlers.keyboardDidHide?.length ? 'keyboardDidHide' : 'keyboardWillHide';
      act(() => {
        for (const cb of handlers[showEvent]) cb({ endCoordinates: { height: 300 } });
      });
      // Fully above the keyboard (height + gap), not half behind it.
      expect(body().props.style.paddingBottom).toBe(308);
      act(() => {
        for (const cb of handlers[hideEvent]) cb();
      });
      expect(body().props.style.paddingBottom).toBe(closedPadding);
      act(() => tree.unmount());
    } finally {
      spy.mockRestore();
    }
  });

  it('an expired plan is gated again', async () => {
    const expired = {
      ...makeUser(true),
      premiumPlan: 'monthly' as const,
      premiumExpiresAt: '2000-01-01T00:00:00.000Z',
    };
    localDb.setUser(expired);
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => tree.unmount());
  });
});
