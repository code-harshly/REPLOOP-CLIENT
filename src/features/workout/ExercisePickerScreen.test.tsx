import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ScrollView, StyleSheet } from 'react-native';
import { ThemeProvider } from '../../theme/tokens';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { Image } from 'expo-image';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function mountPicker(over: Partial<React.ComponentProps<typeof ExercisePickerScreen>> = {}) {
  const onClose = jest.fn();
  const onSelectExercise = jest.fn();
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <ExercisePickerScreen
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

describe('ExercisePickerScreen exercise browsing', () => {
  it('includes RepDB exercises while preserving existing exercise IDs', () => {
    expect(EXERCISE_LIBRARY.length).toBeGreaterThan(650);
    expect(EXERCISE_LIBRARY.find((exercise) => exercise.name === 'Dumbbell Bench Press')?.id)
      .toBe('ex_db_bench');
    expect(EXERCISE_LIBRARY.find((exercise) => exercise.id === 'ex_single_arm_pulldown')?.repdbId)
      .toBe('one-arm-lat-pulldown');
    expect(EXERCISE_LIBRARY.find((exercise) => exercise.id === 'ex_tricep_rope_pushdown')?.repdbId)
      .toBe('tricep-pushdown');
    expect(EXERCISE_LIBRARY.find((exercise) => exercise.id === 'ex_bb_bench')?.images?.start)
      .toBe('images/flat/bench-press-start.webp');
    expect(EXERCISE_LIBRARY.find((exercise) => exercise.id === 'ex_chest_supported_row')?.images?.start)
      .toBe('images/flat/chest-supported-machine-row-start.webp');
    expect(EXERCISE_LIBRARY.find((exercise) => exercise.id === 'ex_cable_fly_low_high')?.images?.start)
      .toBe('images/flat/cable-fly-start.webp');
    expect(EXERCISE_LIBRARY.some((exercise) => exercise.name === '90/90 Hold')).toBe(true);
  });

  it('shows a few image-backed suggestions before searching', () => {
    const { tree } = mountPicker();
    expect(textOf(tree)).toContain('Popular exercises');
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_bb_bench' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_incline_db_bench' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_pec_deck' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_bb_bent_row' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_bb_squat' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_bb_deadlift' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_overhead_press' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_lat_pulldown' })).toBeTruthy();
    expect(tree.root.findAllByType(Image).length).toBeGreaterThan(0);
    expect(tree.root.findAll((node: any) =>
      node.type === 'ScrollView' && node.props?.horizontal === true
    )).toHaveLength(0);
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

  it('shows every primary-muscle exercise first when searching a muscle group', () => {
    const { tree } = mountPicker();
    const chestIds = EXERCISE_LIBRARY
      .filter((exercise) => exercise.primaryMuscle === 'Chest')
      .map((exercise) => exercise.id);
    act(() => searchInput(tree).props.onChangeText('Chest'));
    const renderedIds = Array.from(new Set(tree.root.findAll(
      (node: any) => typeof node.props?.testID === 'string' &&
        node.props.testID.startsWith('exercise-result-card-')
    ).map((node: any) => node.props.testID.replace('exercise-result-card-', ''))));
    expect(renderedIds.slice(0, chestIds.length)).toEqual(chestIds);
    act(() => tree.unmount());
  });

  it('renders as a full-screen page without a top inset or native modal', () => {
    const { tree } = mountPicker();
    const screen = tree.root.findByProps({ testID: 'exercise-picker-screen' });
    expect(screen.props.style[1].paddingTop).toBeUndefined();
    expect(tree.root.findAll((node: any) => String(node.type) === 'Modal')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('uses consistent page gutters and compact card padding', () => {
    const { tree } = mountPicker();
    const search = tree.root.findByProps({ testID: 'exercise-search-container' });
    const grid = tree.root.findByProps({ testID: 'exercise-result-grid' });
    const card = tree.root.findByProps({ testID: 'exercise-result-card-ex_bb_bench' });
    const searchInputField = search.findByProps({ placeholder: 'Search exercises...' });

    expect(StyleSheet.flatten(search.props.style).marginHorizontal).toBe(16);
    expect(StyleSheet.flatten(searchInputField.props.style).minWidth).toBe(0);
    const heading = tree.root.findByProps({ testID: 'exercise-suggestions-heading' });
    expect(StyleSheet.flatten(heading.props.style).marginHorizontal).toBe(24);
    expect(StyleSheet.flatten(heading.props.style).paddingHorizontal).toBeUndefined();
    expect(StyleSheet.flatten(grid.props.style).width).toBe('100%');
    expect(StyleSheet.flatten(grid.props.style).boxSizing).toBe('border-box');
    expect(StyleSheet.flatten(grid.props.style).paddingHorizontal).toBe(16);
    expect(StyleSheet.flatten(card.props.style).maxWidth).toBe('48%');
    expect(StyleSheet.flatten(card.props.style).padding).toBe(12);
    act(() => tree.unmount());
  });

  it('shows a RepDB thumbnail in the result card and full illustration in details', () => {
    const { tree } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('90/90 Hold');
    });
    const thumbnail = tree.root.findAllByType(Image).find((image) =>
      image.props.source.uri === 'https://exercise-dataset.com/images/flat/90-90-hold-main.webp'
    );
    expect(thumbnail).toBeTruthy();
    if (!thumbnail) throw new Error('Expected exercise card thumbnail');
    expect(thumbnail.props.source.uri).toBe(
      'https://exercise-dataset.com/images/flat/90-90-hold-main.webp'
    );
    expect(thumbnail.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: '100%', height: 120 })])
    );
    expect(tree.root.findByProps({ testID: 'exercise-result-grid' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'exercise-result-card-repdb_90-90-hold' })).toBeTruthy();

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'View details for 90/90 Hold' }).props.onPress();
    });
    const images = tree.root.findAllByType(Image);
    expect(images.filter((image) =>
      image.props.source.uri === 'https://exercise-dataset.com/images/flat/90-90-hold-main.webp'
    )).toHaveLength(1);
    expect(images.every((image) => image.props.cachePolicy === 'disk')).toBe(true);
    expect(textOf(tree)).toContain('How to do it');
    act(() => tree.unmount());
  });

  it('adds from the card button without opening exercise details', () => {
    jest.useFakeTimers();
    const { tree, onSelectExercise } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('90/90 Hold');
    });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Add 90/90 Hold' }).props.onPress();
    });

    expect(onSelectExercise).toHaveBeenCalledWith(
      EXERCISE_LIBRARY.find((exercise) => exercise.name === '90/90 Hold')
    );
    expect(textOf(tree)).not.toContain('How to do it');
    expect(tree.root.findByProps({ accessibilityLabel: 'View details for 90/90 Hold' })).toBeTruthy();
    act(() => jest.advanceTimersByTime(1500));
    act(() => tree.unmount());
    jest.useRealTimers();
  });

  it('loads the RepDB illustration for the existing barbell bench press', () => {
    const { tree } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('Bench Press (Barbell)');
    });
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'View details for Bench Press (Barbell)' }).props.onPress();
    });

    const images = tree.root.findAllByType(Image);
    expect(images.some((image) =>
      image.props.source.uri === 'https://exercise-dataset.com/images/flat/bench-press-start.webp'
    )).toBe(true);
    act(() => tree.unmount());
  });

  it('keeps the add exercise action fixed outside the details scroll area', () => {
    const { tree } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('Bench Press (Barbell)');
    });
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'View details for Bench Press (Barbell)' }).props.onPress();
    });

    const footer = tree.root.findByProps({ testID: 'exercise-details-footer' });
    expect(footer.findByProps({ accessibilityLabel: 'Add exercise to workout' })).toBeTruthy();
    expect(footer.findAllByType(ScrollView)).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('insets exercise detail content and constrains long detail rows to the page width', () => {
    const { tree } = mountPicker();
    act(() => {
      searchInput(tree).props.onChangeText('Bench Press (Barbell)');
    });
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'View details for Bench Press (Barbell)' }).props.onPress();
    });

    const detailsScroll = tree.root.findByProps({ testID: 'exercise-details-scroll' });
    const detailsContent = StyleSheet.flatten(detailsScroll.props.contentContainerStyle);
    const meta = StyleSheet.flatten(tree.root.findByProps({ testID: 'exercise-details-meta' }).props.style);
    const instructions = StyleSheet.flatten(
      tree.root.findByProps({ testID: 'exercise-details-instructions' }).props.style
    );
    const footer = StyleSheet.flatten(tree.root.findByProps({ testID: 'exercise-details-footer' }).props.style);

    expect(detailsContent.paddingHorizontal).toBe(24);
    expect(detailsContent.width).toBeUndefined();
    expect(meta.alignSelf).toBe('stretch');
    expect(instructions.minWidth).toBe(0);
    expect(footer.paddingHorizontal).toBe(24);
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
    expect(tree.root.findByProps({ testID: 'exercise-result-card-ex_bb_bench' })).toBeTruthy();
    act(() => tree.unmount());
  });
});
