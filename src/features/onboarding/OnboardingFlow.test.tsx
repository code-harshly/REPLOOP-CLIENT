import { create, act, type ReactTestInstance } from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { OnboardingFlow } from './OnboardingFlow';
import { submitOnboarding } from './onboardingService';

jest.mock('./onboardingService', () => {
  const actual = jest.requireActual('./onboardingService');
  return {
    ...actual,
    loadOnboardingDraft: jest.fn(() => Promise.resolve({})),
    saveOnboardingDraft: jest.fn(() => Promise.resolve()),
    submitOnboarding: jest.fn(),
  };
});

// syncEngine pulls in NetInfo, whose native module crashes bare Jest workers.
jest.mock('../../sync/syncEngine', () => ({
  syncEngine: { triggerSync: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })) },
}));

// react-test-renderer does not render RN Modal content — stub the Modal
// implementation so the flow's screens are reachable in tests.
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const React = jest.requireActual('react');
  return {
    __esModule: true,
    default: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

const mockSubmit = submitOnboarding as unknown as jest.Mock;
const mountedTrees: ReturnType<typeof create>[] = [];

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function mountFlow(onDone: () => void) {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <OnboardingFlow isOpen onDone={onDone} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  mountedTrees.push(tree!);
  return tree!;
}

function textOf(node: ReactTestInstance): string {
  return node
    .findAllByType(Text)
    .map((t) =>
      Array.isArray(t.props.children)
        ? t.props.children.join('')
        : String(t.props.children ?? ''),
    )
    .join(' ');
}

/**
 * Prop-based search: this repo's jest setup resolves duplicate
 * react-native module identities, so findAllByType(Pressable) misses
 * rendered pressables. Matching onPress holders by their text works.
 */
function pressByText(root: ReactTestInstance, text: string) {
  const target = root
    .findAll((n) => typeof n.props?.onPress === 'function')
    .find((n) => {
      try {
        return textOf(n).includes(text);
      } catch {
        return false;
      }
    });
  if (!target) throw new Error(`No pressable containing text: ${text}`);
  act(() => {
    (target.props.onPress as () => void)();
  });
}

async function pressByTextAsync(root: ReactTestInstance, text: string) {
  const target = root
    .findAll((n) => typeof n.props?.onPress === 'function')
    .find((n) => {
      try {
        return textOf(n).includes(text);
      } catch {
        return false;
      }
    });
  if (!target) throw new Error(`No pressable containing text: ${text}`);
  await act(async () => {
    await (target.props.onPress as () => Promise<void>)();
  });
}

function visibleText(tree: ReturnType<typeof create>): string {
  return JSON.stringify(tree.toJSON());
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});

afterEach(() => {
  act(() => {
    for (const tree of mountedTrees.splice(0)) tree.unmount();
  });
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('OnboardingFlow submit failure', () => {
  it('shows an error and stays open when submitOnboarding rejects', async () => {
    mockSubmit.mockRejectedValueOnce(new Error('Network down'));
    const onDone = jest.fn();
    const tree = mountFlow(onDone);
    // Allow the draft-load effect to settle.
    await act(async () => {});

    // Step 1 → pick a level and continue.
    pressByText(tree.root, 'Beginner');
    pressByText(tree.root, 'Continue');

    // Step 2 → pick goal + activity, then review.
    pressByText(tree.root, 'Maintenance');
    pressByText(tree.root, 'Moderately Active');
    pressByText(tree.root, 'Review my plan');

    pressByText(tree.root, 'Continue');
    expect(visibleText(tree)).toContain('Choose your leaderboard');
    await pressByTextAsync(tree.root, 'Complete setup');

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    expect(visibleText(tree)).toContain('Network down');
  });

  it('dismisses the flow when submitOnboarding succeeds', async () => {
    mockSubmit.mockResolvedValueOnce(undefined);
    const onDone = jest.fn();
    const tree = mountFlow(onDone);
    await act(async () => {});

    pressByText(tree.root, 'Beginner');
    pressByText(tree.root, 'Continue');
    pressByText(tree.root, 'Maintenance');
    pressByText(tree.root, 'Moderately Active');
    pressByText(tree.root, 'Review my plan');
    pressByText(tree.root, 'Continue');
    await pressByTextAsync(tree.root, 'Complete setup');

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('OnboardingFlow leaderboard setup', () => {
  async function reachReview() {
    mockSubmit.mockResolvedValueOnce(undefined);
    const onDone = jest.fn();
    const tree = mountFlow(onDone);
    await act(async () => {});
    pressByText(tree.root, 'Intermediate');
    pressByText(tree.root, 'Continue');
    pressByText(tree.root, 'Muscle Gain');
    pressByText(tree.root, 'Very Active');
    pressByText(tree.root, 'Review my plan');
    return { tree, onDone };
  }

  it('submits the same payload shape as the two-step flow', async () => {
    const { tree } = await reachReview();
    pressByText(tree.root, 'Continue');
    await pressByTextAsync(tree.root, 'Complete setup');
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit.mock.calls[0][0]).toMatchObject({
      fitnessLevel: 'intermediate',
      primaryGoal: 'muscle_gain',
      activityLevel: 5,
      age: 25,
    });
    const payload = mockSubmit.mock.calls[0][0];
    expect(payload).toMatchObject({
      leaderboardCohort: 'home',
      leaderboardGymId: null,
      leaderboardOptIn: false,
    });
  });

  it('only opts users into public leaderboard display after explicit consent', async () => {
    const { tree } = await reachReview();
    pressByText(tree.root, 'Continue');
    const consent = tree.root.findByProps({ accessibilityRole: 'checkbox' });
    act(() => {
      (consent.props.onPress as () => void)();
    });
    await pressByTextAsync(tree.root, 'Complete setup');
    expect(mockSubmit.mock.calls[0][0].leaderboardOptIn).toBe(true);
    expect(mockSubmit.mock.calls[0][0].leaderboardCohort).toBe('home');
  });

  it('review screen summarizes level, goal, activity and targets', async () => {
    const { tree } = await reachReview();
    const text = visibleText(tree);
    expect(text).toContain('Your plan is ready');
    expect(text).toContain('Intermediate');
    expect(text).toContain('Muscle Gain');
    expect(text).toContain('Very Active');
    expect(text).toContain('Daily targets');
    expect(text).toContain('kcal');
  });

  it('live macro preview appears once goal + activity are chosen', async () => {
    const onDone = jest.fn();
    const tree = mountFlow(onDone);
    await act(async () => {});
    pressByText(tree.root, 'Beginner');
    pressByText(tree.root, 'Continue');
    expect(visibleText(tree)).toContain('Pick a goal and activity level');
    pressByText(tree.root, 'Weight Loss');
    pressByText(tree.root, 'Sedentary');
    expect(visibleText(tree)).toContain('Your estimated targets');
    expect(visibleText(tree)).toContain('kcal / day');
  });

  it('back navigation preserves selections', async () => {
    const { tree } = await reachReview();
    // Step 3 → back to metrics: goal/activity still selected.
    pressByText(tree.root, 'Back to metrics');
    expect(visibleText(tree)).toContain('Review my plan');
    // Back to level: intermediate still selected, continue again.
    pressByText(tree.root, 'Back to fitness level');
    pressByText(tree.root, 'Continue');
    pressByText(tree.root, 'Review my plan');
    expect(visibleText(tree)).toContain('Your plan is ready');
  });

  it('labels untouched wheels as estimates and clears on interaction', async () => {
    const onDone = jest.fn();
    const tree = mountFlow(onDone);
    await act(async () => {});
    pressByText(tree.root, 'Beginner');
    pressByText(tree.root, 'Continue');
    const countEstimates = () =>
      visibleText(tree).split('Estimate — adjust to your actual').length - 1;
    // Both wheels start as signup-placeholder estimates.
    expect(countEstimates()).toBe(2);
    // Touching the weight stepper clears only its caption.
    const stepper = tree.root.findByProps({ accessibilityLabel: 'Increase weight' });
    act(() => {
      (stepper.props.onPress as () => void)();
    });
    expect(countEstimates()).toBe(1);
  });

  it('review screen marks untouched measurements as estimates', async () => {
    const onDone = jest.fn();
    const tree = mountFlow(onDone);
    await act(async () => {});
    pressByText(tree.root, 'Beginner');
    pressByText(tree.root, 'Continue');
    pressByText(tree.root, 'Maintenance');
    pressByText(tree.root, 'Sedentary');
    pressByText(tree.root, 'Review my plan');
    // Neither wheel was touched: both rows carry the estimate tag.
    expect(visibleText(tree)).toContain('· estimate');
  });
});
