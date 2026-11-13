import { create, act } from 'react-test-renderer';
import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { safeStorage } from '../../storage/storageAdapter';
import {
  createQuickWorkoutTemplate,
  getQuickWorkoutExercises,
  QuickWorkoutModal,
} from './QuickWorkoutModal';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function mountQuickWorkout() {
  await safeStorage.setItem('reploop_device_theme_mode', 'dark');
  const onClose = jest.fn();
  const onStartWorkout = jest.fn();
  let tree: ReturnType<typeof create> | undefined;
  await act(async () => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <QuickWorkoutModal
            isOpen
            onClose={onClose}
            userId="user-1"
            onStartWorkout={onStartWorkout}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    await safeStorage.getItem('reploop_device_theme_mode');
  });
  return { tree: tree!, onClose, onStartWorkout };
}

describe('QuickWorkoutModal recommendations', () => {
  it('recommends exercises for the selected muscle group', () => {
    const chestExercises = getQuickWorkoutExercises('Chest');
    expect(chestExercises.length).toBeGreaterThan(0);
    expect(chestExercises.length).toBeLessThanOrEqual(5);
    expect(chestExercises.every((exercise) => exercise.primaryMuscle === 'Chest')).toBe(true);
    expect(chestExercises[0].id).toBe('ex_bb_bench');
  });

  it('recommends a varied full-body workout', () => {
    const exercises = getQuickWorkoutExercises('Full Body');
    expect(exercises.map((exercise) => exercise.primaryMuscle)).toEqual([
      'Quads',
      'Chest',
      'Back',
      'Shoulders',
      'Back',
      'Core',
    ]);
  });

  it('builds a workout template with the recommended exercises and prescriptions', () => {
    const template = createQuickWorkoutTemplate('Chest', 'user-1', '2026-01-01T00:00:00.000Z');
    expect(template.userId).toBe('user-1');
    expect(template.name).toBe('Chest Workout');
    expect(template.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(template.exercises).toHaveLength(getQuickWorkoutExercises('Chest').length);
    expect(template.exercises.every((exercise) =>
      exercise.plannedSets === 3 && exercise.plannedReps === 8
    )).toBe(true);
    expect(template.exercises.every((exercise) =>
      EXERCISE_LIBRARY.some((entry) => entry.id === exercise.exerciseId)
    )).toBe(true);
  });

  it('shows themed, rounded muscle photos and starts the suggested workout', async () => {
    const { tree, onClose, onStartWorkout } = await mountQuickWorkout();
    expect(tree.root.findByProps({ accessibilityLabel: 'Choose Chest' })).toBeTruthy();
    expect(tree.root.findAllByType(Image).length).toBeGreaterThan(0);
    expect(tree.root.findAllByType(Image).some((image) =>
      image.props.source.uri === 'https://exercise-dataset.com/images/flat/bench-press-start.webp'
    )).toBe(true);
    const chestImage = tree.root.findAllByType(Image).find((image) =>
      image.props.source.uri === 'https://exercise-dataset.com/images/flat/bench-press-start.webp'
    );
    const chestImageStyle = StyleSheet.flatten(chestImage?.props.style);
    expect(chestImageStyle?.backgroundColor).toBe('#000000');
    expect(chestImageStyle?.borderRadius).toBe(12);
    expect(chestImageStyle?.height).toBe(160);
    expect(chestImage?.props.contentFit).toBe('cover');
    act(() => tree.root.findByProps({ accessibilityLabel: 'Choose Chest' }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain('Bench Press (Barbell)');
    expect(JSON.stringify(tree.toJSON())).toContain('Incline Dumbbell Bench Press');
    expect(tree.root.findByProps({ accessibilityLabel: 'Start Workout' })).toBeTruthy();
    act(() => tree.root.findByProps({ accessibilityLabel: 'Start Workout' }).props.onPress());
    expect(onStartWorkout).toHaveBeenCalledTimes(1);
    expect(onStartWorkout.mock.calls[0][0].name).toBe('Chest Workout');
    expect(onClose).toHaveBeenCalled();
    act(() => tree.unmount());
  });
});
