import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet, Text } from 'react-native';
import type { LoggedSet, WorkoutSession, WorkoutTemplate } from '../../types';
import { WorkoutPreviewModal } from './WorkoutPreviewModal';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function mountPreview(options: {
  template?: WorkoutTemplate;
  sessions?: WorkoutSession[];
  sets?: LoggedSet[];
} = {}) {
  const onClose = jest.fn();
  const onStartWorkout = jest.fn();
  const templates = options.template ? [options.template] : [];
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <WorkoutPreviewModal
          isOpen
          onClose={onClose}
          initialTemplate={options.template}
          templates={templates}
          sessions={options.sessions || []}
          sets={options.sets || []}
          onStartWorkout={onStartWorkout}
        />
      </SafeAreaProvider>
    );
  });
  return { tree: tree!, onClose, onStartWorkout };
}

function makeTemplate(): WorkoutTemplate {
  return {
    id: 'template',
    userId: 'user',
    name: 'Push day',
    sortOrder: 0,
    exercises: [{ id: 'template-exercise', templateId: 'template', exerciseId: 'ex_bb_bench', plannedSets: 3, sortOrder: 0 }],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function makeSession(id: string, daysAgo: number): WorkoutSession {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  return {
    id,
    userId: 'user',
    name: 'Push day',
    startedAt: date,
    durationSeconds: 1800,
    status: 'completed',
    createdAt: date,
    updatedAt: date,
  };
}

function makeSet(id: string, sessionId: string, reps: number, daysAgo = 0): LoggedSet {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  return {
    id,
    userId: 'user',
    sessionId,
    exerciseId: 'ex_bb_bench',
    setIndex: 1,
    weightKg: 60,
    reps,
    type: 'working',
    performedAt: date,
    createdAt: date,
    updatedAt: date,
  };
}

function visibleText(tree: ReturnType<typeof create>): string[] {
  return tree.root.findAllByType(Text).map((text) => {
    const flatten = (value: unknown): string => {
      if (Array.isArray(value)) return value.map(flatten).join('');
      return String(value ?? '');
    };
    return flatten(text.props.children);
  });
}

describe('WorkoutPreviewModal day picker', () => {
  it('opens an opaque inline day panel and closes it after selecting a day', () => {
    const { tree } = mountPreview();

    act(() => tree.root.findByProps({ testID: 'workout-day-picker' }).props.onPress());

    const menu = tree.root.findByProps({ testID: 'workout-day-options' });
    const menuStyle = StyleSheet.flatten(menu.props.style);
    expect(menuStyle.position).toBeUndefined();
    expect(menuStyle.backgroundColor).toBe('#000000');
    expect(tree.root.findByProps({ testID: 'workout-day-option-monday' })).toBeTruthy();

    act(() => tree.root.findByProps({ testID: 'workout-day-option-monday' }).props.onPress());

    expect(tree.root.findByProps({ testID: 'workout-day-picker' }).props.accessibilityLabel)
      .toBe('Workout day: Monday');
    expect(tree.root.findAllByProps({ testID: 'workout-day-options' })).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('highlights the selected day with the theme accent', () => {
    const { tree } = mountPreview();
    act(() => tree.root.findByProps({ testID: 'workout-day-picker' }).props.onPress());

    const selectedDay = tree.root.findAll(
      (node) => node.props.accessibilityState?.selected === true
    )[0];
    expect(StyleSheet.flatten(selectedDay.props.style).backgroundColor).toBe('#FFFFFF');
    act(() => tree.unmount());
  });
});

describe('WorkoutPreviewModal workout metrics', () => {
  it('does not claim progress when an exercise has no logged history', () => {
    const { tree } = mountPreview({ template: makeTemplate() });
    const labels = visibleText(tree);

    expect(labels).toContain('No history yet');
    expect(labels).not.toContain('Growing');
    expect(labels).not.toContain('↑ 2.5 kg');
    expect(labels).toContain('3 planned sets');
    expect(labels).toContain('0 sets · last 7 days');
    act(() => tree.unmount());
  });

  it('shows the last logged performance and compares volume with the prior session', () => {
    const { tree } = mountPreview({
      template: makeTemplate(),
      sessions: [makeSession('recent', 1), makeSession('previous', 3)],
      sets: [
        makeSet('recent-set', 'recent', 8, 1),
        makeSet('previous-set', 'previous', 6, 3),
      ],
    });
    const labels = visibleText(tree);

    expect(labels).toContain('Last: 8 × 60 kg');
    expect(labels).toContain('3 planned sets');
    expect(labels).toContain('2 sets · last 7 days');
    expect(labels).toContain('+33% volume vs last time');
    act(() => tree.unmount());
  });
});
