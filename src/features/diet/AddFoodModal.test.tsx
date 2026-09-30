import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { AddFoodForm, splitRecipes } from './AddFoodModal';
import { Button, Input } from '../../components/ui/BasicComponents';
import type { Recipe } from '../../types';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function makeRecipe(id: string, name: string, assignedBy?: string | null): Recipe {
  const now = new Date().toISOString();
  return {
    id,
    userId: 'u1',
    name,
    totalGrams: 200,
    totalKcal: 400,
    totalProteinG: 30,
    totalCarbsG: 40,
    totalFatG: 10,
    items: [],
    createdAt: now,
    updatedAt: now,
    assignedBy: assignedBy ?? null,
  };
}

function makeRecipeItem(recipeId: string, idx: number, foodName: string) {
  return {
    id: `${recipeId}-item-${idx}`,
    recipeId,
    foodName,
    grams: 100,
    kcalPer100g: 150,
    proteinPer100g: 12,
    carbsPer100g: 20,
    fatPer100g: 3,
    sortOrder: idx,
  };
}

function mountForm(recipes: Recipe[], onClose: () => void = () => {}): ReturnType<typeof create> {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <AddFoodForm date="2024-05-01" customFoods={[]} recipes={recipes} onClose={onClose} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
  });
  return tree!;
}

function textOf(tree: ReturnType<typeof create>): string {
  return JSON.stringify(tree.toJSON());
}

describe('splitRecipes', () => {
  it('splits assigned vs user-created meals', () => {
    const assigned = makeRecipe('r1', 'Coach Bowl', 'coach-9');
    const mine = makeRecipe('r2', 'My Oats');
    const split = splitRecipes([assigned, mine]);
    expect(split.assigned).toEqual([assigned]);
    expect(split.mine).toEqual([mine]);
  });

  it('treats null assignedBy as user-created', () => {
    const split = splitRecipes([makeRecipe('r1', 'Plain', null)]);
    expect(split.assigned).toEqual([]);
    expect(split.mine).toHaveLength(1);
  });
});

describe('AddFoodForm meal tabs', () => {
  it('defaults to Assigned when coach meals exist and shows the badge', () => {
    const tree = mountForm([
      makeRecipe('r1', 'Coach Bowl', 'coach-9'),
      makeRecipe('r2', 'My Oats'),
    ]);
    const text = textOf(tree);
    expect(text).toContain('Assigned');
    expect(text).toContain('Coach Bowl');
    expect(text).toContain('FROM COACH');
    expect(text).not.toContain('My Oats');
    act(() => tree.unmount());
  });

  it('defaults to My Meals when nothing is assigned', () => {
    const tree = mountForm([makeRecipe('r2', 'My Oats')]);
    const text = textOf(tree);
    expect(text).toContain('My Created Meals');
    expect(text).toContain('My Oats');
    expect(text).not.toContain('FROM COACH');
    act(() => tree.unmount());
  });

  it('shows the my-meals empty state when no recipes exist at all', () => {
    const tree = mountForm([]);
    const text = textOf(tree);
    expect(text).toContain('My Created Meals');
    expect(text).toContain('No meals saved yet.');
    act(() => tree.unmount());
  });

  it("tapping '+ Make Meal' opens the meal builder", () => {
    const tree = mountForm([makeRecipe('r2', 'My Oats')]);
    const makeMealBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === '+ Make Meal');
    expect(makeMealBtn).toBeTruthy();
    act(() => {
      makeMealBtn!.props.onPress();
    });
    const text = textOf(tree);
    expect(text).toContain('Meal Name');
    expect(text).toContain('Add Ingredient');
    const updatedBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === '+ Make Meal');
    expect(updatedBtn!.props.variant).toBe('primary');
    act(() => tree.unmount());
  });

  it('meal builder offers an optional note field that accepts input', () => {
    const tree = mountForm([makeRecipe('r2', 'My Oats')]);
    const makeMealBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === '+ Make Meal');
    act(() => {
      makeMealBtn!.props.onPress();
    });
    const noteInput = tree.root
      .findAllByType(Input)
      .find((i) => i.props.label === 'Note (optional)');
    expect(noteInput).toBeTruthy();
    expect(noteInput!.props.multiline).toBe(true);
    act(() => {
      noteInput!.props.onChange('Soak oats overnight');
    });
    expect(textOf(tree)).toContain('Soak oats overnight');
    act(() => tree.unmount());
  });

  it('shows a saved note under the meal in My Meals', () => {
    const withNote = makeRecipe('r3', 'Noted Oats');
    withNote.notes = 'Add honey after cooking';
    const tree = mountForm([withNote]);
    expect(textOf(tree)).toContain('Add honey after cooking');
    act(() => tree.unmount());
  });

  it('tapping a saved meal opens a detail popup with ingredients instead of logging', () => {
    let closed = 0;
    const meal = makeRecipe('r4', 'My Chicken Rice');
    meal.items = [makeRecipeItem('r4', 0, 'Chicken Breast'), makeRecipeItem('r4', 1, 'White Rice')];
    const tree = mountForm([meal], () => { closed += 1; });
    const logBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Log');
    expect(logBtn).toBeTruthy();
    act(() => {
      logBtn!.props.onPress();
    });
    // Popup opened: ingredients + Log action visible, nothing logged yet.
    const text = textOf(tree);
    expect(text).toContain('Chicken Breast');
    expect(text).toContain('White Rice');
    expect(text).toContain('Ingredients (');
    // Ring-style macros like the homescreen: main kcal ring + macro rings.
    expect(text).toContain('"kcal"');
    expect(text).toContain('Protein');
    expect(text).toContain('Carbs');
    expect(text).toContain('Fat');
    expect(closed).toBe(0);
    act(() => tree.unmount());
  });

  it('logging from the detail popup logs the meal and closes', () => {
    let closed = 0;
    const meal = makeRecipe('r5', 'My Oats Bowl');
    meal.items = [makeRecipeItem('r5', 0, 'Rolled Oats')];
    const tree = mountForm([meal], () => { closed += 1; });
    const logBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Log');
    act(() => {
      logBtn!.props.onPress();
    });
    const confirmBtn = tree.root
      .findAllByType(Button)
      .find((b) => {
        const c = b.props.children;
        return Array.isArray(c) && c.some((x) => typeof x === 'string' && x.startsWith('Log to'));
      });
    expect(confirmBtn).toBeTruthy();
    act(() => {
      confirmBtn!.props.onPress();
    });
    expect(closed).toBe(1);
    act(() => tree.unmount());
  });

  it('tapping an assigned meal opens the same detail popup with ingredients', () => {    let closed = 0;
    const meal = makeRecipe('r6', 'Coach Bowl', 'coach-9');
    meal.items = [makeRecipeItem('r6', 0, 'Grilled Paneer')];
    const tree = mountForm([meal], () => { closed += 1; });
    const logBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Log');
    act(() => {
      logBtn!.props.onPress();
    });
    const text = textOf(tree);
    expect(text).toContain('Grilled Paneer');
    expect(text).toContain('Ingredients (');
    expect(text).toContain('FROM COACH');
    expect(closed).toBe(0);
    act(() => tree.unmount());
  });

  it('detail popup orders rings, then note, then ingredients', () => {
    const meal = makeRecipe('r7', 'Noted Bowl');
    meal.notes = 'Serve warm with lime';
    meal.items = [makeRecipeItem('r7', 0, 'Brown Rice')];
    const tree = mountForm([meal]);
    const logBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === 'Log');
    act(() => {
      logBtn!.props.onPress();
    });
    const text = textOf(tree);
    const kcalIdx = text.indexOf('"kcal"');
    const proteinIdx = text.indexOf('"Protein"');
    // The note also renders under the meal row — use the popup's copy.
    const noteIdx = text.lastIndexOf('Serve warm with lime');
    const ingIdx = text.indexOf('Brown Rice');
    expect(kcalIdx).toBeGreaterThanOrEqual(0);
    expect(proteinIdx).toBeGreaterThan(kcalIdx);
    expect(noteIdx).toBeGreaterThan(proteinIdx);
    expect(ingIdx).toBeGreaterThan(noteIdx);
    act(() => tree.unmount());
  });
});
