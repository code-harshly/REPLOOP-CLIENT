import { create, act } from 'react-test-renderer';
import { Modal, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import {
  WorkoutScreen,
  getAssignedTemplates,
  getLiveLinkedCoachIds,
  shouldRequestFirstWorkoutFeedback,
} from './WorkoutScreen';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { Button, Card, Input } from '../../components/ui/BasicComponents';
import { Dialog } from '../../components/ui/Modals';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { WorkoutCompletionScreen } from './WorkoutCompletionScreen';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { localDb } from '../../db/localDb';
import type { LoggedSet, WorkoutSession, WorkoutTemplate, User } from '../../types';

// syncEngine pulls in NetInfo, whose native module crashes bare Jest workers.
jest.mock('../../sync/syncEngine', () => ({
  syncEngine: { triggerSync: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })) },
}));
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ volume: 1, play: jest.fn() }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function makeUser(): User {
  const now = new Date().toISOString();
  return {
    id: 'u1',
    email: 'u1@example.com',
    name: 'Alex',
    dob: '1995-04-01',
    sex: 'male',
    heightCm: 180,
    weightKg: 80,
    unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
    createdAt: now,
    updatedAt: now,
  };
}

function makeTemplate(
  id: string,
  name: string,
  assignedBy?: string | null,
  deletedAt?: string | null
): WorkoutTemplate {
  const now = new Date().toISOString();
  return {
    id,
    userId: 'u1',
    name,
    sortOrder: 0,
    exercises: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: deletedAt ?? null,
    assignedBy: assignedBy ?? null,
  };
}

function makeSession(id: string, status: WorkoutSession['status'], name = 'Test Workout'): WorkoutSession {
  const now = new Date().toISOString();
  return {
    id,
    userId: 'u1',
    name,
    startedAt: now,
    endedAt: status === 'completed' ? now : undefined,
    durationSeconds: status === 'completed' ? 1200 : 0,
    status,
    createdAt: now,
    updatedAt: now,
  };
}

function mountScreen(
  onOpenExplore: () => void = () => {},
  onTemplateEditorVisibilityChange?: (visible: boolean) => void,
  onCompletionVisibilityChange?: (visible: boolean) => void,
  onAskAiAboutExercise?: (prompt: string) => void,
  onCreateWorkoutWithAi?: (prompt: string) => void,
): ReturnType<typeof create> {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <WorkoutScreen
            onOpenExplore={onOpenExplore}
            onTemplateEditorVisibilityChange={onTemplateEditorVisibilityChange}
            onCompletionVisibilityChange={onCompletionVisibilityChange}
            onAskAiAboutExercise={onAskAiAboutExercise}
            onCreateWorkoutWithAi={onCreateWorkoutWithAi}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree!;
}

function textOf(tree: ReturnType<typeof create>): string {
  // Visible-text walk: JSON-stringifying the host tree drags in the
  // ScrollView's refreshControl element (fibers → template objects), which
  // both throws on cycles and leaks non-visible names into negative
  // assertions. Collecting Text children matches what the user actually sees
  // (same approach as OnboardingFlow.test.tsx).
  return tree.root
    .findAllByType(Text)
    .map((t) =>
      Array.isArray(t.props.children)
        ? t.props.children.map((c: unknown) => String(c ?? '')).join('')
        : String(t.props.children ?? '')
    )
    .join(' ');
}

beforeEach(async () => {
  await localDb.wipe();
  localDb.setUser(makeUser());
});

describe('getAssignedTemplates', () => {
  it('keeps only non-deleted coach-assigned templates', () => {
    const mine = makeTemplate('t1', 'Mine');
    const assigned = makeTemplate('t2', 'Coach Plan', 'coach-9');
    const deletedAssigned = makeTemplate('t3', 'Old Plan', 'coach-9', '2024-01-02T00:00:00.000Z');
    expect(getAssignedTemplates([mine, assigned, deletedAssigned])).toEqual([assigned]);
  });

  it('returns empty when nothing is assigned', () => {
    expect(getAssignedTemplates([makeTemplate('t1', 'Mine')])).toEqual([]);
  });
});

describe('shouldRequestFirstWorkoutFeedback', () => {
  it('asks only when this is the first non-deleted completed workout', () => {
    expect(shouldRequestFirstWorkoutFeedback([], 'active')).toBe(true);
    expect(
      shouldRequestFirstWorkoutFeedback(
        [{ id: 'active', status: 'in_progress' }, { id: 'old', status: 'completed' }],
        'active'
      )
    ).toBe(false);
    expect(
      shouldRequestFirstWorkoutFeedback(
        [{ id: 'old', status: 'completed', deletedAt: '2025-01-01T00:00:00.000Z' }],
        'active'
      )
    ).toBe(true);
  });
});

describe('WorkoutScreen first-completion feedback', () => {
  it('shows a contextual post-workout trend insight and routes its prompt to AI', () => {
    const now = new Date().toISOString();
    const exercise = EXERCISE_LIBRARY[0];
    const previousSessions = [
      makeSession('trend-previous-1', 'completed', 'Push Day'),
      makeSession('trend-previous-2', 'completed', 'Push Day'),
    ];
    previousSessions.forEach((previous, index) => {
      localDb.upsertSession(previous);
      localDb.upsertSet({
        id: `trend-previous-set-${index}`,
        userId: 'u1',
        sessionId: previous.id,
        exerciseId: exercise.id,
        setIndex: 1,
        weightKg: 100 + index * 10,
        reps: 10,
        type: 'working',
        completed: true,
        performedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    });
    const active = makeSession('active', 'in_progress', 'Push Day');
    localDb.upsertSession(active);
    localDb.upsertSet({
      id: 'trend-active-set',
      userId: 'u1',
      sessionId: active.id,
      exerciseId: exercise.id,
      setIndex: 1,
      weightKg: 50,
      reps: 8,
      type: 'working',
      completed: true,
      performedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const openAiChat = jest.fn();
    const tree = mountScreen(() => {}, undefined, undefined, openAiChat);
    act(() => tree.root.findByType(ActiveWorkoutView).props.onFinishSession());

    expect(textOf(tree)).toContain('Your volume is below your recent average.');
    act(() => {
      tree.root
        .findByProps({ accessibilityLabel: 'Ask AI: session trend for Push Day' })
        .props.onPress();
    });
    expect(openAiChat.mock.calls[0][0]).toContain('Workout diagnostic: volume / intensity dip');
    expect(openAiChat.mock.calls[0][0]).toContain('Current completed sets:');
    act(() => tree.unmount());
  });

  it('shows the completion screen before feedback after saving a first workout', () => {
    const navigationVisibility: boolean[] = [];
    localDb.upsertSession(makeSession('active', 'in_progress', 'First Workout'));
    const tree = mountScreen(() => {}, undefined, (visible) => navigationVisibility.push(visible));

    act(() => {
      tree.root.findByType(ActiveWorkoutView).props.onFinishSession();
    });

    expect(textOf(tree)).toContain('Nice work!');
    expect(textOf(tree)).toContain('You completed First Workout');
    expect(textOf(tree)).toContain('Total volume');
    expect(textOf(tree)).toContain('Intensity');
    expect(textOf(tree)).toContain('Workout duration');
    expect(textOf(tree)).toContain('Volume vs. last session');
    expect(textOf(tree)).toContain('Personal records');
    expect(textOf(tree)).toContain('Set-by-set volume');
    expect(textOf(tree)).toContain('Muscles trained');
    expect(navigationVisibility).toEqual([true]);
    act(() => tree.root.findByType(WorkoutCompletionScreen).props.onDone());
    expect(navigationVisibility).toEqual([true, false]);
    const feedbackModal = tree.root.findAllByType(Modal).find((modal) => modal.props.visible);
    expect(feedbackModal).toBeTruthy();
    expect(textOf(tree)).toContain('How was your workout');
    act(() => tree.unmount());
  });

  it('keeps the selfie action in the completion content instead of the bottom footer', () => {
    localDb.upsertSession(makeSession('active', 'in_progress'));
    const tree = mountScreen();
    act(() => tree.root.findByType(ActiveWorkoutView).props.onFinishSession());

    const completion = tree.root.findByType(WorkoutCompletionScreen);
    const scroll = completion.findByProps({ testID: 'workout-completion-scroll' });
    const selfieButton = scroll.findByProps({ testID: 'post-workout-selfie-cta' });
    const footer = completion.findByProps({ testID: 'workout-completion-footer' });

    expect(scroll.props.contentContainerStyle.paddingTop).toBe(METRICS.insets.top + 20);
    expect(completion.findByProps({ accessibilityLabel: 'REPLOOP logo' })).toBeTruthy();
    expect(footer.findAllByProps({ testID: 'post-workout-selfie-cta' })).toHaveLength(0);
    act(() => selfieButton.props.onPress());
    const selfieModal = completion.findAllByType(Modal).find((modal) => modal.props.visible);
    expect(selfieModal).toBeTruthy();
    expect(selfieModal?.props.statusBarTranslucent).toBe(true);
    expect(selfieModal?.props.navigationBarTranslucent).toBe(true);
    act(() => tree.unmount());
  });

  it('does not ask for feedback again after a previous completed workout', () => {
    localDb.upsertSession(makeSession('previous', 'completed'));
    localDb.upsertSession(makeSession('active', 'in_progress'));
    const tree = mountScreen();

    act(() => {
      tree.root.findByType(ActiveWorkoutView).props.onFinishSession();
    });

    expect(textOf(tree)).toContain('Nice work!');
    act(() => tree.root.findByType(WorkoutCompletionScreen).props.onDone());
    expect(tree.root.findAllByType(Modal).some((modal) => modal.props.visible)).toBe(false);
    act(() => tree.unmount());
  });
});

describe('ActiveWorkoutView weight entry', () => {
  it('updates untouched later sets as a multi-digit weight is entered', () => {
    const now = new Date().toISOString();
    const session = makeSession('active', 'in_progress');
    const exerciseId = EXERCISE_LIBRARY[0].id;
    localDb.upsertSession(session);
    [1, 2, 3].forEach((setIndex) => {
      const set: LoggedSet = {
        id: `set-${setIndex}`,
        userId: 'u1',
        sessionId: session.id,
        exerciseId,
        setIndex,
        weightKg: 0,
        reps: 8,
        type: 'working',
        completed: false,
        performedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      localDb.upsertSet(set);
    });

    const tree = mountScreen();
    const weightInputs = () =>
      tree.root
        .findAllByType(TextInput)
        .filter((input) => input.props.keyboardType === 'decimal-pad');

    act(() => weightInputs()[0].props.onChangeText('6'));
    expect(localDb.getSets(session.id).map((set) => set.weightKg)).toEqual([6, 6, 6]);

    act(() => weightInputs()[0].props.onChangeText('60'));
    expect(localDb.getSets(session.id).map((set) => set.weightKg)).toEqual([60, 60, 60]);
    act(() => tree.unmount());
  });
});

describe('ActiveWorkoutView plateau prompt', () => {
  it('shows the AI prompt after five matching workout loads below Add Set and opens a contextual chat', () => {
    const now = new Date().toISOString();
    const exercise = EXERCISE_LIBRARY[0];
    const previousSessions = Array.from({ length: 4 }, (_, index) =>
      makeSession(`past-${index}`, 'completed', 'Push Day')
    );
    previousSessions.forEach((previous, index) => {
      localDb.upsertSession(previous);
      localDb.upsertSet({
        id: `past-set-${index}`,
        userId: 'u1',
        sessionId: previous.id,
        exerciseId: exercise.id,
        setIndex: 1,
        weightKg: 80,
        reps: 8,
        type: 'working',
        completed: true,
        performedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    });

    const active = makeSession('active', 'in_progress', 'Push Day');
    localDb.upsertSession(active);
    localDb.upsertSet({
      id: 'active-set',
      userId: 'u1',
      sessionId: active.id,
      exerciseId: exercise.id,
      setIndex: 1,
      weightKg: 80,
      reps: 8,
      type: 'working',
      completed: true,
      performedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const openAiChat = jest.fn();
    const tree = mountScreen(() => {}, undefined, undefined, openAiChat);
    expect(textOf(tree)).toContain('Stuck at 80 kg for 5 sessions?');

    const renderedTree = JSON.stringify(tree.toJSON());
    expect(renderedTree.indexOf(`Add Set for ${exercise.name}`)).toBeLessThan(
      renderedTree.indexOf(`workout-diagnostic-weight_plateau-${exercise.id}`),
    );

    act(() => {
      tree.root
        .findByProps({ accessibilityLabel: `Ask AI: weight plateau for ${exercise.name}` })
        .props.onPress();
    });
    expect(openAiChat).toHaveBeenCalledWith(
      expect.stringContaining(`Exercise: ${exercise.name}`),
    );
    expect(openAiChat.mock.calls[0][0]).toContain('same top working weight of 80 kg for 5 consecutive sessions');
    expect(openAiChat.mock.calls[0][0]).toContain('Set 1: 80 kg × 8 reps');
    act(() => tree.unmount());
  });

  it('shows a weight-drop AI prompt using the latest completed exercise performance', () => {
    const now = new Date().toISOString();
    const exercise = EXERCISE_LIBRARY[0];
    const previous = makeSession('previous', 'completed', 'Push Day');
    const active = makeSession('active', 'in_progress', 'Push Day');
    localDb.upsertSession(previous);
    localDb.upsertSession(active);
    [previous, active].forEach((session, index) => {
      localDb.upsertSet({
        id: `drop-set-${index}`,
        userId: 'u1',
        sessionId: session.id,
        exerciseId: exercise.id,
        setIndex: 1,
        weightKg: index === 0 ? 50 : 45,
        reps: 8,
        type: 'working',
        completed: true,
        performedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    });

    const openAiChat = jest.fn();
    const tree = mountScreen(() => {}, undefined, undefined, openAiChat);
    expect(textOf(tree)).toContain(`Weight dropped on ${exercise.name} today (50 kg → 45 kg).`);

    act(() => {
      tree.root
        .findByProps({ accessibilityLabel: `Ask AI: load drop for ${exercise.name}` })
        .props.onPress();
    });
    expect(openAiChat.mock.calls[0][0]).toContain(
      `top working weight dropped from 50 kg to 45 kg`,
    );
    expect(openAiChat.mock.calls[0][0]).toContain('Set 1: 45 kg × 8 reps');
    act(() => tree.unmount());
  });

  it('shows a rep-falloff diagnostic after completed same-weight sets', () => {
    const now = new Date().toISOString();
    const exercise = EXERCISE_LIBRARY[0];
    const active = makeSession('rep-falloff-active', 'in_progress', 'Push Day');
    localDb.upsertSession(active);
    [12, 9, 6].forEach((reps, index) => {
      localDb.upsertSet({
        id: `rep-falloff-set-${index}`,
        userId: 'u1',
        sessionId: active.id,
        exerciseId: exercise.id,
        setIndex: index + 1,
        weightKg: 50,
        reps,
        type: 'working',
        completed: true,
        performedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    });

    const openAiChat = jest.fn();
    const tree = mountScreen(() => {}, undefined, undefined, openAiChat);
    expect(textOf(tree)).toContain(`Sharp rep drop across sets on ${exercise.name} (12 → 9 → 6).`);
    act(() => {
      tree.root
        .findByProps({ accessibilityLabel: `Ask AI: set fatigue for ${exercise.name}` })
        .props.onPress();
    });
    expect(openAiChat.mock.calls[0][0]).toContain('Set 2: 50 kg × 9 reps');
    act(() => tree.unmount());
  });
});

describe('WorkoutScreen coach section', () => {
  it('shows the coach count on the toggle and lists assigned programs', () => {
    localDb.upsertTemplate(makeTemplate('t1', 'My Push Day'));
    localDb.upsertTemplate(makeTemplate('t2', 'Coach Hypertrophy', 'coach-9'));

    const tree = mountScreen();
    expect(textOf(tree)).toContain('Coach (1)');

    act(() => {
      tree.root.findByType(GlassToggle).props.onChange('coach');
    });
    const text = textOf(tree);
    expect(text).toContain('Coach Hypertrophy');
    expect(text).toContain('FROM COACH');
    expect(text).toContain('Start Workout');
    expect(text).not.toContain('My Push Day');

    act(() => tree.unmount());
  });

  it('shows the empty state when no coach programs exist', () => {
    localDb.upsertTemplate(makeTemplate('t1', 'My Push Day'));

    const tree = mountScreen();
    act(() => {
      tree.root.findByType(GlassToggle).props.onChange('coach');
    });
    const text = textOf(tree);
    expect(text).toContain('No coach programs yet');

    act(() => tree.unmount());
  });

  it('shows assigned programs even when the cached pairings do not include their coach', () => {
    localDb.upsertTemplate(makeTemplate('t1', 'Old Demo Plan', 'coach-old'));
    localDb.upsertTemplate(makeTemplate('t2', 'Coach Hypertrophy', 'coach-9'));
    localDb.setLinkedCoaches([
      { coachId: 'other-coach', status: 'active', expiresAt: '2999-01-01T00:00:00.000Z' },
    ]);

    const tree = mountScreen();
    expect(textOf(tree)).toContain('Coach (2)');

    act(() => {
      tree.root.findByType(GlassToggle).props.onChange('coach');
    });
    const text = textOf(tree);
    expect(text).toContain('Coach Hypertrophy');
    expect(text).toContain('Old Demo Plan');

    act(() => tree.unmount());
  });

  it('shows the paired-but-nothing-assigned empty state', () => {
    localDb.setLinkedCoaches([
      { coachId: 'coach-9', status: 'active', expiresAt: '2999-01-01T00:00:00.000Z' },
    ]);

    const tree = mountScreen();
    act(() => {
      tree.root.findByType(GlassToggle).props.onChange('coach');
    });
    expect(textOf(tree)).toContain('No programs from your coach yet');

    act(() => tree.unmount());
  });
});

describe('WorkoutScreen template editor (meal-style builder)', () => {
  /** Seeds count toward the free cap, so clear them to test creation. */
  function clearTemplates() {
    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
  }

  function chooseCreateNewTemplate(tree: ReturnType<typeof create>) {
    const newTemplateButton = tree.root
      .findAllByType(Button)
      .find((button) => button.props.children === 'New Template');
    expect(newTemplateButton).toBeTruthy();
    act(() => newTemplateButton!.props.onPress());

    const createTemplateOption = tree.root
      .findAllByType(Button)
      .find((button) => button.props.children === 'Create New Template');
    expect(createTemplateOption).toBeTruthy();
    act(() => createTemplateOption!.props.onPress());
  }

  function openEditor(tree: ReturnType<typeof create>) {
    clearTemplates();
    chooseCreateNewTemplate(tree);
    const nameInput = tree.root
      .findAllByType(Input)
      .find((i) => i.props.label === 'Template Name');
    expect(nameInput).toBeTruthy();
    act(() => {
      nameInput!.props.onChange('Push Day');
    });
  }

  function addFirstExercise(tree: ReturnType<typeof create>) {
    // Two pickers mount (editor + preview modal); the editor's is titled
    // 'Add Exercise to Routine'.
    const picker = tree.root
      .findAllByType(ExercisePickerScreen)
      .find((m) => m.props.title === 'Add Exercise to Routine');
    expect(picker).toBeTruthy();
    act(() => {
      picker!.props.onSelectExercise(EXERCISE_LIBRARY[0]);
    });
  }

  function addExercise(tree: ReturnType<typeof create>, exerciseIndex: number) {
    const picker = tree.root
      .findAllByType(ExercisePickerScreen)
      .find((m) => m.props.title === 'Add Exercise to Routine');
    expect(picker).toBeTruthy();
    act(() => {
      picker!.props.onSelectExercise(EXERCISE_LIBRARY[exerciseIndex]);
    });
  }

  it('reorders exercises and saves their new order', () => {
    const tree = mountScreen();
    openEditor(tree);
    expect(textOf(tree)).not.toContain('QUICK START');
    addFirstExercise(tree);
    addExercise(tree, 1);

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Move Dumbbell Bench Press up' }).props.onPress();
    });
    const saveBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Save');
    act(() => {
      saveBtn!.props.onPress();
    });

    const saved = localDb.getTemplates().find((t) => t.name === 'Push Day');
    expect(saved?.exercises.map((exercise) => exercise.exerciseId)).toEqual([
      EXERCISE_LIBRARY[1].id,
      EXERCISE_LIBRARY[0].id,
    ]);
    expect(saved?.exercises.map((exercise) => exercise.sortOrder)).toEqual([0, 1]);
    act(() => tree.unmount());
  });

  it('adds an exercise card with no rep/weight/set controls', () => {
    const tree = mountScreen();
    openEditor(tree);
    addFirstExercise(tree);

    const text = textOf(tree);
    expect(text).toContain('Bench Press (Barbell)');
    expect(text).toContain('3 sets');
    expect(text).toContain('EXERCISES');
    // No configuration controls remain — pure pick-and-save. (Matched on
    // accessibility labels: bare 'Weight' would also hit fontWeight keys.)
    expect(
      tree.root.findAll(
        (n: any) =>
          typeof n.props?.accessibilityLabel === 'string' &&
          /^(Sets|Reps|Weight)/.test(n.props.accessibilityLabel)
      )
    ).toHaveLength(0);

    act(() => tree.unmount());
  });

  it('keeps exercise reorder actions on their own row and uses the coach notes field style', () => {
    const tree = mountScreen();
    openEditor(tree);
    addFirstExercise(tree);

    const header = tree.root.findAll(
      (node: any) => typeof node.props?.testID === 'string' &&
        node.props.testID.startsWith('template-exercise-header-')
    )[0];
    const exerciseId = header.props.testID.replace('template-exercise-header-', '');
    const actions = tree.root.findByProps({ testID: `template-exercise-actions-${exerciseId}` });
    expect(header.parent).toBe(actions.parent);

    const notesInput = tree.root.findAllByType(Input).find((input) => input.props.label === 'Notes');
    expect(notesInput?.props.multiline).toBeUndefined();
    act(() => tree.unmount());
  });

  it('keeps the new-template title after entering a name', () => {
    const tree = mountScreen();
    clearTemplates();
    chooseCreateNewTemplate(tree);
    const nameInput = tree.root.findAllByType(Input).find((input) => input.props.label === 'Template Name');
    act(() => nameInput!.props.onChange('Push Day'));

    expect(textOf(tree)).toContain('New Template');
    expect(textOf(tree)).not.toContain('Edit Template');
    act(() => tree.unmount());
  });

  it('saves the template exercise-only, without rep/weight targets', () => {
    const tree = mountScreen();
    openEditor(tree);
    addFirstExercise(tree);

    const saveBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Save');
    expect(saveBtn).toBeTruthy();
    act(() => {
      saveBtn!.props.onPress();
    });

    // The store seeds Push/Pull/Legs templates on wipe — find ours by name.
    const saved = localDb.getTemplates().find((t) => t.name === 'Push Day');
    expect(saved).toBeTruthy();
    expect(saved!.exercises).toHaveLength(1);
    expect(saved!.exercises[0]).toMatchObject({
      exerciseId: EXERCISE_LIBRARY[0].id,
      plannedSets: 3,
    });
    expect(saved!.exercises[0].plannedReps).toBeUndefined();
    expect(saved!.exercises[0].plannedWeightKg).toBeUndefined();

    act(() => tree.unmount());
  });

  it('keeps Save disabled until the template has a name', () => {
    const tree = mountScreen();
    clearTemplates();
    chooseCreateNewTemplate(tree);
    const saveBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Save');
    expect(saveBtn).toBeTruthy();
    expect(saveBtn!.props.disabled).toBe(true);

    act(() => tree.unmount());
  });

  it('opens the template editor as a full-page screen with a back action', () => {
    const tree = mountScreen();
    clearTemplates();
    chooseCreateNewTemplate(tree);

    expect(tree.root.findByProps({ testID: 'template-builder-screen' })).toBeTruthy();
    expect(tree.root.findByProps({ accessibilityLabel: 'Back to templates' })).toBeTruthy();
    expect(tree.root.findAll((node: any) => String(node.type) === 'Modal')).toHaveLength(0);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Back to templates' }).props.onPress();
    });
    expect(tree.root.findAllByProps({ testID: 'template-builder-screen' })).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('shows a discard confirmation when leaving a changed template', () => {
    const tree = mountScreen();
    clearTemplates();
    chooseCreateNewTemplate(tree);
    const nameInput = tree.root.findAllByType(Input).find((input) => input.props.label === 'Template Name');
    act(() => nameInput!.props.onChange('Push Day'));

    act(() => tree.root.findByProps({ accessibilityLabel: 'Back to templates' }).props.onPress());
    expect(textOf(tree)).toContain('Discard changes?');
    expect(textOf(tree)).toContain('unsaved template changes');

    const discardDialog = () => tree.root.findAllByType(Dialog).find((dialog) => dialog.props.isOpen)!;
    act(() => discardDialog().props.onClose());
    expect(textOf(tree)).not.toContain('Discard changes?');
    expect(tree.root.findAllByType(Input).find((input) => input.props.label === 'Template Name')?.props.value)
      .toBe('Push Day');

    act(() => tree.root.findByProps({ accessibilityLabel: 'Back to templates' }).props.onPress());
    act(() => discardDialog().props.onConfirm());
    expect(tree.root.findAllByProps({ testID: 'template-builder-screen' })).toHaveLength(0);
    expect(localDb.getTemplates()).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('hides the bottom navigation while the template editor is open', () => {
    const visibilityChanges: boolean[] = [];
    const tree = mountScreen(() => {}, (visible) => visibilityChanges.push(visible));
    clearTemplates();

    chooseCreateNewTemplate(tree);
    expect(visibilityChanges).toEqual([true]);

    act(() => tree.root.findByProps({ accessibilityLabel: 'Back to templates' }).props.onPress());
    expect(visibilityChanges).toEqual([true, false]);
    act(() => tree.unmount());
  });

  it('keeps Save in the fixed template header and the editor scroll safe content', () => {
    const tree = mountScreen();
    clearTemplates();

    chooseCreateNewTemplate(tree);

    const header = tree.root.findByProps({ testID: 'template-builder-header' });
    const fields = tree.root.findByProps({ testID: 'template-builder-fields' });
    expect(header.findAllByType(Button).some((button) => button.props.children === 'Save')).toBe(true);
    expect(StyleSheet.flatten(fields.props.contentContainerStyle).paddingBottom)
      .toBeGreaterThanOrEqual(METRICS.insets.bottom + 48);
    act(() => tree.unmount());
  });

  it('matches coach builder gutters and keeps form and exercise cards constrained', () => {
    const tree = mountScreen();
    openEditor(tree);
    addFirstExercise(tree);

    const header = tree.root.findByProps({ testID: 'template-builder-header' });
    const fields = tree.root.findByProps({ testID: 'template-builder-fields' });
    const exerciseSection = tree.root.findByProps({ testID: 'template-exercise-section' });
    const addExerciseButton = exerciseSection.findAllByType(Button)
      .find((button) => button.props.children === 'Add Exercise');
    const detailsSection = tree.root.findByProps({ testID: 'template-builder-details' });
    const templateNameField = tree.root.findAllByType(TextInput)
      .find((input) => input.props.placeholder === 'e.g. Upper Body Hypertrophy');
    const exerciseCard = tree.root.findAll(
      (node: any) => typeof node.props?.testID === 'string' &&
        node.props.testID.startsWith('template-exercise-card-')
    )[0];

    expect(StyleSheet.flatten(header.props.style).paddingHorizontal).toBe(16);
    expect(StyleSheet.flatten(header.props.style).boxSizing).toBe('border-box');
    expect(StyleSheet.flatten(fields.props.contentContainerStyle).width).toBe('100%');
    expect(StyleSheet.flatten(fields.props.contentContainerStyle).boxSizing).toBe('border-box');
    expect(StyleSheet.flatten(exerciseSection.props.style).marginHorizontal).toBe(16);
    expect(StyleSheet.flatten(detailsSection.props.style).marginHorizontal).toBe(16);
    expect(addExerciseButton).toBeTruthy();
    expect(addExerciseButton!.props.fullWidth).toBe(true);
    expect(templateNameField).toBeTruthy();
    expect(StyleSheet.flatten(templateNameField!.props.style).width).toBe('100%');
    expect(StyleSheet.flatten(templateNameField!.props.style).boxSizing).toBe('border-box');
    const exerciseContent = exerciseCard.findByType(Card);
    expect(StyleSheet.flatten(exerciseContent.props.style).width).toBe('100%');
    expect(StyleSheet.flatten(exerciseContent.props.style).paddingHorizontal).toBe(16);
    expect(StyleSheet.flatten(exerciseContent.props.style).paddingVertical).toBe(12);
    expect(StyleSheet.flatten(exerciseContent.props.style).boxSizing).toBe('border-box');
    expect(StyleSheet.flatten(exerciseContent.props.style).gap).toBe(12);
    const details = tree.root.findByProps({ testID: 'template-builder-details' }).findByType(Card);
    expect(StyleSheet.flatten(details.props.style).width).toBe('100%');
    act(() => tree.unmount());
  });

  it('places the exercise picker above the full-page template editor', () => {
    const tree = mountScreen();
    clearTemplates();
    chooseCreateNewTemplate(tree);
    const emptyExercises = tree.root.findByProps({ testID: 'template-empty-exercises' });
    expect(emptyExercises).toBeTruthy();
    act(() => emptyExercises.props.onPress());

    const picker = tree.root.findByProps({ testID: 'exercise-picker-screen' });
    const editor = tree.root.findByProps({ testID: 'template-builder-screen' });
    expect(StyleSheet.flatten(picker.props.style).zIndex)
      .toBeGreaterThan(StyleSheet.flatten(editor.props.style).zIndex);
    expect(StyleSheet.flatten(picker.props.style).left).toBeLessThan(0);
    expect(StyleSheet.flatten(picker.props.style).right).toBeLessThan(0);
    act(() => tree.unmount());
  });

  it('updates the modification timestamp when saving an edited template', () => {
    localDb.getTemplates().forEach((template) => localDb.deleteTemplate(template.id));
    const original = makeTemplate('edit-1', 'Original');
    original.updatedAt = '2020-01-01T00:00:00.000Z';
    localDb.upsertTemplate(original);
    const tree = mountScreen();
    act(() => tree.root.findAllByProps({ accessibilityLabel: 'Edit Template' })[0].props.onPress());

    const nameInput = tree.root.findAllByType(Input).find((input) => input.props.label === 'Template Name');
    act(() => nameInput!.props.onChange('Renamed'));
    const saveButton = tree.root.findAllByType(Button).find((button) => button.props.children === 'Save');
    act(() => saveButton!.props.onPress());

    expect(localDb.getTemplates().find((template) => template.id === original.id)?.updatedAt)
      .not.toBe(original.updatedAt);
    act(() => tree.unmount());
  });
});

describe('WorkoutScreen Explore entry', () => {
  it('offers template, empty-workout, and AI options from New Template', () => {
    const tree = mountScreen();
    const newTemplate = tree.root
      .findAllByType(Button)
      .find((button) => button.props.children === 'New Template');

    expect(textOf(tree)).not.toContain('Empty Workout');
    act(() => newTemplate?.props.onPress?.());
    expect(textOf(tree)).toContain('Create New Template');
    expect(textOf(tree)).toContain('Start Empty Workout');
    expect(textOf(tree)).toContain('Create with AI');

    const startEmptyWorkout = tree.root.findAllByType(Button)
      .find((button) => button.props.children === 'Start Empty Workout');
    act(() => startEmptyWorkout?.props.onPress?.());
    expect(localDb.getActiveSession()?.name).toBe('Log Workout');
    act(() => tree.unmount());
  });

  it('opens AI chat with a workout-template prompt from the create options', () => {
    const prompts: string[] = [];
    const tree = mountScreen(undefined, undefined, undefined, undefined, (prompt) => prompts.push(prompt));
    const newTemplate = tree.root.findAllByType(Button)
      .find((button) => button.props.children === 'New Template');
    act(() => newTemplate?.props.onPress?.());

    const createWithAi = tree.root.findAllByType(Button)
      .find((button) => button.props.children === 'Create with AI');
    act(() => createWithAi?.props.onPress?.());

    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain('create a workout template in REPLOOP');
    act(() => tree.unmount());
  });

  it('opens Explore from the header button instead of Quick Start', () => {
    let opened = 0;
    const tree = mountScreen(() => { opened += 1; });
    const text = textOf(tree);
    expect(text).not.toContain('Quick Start');
    const exploreBtn = tree.root
      .findAllByType(Button)
      .find((b) => JSON.stringify(b.props.children).includes('Explore'));
    expect(exploreBtn).toBeTruthy();
    act(() => {
      exploreBtn!.props.onPress();
    });
    expect(opened).toBe(1);
    act(() => tree.unmount());
  });
});

describe('getLiveLinkedCoachIds', () => {
  it('returns null until pairings have been fetched', () => {
    expect(
      getLiveLinkedCoachIds(
        [{ coachId: 'coach-9', status: 'active', expiresAt: '2999-01-01T00:00:00.000Z' }],
        null
      )
    ).toBeNull();
  });

  it('keeps only active, unexpired links', () => {
    expect(
      getLiveLinkedCoachIds(
        [
          { coachId: 'live', status: 'active', expiresAt: '2999-01-01T00:00:00.000Z' },
          { coachId: 'pending', status: 'pending', expiresAt: '2999-01-01T00:00:00.000Z' },
          { coachId: 'revoked', status: 'revoked', expiresAt: '2999-01-01T00:00:00.000Z' },
          { coachId: 'expired', status: 'active', expiresAt: '2000-01-01T00:00:00.000Z' },
          { coachId: 'no-expiry', status: 'active', expiresAt: null },
        ],
        '2026-01-01T00:00:00.000Z'
      )
    ).toEqual(new Set(['live']));
  });
});
