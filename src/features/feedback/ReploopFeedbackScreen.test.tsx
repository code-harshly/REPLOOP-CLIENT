import { create, act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Rect } from 'react-native-svg';
import { ReploopFeedbackScreen } from './ReploopFeedbackScreen';

function mountScreen(initialValue: number, themeMode: 'light' | 'dark') {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <ReploopFeedbackScreen initialValue={initialValue} themeMode={themeMode} />
    );
  });
  return tree!;
}

describe('ReploopFeedbackScreen theme colors', () => {
  it('defaults the mood rating to good', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(<ReploopFeedbackScreen themeMode="light" />);
    });

    expect(
      tree!.root.findAllByType(Text).some((text) => text.props.children === 'GOOD')
    ).toBe(true);

    act(() => tree!.unmount());
  });

  it.each([
    { value: 0, label: 'BAD', color: '#EF4444' },
    { value: 0.5, label: 'NOT BAD', color: '#FACC15' },
    { value: 1, label: 'GOOD', color: '#22C55E' },
  ])('uses the mood color for the $label face and label', ({ value, label, color }) => {
    const tree = mountScreen(value, 'light');
    const faceParts = tree.root.findAllByType(Rect);
    const moodLabel = tree.root
      .findAllByType(Text)
      .find((text) => text.props.children === label);

    expect(moodLabel).toBeTruthy();
    expect(faceParts.length).toBeGreaterThan(0);
    expect(faceParts.every((part) => part.props.fill === color)).toBe(true);
    expect(StyleSheet.flatten(moodLabel!.props.style).color).toBe(color);

    act(() => tree.unmount());
  });

  it.each([
    { mode: 'light' as const, background: '#FFFFFF', ink: '#0A0A0A' },
    { mode: 'dark' as const, background: '#000000', ink: '#FFFFFF' },
  ])('uses the $mode app theme for neutral UI', ({ mode, background, ink }) => {
    const tree = mountScreen(0.5, mode);
    const screen = tree.root.findByType(SafeAreaView);
    const prompt = tree.root
      .findAllByType(Text)
      .find(
        (text) =>
          Array.isArray(text.props.children) &&
          text.props.children.includes('How was your workout')
      );

    expect(prompt).toBeTruthy();
    expect(StyleSheet.flatten(screen.props.style).backgroundColor).toBe(background);
    expect(StyleSheet.flatten(prompt!.props.style).color).toBe(ink);

    act(() => tree.unmount());
  });
});
