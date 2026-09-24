import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import {
  MealSlot,
  Recipe,
  CustomFood,
  FoodLog,
} from '../../types';
import { localDb, generateId } from '../../db/localDb';
import {
  Button,
  Card,
  Input,
  NumberInput,
  SegmentedControl,
  IconButton,
} from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { Plus, Trash2, UtensilsCrossed } from 'lucide-react-native';
import { USDA_CACHED_FOODS } from '../../data/usdaFoods';

interface AddFoodModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string;
  customFoods: CustomFood[];
  recipes: Recipe[];
}

export const AddFoodModal: React.FC<AddFoodModalProps> = ({
  isOpen,
  onClose,
  date,
  customFoods,
  recipes,
}) => {
  const { tokens } = useTheme();
  const [mealSlot, setMealSlot] = useState<MealSlot>('breakfast');
  const [mode, setMode] = useState<'previous_meals' | 'search' | 'make_meal'>('previous_meals');
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<{
    name: string;
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
    sourceType: 'usda' | 'custom' | 'recipe';
    sourceRef?: string;
    isWholeRecipe?: boolean;
    recipeKcal?: number;
    recipeProtein?: number;
    recipeCarbs?: number;
    recipeFat?: number;
  } | null>(null);

  const [grams, setGrams] = useState<number>(150);

  // Make a meal state
  const [newMealName, setNewMealName] = useState('');
  const [ingredients, setIngredients] = useState<Array<{
    foodName: string;
    grams: number;
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
  }>>([
    { foodName: '', grams: 100, kcalPer100g: 200, proteinPer100g: 15, carbsPer100g: 20, fatPer100g: 5 }
  ]);

  const newMealTotals = useMemo(() => {
    let totalGrams = 0;
    let totalKcal = 0;
    let totalProteinG = 0;
    let totalCarbsG = 0;
    let totalFatG = 0;

    ingredients.forEach((it) => {
      totalGrams += it.grams;
      const factor = it.grams / 100;
      totalKcal += it.kcalPer100g * factor;
      totalProteinG += it.proteinPer100g * factor;
      totalCarbsG += it.carbsPer100g * factor;
      totalFatG += it.fatPer100g * factor;
    });

    return {
      totalGrams,
      totalKcal: Math.round(totalKcal),
      totalProteinG: Math.round(totalProteinG * 10) / 10,
      totalCarbsG: Math.round(totalCarbsG * 10) / 10,
      totalFatG: Math.round(totalFatG * 10) / 10,
    };
  }, [ingredients]);

  const handleSaveAndAddMeal = () => {
    if (!newMealName.trim()) return;
    const now = new Date().toISOString();
    const recipeId = generateId();
    const recipe: Recipe = {
      id: recipeId,
      userId: localDb.getUser()?.id || 'default_user',
      name: newMealName.trim(),
      totalGrams: newMealTotals.totalGrams,
      totalKcal: newMealTotals.totalKcal,
      totalProteinG: newMealTotals.totalProteinG,
      totalCarbsG: newMealTotals.totalCarbsG,
      totalFatG: newMealTotals.totalFatG,
      items: ingredients.map((it, idx) => ({
        id: generateId(),
        recipeId,
        foodName: it.foodName || `Ingredient ${idx + 1}`,
        grams: it.grams,
        kcalPer100g: it.kcalPer100g,
        proteinPer100g: it.proteinPer100g,
        carbsPer100g: it.carbsPer100g,
        fatPer100g: it.fatPer100g,
        sortOrder: idx,
      })),
      createdAt: now,
      updatedAt: now,
    };

    localDb.upsertRecipe(recipe);

    const log: FoodLog = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      date,
      mealSlot,
      name: recipe.name,
      sourceType: 'recipe',
      sourceRef: recipe.id,
      grams: null,
      kcal: recipe.totalKcal,
      proteinG: recipe.totalProteinG,
      carbsG: recipe.totalCarbsG,
      fatG: recipe.totalFatG,
      loggedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    localDb.upsertFoodLog(log);
    onClose();
  };

  const handleLogRecipe = (recipe: Recipe) => {
    const now = new Date().toISOString();
    const log: FoodLog = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      date,
      mealSlot,
      name: recipe.name,
      sourceType: 'recipe',
      sourceRef: recipe.id,
      grams: null,
      kcal: recipe.totalKcal,
      proteinG: recipe.totalProteinG,
      carbsG: recipe.totalCarbsG,
      fatG: recipe.totalFatG,
      loggedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertFoodLog(log);
    onClose();
  };

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    const results: any[] = [];

    customFoods.forEach((cf) => {
      if (!q || cf.name.toLowerCase().includes(q)) {
        results.push({
          ...cf,
          sourceType: 'custom',
          displayCategory: 'Custom Food',
        });
      }
    });

    recipes.forEach((r) => {
      if (!q || r.name.toLowerCase().includes(q)) {
        results.push({
          id: r.id,
          name: r.name,
          sourceType: 'recipe',
          isWholeRecipe: true,
          recipeKcal: r.totalKcal,
          recipeProtein: r.totalProteinG,
          recipeCarbs: r.totalCarbsG,
          recipeFat: r.totalFatG,
          kcalPer100g: Math.round((r.totalKcal / (r.totalGrams || 100)) * 100),
          proteinPer100g: Math.round((r.totalProteinG / (r.totalGrams || 100)) * 100),
          carbsPer100g: Math.round((r.totalCarbsG / (r.totalGrams || 100)) * 100),
          fatPer100g: Math.round((r.totalFatG / (r.totalGrams || 100)) * 100),
          displayCategory: 'Saved Meal / Recipe',
        });
      }
    });

    USDA_CACHED_FOODS.forEach((uf) => {
      if (!q || uf.name.toLowerCase().includes(q) || uf.category.toLowerCase().includes(q)) {
        results.push({
          id: `usda_${uf.fdcId}`,
          name: uf.name,
          kcalPer100g: uf.kcalPer100g,
          proteinPer100g: uf.proteinPer100g,
          carbsPer100g: uf.carbsPer100g,
          fatPer100g: uf.fatPer100g,
          sourceType: 'usda',
          sourceRef: String(uf.fdcId),
          displayCategory: uf.category,
        });
      }
    });

    return results;
  }, [search, customFoods, recipes]);

  const liveMacros = useMemo(() => {
    if (!selectedItem) return { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    if (selectedItem.isWholeRecipe) {
      return {
        kcal: selectedItem.recipeKcal || 0,
        protein: selectedItem.recipeProtein || 0,
        carbs: selectedItem.recipeCarbs || 0,
        fat: selectedItem.recipeFat || 0,
      };
    }
    const factor = grams / 100;
    return {
      kcal: Math.round(selectedItem.kcalPer100g * factor),
      protein: Math.round(selectedItem.proteinPer100g * factor * 10) / 10,
      carbs: Math.round(selectedItem.carbsPer100g * factor * 10) / 10,
      fat: Math.round(selectedItem.fatPer100g * factor * 10) / 10,
    };
  }, [selectedItem, grams]);

  const handleConfirmLog = () => {
    if (!selectedItem) return;
    const now = new Date().toISOString();

    const log: FoodLog = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      date,
      mealSlot,
      name: selectedItem.name,
      sourceType: selectedItem.sourceType,
      sourceRef: selectedItem.sourceRef,
      grams: selectedItem.isWholeRecipe ? null : grams,
      kcal: liveMacros.kcal,
      proteinG: liveMacros.protein,
      carbsG: liveMacros.carbs,
      fatG: liveMacros.fat,
      loggedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    localDb.upsertFoodLog(log);
    onClose();
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Log Food & Meals" size="lg">
      <View style={styles.container}>
        <SegmentedControl
          options={[
            { value: 'breakfast', label: 'Breakfast' },
            { value: 'lunch', label: 'Lunch' },
            { value: 'dinner', label: 'Dinner' },
            { value: 'snack', label: 'Snacks' },
          ]}
          value={mealSlot}
          onChange={setMealSlot}
        />

        <View style={styles.modeRow}>
          <Button
            size="sm"
            variant={mode === 'previous_meals' ? 'primary' : 'secondary'}
            onPress={() => setMode('previous_meals')}
            style={styles.modeButton}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant={mode === 'search' ? 'primary' : 'secondary'}
            onPress={() => setMode('search')}
            style={styles.modeButton}
          >
            Search
          </Button>
          <Button
            size="sm"
            variant={mode === 'make_meal' ? 'primary' : 'secondary'}
            onPress={() => setMode('make_meal')}
            style={styles.modeButton}
          >
            + Make Meal
          </Button>
        </View>

        {mode === 'previous_meals' ? (
          <View style={styles.content}>
            <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
              Previously Created Meals & Saved Recipes
            </Text>
            {recipes.length === 0 ? (
              <View style={styles.emptyContainer}>
                <UtensilsCrossed size={32} color={tokens.textDisabled} />
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  No previous meals saved yet.{'\n'}Click "+ Make Meal" to create and save one!
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.scrollList}>
                {recipes.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => handleLogRecipe(r)}
    style={({ pressed }: { pressed: boolean }) => [
      styles.itemRow,
      {
        backgroundColor: tokens.surfaceElevated,
        borderColor: tokens.border,
        opacity: pressed ? 0.9 : 1,
      },
    ]}
                  >
                    <View style={styles.itemInfo}>
                      <Text style={[styles.itemName, { color: tokens.textPrimary }]}>{r.name}</Text>
                      <Text style={[styles.itemMeta, { color: tokens.textSecondary }]}>
                        {r.items.length} items • P: {r.totalProteinG}g | C: {r.totalCarbsG}g | F: {r.totalFatG}g
                      </Text>
                    </View>
                    <View style={styles.itemActions}>
                      <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>{r.totalKcal} kcal</Text>
                      <Button size="sm" onPress={() => handleLogRecipe(r)}>Log</Button>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        ) : mode === 'make_meal' ? (
          <View style={styles.content}>
            <Input
              label="Meal Name"
              placeholder="e.g. Post-Workout Oats & Shake"
              value={newMealName}
              onChange={setNewMealName}
            />

            <View style={styles.subHeader}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                Ingredients ({ingredients.length})
              </Text>
              <Button
                size="sm"
                variant="secondary"
                onPress={() =>
                  setIngredients([
                    ...ingredients,
                    { foodName: '', grams: 100, kcalPer100g: 150, proteinPer100g: 10, carbsPer100g: 20, fatPer100g: 3 },
                  ])
                }
                icon={<Plus size={14} color={tokens.textPrimary} />}
              >
                Add Ingredient
              </Button>
            </View>

            <ScrollView style={styles.scrollList}>
              {ingredients.map((ing, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.ingredientCard,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                  ]}
                >
                  <View style={styles.ingredientHeader}>
                    <TextInput
                      placeholder={`Ingredient #${idx + 1} name`}
                      placeholderTextColor={tokens.textDisabled}
                      value={ing.foodName}
                      onChangeText={(val) => {
                        const copy = [...ingredients];
                        copy[idx].foodName = val;
                        setIngredients(copy);
                      }}
                      style={[
                        styles.ingredientInput,
                        {
                          backgroundColor: tokens.surface,
                          color: tokens.textPrimary,
                          borderColor: tokens.border,
                        },
                      ]}
                    />
                    {ingredients.length > 1 && (
                      <IconButton
                        size="sm"
                        variant="destructive"
                        label="Remove ingredient"
                        icon={<Trash2 size={16} color="#FFFFFF" />}
                        onPress={() => setIngredients(ingredients.filter((_, i) => i !== idx))}
                      />
                    )}
                  </View>

                  <View style={styles.ingredientMacros}>
                    <View style={styles.macroCol}>
                      <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Grams</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={String(ing.grams)}
                        onChangeText={(val) => {
                          const copy = [...ingredients];
                          copy[idx].grams = parseInt(val) || 0;
                          setIngredients(copy);
                        }}
                        style={[styles.macroInput, { color: tokens.textPrimary, backgroundColor: tokens.surface }]}
                      />
                    </View>
                    <View style={styles.macroCol}>
                      <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Kcal/100g</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={String(ing.kcalPer100g)}
                        onChangeText={(val) => {
                          const copy = [...ingredients];
                          copy[idx].kcalPer100g = parseInt(val) || 0;
                          setIngredients(copy);
                        }}
                        style={[styles.macroInput, { color: tokens.textPrimary, backgroundColor: tokens.surface }]}
                      />
                    </View>
                    <View style={styles.macroCol}>
                      <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Protein/100g</Text>
                      <TextInput
                        keyboardType="numeric"
                        value={String(ing.proteinPer100g)}
                        onChangeText={(val) => {
                          const copy = [...ingredients];
                          copy[idx].proteinPer100g = parseInt(val) || 0;
                          setIngredients(copy);
                        }}
                        style={[styles.macroInput, { color: tokens.textPrimary, backgroundColor: tokens.surface }]}
                      />
                    </View>
                  </View>
                </View>
              ))}
            </ScrollView>

            <Card elevated style={styles.totalsPreview}>
              <Text style={[styles.totalKcal, { color: tokens.textPrimary }]}>
                {newMealTotals.totalKcal} kcal
              </Text>
              <View style={styles.macroRow}>
                <Text style={[styles.macroText, { color: tokens.textSecondary }]}>P: {newMealTotals.totalProteinG}g</Text>
                <Text style={[styles.macroText, { color: tokens.textSecondary }]}>C: {newMealTotals.totalCarbsG}g</Text>
                <Text style={[styles.macroText, { color: tokens.textSecondary }]}>F: {newMealTotals.totalFatG}g</Text>
              </View>
            </Card>

            <Button
              onPress={handleSaveAndAddMeal}
              disabled={!newMealName.trim() || ingredients.length === 0}
              fullWidth
              icon={<Plus size={18} color={tokens.onAccent} />}
            >
              Save & Log Meal
            </Button>
          </View>
        ) : (
          <View style={styles.content}>
            <Input
              placeholder="Search USDA, custom, saved meals..."
              value={search}
              onChange={setSearch}
              autoFocus
            />

            {selectedItem ? (
              <Card elevated style={styles.selectionCard}>
                <View style={styles.selectionHeader}>
                  <View style={styles.selectionInfo}>
                    <Text style={[styles.selectionName, { color: tokens.textPrimary }]}>
                      {selectedItem.name}
                    </Text>
                    <Text style={[styles.selectionMeta, { color: tokens.textSecondary }]}>
                      Per 100g: {selectedItem.kcalPer100g} kcal (P: {selectedItem.proteinPer100g}g, C: {selectedItem.carbsPer100g}g, F: {selectedItem.fatPer100g}g)
                    </Text>
                  </View>
                  <Button size="sm" variant="ghost" onPress={() => setSelectedItem(null)}>
                    Change
                  </Button>
                </View>

                {!selectedItem.isWholeRecipe && (
                  <NumberInput
                    label="Portion Weight (grams)"
                    value={grams}
                    onChange={setGrams}
                    step={25}
                    min={1}
                  />
                )}

                <View style={[styles.liveMacros, { backgroundColor: tokens.surface }]}>
                  <Text style={[styles.liveKcal, { color: tokens.textPrimary }]}>
                    {liveMacros.kcal} kcal
                  </Text>
                  <View style={styles.macroRow}>
                    <Text style={[styles.macroText, { color: tokens.textSecondary }]}>P: {liveMacros.protein}g</Text>
                    <Text style={[styles.macroText, { color: tokens.textSecondary }]}>C: {liveMacros.carbs}g</Text>
                    <Text style={[styles.macroText, { color: tokens.textSecondary }]}>F: {liveMacros.fat}g</Text>
                  </View>
                </View>

                <Button onPress={handleConfirmLog} fullWidth icon={<Plus size={18} color={tokens.onAccent} />}>
                  Add to {mealSlot.charAt(0).toUpperCase() + mealSlot.slice(1)}
                </Button>
              </Card>
            ) : (
              <ScrollView style={styles.scrollList}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary, marginBottom: 8 }]}>
                  Results
                </Text>
                {searchResults.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setSelectedItem(item)}
                    style={({ pressed }: { pressed: boolean }) => [
                      styles.itemRow,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View style={styles.itemInfo}>
                      <Text style={[styles.itemName, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={[styles.itemMeta, { color: tokens.textSecondary }]}>
                        {item.displayCategory} • {item.kcalPer100g} kcal / 100g
                      </Text>
                    </View>
                    <View style={styles.itemActions}>
                      <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>{item.kcalPer100g}</Text>
                      <Text style={[styles.itemUnit, { color: tokens.textSecondary }]}>kcal</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        )}
      </View>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 20,
    gap: 16,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeButton: {
    flex: 1,
  },
  content: {
    gap: 12,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  emptyText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  scrollList: {
    maxHeight: 300,
  },
  itemRow: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  itemInfo: {
    flex: 1,
    marginRight: 12,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  itemActions: {
    alignItems: 'center',
    minWidth: 50,
  },
  itemKcal: {
    fontSize: 14,
    fontWeight: '800',
  },
  itemUnit: {
    fontSize: 9,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  ingredientCard: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    marginBottom: 8,
  },
  ingredientHeader: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  ingredientInput: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 12,
  },
  ingredientMacros: {
    flexDirection: 'row',
    gap: 8,
  },
  macroCol: {
    flex: 1,
    gap: 4,
  },
  macroLabel: {
    fontSize: 9,
    fontWeight: '600',
  },
  macroInput: {
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    padding: 0,
  },
  totalsPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  totalKcal: {
    fontSize: 14,
    fontWeight: '800',
  },
  macroRow: {
    flexDirection: 'row',
    gap: 12,
  },
  macroText: {
    fontSize: 11,
    fontWeight: '600',
  },
  selectionCard: {
    padding: 16,
    gap: 16,
  },
  selectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  selectionInfo: {
    flex: 1,
    marginRight: 12,
  },
  selectionName: {
    fontSize: 15,
    fontWeight: '700',
  },
  selectionMeta: {
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  liveMacros: {
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveKcal: {
    fontSize: 16,
    fontWeight: '800',
  },
});
