import { create, act, ReactTestInstance } from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { FloatingNav } from './FloatingNav';

/**
 * The green dot is the app's only "new coach message" signal on the tab bar,
 * so lock its two states: absent by default, present when `dots` says so.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const render = (dots?: { coach?: boolean }) => {
  let tree: any;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <FloatingNav
            currentTab="home"
            onSelectTab={() => {}}
            onOpenAiSheet={() => {}}
            {...(dots ? { dots } : {})}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree;
};

/** Host views only — the predicate also matches the composite wrapper. */
const dotCount = (tree: any): number =>
  tree.root.findAll(
    (n: any) => n.type === 'View' && n.props?.accessibilityLabel === 'New activity',
    { deep: true }
  ).length;

describe('FloatingNav new-activity dot', () => {
  it('renders no dot when dots are not provided', () => {
    const tree = render();
    expect(dotCount(tree)).toBe(0);
    act(() => tree.unmount());
  });

  it('renders a dot for a flagged tab', () => {
    const tree = render({ coach: true });
    expect(dotCount(tree)).toBe(1);
    act(() => tree.unmount());
  });

  it('renders no dot when the flag is false', () => {
    const tree = render({ coach: false });
    expect(dotCount(tree)).toBe(0);
    act(() => tree.unmount());
  });
});

describe('FloatingNav tab feedback', () => {
  it('updates the selected tab label immediately on press', () => {
    const tree = render();
    const labelStyle = (label: string) => {
      const node = tree.root.findAll(
        (item: ReactTestInstance) => item.type === Text && item.props.children === label
      )[0];
      return (node?.props.style as Array<{ fontWeight?: string }>).at(-1)?.fontWeight;
    };
    const tabButtons = tree.root
      .findAll((button: ReactTestInstance) =>
        typeof button.props.onPress === 'function' && typeof button.props.onLayout === 'function'
      );

    expect(labelStyle('Home')).toBe('700');
    expect(labelStyle('Workout')).toBe('500');
    act(() => tabButtons[1].props.onPress());
    expect(labelStyle('Home')).toBe('500');
    expect(labelStyle('Workout')).toBe('700');

    act(() => tree.unmount());
  });
});