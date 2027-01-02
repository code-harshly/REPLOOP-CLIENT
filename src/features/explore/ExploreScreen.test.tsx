import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { ExploreScreen, type ExploreTab } from './ExploreScreen';
import { Button } from '../../components/ui/BasicComponents';
import { Dialog } from '../../components/ui/Modals';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { CardArtHeader } from '../../components/ui/CardArtHeader';
import { Image } from 'expo-image';
import { localDb } from '../../db/localDb';
import type { User } from '../../types';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function textOf(tree: ReturnType<typeof create>): string {
  return JSON.stringify(tree.toJSON());
}

function mountExplore(props: { initialTab?: ExploreTab; date?: string; onStartWorkout?: () => void } = {}): ReturnType<typeof create> {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <ExploreScreen onBack={() => {}} date="2024-05-01" {...props} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree!;
}

function switchTab(tree: ReturnType<typeof create>, tab: ExploreTab) {
  act(() => {
    tree.root.findByType(GlassToggle).props.onChange(tab);
  });
}

function openMealCard(tree: ReturnType<typeof create>, name: string) {
  // Exact card label — program cards also render member names. The card can
  // appear twice (Featured carousel + full list); either opens the sheet.
  const cards = tree.root.findAllByProps({ accessibilityLabel: `Open ${name}` });
  expect(cards.length).toBeGreaterThan(0);
  act(() => {
    cards[0].props.onPress();
  });
}

function openWorkoutCard(tree: ReturnType<typeof create>, name: string) {
  // Exact card label — program cards also render member names. The card can
  // appear twice (Featured carousel + full list); either opens the sheet.
  const cards = tree.root.findAllByProps({ accessibilityLabel: `Open ${name}` });
  expect(cards.length).toBeGreaterThan(0);
  act(() => {
    cards[0].props.onPress();
  });
}

function pressButtonContaining(tree: ReturnType<typeof create>, label: string) {
  const btn = tree.root
    .findAllByType(Button)
    .find((b) => allText(b).includes(label));
  expect(btn).toBeTruthy();
  act(() => {
    btn!.props.onPress();
  });
}

/** Pressable whose whole subtree text equals the given label. */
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

function pressByText(tree: ReturnType<typeof create>, label: string) {
  const nodes = tree.root.findAll(
    (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes(label)
  );
  // Prefer the filter chip (accessibilityLabel) when several nodes contain the label.
  const chip = nodes.find((n: any) => n.props?.accessibilityLabel === `Filter ${label}`);
  const target = chip ?? nodes[0];
  expect(target).toBeTruthy();
  act(() => {
    target.props.onPress();
  });
}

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

beforeEach(async () => {
  await localDb.wipe();
  act(() => {
    localDb.setUser(makeUser());
  });
});

describe('ExploreScreen', () => {
  it('uses the first workout exercise illustration as Explore card artwork', () => {
    const tree = mountExplore();
    const imagePath = 'images/flat/bench-press-start.webp';
    const header = tree.root.findAllByType(CardArtHeader).find(
      (node) => node.props.backgroundImagePath === imagePath
    );
    expect(header).toBeTruthy();

    const background = tree.root.findAllByType(Image).find(
      (image) => image.props.source.uri === `https://exercise-dataset.com/${imagePath}`
    );
    expect(background).toBeTruthy();
    expect(background?.props.cachePolicy).toBe('disk');
    act(() => tree.unmount());
  });

  it('renders a blank page with a working back action', () => {
    let backed = 0;
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <SafeAreaProvider initialMetrics={METRICS}>
          <ThemeProvider>
            <ExploreScreen onBack={() => { backed += 1; }} />
          </ThemeProvider>
        </SafeAreaProvider>
      );
    });
    expect(textOf(tree!)).toContain('Explore');
    const backBtn = tree!.root.findAll(
      (n: any) => n.props?.accessibilityLabel === 'Back' && typeof n.props?.onPress === 'function'
    );
    expect(backBtn.length).toBeGreaterThan(0);
    act(() => {
      backBtn[0].props.onPress();
    });
    expect(backed).toBe(1);
    act(() => tree!.unmount());
  });

  it('paints the active filter chip in its pack color', () => {
    const tree = mountExplore();
    pressByText(tree, 'Dumbbell');
    const flat = (style: any, acc: Record<string, any> = {}): Record<string, any> => {
      if (!style) return acc;
      if (Array.isArray(style)) { style.forEach((s) => flat(s, acc)); return acc; }
      if (typeof style === 'object') Object.assign(acc, style);
      return acc;
    };
    const chip = tree.root.findAll(
      (n: any) => n.props?.accessibilityLabel === 'Filter Dumbbell'
    )[0];
    expect(flat(chip.props.style).backgroundColor).toBe('#0EA5E9');
    act(() => tree.unmount());
  });

  it('lists packs and filters by them', () => {
    const tree = mountExplore();
    expect(textOf(tree)).toContain('Golden Era: Chest & Back');
    expect(textOf(tree)).toContain('Dumbbell Upper Body');
    pressByText(tree, 'Dumbbell');
    const text = textOf(tree);
    expect(text).toContain('Dumbbell Upper Body');
    expect(text).not.toContain('Golden Era: Chest & Back');
    act(() => tree.unmount());
  });

  it('opens locked premium packs as a teaser preview with an unlock path', () => {
    const tree = mountExplore();
    openWorkoutCard(tree, 'Golden Era: Chest & Back');
    // Teaser detail shows a preview + unlock CTA instead of the full paywall.
    expect(textOf(tree)).toContain('preview');
    expect(textOf(tree)).toContain('Unlock Premium');
    pressButtonContaining(tree, 'Unlock Premium');
    expect(textOf(tree)).toContain('A coach that sees ahead.');
    act(() => tree.unmount());
  });

  it('adds a free pack template to My Templates', () => {
    // Seeds count toward the free cap — clear them so creation is allowed.
    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
    const tree = mountExplore();
    pressByText(tree, 'Dumbbell');
    const card = tree.root.findAll(
      (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes('Dumbbell Upper Body')
    );
    act(() => {
      card[0].props.onPress();
    });
    expect(textOf(tree)).toContain('Exercises');
    const addBtn = tree.root
      .findAllByType(Button)
      .find((b) => allText(b).includes('Add to My Templates'));
    expect(addBtn).toBeTruthy();
    act(() => {
      addBtn!.props.onPress();
    });
    const saved = localDb.getTemplates().find((t) => t.name === 'Dumbbell Upper Body');
    expect(saved).toBeTruthy();
    expect(saved!.exercises.length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('asks before adding a duplicate explore workout', () => {
    // Seeds count toward the free cap — clear them so creation is allowed.
    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
    const tree = mountExplore();
    pressByText(tree, 'Dumbbell');
    const openCard = () => {
      const card = tree.root.findAll(
        (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes('Dumbbell Upper Body')
      );
      expect(card.length).toBeGreaterThan(0);
      act(() => {
        card[0].props.onPress();
      });
    };
    const liveCopies = () =>
      localDb.getTemplates().filter((t) => t.name === 'Dumbbell Upper Body' && !t.deletedAt);

    openCard();
    pressButtonContaining(tree, 'Add to My Templates');
    expect(liveCopies()).toHaveLength(1);
    expect(liveCopies()[0].sourceExploreId).toBeTruthy();

    // Second attempt raises the confirm instead of copying.
    openCard();
    pressButtonContaining(tree, 'Add Again');
    expect(liveCopies()).toHaveLength(1);
    const dialog = tree.root
      .findAllByType(Dialog)
      .find((d) => d.props.title === 'Already in My Templates');
    expect(dialog).toBeTruthy();

    // Confirming creates exactly one more stamped copy.
    act(() => {
      dialog!.props.onConfirm();
    });
    expect(liveCopies()).toHaveLength(2);
    expect(liveCopies().every((t) => t.sourceExploreId)).toBe(true);
    act(() => tree.unmount());
  });

  it('blocks adding at the free cap with the paywall', () => {
    const now = new Date().toISOString();
    act(() => {
      for (let i = 0; i < 3; i++) {
        localDb.upsertTemplate({
          id: `seed_${i}`,
          userId: 'u1',
          name: `Seed ${i}`,
          sortOrder: i,
          exercises: [],
          createdAt: now,
          updatedAt: now,
        });
      }
    });
    const tree = mountExplore();
    pressByText(tree, 'Dumbbell');
    const card = tree.root.findAll(
      (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes('Dumbbell Upper Body')
    );
    act(() => {
      card[0].props.onPress();
    });
    const addBtn = tree.root
      .findAllByType(Button)
      .find((b) => allText(b).includes('Add to My Templates'));
    act(() => {
      addBtn!.props.onPress();
    });
    expect(textOf(tree)).toContain('A coach that sees ahead.');
    expect(localDb.getTemplates().find((t) => t.name === 'Dumbbell Upper Body')).toBeUndefined();
    act(() => tree.unmount());
  });

  it('starts on the requested tab', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    expect(textOf(tree)).toContain('40g Protein Under 500 kcal');
    expect(textOf(tree)).not.toContain('Golden Era: Chest & Back');
    act(() => tree.unmount());
  });

  it('switches between workout and meal packs', () => {
    const tree = mountExplore();
    expect(textOf(tree)).toContain('Golden Era: Chest & Back');
    switchTab(tree, 'meals');
    const text = textOf(tree);
    expect(text).toContain('40g Protein Under 500 kcal');
    expect(text).not.toContain('Golden Era: Chest & Back');
    switchTab(tree, 'workouts');
    expect(textOf(tree)).toContain('Golden Era: Chest & Back');
    act(() => tree.unmount());
  });

  it('filters demo meals by goal pack', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    pressByText(tree, 'Fat Loss');
    const text = textOf(tree);
    expect(text).toContain('40g Protein Under 500 kcal');
    expect(text).not.toContain('900 kcal Mass Bowl');
    act(() => tree.unmount());
  });

  it('opens a meal detail with macros and ingredients', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    openMealCard(tree, 'Best Pre-Workout Meal');
    const text = textOf(tree);
    expect(text).toContain('Rolled Oats / Oatmeal, dry');
    expect(text).toContain('Protein');
    expect(text).toContain('Log to');
    act(() => tree.unmount());
  });

  it('logs a demo meal into the diary and saves the recipe', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    openMealCard(tree, '40g Protein Under 500 kcal');
    pressButtonContaining(tree, 'Log to');
    const logs = localDb.getFoodLogs('2024-05-01');
    expect(logs).toHaveLength(1);
    expect(logs[0].sourceType).toBe('recipe');
    expect(logs[0].kcal).toBeGreaterThan(0);
    expect(logs[0].proteinG).toBeGreaterThanOrEqual(40);
    const saved = localDb.getRecipes().find((r) => r.name === '40g Protein Under 500 kcal');
    expect(saved).toBeTruthy();
    expect(logs[0].sourceRef).toBe(saved!.id);
    act(() => tree.unmount());
  });

  it('saves a demo meal without logging', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    openMealCard(tree, 'Best Pre-Workout Meal');
    pressButtonContaining(tree, 'Save to My Meals');
    expect(localDb.getRecipes().find((r) => r.name === 'Best Pre-Workout Meal')).toBeTruthy();
    expect(localDb.getFoodLogs('2024-05-01')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('opens locked diet packs as a teaser preview with an unlock path', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    pressByText(tree, 'Premium');
    openMealCard(tree, 'Shredder Pro Cut Bowl');
    expect(textOf(tree)).toContain('preview');
    expect(textOf(tree)).toContain('Unlock Premium');
    pressButtonContaining(tree, 'Unlock Premium');
    expect(textOf(tree)).toContain('A coach that sees ahead.');
    act(() => tree.unmount());
  });

  it('searches workouts by muscle or goal', () => {
    const tree = mountExplore();
    const search = tree.root.findAll(
      (n: any) => n.props?.accessibilityLabel === 'Explore search'
    )[0];
    expect(search).toBeTruthy();
    act(() => {
      search.props.onChangeText('dumbbell');
    });
    const text = textOf(tree);
    expect(text).toContain('Dumbbell Upper Body');
    expect(text).not.toContain('Home Push-Up Power');
    act(() => tree.unmount());
  });

  it('sorts workouts and shows new meta (level, minutes)', () => {
    const tree = mountExplore();
    const text = textOf(tree);
    expect(text).toContain('Beginner');
    expect(text).toContain('FEATURED');
    act(() => tree.unmount());
  });

  it('shows Start on free workouts while under the template cap', () => {
    // Starter seeds count toward the free cap — clear them so Start shows.
    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
    const tree = mountExplore();
    const starters = tree.root.findAll(
      (n: any) => typeof n.props?.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Start ')
    );
    expect(starters.length).toBeGreaterThan(0);
    // Premium packs never get a quick start.
    expect(
      tree.root.findAll((n: any) => n.props?.accessibilityLabel === 'Start Golden Era: Chest & Back')
    ).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('hides Start once the user holds 3 templates', () => {
    const now = new Date().toISOString();
    act(() => {
      for (let i = 0; i < 3; i++) {
        localDb.upsertTemplate({
          id: `seed_${i}`,
          userId: 'u1',
          name: `Seed ${i}`,
          sortOrder: i,
          exercises: [],
          createdAt: now,
          updatedAt: now,
        });
      }
    });
    const tree = mountExplore();
    expect(
      tree.root.findAll(
        (n: any) => typeof n.props?.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Start ')
      )
    ).toHaveLength(0);
    expect(textOf(tree)).not.toContain('Start Workout');
    act(() => tree.unmount());
  });

  it('starts a session from a free workout and notifies the host', () => {
    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
    let started = 0;
    const tree = mountExplore({ onStartWorkout: () => { started += 1; } });
    const starter = tree.root.findAll(
      (n: any) => n.props?.accessibilityLabel === 'Start Dumbbell Upper Body'
    )[0];
    expect(starter).toBeTruthy();
    act(() => {
      starter.props.onPress();
    });
    const saved = localDb.getTemplates().find((t) => t.name === 'Dumbbell Upper Body');
    expect(saved).toBeTruthy();
    const active = localDb.getActiveSession();
    expect(active).toBeTruthy();
    expect(active!.status).toBe('in_progress');
    expect(active!.templateId).toBe(saved!.id);
    expect(localDb.getSets().filter((s) => s.sessionId === active!.id).length).toBeGreaterThan(0);
    expect(started).toBe(1);
    act(() => tree.unmount());
  });

  it('offers Start Workout inside the free workout detail sheet', () => {    act(() => {
      localDb.getTemplates().forEach((t) => localDb.deleteTemplate(t.id));
    });
    const tree = mountExplore();
    pressByText(tree, 'Dumbbell');
    const card = tree.root.findAll(
      (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes('Dumbbell Upper Body')
    );
    act(() => {
      card[0].props.onPress();
    });
    expect(textOf(tree)).toContain('Start Workout');
    pressButtonContaining(tree, 'Start Workout');
    expect(localDb.getActiveSession()).toBeTruthy();
    act(() => tree.unmount());
  });
});

function openProgramCard(tree: ReturnType<typeof create>, name: string) {
  const cards = tree.root.findAllByProps({ accessibilityLabel: `Open program ${name}` });
  expect(cards.length).toBeGreaterThan(0);
  act(() => {
    cards[0].props.onPress();
  });
}

function typeExploreSearch(tree: ReturnType<typeof create>, query: string) {
  const search = tree.root.findByProps({ accessibilityLabel: 'Explore search' });
  act(() => {
    search.props.onChangeText(query);
  });
}

function makePremiumUser(): User {
  return {
    ...makeUser(),
    premiumPlan: 'monthly' as const,
    premiumExpiresAt: '2999-01-01T00:00:00.000Z',
  };
}

describe('Explore programs', () => {
  it('shows a PROGRAMS section on the idle workouts tab, hidden while searching', () => {
    const tree = mountExplore();
    expect(textOf(tree)).toContain('PROGRAMS');
    expect(textOf(tree)).toContain('Golden Era Arnold Split');
    typeExploreSearch(tree, 'bench');
    expect(textOf(tree)).not.toContain('PROGRAMS');
    act(() => tree.unmount());
  });

  it('shows a PROGRAMS section with blurred diet details on the meals tab', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    expect(textOf(tree)).toContain('PROGRAMS');
    expect(textOf(tree)).toContain('Pro Cut Full Day');
    expect(textOf(tree)).toContain('Premium full-day plan');
    typeExploreSearch(tree, 'omelette');
    expect(textOf(tree)).not.toContain('PROGRAMS');
    act(() => tree.unmount());
  });

  it('routes a locked workout program tap to the paywall', () => {
    const tree = mountExplore();
    openProgramCard(tree, 'Golden Era Arnold Split');
    expect(textOf(tree)).toContain('Unlock Premium');
    pressButtonContaining(tree, 'Unlock Premium');
    expect(textOf(tree)).toContain('A coach that sees ahead.');
    act(() => tree.unmount());
  });

  it('routes a locked diet program tap to the paywall', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    openProgramCard(tree, 'Pro Cut Full Day');
    expect(textOf(tree)).toContain('Unlock Premium');
    pressButtonContaining(tree, 'Unlock Premium');
    expect(textOf(tree)).toContain('A coach that sees ahead.');
    act(() => tree.unmount());
  });

  it('adds all member templates for premium users', () => {
    act(() => {
      localDb.setUser(makePremiumUser());
    });
    const tree = mountExplore();
    openProgramCard(tree, 'Gym Strength Foundations');
    pressButtonContaining(tree, 'Add all 3 to My Templates');
    for (const name of ['Gym Upper Power', 'Gym Arm Day', 'Gym Legs Strength']) {
      const saved = localDb.getTemplates().find((t) => t.name === name && !t.deletedAt);
      expect(saved).toBeTruthy();
    }
    act(() => tree.unmount());
  });

  it('saves the full day for premium users', () => {
    act(() => {
      localDb.setUser(makePremiumUser());
    });
    const tree = mountExplore({ initialTab: 'meals' });
    openProgramCard(tree, 'Pro Cut Full Day');
    pressButtonContaining(tree, 'Save full day to My Meals');
    expect(localDb.getRecipes().filter((r) => !r.deletedAt)).toHaveLength(3);
    act(() => tree.unmount());
  });
});
