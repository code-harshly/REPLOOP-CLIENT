import { create, act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../theme/tokens';
import { AddFoodForm, splitRecipes } from './AddFoodModal';
import { Button } from '../../components/ui/BasicComponents';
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

function mountForm(recipes: Recipe[]): ReturnType<typeof create> {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider>
          <AddFoodForm date="2024-05-01" customFoods={[]} recipes={recipes} onClose={() => {}} />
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

  it("tapping '+ Make Meal' opens the Assigned meals list", () => {
    const tree = mountForm([makeRecipe('r2', 'My Oats')]);
    const makeMealBtn = tree.root
      .findAllByType(Button)
      .find((b) => b.props.children === '+ Make Meal');
    expect(makeMealBtn).toBeTruthy();
    act(() => {
      makeMealBtn!.props.onPress();
    });
    const text = textOf(tree);
    expect(text).toContain('Meals Assigned By Your Coach');
    act(() => tree.unmount());
  });
});
