import React from 'react';
import { create, act } from 'react-test-renderer';
import { Alert, Keyboard, Text, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { CoachScreen, AiChatScreen, AiChatModal, AI_MEMBERSHIP_PROMPT, filterDirectory, ratingLabel, formatSuccessRate, parseAiReply } from './CoachViews';
import { PremiumSheet } from '../explore/PremiumSheet';
import { safeStorage } from '../../storage/storageAdapter';
import { isLinkLive, programDaysLeft } from '../../types';
import type { CoachCard, LoggedSet, User, WorkoutSession } from '../../types';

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
import { fetchCoachDirectory, fetchMyFollows, followCoach } from '../mycoach/myCoachService';

class MockChatXMLHttpRequest {
  static instances: MockChatXMLHttpRequest[] = [];
  static onSend = jest.fn((_request: MockChatXMLHttpRequest, _body: string) => {});
  responseText = '';
  status = 200;
  timeout = 0;
  onprogress: (() => void) | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  sentBody = '';
  headers: Record<string, string> = {};

  open() {}
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: string) {
    this.sentBody = body;
    MockChatXMLHttpRequest.instances.push(this);
    MockChatXMLHttpRequest.onSend(this, body);
  }
  abort() {
    this.onabort?.();
  }
}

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

describe('trainer following', () => {
  it('explains when a user tries to follow their own coach account', async () => {
    jest.clearAllMocks();
    const now = new Date().toISOString();
    localDb.setUser({
      id: 'coach_1',
      email: 'coach@example.com',
      name: 'Alex Morgan',
      dob: '1995-04-01',
      sex: 'male',
      heightCm: 180,
      weightKg: 80,
      unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
      createdAt: now,
      updatedAt: now,
    });
    (fetchCoachDirectory as jest.Mock).mockResolvedValue([card()]);
    (fetchMyFollows as jest.Mock).mockResolvedValue([]);

    const tree = mount(<CoachScreen onManageCoach={() => {}} onOpenChat={() => {}} />);
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    const trainersLabel = tree.root.findAllByType(Text).find((node) => node.props.children === 'Trainers');
    expect(trainersLabel).toBeTruthy();
    let trainersButton = trainersLabel!.parent;
    while (trainersButton && typeof trainersButton.props.onPress !== 'function') {
      trainersButton = trainersButton.parent;
    }
    if (!trainersButton) throw new Error('Trainers tab button not found.');
    act(() => trainersButton.props.onPress());

    const followLabel = tree.root.findAllByType(Text).find((node) => node.props.children === 'Follow');
    expect(followLabel).toBeTruthy();
    let followButton = followLabel!.parent;
    while (followButton && typeof followButton.props.onPress !== 'function') {
      followButton = followButton.parent;
    }
    if (!followButton) throw new Error('Follow button not found.');
    act(() => followButton.props.onPress());

    expect(followCoach).not.toHaveBeenCalled();
    expect(tree.root.findAllByType(Text).some((node) =>
      node.props.children === "You can't follow your own coach account."
    )).toBe(true);
    act(() => tree.unmount());
    localDb.setUser(null);
  });

  it('keeps the optimistic follow when refreshing follow state fails', async () => {
    jest.clearAllMocks();
    localDb.setUser(null);
    (fetchCoachDirectory as jest.Mock).mockResolvedValue([card()]);
    (fetchMyFollows as jest.Mock)
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Network request failed'));
    (followCoach as jest.Mock).mockResolvedValue(undefined);

    const tree = mount(<CoachScreen onManageCoach={() => {}} onOpenChat={() => {}} />);
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    const trainersLabel = tree.root.findAllByType(Text).find((node) => node.props.children === 'Trainers');
    expect(trainersLabel).toBeTruthy();
    let trainersButton = trainersLabel!.parent;
    while (trainersButton && typeof trainersButton.props.onPress !== 'function') {
      trainersButton = trainersButton.parent;
    }
    if (!trainersButton) throw new Error('Trainers tab button not found.');
    act(() => trainersButton.props.onPress());

    const followLabel = tree.root.findAllByType(Text).find((node) => node.props.children === 'Follow');
    expect(followLabel).toBeTruthy();
    let followButton = followLabel!.parent;
    while (followButton && typeof followButton.props.onPress !== 'function') {
      followButton = followButton.parent;
    }
    if (!followButton) throw new Error('Follow button not found.');
    await act(async () => {
      followButton.props.onPress();
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    expect(followCoach).toHaveBeenCalledWith('coach_1');
    expect(tree.root.findAllByType(Text).some((node) => node.props.children === 'Following')).toBe(true);
    expect(tree.root.findAllByType(Text).some((node) =>
      typeof node.props.children === 'string' && node.props.children.includes('Your follow may have been saved')
    )).toBe(true);
    act(() => tree.unmount());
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
      ...(premium
        ? {
            premiumPlan: 'monthly' as const,
            premiumExpiresAt: '2999-01-01T00:00:00.000Z',
          }
        : {}),
    };
  }

  /** Type into the composer and press send. */
  async function sendMessage(tree: ReturnType<typeof create>, text: string) {
    const input = tree.root.findByType(TextInput);
    act(() => {
      input.props.onChangeText(text);
    });
    const sendButton = tree.root.findByProps({ accessibilityLabel: 'Send message' });
    await act(async () => {
      await sendButton.props.onPress();
    });
  }

  beforeEach(async () => {
    await localDb.wipe();
    // Chat history outlives localDb.wipe (separate storage key) — clear it so
    // each gate test starts from a clean thread.
    await safeStorage.removeItem('reploop_ai_chat_v1:u1');
    await safeStorage.removeItem('reploop_ai_chat_v1:guest');
    (global as any).XMLHttpRequest = MockChatXMLHttpRequest;
    MockChatXMLHttpRequest.instances = [];
    MockChatXMLHttpRequest.onSend.mockClear();
    MockChatXMLHttpRequest.onSend.mockImplementation((request) => {
      request.responseText =
        `data: ${JSON.stringify({ text: 'AI says ' })}\n\n` +
        `data: ${JSON.stringify({ text: 'hi' })}\n\n`;
      request.onprogress?.();
      request.onload?.();
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('formats headings, numbered steps, and bullets in AI replies', () => {
    expect(parseAiReply('## Workout plan\n1. Start light\n- **Add weight** next week')).toEqual([
      { kind: 'heading', text: 'Workout plan' },
      { kind: 'ordered', text: '1. Start light' },
      { kind: 'bullet', text: '**Add weight** next week' },
    ]);
  });

  it('replies with the membership prompt and never calls the API for non-members', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(MockChatXMLHttpRequest.onSend).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => tree.unmount());
  });

  it('colors the membership action with the active chat accent', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    const input = tree.root.findByType(TextInput);
    act(() => input.props.onChangeText('best chest workout?'));
    const sendButton = tree.root.findByProps({ accessibilityLabel: 'Send message' });
    await act(async () => {
      await sendButton.props.onPress();
    });

    const membershipButton = tree.root.findByProps({ accessibilityLabel: 'Get Membership' });
    expect(membershipButton.props.style.backgroundColor).toBe('#FF8D5E');
    expect(membershipButton.findByType(Text).props.style.color).toBe('#180A06');
    act(() => tree.unmount());
  });

  it('uses the recovery accent for recovery conversations instead of defaulting green', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    const input = tree.root.findByType(TextInput);
    act(() => input.props.onChangeText('How can I improve recovery?'));
    const sendButton = tree.root.findByProps({ accessibilityLabel: 'Send message' });
    await act(async () => {
      await sendButton.props.onPress();
    });

    const membershipButton = tree.root.findByProps({ accessibilityLabel: 'Get Membership' });
    expect(membershipButton.props.style.backgroundColor).toBe('#8EC5FF');
    expect(membershipButton.findByType(Text).props.style.color).toBe('#07111E');
    act(() => tree.unmount());
  });

  it('uses the diet accent for calorie conversations', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'How should I adjust my calories?');

    const membershipButton = tree.root.findByProps({ accessibilityLabel: 'Get Membership' });
    expect(membershipButton.props.style.backgroundColor).toBe('#A7E86E');
    act(() => tree.unmount());
  });

  it('randomizes the accent for each newly opened chat', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.8);
    localDb.setUser(makeUser(false));
    const first = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(first, 'best chest workout?');
    act(() => first.unmount());

    const second = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {});
    await sendMessage(second, 'I need advice');
    const membershipButton = second.root.findByProps({ accessibilityLabel: 'Get Membership' });
    expect(membershipButton.props.style.backgroundColor).toBe('#FFD479');
    act(() => second.unmount());
  });

  it('prefills the AI composer with the exercise-specific plateau prompt', () => {
    localDb.setUser(makeUser(false));
    const prompt = 'I hit a plateau on Bench Press. Help me out.';
    const tree = mount(<AiChatScreen onBack={() => {}} initialPrompt={prompt} />);
    const composer = tree.root
      .findAllByType(TextInput)
      .find((input) => input.props.placeholder === 'Ask REPLOOP AI…');
    expect(composer?.props.value).toBe(prompt);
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
    expect(MockChatXMLHttpRequest.onSend).toHaveBeenCalledTimes(1);
    const requestBody = JSON.parse(MockChatXMLHttpRequest.instances[0]?.sentBody ?? '{}') as {
      context?: unknown;
    };
    expect(requestBody.context).toBeUndefined();
    expect(JSON.stringify(tree.toJSON())).toContain('AI says hi');
    expect(JSON.stringify(tree.toJSON())).not.toContain(AI_MEMBERSHIP_PROMPT);
    const selectableTexts = tree.root.findAll(
      (node) => node.type === Text && node.props.selectable === true
    );
    expect(selectableTexts.length).toBeGreaterThanOrEqual(2);
    expect(selectableTexts.some((node) => node.props.children === 'best chest workout?')).toBe(true);
    expect(localDb.getConsents()).toEqual(expect.arrayContaining([
      expect.objectContaining({ userId: 'u1', type: 'data_processing', documentVersion: 'ai-coach-gemini-1.0' }),
    ]));
    act(() => tree.unmount());
  });

  it('answers a casual greeting naturally without asking for training or nutrition data', async () => {
    localDb.setUser(makeUser(true));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'How are you?');

    expect(MockChatXMLHttpRequest.onSend).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain(
      "I'm doing well, thanks for asking! How are you feeling today?"
    );
    expect(JSON.stringify(tree.toJSON())).not.toContain('share your current training');
    act(() => tree.unmount());
  });

  it('answers last-workout questions from locally saved session and set records', async () => {
    localDb.setUser(makeUser(true));
    const now = new Date().toISOString();
    const workout: WorkoutSession = {
      id: 'local_latest_workout',
      userId: 'u1',
      name: 'Upper body',
      startedAt: now,
      endedAt: now,
      durationSeconds: 3600,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    };
    const set: LoggedSet = {
      id: 'local_latest_set',
      userId: 'u1',
      sessionId: workout.id,
      exerciseId: 'ex_bb_bench',
      setIndex: 0,
      weightKg: 57.5,
      reps: 6,
      type: 'working',
      performedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertSession(workout);
    localDb.upsertSet(set);

    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'What was my last workout performed?');

    const rendered = JSON.stringify(tree.toJSON());
    expect(MockChatXMLHttpRequest.onSend).not.toHaveBeenCalled();
    expect(rendered).toContain('Upper body');
    expect(rendered).toContain('Bench Press (Barbell)');
    expect(rendered).toContain('57.5 kg × 6');
    act(() => tree.unmount());
  });

  it('includes the athlete snapshot only when they ask about their own records', async () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'How many workouts did I complete this week?');
    const requestBody = JSON.parse(MockChatXMLHttpRequest.instances[0]?.sentBody ?? '{}') as {
      context?: { athlete?: { name?: string } };
    };
    expect(requestBody.context?.athlete?.name).toBe('Alex');
    act(() => tree.unmount());
  });

  it('shows streamed reply words before the server completes the response', async () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    let firstWordRenderedBeforeCompletion = false;
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    MockChatXMLHttpRequest.onSend.mockImplementation((request) => {
      request.responseText = `data: ${JSON.stringify({ text: 'Hello ' })}\r\n\r\n`;
      request.onprogress?.();
      setTimeout(() => {
        firstWordRenderedBeforeCompletion = JSON.stringify(tree.toJSON()).includes('Hello');
        request.responseText += `data: ${JSON.stringify({ text: 'there!' })}\r\n\r\n`;
        request.onprogress?.();
        request.onload?.();
      }, 100);
    });
    await sendMessage(tree, 'Hey!');
    expect(firstWordRenderedBeforeCompletion).toBe(true);
    expect(JSON.stringify(tree.toJSON())).toContain('Hello there!');
    act(() => tree.unmount());
  });

  it('accepts a legacy JSON reply from an API that has not been redeployed', async () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    MockChatXMLHttpRequest.onSend.mockImplementation((request) => {
      request.responseText = JSON.stringify({ content: 'A complete legacy reply.' });
      request.onload?.();
    });
    await sendMessage(tree, 'Hey!');
    expect(JSON.stringify(tree.toJSON())).toContain('A complete legacy reply.');
    act(() => tree.unmount());
  });

  it('does not show suggested messages after an AI answer', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Agree and continue')?.onPress?.();
    });
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'How can I improve my bench press?');
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).not.toContain('KEEP GOING');
    expect(rendered).not.toContain('How should I progress next week?');
    expect(rendered).not.toContain('Make this a 3-day plan');
    expect(rendered).toContain('AI says hi');
    act(() => tree.unmount());
  });

  it('reports a streaming connection failure', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Agree and continue')?.onPress?.();
    });
    MockChatXMLHttpRequest.onSend.mockImplementation((request) => request.onerror?.());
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
    expect(JSON.stringify(tree.toJSON())).toContain('Could not connect to the AI Coach server');
    act(() => tree.unmount());
  });

  it('surfaces errors sent after the response stream starts', async () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    MockChatXMLHttpRequest.onSend.mockImplementation((request) => {
      request.responseText =
        `data: ${JSON.stringify({ error: { code: 'GEMINI_UNAVAILABLE', message: 'Gemini is busy. Try again.' } })}\n\n`;
      request.onprogress?.();
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'Hey!');
    expect(JSON.stringify(tree.toJSON())).toContain('Gemini is busy. Try again.');
    act(() => tree.unmount());
  });

  it('shows one readable message when a successful stream contains no text', async () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    MockChatXMLHttpRequest.onSend.mockImplementation((request) => {
      request.responseText = '';
      request.onload?.();
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'Hey!');
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered.match(/AI Coach returned an empty response/g)).toHaveLength(1);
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
    expect(MockChatXMLHttpRequest.onSend).not.toHaveBeenCalled();
    expect(localDb.getConsents()).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).toContain('No data was sent');
    act(() => tree.unmount());
  });

  it('asks members to sign in again when the session is unavailable', async () => {
    jest.mocked(ensureSupabaseSession).mockResolvedValueOnce(null);
    localDb.setUser(makeUser(true));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'best chest workout?');
    expect(MockChatXMLHttpRequest.onSend).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain('Please sign in again to use the AI Coach');
    act(() => tree.unmount());
  });

  it('opens a fresh chat after reopen while preserving the previous conversation', async () => {
    localDb.setUser(makeUser(false));
    const first = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(first, 'best chest workout?');
    expect(JSON.stringify(first.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => first.unmount());

    // Reopening starts a blank thread, but the previous exchange remains saved.
    const second = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {});
    const text = JSON.stringify(second.toJSON());
    expect(text).toContain('Hello! I am your REPLOOP AI Coach');
    expect(text).not.toContain('best chest workout?');
    expect(text).not.toContain(AI_MEMBERSHIP_PROMPT);
    act(() => second.root.findByProps({ accessibilityLabel: 'Chat history' }).props.onPress());
    expect(JSON.stringify(second.toJSON())).toContain('best chest workout?');
    act(() => second.unmount());
  });

  it('starts a new chat on a new day and keeps the previous chat in history', async () => {
    localDb.setUser(makeUser(false));
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = [
      yesterday.getFullYear(),
      String(yesterday.getMonth() + 1).padStart(2, '0'),
      String(yesterday.getDate()).padStart(2, '0'),
    ].join('-');
    const oldConversation = {
      id: 'yesterday-chat',
      title: "Yesterday's workout plan",
      updatedAt: yesterday.toISOString(),
      messages: [
        { role: 'assistant', content: 'Hello! I am your REPLOOP AI Coach. How can I help you today?' },
        { role: 'user', content: "Yesterday's workout plan" },
      ],
    };
    await safeStorage.setItem('reploop_ai_chat_v1:u1', JSON.stringify({
      conversations: [oldConversation],
      activeChatId: oldConversation.id,
      activeChatDay: yesterdayKey,
    }));

    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {});
    expect(JSON.stringify(tree.toJSON())).toContain('Hello! I am your REPLOOP AI Coach');
    expect(JSON.stringify(tree.toJSON())).not.toContain("Yesterday's workout plan");

    act(() => tree.root.findByProps({ accessibilityLabel: 'Chat history' }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("Yesterday's workout plan");
    const persisted = JSON.parse((await safeStorage.getItem('reploop_ai_chat_v1:u1')) || '{}');
    expect(persisted.conversations).toHaveLength(2);
    expect(persisted.activeChatId).not.toBe(oldConversation.id);
    act(() => tree.unmount());
  });

  it('starts a separate chat and restores previous conversations from history', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await sendMessage(tree, 'First conversation topic');
    expect(JSON.stringify(tree.toJSON())).toContain('First conversation topic');

    act(() => tree.root.findByProps({ accessibilityLabel: 'Chat history' }).props.onPress());
    act(() => tree.root.findByProps({ accessibilityLabel: 'Start new chat' }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain('Hello! I am your REPLOOP AI Coach');
    expect(JSON.stringify(tree.toJSON())).not.toContain('First conversation topic');

    act(() => tree.root.findByProps({ accessibilityLabel: 'Chat history' }).props.onPress());
    const firstChat = tree.root.findByProps({
      accessibilityLabel: 'Open conversation First conversation topic',
    });
    await act(async () => {
      await firstChat.props.onPress();
    });
    expect(JSON.stringify(tree.toJSON())).toContain('First conversation topic');
    expect(JSON.stringify(tree.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);

    const persisted = JSON.parse((await safeStorage.getItem('reploop_ai_chat_v1:u1')) || '{}');
    expect(persisted.conversations).toHaveLength(2);
    expect(persisted.conversations.some((conversation: { title: string }) =>
      conversation.title === 'First conversation topic'
    )).toBe(true);
    act(() => tree.unmount());
  });

  it('migrates the existing single-chat history into chat history', async () => {
    localDb.setUser(makeUser(false));
    await safeStorage.setItem('reploop_ai_chat_v1:u1', JSON.stringify([
      { role: 'assistant', content: 'Hello! I am your REPLOOP AI Coach. How can I help you today?' },
      { role: 'user', content: 'Keep my old conversation' },
    ]));

    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const persisted = JSON.parse((await safeStorage.getItem('reploop_ai_chat_v1:u1')) || '{}');
    expect(persisted.conversations.some((conversation: { title?: string }) =>
      conversation.title === 'Keep my old conversation'
    )).toBe(true);
    act(() => tree.unmount());
  });

  it('shows just the greeting with no stored history', async () => {
    localDb.setUser(makeUser(false));
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    await act(async () => {
      await Promise.resolve();
    });
    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('Hello! I am your REPLOOP AI Coach');
    expect(text).not.toContain(AI_MEMBERSHIP_PROMPT);
    act(() => tree.unmount());
  });

  it('does not show suggested prompt chips on a new chat', () => {
    localDb.setUser(makeUser(true));
    localDb.addConsent({
      id: 'ai-coach-consent',
      userId: 'u1',
      type: 'data_processing',
      documentVersion: 'ai-coach-gemini-1.0',
      acceptedAt: new Date().toISOString(),
    });
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).not.toContain('ASK YOUR AI COACH');
    expect(rendered).not.toContain('Plan a push day');
    expect(rendered).not.toContain('Fix my bench stall');
    act(() => tree.unmount());
  });

  it('keeps the reference-style single-line composer above the keyboard', () => {
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    expect(tree.root.findByType(TextInput).props.multiline).not.toBe(true);
    expect(tree.root.findByType(TextInput).props.accessibilityLabel).toBe('Message REPLOOP AI');
    expect(tree.root.findByProps({ accessibilityLabel: 'Send message' })).toBeTruthy();
    act(() => tree.unmount());
  });

  it('matches the reference chat header and opens history as a drawer', () => {
    const tree = mount(<AiChatScreen onBack={() => {}} />);
    const header = tree.root.findByProps({ testID: 'ai-chat-header' });
    const historyButton = tree.root.findByProps({ testID: 'ai-chat-header-history' });

    expect(header.props.style.paddingTop).toBe(METRICS.insets.top + 12);
    expect(header.findAll((node) => node === historyButton)).toHaveLength(1);
    expect(JSON.stringify(tree.toJSON())).not.toContain('Your personal training assistant');
    expect(historyButton.props.accessibilityLabel).toBe('Chat history');
    act(() => historyButton.props.onPress());
    expect(tree.root.findByProps({ accessibilityLabel: 'Start new chat' })).toBeTruthy();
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
      // Move the composer above the keyboard on both platforms.
      expect(body().props.style.paddingBottom).toBe(330);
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
    expect(MockChatXMLHttpRequest.onSend).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain(AI_MEMBERSHIP_PROMPT);
    act(() => tree.unmount());
  });
});
