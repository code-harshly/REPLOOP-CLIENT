import { create, act } from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { WorkoutScreen, getAssignedTemplates, getVisibleAssignedTemplates, getLiveLinkedCoachIds } from './WorkoutScreen';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { Button, Input } from '../../components/ui/BasicComponents';
import { ExercisePickerModal } from './ExercisePickerModal';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { localDb } from '../../db/localDb';
import type { WorkoutTemplate, User } from '../../types';

// syncEngine pulls in NetInfo, whose native module crashes bare Jest workers.
jest.mock('../../sync/syncEngine', () => ({
  syncEngine: { triggerSync: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })) },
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

function mountScreen(onOpenExplore: () => void = () => {}): ReturnType<typeof create> {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <WorkoutScreen onOpenExplore={onOpenExplore} />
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

  it('hides stale stamps once pairings are known, keeping the live coach programs', () => {
    localDb.upsertTemplate(makeTemplate('t1', 'Old Demo Plan', 'coach-old'));
    localDb.upsertTemplate(makeTemplate('t2', 'Coach Hypertrophy', 'coach-9'));
    localDb.setLinkedCoaches([
      { coachId: 'coach-9', status: 'active', expiresAt: '2999-01-01T00:00:00.000Z' },
    ]);

    const tree = mountScreen();
    expect(textOf(tree)).toContain('Coach (1)');

    act(() => {
      tree.root.findByType(GlassToggle).props.onChange('coach');
    });
    const text = textOf(tree);
    expect(text).toContain('Coach Hypertrophy');
    expect(text).not.toContain('Old Demo Plan');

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

describe('getVisibleAssignedTemplates', () => {
  const stale = makeTemplate('t1', 'Old Demo Plan', 'coach-old');
  const live = makeTemplate('t2', 'Coach Hypertrophy', 'coach-9');
  const mine = makeTemplate('t3', 'Mine');

  it('hides nothing while pairings are unknown (null)', () => {
    expect(getVisibleAssignedTemplates([stale, live, mine], null)).toEqual([stale, live]);
  });

  it('keeps only live-coach programs once pairings are known', () => {
    expect(getVisibleAssignedTemplates([stale, live, mine], new Set(['coach-9']))).toEqual([live]);
  });

  it('shows none when paired with a coach that assigned nothing', () => {
    expect(getVisibleAssignedTemplates([stale, live], new Set(['coach-other']))).toEqual([]);
  });
});

describe('WorkoutScreen template editor (meal-style builder)', () => {
  /** Seeds count toward the free cap, so clear them to test creation. */
  function clearTemplates() {
    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
  }

  function openEditor(tree: ReturnType<typeof create>) {
    clearTemplates();
    const newBtn = tree.root
      .findAllByType(Button)
      .find((b) => JSON.stringify(b.props.children).includes('New Template'));
    expect(newBtn).toBeTruthy();
    act(() => {
      newBtn!.props.onPress();
    });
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
      .findAllByType(ExercisePickerModal)
      .find((m) => m.props.title === 'Add Exercise to Routine');
    expect(picker).toBeTruthy();
    act(() => {
      picker!.props.onSelectExercise(EXERCISE_LIBRARY[0]);
    });
  }

  it('adds an exercise card with no rep/weight/set controls', () => {
    const tree = mountScreen();
    openEditor(tree);
    addFirstExercise(tree);

    const text = textOf(tree);
    expect(text).toContain('Bench Press (Barbell)');
    expect(text).toContain('3 sets');
    // Totals preview card (text nodes split in JSON, so match fragments).
    expect(text).toContain('exercise');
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

  it('saves the template exercise-only, without rep/weight targets', () => {
    const tree = mountScreen();
    openEditor(tree);
    addFirstExercise(tree);

    const saveBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Save Template');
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
    const newBtn = tree.root
      .findAllByType(Button)
      .find((b) => JSON.stringify(b.props.children).includes('New Template'));
    act(() => {
      newBtn!.props.onPress();
    });
    const saveBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Save Template');
    expect(saveBtn).toBeTruthy();
    expect(saveBtn!.props.disabled).toBe(true);

    act(() => tree.unmount());
  });
});

describe('WorkoutScreen Explore entry', () => {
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
