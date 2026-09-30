import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { safeStorage } from '../../storage/storageAdapter';
import { DARK_THEME, LIGHT_THEME, ThemeProvider } from '../../theme/tokens';
import { ExercisePickerModal } from './ExercisePickerModal';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function mountPicker(over: Partial<React.ComponentProps<typeof ExercisePickerModal>> = {}) {
  const onClose = jest.fn();
  const onSelectExercise = jest.fn();
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <ExercisePickerModal
            isOpen
            onClose={onClose}
            onSelectExercise={onSelectExercise}
            selectedExerciseIds={[]}
            {...over}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return { tree: tree!, onClose, onSelectExercise };
}

/** Collect every string leaf under a rendered node (host or composite). */
function allText(inst: { children?: unknown }): string {
  const parts: string[] = [];
  const walk = (n: unknown): void => {
    if (typeof n === 'string' || typeof n === 'number') parts.push(String(n));
    else if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === 'object' && 'children' in n) {
      walk((n as { children?: unknown }).children);
    }
  };
  walk(inst.children);
  return parts.join('');
}

function textOf(tree: ReturnType<typeof create>): string {
  return JSON.stringify(tree.toJSON());
}

function searchInput(tree: ReturnType<typeof create>) {
  const nodes = tree.root.findAll(
    (n: any) => n.props?.placeholder === 'Search exercises...' && typeof n.props?.onChangeText === 'function'
  );
  expect(nodes.length).toBeGreaterThan(0);
  return nodes[0];
}

/** Picker result rows carry the "Muscle • Equipment" meta line. */
function resultRows(tree: ReturnType<typeof create>) {
  return tree.root.findAll(
    (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes(' • ')
  );
}

function pressByText(tree: ReturnType<typeof create>, text: string) {
  const nodes = tree.root.findAll(
    (n: any) => typeof n.props?.onPress === 'function' && allText(n) === text
  );
  expect(nodes.length).toBeGreaterThan(0);
  act(() => {
    nodes[0].props.onPress();
  });
}

describe('ExercisePickerModal lag guard', () => {
  it('renders no exercise rows until searching or filtering', () => {
    const { tree } = mountPicker();
    expect(resultRows(tree)).toHaveLength(0);
    expect(textOf(tree)).toContain('Find your exercise');
    expect(textOf(tree)).not.toContain('Bench Press (Barbell)');
    act(() => tree.unmount());
  });

  it('renders matches once the athlete types', () => {
    const { tree } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('bench');
    });
    const rows = resultRows(tree);
    expect(rows.length).toBeGreaterThan(0);
    expect(textOf(tree)).toContain('Bench Press (Barbell)');
    act(() => tree.unmount());
  });

  it('browsing a muscle chip alone renders that group', () => {
    const { tree } = mountPicker();
    pressByText(tree, 'Chest');
    const rows = resultRows(tree);
    expect(rows.length).toBeGreaterThan(0);
    expect(textOf(tree)).toContain('Bench Press (Barbell)');
    expect(textOf(tree)).not.toContain('Barbell Deadlift');
    act(() => tree.unmount());
  });

  it('caps rendered rows at 40 with a narrowing hint', () => {
    const { tree } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('a');
    });
    expect(resultRows(tree)).toHaveLength(40);
    // Text nodes split in JSON, so match the static fragment.
    expect(textOf(tree)).toContain('Showing first');
    expect(textOf(tree)).toContain('keep typing to narrow');
    act(() => tree.unmount());
  });

  it('resets the query on close so reopening starts idle', () => {
    const { tree, onClose } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('bench');
    });
    expect(resultRows(tree).length).toBeGreaterThan(0);
    pressByText(tree, 'Done');
    expect(onClose).toHaveBeenCalled();
    expect(searchInput(tree).props.value).toBe('');
    expect(resultRows(tree)).toHaveLength(0);
    act(() => tree.unmount());
  });

  describe('active muscle chip contrast', () => {
    const THEME_STORAGE_KEY = 'reploop_device_theme_mode';

    const flat = (style: any, acc: Record<string, any> = {}): Record<string, any> => {
      if (!style) return acc;
      if (Array.isArray(style)) { style.forEach((s) => flat(s, acc)); return acc; }
      if (typeof style === 'object') Object.assign(acc, style);
      return acc;
    };

    async function mountThemed(theme: 'light' | 'dark') {
      await safeStorage.setItem(THEME_STORAGE_KEY, theme);
      let tree: ReturnType<typeof create> | undefined;
      await act(() => {
        tree = create(
          <SafeAreaProvider initialMetrics={METRICS}>
            <ThemeProvider>
              <ExercisePickerModal
                isOpen
                onClose={() => {}}
                onSelectExercise={() => {}}
                selectedExerciseIds={[]}
              />
            </ThemeProvider>
          </SafeAreaProvider>
        );
      });
      return tree!;
    }

    function chipTextColor(tree: ReturnType<typeof create>, label: string): string {
      const node = tree.root.findAll(
        (n: any) => n.type === 'Text' && allText(n) === label
      )[0];
      expect(node).toBeTruthy();
      return flat(node.props.style).color;
    }

    it.each([
      ['light', LIGHT_THEME.onAccent],
      ['dark', DARK_THEME.onAccent],
    ] as const)('uses onAccent text on the accent fill in %s mode', async (theme, expected) => {
      const tree = await mountThemed(theme);
      pressByText(tree, 'Chest');
      expect(chipTextColor(tree, 'Chest')).toBe(expected);
      act(() => tree.unmount());
    });
  });
});
