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
  jest.clearAllMocks();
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

    // Step 2 → pick goal + activity, then submit.
    pressByText(tree.root, 'Maintenance');
    pressByText(tree.root, 'Moderately Active');
    await pressByTextAsync(tree.root, 'Complete Profile');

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
    await pressByTextAsync(tree.root, 'Complete Profile');

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
