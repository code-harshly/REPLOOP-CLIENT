import { Pressable, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { ThemeProvider, useTheme } from './tokens';

const ThemeProbe = () => {
  const { resolvedMode, setMode, tokens } = useTheme();
  return (
    <>
      <Text testID="active-theme">{`${resolvedMode}:${tokens.bg}`}</Text>
      <Pressable testID="set-light" onPress={() => setMode('light')} />
      <Pressable testID="set-dark" onPress={() => setMode('dark')} />
    </>
  );
};

describe('ThemeProvider', () => {
  it('updates theme consumers immediately when the mode changes', () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <ThemeProvider>
          <ThemeProbe />
        </ThemeProvider>,
      );
    });

    act(() => {
      tree.root.findByProps({ testID: 'set-light' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'active-theme' }).props.children).toBe('light:#FFFFFF');

    act(() => {
      tree.root.findByProps({ testID: 'set-dark' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'active-theme' }).props.children).toBe('dark:#000000');
  });
});
