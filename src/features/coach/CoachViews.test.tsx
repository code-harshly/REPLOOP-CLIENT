import React from 'react';
import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { CoachScreen, AiChatScreen, AiChatModal } from './CoachViews';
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

  it('mounts the Expert Coaches tab', () => {
    const tree = mount(<CoachScreen />);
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
