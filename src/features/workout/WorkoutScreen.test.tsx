import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { WorkoutScreen, getAssignedTemplates, getVisibleAssignedTemplates, getLiveLinkedCoachIds } from './WorkoutScreen';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { localDb } from '../../db/localDb';
import type { WorkoutTemplate, User } from '../../types';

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

function mountScreen(): ReturnType<typeof create> {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <WorkoutScreen />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree!;
}

function textOf(tree: ReturnType<typeof create>): string {
  return JSON.stringify(tree.toJSON());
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
