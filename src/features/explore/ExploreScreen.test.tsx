import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { ExploreScreen, type ExploreTab } from './ExploreScreen';
import { Button } from '../../components/ui/BasicComponents';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { localDb } from '../../db/localDb';
import type { User } from '../../types';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function textOf(tree: ReturnType<typeof create>): string {
  return JSON.stringify(tree.toJSON());
}

function mountExplore(props: { initialTab?: ExploreTab; date?: string } = {}): ReturnType<typeof create> {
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
  const card = tree.root.findAll(
    (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes(name)
  );
  expect(card.length).toBeGreaterThan(0);
  act(() => {
    card[0].props.onPress();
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
    (n: any) => typeof n.props?.onPress === 'function' && allText(n) === label
  );
  expect(nodes.length).toBeGreaterThan(0);
  act(() => {
    nodes[0].props.onPress();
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
      (n: any) => typeof n.props?.onPress === 'function' && allText(n) === 'Dumbbell'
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

  it('opens locked premium packs in the paywall instead of detail', () => {
    const tree = mountExplore();
    const card = tree.root.findAll(
      (n: any) => typeof n.props?.onPress === 'function' && allText(n).includes('Golden Era: Chest & Back')
    );
    expect(card.length).toBeGreaterThan(0);
    act(() => {
      card[0].props.onPress();
    });
    expect(textOf(tree)).toContain('Go Premium');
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
    expect(textOf(tree)).toContain('Go Premium');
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

  it('opens locked diet packs in the paywall instead of detail', () => {
    const tree = mountExplore({ initialTab: 'meals' });
    pressByText(tree, 'Premium');
    openMealCard(tree, 'Shredder Pro Cut Bowl');
    expect(textOf(tree)).toContain('Go Premium');
    act(() => tree.unmount());
  });
});
