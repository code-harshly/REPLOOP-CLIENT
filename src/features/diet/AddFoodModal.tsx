import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TextInput, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import {
  MealSlot,
  Recipe,
  CustomFood,
  FoodLog,
} from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { captureAnalyticsEvent } from '../../lib/analytics';
import {
  Button,
  Card,
  Input,
} from '../../components/ui/BasicComponents';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { BottomSheet } from '../../components/ui/Modals';
import { ProgressRing } from '../../components/ui/DataVisuals';

/** Split recipes into coach-assigned vs user-created (assignedBy stamp). */
export function splitRecipes(recipes: Recipe[]): { assigned: Recipe[]; mine: Recipe[] } {
  return {
    assigned: recipes.filter((r) => r.assignedBy && !r.deletedAt),
    mine: recipes.filter((r) => !r.assignedBy),
  };
}
import { Plus, Minus, Trash2, UtensilsCrossed, Search, Bookmark } from 'lucide-react-native';
import { USDA_CACHED_FOODS } from '../../data/usdaFoods';

interface AddFoodFormProps {
  date: string;
  customFoods: CustomFood[];
  recipes: Recipe[];
  initialMealSlot?: MealSlot;
  onClose: () => void;
  /** Fill available height (full-page mode) instead of sheet caps. */
  fill?: boolean;
  /**
   * Controlled search query for full-page mode. When provided, the top
   * search bar drives this and typing auto-switches the form to search.
   */
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  /** Hide the form's own search input (page shows its own bar instead). */
  hideSearchInput?: boolean;
}

interface AddFoodModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string;
  customFoods: CustomFood[];
  recipes: Recipe[];
  initialMealSlot?: MealSlot;
}

export const AddFoodForm: React.FC<AddFoodFormProps> = ({
  date,
  customFoods,
  recipes,
  initialMealSlot = 'breakfast',
  onClose,
  fill = false,
  searchQuery,
  onSearchQueryChange,
  hideSearchInput = false,
}) => {
  const { tokens } = useTheme();
  const [mealSlot, setMealSlot] = useState<MealSlot>(initialMealSlot);
  const [mode, setMode] = useState<'assigned' | 'my_meals' | 'search' | 'make_meal'>(() =>
    recipes.some((r) => r.assignedBy) ? 'assigned' : 'my_meals'
  );
  const [internalSearch, setInternalSearch] = useState('');
  // Controlled from the page's top bar when provided, otherwise internal.
  const search = searchQuery ?? internalSearch;
  const applySearch = (q: string) => {
    if (mode !== 'search') setMode('search');
    if (onSearchQueryChange) onSearchQueryChange(q);
    else setInternalSearch(q);
  };
  // Page top bar writes straight to the controlled query (bypassing
  // applySearch), so mirror it here: any external query switches to search.
  useEffect(() => {
    if (searchQuery !== undefined && searchQuery !== '' && mode !== 'search') {
      setMode('search');
    }
  }, [searchQuery]);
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
    /** 'raw' = weigh before cooking. Absent = ready-to-eat. */
    state?: 'raw' | 'cooked';
    /** Portion presets, e.g. { label: '1 roti', grams: 40 }. */
    servings?: { label: string; grams: number }[];
  } | null>(null);

  // Portion weight for search item (Issue 1: manual input + presets)
  const [grams, setGrams] = useState<number>(150);

  // Make a meal states (Issue 2 & 3: smart macro handling)
  const [newMealName, setNewMealName] = useState('');
  const [newMealNotes, setNewMealNotes] = useState('');
  const [ingredients, setIngredients] = useState<Array<{
    foodName: string;
    grams: number;
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
  }>>([]);

  const [ingredientSearchQuery, setIngredientSearchQuery] = useState('');
  const [selectedIngredientData, setSelectedIngredientData] = useState<{
    name: string;
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
  } | null>(null);
  const [ingredientGrams, setIngredientGrams] = useState<number>(100);
  const [showIngredientSearch, setShowIngredientSearch] = useState(false);
  const [showCustomMacroInputModal, setShowCustomMacroInputModal] = useState(false);
  /** Recipe opened in the detail popup (tap a saved/assigned meal to preview). */
  const [detailRecipe, setDetailRecipe] = useState<Recipe | null>(null);
  const [pendingIngredientName, setPendingIngredientName] = useState('');
  const [ingredientCustomMacros, setIngredientCustomMacros] = useState({
    kcalPer100g: 200,
    proteinPer100g: 15,
    carbsPer100g: 25,
    fatPer100g: 5,
  });

  // Calculate totals for currently built meal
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

  const buildRecipePayload = (): Recipe | null => {
    if (!newMealName.trim() || ingredients.length === 0) return null;
    const now = new Date().toISOString();
    const recipeId = generateId();
    const trimmedNotes = newMealNotes.trim().slice(0, 500);
    return {
      id: recipeId,
      userId: localDb.getUser()?.id || 'default_user',
      name: newMealName.trim(),
      totalGrams: newMealTotals.totalGrams,
      totalKcal: newMealTotals.totalKcal,
      totalProteinG: newMealTotals.totalProteinG,
      totalCarbsG: newMealTotals.totalCarbsG,
      totalFatG: newMealTotals.totalFatG,
      notes: trimmedNotes ? trimmedNotes : undefined,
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
  };

  // Option 1: Save meal to database only (do not log to food log)
  const handleSaveMealOnly = () => {
    const recipe = buildRecipePayload();
    if (!recipe) return;
    localDb.upsertRecipe(recipe);
    onClose();
  };

  // Option 2: Save meal to database AND log to today's food log
  const handleSaveAndAddMeal = () => {
    const recipe = buildRecipePayload();
    if (!recipe) return;
    localDb.upsertRecipe(recipe);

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
      notes: recipe.notes ?? undefined,
      loggedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    localDb.upsertFoodLog(log);
    captureAnalyticsEvent('diet_logged', {
      meal_type: log.mealSlot,
      calories: log.kcal,
      input_method: 'manual',
    });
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
      notes: recipe.notes ?? undefined,
      loggedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertFoodLog(log);
    captureAnalyticsEvent('diet_logged', {
      meal_type: log.mealSlot,
      calories: log.kcal,
      input_method: 'quick_add',
    });
    onClose();
  };

  /** Log from the detail popup: close the popup, then log + close the form. */
  const handleConfirmDetailLog = () => {
    const recipe = detailRecipe;
    setDetailRecipe(null);
    if (recipe) handleLogRecipe(recipe);
  };

  // Coach-assigned vs user-created meals (synced rows stamped with assignedBy).
  const { assigned: assignedRecipes, mine: myRecipes } = useMemo(
    () => splitRecipes(recipes),
    [recipes]
  );

  // Search Results for Search Mode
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

    const usdaMatches: typeof results = [];
    USDA_CACHED_FOODS.forEach((uf) => {
      if (!q || uf.name.toLowerCase().includes(q) || uf.category.toLowerCase().includes(q)) {
        usdaMatches.push({
          id: `usda_${uf.fdcId}`,
          name: uf.name,
          kcalPer100g: uf.kcalPer100g,
          proteinPer100g: uf.proteinPer100g,
          carbsPer100g: uf.carbsPer100g,
          fatPer100g: uf.fatPer100g,
          sourceType: 'usda',
          sourceRef: String(uf.fdcId),
          displayCategory: uf.category,
          state: uf.state,
          servings: uf.servings,
        });
      }
    });
    // Raw first, always: the user logs raw weights, so raw rows stay pinned
    // to the top of the results. Cooked rows follow below. Stable sort keeps
    // database order within groups.
    usdaMatches.sort((a, b) =>
      (a.state === 'raw' ? 0 : 1) - (b.state === 'raw' ? 0 : 1)
    );
    results.push(...usdaMatches);

    // Cap so an empty query doesn't mount the whole 150-row database at once.
    return results.slice(0, q ? 80 : 50);
  }, [search, customFoods, recipes]);

  // Live macros for selected item in Search Mode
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
    const safeGrams = grams || 0;
    const factor = safeGrams / 100;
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
    const safeGrams = Math.max(10, Math.min(5000, grams || 100));

    const log: FoodLog = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      date,
      mealSlot,
      name: selectedItem.name,
      sourceType: selectedItem.sourceType,
      sourceRef: selectedItem.sourceRef,
      grams: selectedItem.isWholeRecipe ? null : safeGrams,
      kcal: liveMacros.kcal,
      proteinG: liveMacros.protein,
      carbsG: liveMacros.carbs,
      fatG: liveMacros.fat,
      loggedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    localDb.upsertFoodLog(log);
    captureAnalyticsEvent('diet_logged', {
      meal_type: log.mealSlot,
      calories: log.kcal,
      input_method: 'manual',
    });
    onClose();
  };

  // Smart ingredient addition for "Make Meal"
  const ingredientSearchResults = useMemo(() => {
    const q = ingredientSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const list: Array<{
      id: string;
      name: string;
      kcalPer100g: number;
      proteinPer100g: number;
      carbsPer100g: number;
      fatPer100g: number;
      source: string;
    }> = [];

    customFoods.forEach((cf) => {
      if (cf.name.toLowerCase().includes(q)) {
        list.push({
          id: `custom_${cf.id}`,
          name: cf.name,
          kcalPer100g: cf.kcalPer100g,
          proteinPer100g: cf.proteinPer100g,
          carbsPer100g: cf.carbsPer100g,
          fatPer100g: cf.fatPer100g,
          source: 'Custom Food',
        });
      }
    });

    USDA_CACHED_FOODS.forEach((uf) => {
      if (uf.name.toLowerCase().includes(q)) {
        list.push({
          id: `usda_${uf.fdcId}`,
          name: uf.name,
          kcalPer100g: uf.kcalPer100g,
          proteinPer100g: uf.proteinPer100g,
          carbsPer100g: uf.carbsPer100g,
          fatPer100g: uf.fatPer100g,
          source: uf.state === 'raw' ? 'USDA Database • RAW' : 'USDA Database',
        });
      }
    });

    // Raw first — same raw-on-top rule as the main search.
    list.sort((a, b) =>
      (a.source.includes('RAW') ? 0 : 1) - (b.source.includes('RAW') ? 0 : 1)
    );
    return list.slice(0, 5);
  }, [ingredientSearchQuery, customFoods]);

  /**
   * Smart ingredient addition:
   * - If food is in database → use database macros
   * - If food is NOT in database → ask user for manual macros
   */
  const addIngredientToMeal = () => {
    const trimmed = ingredientSearchQuery.trim();
    if (!trimmed) return;

    // Check if ingredient is in database
    const ingredientInDb =
      (selectedIngredientData && selectedIngredientData.name.toLowerCase() === trimmed.toLowerCase())
        ? selectedIngredientData
        : USDA_CACHED_FOODS.find((f) => f.name.toLowerCase() === trimmed.toLowerCase()) ||
          customFoods.find((f) => f.name.toLowerCase() === trimmed.toLowerCase()) ||
          USDA_CACHED_FOODS.find((f) => f.name.toLowerCase().includes(trimmed.toLowerCase())) ||
          customFoods.find((f) => f.name.toLowerCase().includes(trimmed.toLowerCase()));

    const safeGrams = Math.max(10, Math.min(5000, ingredientGrams || 100));

    if (ingredientInDb) {
      // ✅ Food is in database → Use database macros automatically
      const newIngredient = {
        foodName: ingredientInDb.name,
        grams: safeGrams,
        kcalPer100g: ingredientInDb.kcalPer100g,
        proteinPer100g: ingredientInDb.proteinPer100g,
        carbsPer100g: ingredientInDb.carbsPer100g,
        fatPer100g: ingredientInDb.fatPer100g,
      };
      setIngredients((prev) => [...prev, newIngredient]);

      // Reset form
      setIngredientSearchQuery('');
      setSelectedIngredientData(null);
      setIngredientGrams(100);
      setShowIngredientSearch(false);
    } else {
      // ❌ Food NOT in database → Show custom macro input modal
      setPendingIngredientName(trimmed);
      setShowCustomMacroInputModal(true);
    }
  };

  const handleConfirmCustomMacroIngredient = () => {
    const foodName = pendingIngredientName || ingredientSearchQuery.trim() || 'Custom Food';
    const safeGrams = Math.max(10, Math.min(5000, ingredientGrams || 100));

    const newIngredient = {
      foodName,
      grams: safeGrams,
      kcalPer100g: ingredientCustomMacros.kcalPer100g,
      proteinPer100g: ingredientCustomMacros.proteinPer100g,
      carbsPer100g: ingredientCustomMacros.carbsPer100g,
      fatPer100g: ingredientCustomMacros.fatPer100g,
    };
    setIngredients((prev) => [...prev, newIngredient]);

    // Reset form
    setShowCustomMacroInputModal(false);
    setPendingIngredientName('');
    setIngredientSearchQuery('');
    setSelectedIngredientData(null);
    setIngredientGrams(100);
    setShowIngredientSearch(false);
  };

  return (
    <View style={fill ? styles.fillRoot : undefined}>
        <View style={[styles.container, fill && styles.containerFill]}>
          <GlassToggle
            options={[
              { value: 'breakfast', label: 'Breakfast' },
              { value: 'lunch', label: 'Lunch' },
              { value: 'dinner', label: 'Dinner' },
              { value: 'snack', label: 'Snacks' },
            ]}
            value={mealSlot}
            onChange={(val) => setMealSlot(val as MealSlot)}
          />

          <View style={styles.modeRow}>
            <Button
              size="sm"
              variant={mode === 'assigned' ? 'primary' : 'secondary'}
              onPress={() => setMode('assigned')}
              style={styles.modeButton}
            >
              Assigned ({assignedRecipes.length})
            </Button>
            <Button
              size="sm"
              variant={mode === 'my_meals' ? 'primary' : 'secondary'}
              onPress={() => setMode('my_meals')}
              style={styles.modeButton}
            >
              My Meals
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

          {mode === 'assigned' ? (
            <View style={[styles.content, fill && styles.flexFill]}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                Meals Assigned By Your Coach
              </Text>
              {assignedRecipes.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <UtensilsCrossed size={32} color={tokens.textDisabled} />
                  <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                    No assigned meals yet.{'\n'}Pair with a coach to get meal plans here!
                  </Text>
                </View>
              ) : (
                <ScrollView style={[styles.scrollList, fill && styles.flexScroll]} showsVerticalScrollIndicator={false}>
                  {assignedRecipes.map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => setDetailRecipe(r)}
                      style={({ pressed }) => [
                        styles.itemRow,
                        {
                          backgroundColor: tokens.surfaceElevated,
                          borderColor: tokens.border,
                          opacity: pressed ? 0.9 : 1,
                        },
                      ]}
                    >
                      <View style={styles.itemInfo}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={[styles.itemName, { color: tokens.textPrimary, flexShrink: 1 }]}>{r.name}</Text>
                          <View
                            style={{
                              borderWidth: 1, borderRadius: 999,
                              paddingHorizontal: 8, paddingVertical: 2,
                              borderColor: tokens.border,
                            }}
                          >
                            <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.5, color: tokens.textSecondary }}>
                              FROM COACH
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.itemMeta, { color: tokens.textSecondary }]}>
                          {r.items.length} items • P: {r.totalProteinG}g | C: {r.totalCarbsG}g | F: {r.totalFatG}g
                        </Text>
                      </View>
                      <View style={styles.itemActions}>
                        <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>{r.totalKcal} kcal</Text>
                        <Button size="sm" onPress={() => setDetailRecipe(r)}>Log</Button>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          ) : mode === 'my_meals' ? (
            <View style={[styles.content, fill && styles.flexFill]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                  My Created Meals
                </Text>
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => setMode('make_meal')}
                >
                  + New
                </Button>
              </View>
              {myRecipes.length === 0 ? (
                <View style={styles.emptyContainer}>
                  <UtensilsCrossed size={32} color={tokens.textDisabled} />
                  <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                    No meals saved yet.{'\n'}Tap "+ New" to create and save one!
                  </Text>
                </View>
              ) : (
                <ScrollView style={[styles.scrollList, fill && styles.flexScroll]} showsVerticalScrollIndicator={false}>
                  {myRecipes.map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => setDetailRecipe(r)}
                      style={({ pressed }) => [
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
                        {!!r.notes && (
                          <Text
                            style={[styles.itemNote, { color: tokens.textSecondary }]}
                            numberOfLines={2}
                          >
                            {r.notes}
                          </Text>
                        )}
                      </View>
                      <View style={styles.itemActions}>
                        <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>{r.totalKcal} kcal</Text>
                        <Button size="sm" onPress={() => setDetailRecipe(r)}>Log</Button>
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          ) : mode === 'make_meal' ? (
            <ScrollView
              style={[styles.makeMealScroll, fill && styles.flexScroll]}
              contentContainerStyle={styles.makeMealContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Input
                label="Meal Name"
                placeholder="e.g. Post-Workout Oats & Shake"
                value={newMealName}
                onChange={setNewMealName}
              />
              <Input
                label="Note (optional)"
                placeholder="e.g. Cook oats in milk, add honey after…"
                value={newMealNotes}
                onChange={setNewMealNotes}
                multiline
                numberOfLines={3}
                maxLength={500}
              />

              {/* Ingredient Search & Selection */}
              <View style={styles.ingredientsSection}>
                <View style={styles.subHeader}>
                  <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                    Add Ingredients ({ingredients.length})
                  </Text>
                </View>

                {!showIngredientSearch ? (
                  <Pressable
                    onPress={() => setShowIngredientSearch(true)}
                    style={({ pressed }) => [
                      styles.addIngredientTrigger,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <Plus size={18} color={tokens.textPrimary} />
                    <Text style={[styles.addIngredientTriggerText, { color: tokens.textPrimary }]}>
                      Add Ingredient
                    </Text>
                  </Pressable>
                ) : (
                  <View
                    style={[
                      styles.ingredientSearchCard,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.border,
                      },
                    ]}
                  >
                    {/* Food Search Input */}
                    <View
                      style={[
                        styles.searchBoxContainer,
                        {
                          backgroundColor: tokens.surface,
                          borderColor: tokens.border,
                        },
                      ]}
                    >
                      <Search size={16} color={tokens.textSecondary} style={{ marginRight: 8 }} />
                      <TextInput
                        placeholder="Search food (e.g., 'chicken', 'rice')"
                        placeholderTextColor={tokens.textDisabled}
                        value={ingredientSearchQuery}
                        onChangeText={(val) => {
                          setIngredientSearchQuery(val);
                          setSelectedIngredientData(null);
                        }}
                        style={[
                          styles.ingredientSearchInput,
                          {
                            color: tokens.textPrimary,
                          },
                        ]}
                      />
                    </View>

                    {/* Search Results - Database matches or "Not found" notice */}
                    {ingredientSearchQuery.trim().length > 0 && (
                      <View style={styles.searchResultsList}>
                        {ingredientSearchResults.length > 0 ? (
                          ingredientSearchResults.map((food) => {
                            const isSelected =
                              selectedIngredientData?.name.toLowerCase() === food.name.toLowerCase();
                            return (
                              <Pressable
                                key={food.id}
                                onPress={() => {
                                  setIngredientSearchQuery(food.name);
                                  setSelectedIngredientData(food);
                                }}
                                style={({ pressed }) => [
                                  styles.searchResultItem,
                                  {
                                    backgroundColor: isSelected ? tokens.surfaceElevated : tokens.surface,
                                    borderColor: isSelected ? tokens.accent : tokens.border,
                                    opacity: pressed ? 0.8 : 1,
                                  },
                                ]}
                              >
                                <Text
                                  style={[styles.searchResultFoodName, { color: tokens.textPrimary }]}
                                  numberOfLines={1}
                                >
                                  {food.name}
                                </Text>
                                <Text
                                  style={[styles.searchResultFoodMeta, { color: tokens.textSecondary }]}
                                >
                                  {food.kcalPer100g} kcal · {food.proteinPer100g}g protein per 100g ({food.source})
                                </Text>
                              </Pressable>
                            );
                          })
                        ) : (
                          <View
                            style={[
                              styles.notFoundNotice,
                              {
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                              },
                            ]}
                          >
                            <Text style={[styles.notFoundNoticeText, { color: tokens.textSecondary }]}>
                              ℹ️ Food not found. You'll enter macros manually.
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* Weight Input for Ingredient */}
                    {ingredientSearchQuery.trim().length > 0 && (
                      <View style={styles.weightSection}>
                        <View style={styles.weightLabelRow}>
                          <Text style={[styles.weightLabelText, { color: tokens.textSecondary }]}>
                            Portion Weight (g)
                          </Text>
                          <Text style={[styles.weightValueDisplay, { color: tokens.textPrimary }]}>
                            {ingredientGrams}g
                          </Text>
                        </View>

                        <View style={styles.weightInputRow}>
                          {/* Minus Button */}
                          <Pressable
                            onPress={() => setIngredientGrams((prev) => Math.max(10, prev - 25))}
                            style={({ pressed }) => [
                              styles.stepButton,
                              {
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                                opacity: pressed ? 0.7 : 1,
                              },
                            ]}
                          >
                            <Minus size={18} color={tokens.textPrimary} />
                          </Pressable>

                          {/* Manual Weight Input */}
                          <TextInput
                            keyboardType="numeric"
                            value={ingredientGrams === 0 ? '' : String(ingredientGrams)}
                            onChangeText={(text) => {
                              if (!text) {
                                setIngredientGrams(0);
                                return;
                              }
                              const val = parseInt(text, 10);
                              if (!isNaN(val)) {
                                setIngredientGrams(Math.max(0, Math.min(5000, val)));
                              }
                            }}
                            onBlur={() => {
                              if (ingredientGrams < 10) setIngredientGrams(10);
                            }}
                            placeholder="Weight"
                            placeholderTextColor={tokens.textDisabled}
                            style={[
                              styles.manualWeightInput,
                              {
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                                color: tokens.textPrimary,
                              },
                            ]}
                          />

                          {/* Plus Button */}
                          <Pressable
                            onPress={() => setIngredientGrams((prev) => Math.min(5000, prev + 25))}
                            style={({ pressed }) => [
                              styles.stepButton,
                              {
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                                opacity: pressed ? 0.7 : 1,
                              },
                            ]}
                          >
                            <Plus size={18} color={tokens.textPrimary} />
                          </Pressable>
                        </View>

                        {/* Quick Presets */}
                        <View style={styles.presetsRow}>
                          {[50, 100, 150, 200].map((preset) => {
                            const isSelected = ingredientGrams === preset;
                            return (
                              <Pressable
                                key={preset}
                                onPress={() => setIngredientGrams(preset)}
                                style={({ pressed }) => [
                                  styles.presetButton,
                                  {
                                    backgroundColor: isSelected ? tokens.accent : tokens.surface,
                                    borderColor: isSelected ? tokens.accent : tokens.border,
                                    opacity: pressed ? 0.8 : 1,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.presetButtonText,
                                    { color: isSelected ? tokens.onAccent : tokens.textSecondary },
                                  ]}
                                >
                                  {preset}g
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>

                        {/* Action Buttons */}
                        <View style={styles.actionButtonsRow}>
                          <Pressable
                            onPress={() => {
                              setIngredientSearchQuery('');
                              setSelectedIngredientData(null);
                              setShowIngredientSearch(false);
                            }}
                            style={({ pressed }) => [
                              styles.actionBtn,
                              {
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                                opacity: pressed ? 0.8 : 1,
                              },
                            ]}
                          >
                            <Text style={[styles.actionBtnText, { color: tokens.textPrimary }]}>
                              Cancel
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={addIngredientToMeal}
                            style={({ pressed }) => [
                              styles.actionBtn,
                              {
                                backgroundColor: tokens.accent,
                                borderColor: tokens.accent,
                                opacity: pressed ? 0.9 : 1,
                              },
                            ]}
                          >
                            <Text style={[styles.actionBtnText, { color: tokens.onAccent }]}>
                              Add
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {/* Display Added Ingredients */}
                <View style={styles.ingredientsList}>
                  {ingredients.length === 0 && !showIngredientSearch && (
                    <Text style={[styles.emptyIngredientsHint, { color: tokens.textSecondary }]}>
                      No ingredients added yet. Tap "Add Ingredient" to start building your meal.
                    </Text>
                  )}
                  {ingredients.map((ing, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.addedIngredientItem,
                        {
                          backgroundColor: tokens.surfaceElevated,
                          borderColor: tokens.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text
                          style={[styles.addedIngredientName, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {ing.foodName}
                        </Text>
                        <Text
                          style={[styles.addedIngredientMeta, { color: tokens.textSecondary }]}
                        >
                          {ing.grams}g · {Math.round((ing.kcalPer100g * ing.grams) / 100)} kcal · P: {Math.round(((ing.proteinPer100g * ing.grams) / 100) * 10) / 10}g
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => setIngredients(ingredients.filter((_, i) => i !== idx))}
                        style={styles.deleteIngredientBtn}
                      >
                        <Trash2 size={16} color="#EF4444" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>

              <Card elevated style={styles.totalsPreview}>
                <Text style={[styles.totalKcal, { color: tokens.textPrimary }]}>
                  {newMealTotals.totalKcal} kcal
                </Text>
                <View style={styles.macroRow}>
                  <Text style={[styles.macroText, { color: tokens.textSecondary }]}>
                    P: {newMealTotals.totalProteinG}g
                  </Text>
                  <Text style={[styles.macroText, { color: tokens.textSecondary }]}>
                    C: {newMealTotals.totalCarbsG}g
                  </Text>
                  <Text style={[styles.macroText, { color: tokens.textSecondary }]}>
                    F: {newMealTotals.totalFatG}g
                  </Text>
                </View>
              </Card>

              <View style={styles.mealActionButtons}>
                <Button
                  onPress={handleSaveAndAddMeal}
                  disabled={!newMealName.trim() || ingredients.length === 0}
                  fullWidth
                  icon={<Plus size={18} color={tokens.onAccent} />}
                >
                  Save & Log Meal
                </Button>

                <Button
                  variant="secondary"
                  onPress={handleSaveMealOnly}
                  disabled={!newMealName.trim() || ingredients.length === 0}
                  fullWidth
                  icon={<Bookmark size={16} color={tokens.textPrimary} />}
                >
                  Save Meal Only (Don't Log)
                </Button>
              </View>
            </ScrollView>
          ) : (
            <View style={[styles.content, fill && styles.flexFill]}>
              {!hideSearchInput && (
                <Input
                  placeholder="Search USDA, custom, saved meals..."
                  value={search}
                  onChange={applySearch}
                  autoFocus
                />
              )}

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
                      {selectedItem.state === 'raw' && (
                        <Text style={[styles.selectionMeta, { color: tokens.destructive, fontWeight: '700' }]}>
                          RAW — weigh before cooking, not after.
                        </Text>
                      )}
                    </View>
                    <Button size="sm" variant="ghost" onPress={() => setSelectedItem(null)}>
                      Change
                    </Button>
                  </View>

                  {/* Issue 1: Manual Weight Input + Quick Presets + Buttons */}
                  {!selectedItem.isWholeRecipe && (
                    <View style={styles.weightSection}>
                      {/* Weight Label */}
                      <View style={styles.weightLabelRow}>
                        <Text style={[styles.weightLabelText, { color: tokens.textSecondary }]}>
                          Weight
                        </Text>
                        <Text style={[styles.weightValueDisplay, { color: tokens.textPrimary }]}>
                          {grams}g
                        </Text>
                      </View>

                      {/* Weight Input Field + Quick Step Buttons */}
                      <View style={styles.weightInputRow}>
                        {/* Minus Button */}
                        <Pressable
                          onPress={() => setGrams((prev) => Math.max(10, prev - 25))}
                          style={({ pressed }) => [
                            styles.stepButton,
                            {
                              backgroundColor: tokens.surfaceElevated,
                              borderColor: tokens.border,
                              opacity: pressed ? 0.7 : 1,
                            },
                          ]}
                        >
                          <Minus size={18} color={tokens.textPrimary} />
                        </Pressable>

                        {/* Manual Weight Input */}
                        <TextInput
                          keyboardType="numeric"
                          value={grams === 0 ? '' : String(grams)}
                          onChangeText={(text) => {
                            if (!text) {
                              setGrams(0);
                              return;
                            }
                            const val = parseInt(text, 10);
                            if (!isNaN(val)) {
                              setGrams(Math.max(0, Math.min(5000, val)));
                            }
                          }}
                          onBlur={() => {
                            if (grams < 10) setGrams(10);
                          }}
                          placeholder="Enter weight"
                          placeholderTextColor={tokens.textDisabled}
                          style={[
                            styles.manualWeightInput,
                            {
                              backgroundColor: tokens.surface,
                              borderColor: tokens.border,
                              color: tokens.textPrimary,
                            },
                          ]}
                        />

                        {/* Plus Button */}
                        <Pressable
                          onPress={() => setGrams((prev) => Math.min(5000, prev + 25))}
                          style={({ pressed }) => [
                            styles.stepButton,
                            {
                              backgroundColor: tokens.surfaceElevated,
                              borderColor: tokens.border,
                              opacity: pressed ? 0.7 : 1,
                            },
                          ]}
                        >
                          <Plus size={18} color={tokens.textPrimary} />
                        </Pressable>
                      </View>

                      {/* Quick preset buttons — food-specific servings when known
                          (e.g. 1 roti, 1 katori), else generic gram steps. */}
                      <View style={styles.presetsRow}>
                        {(selectedItem.servings && selectedItem.servings.length > 0
                          ? selectedItem.servings
                          : [50, 100, 150, 200].map((g) => ({ label: `${g}g`, grams: g }))
                        ).map((preset) => {
                          const isSelected = grams === preset.grams;
                          return (
                            <Pressable
                              key={preset.label}
                              onPress={() => setGrams(preset.grams)}
                              style={({ pressed }) => [
                                styles.presetButton,
                                {
                                  backgroundColor: isSelected ? tokens.accent : tokens.surfaceElevated,
                                  borderColor: isSelected ? tokens.accent : tokens.border,
                                  opacity: pressed ? 0.8 : 1,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.presetButtonText,
                                  { color: isSelected ? tokens.onAccent : tokens.textSecondary },
                                ]}
                              >
                                {preset.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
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
                <ScrollView style={[styles.scrollList, fill && styles.flexScroll]} showsVerticalScrollIndicator={false}>
                  <Text style={[styles.sectionLabel, { color: tokens.textSecondary, marginBottom: 8 }]}>
                    Results
                  </Text>
                  {searchResults.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setSelectedItem(item);
                        // Jump straight to the food's natural portion (1 roti,
                        // 1 katori...) instead of the generic 150g default.
                        setGrams(item.servings?.[0]?.grams ?? 150);
                      }}
                      style={({ pressed }) => [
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
                          {item.state === 'raw' && (
                            <Text style={{ color: tokens.destructive, fontWeight: '800' }}> • RAW</Text>
                          )}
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

      {/* Meal detail popup - tap a saved/assigned meal to preview ingredients, then log */}
      <BottomSheet
        isOpen={!!detailRecipe}
        onClose={() => setDetailRecipe(null)}
        title={detailRecipe?.name ?? 'Meal Details'}
        size="md"
        scroll={false}
      >
        {detailRecipe && (
          <View style={styles.detailFooterWrap}>
            <ScrollView
              style={styles.detailScroll}
              contentContainerStyle={styles.detailScrollContent}
              showsVerticalScrollIndicator={false}
            >
            {detailRecipe.assignedBy ? (
              <View
                style={{
                  alignSelf: 'flex-start',
                  borderWidth: 1, borderRadius: 999,
                  paddingHorizontal: 8, paddingVertical: 2,
                  borderColor: tokens.border,
                }}
              >
                <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.5, color: tokens.textSecondary }}>
                  FROM COACH
                </Text>
              </View>
            ) : null}

            {/* 1. Main energy ring (compact version of the homescreen ring) */}
            <Card style={styles.detailRingCard}>
              <ProgressRing
                size={120}
                strokeWidth={10}
                progress={1}
                label={`${Math.round(detailRecipe.totalKcal)}`}
                sublabel="kcal"
                color="#EC4899"
              />
            </Card>

            {/* 2. Smaller macro rings */}
            <View style={styles.detailMacroRow}>
              <Card compact style={styles.detailMacroCard}>
                <Text style={[styles.detailMacroName, { color: tokens.textPrimary }]}>Protein</Text>
                <ProgressRing
                  size={64}
                  strokeWidth={7}
                  progress={1}
                  label={`${Math.round(detailRecipe.totalProteinG)}`}
                  sublabel="g"
                  color={tokens.success}
                />
              </Card>
              <Card compact style={styles.detailMacroCard}>
                <Text style={[styles.detailMacroName, { color: tokens.textPrimary }]}>Carbs</Text>
                <ProgressRing
                  size={64}
                  strokeWidth={7}
                  progress={1}
                  label={`${Math.round(detailRecipe.totalCarbsG)}`}
                  sublabel="g"
                  color="#0EA5E9"
                />
              </Card>
              <Card compact style={styles.detailMacroCard}>
                <Text style={[styles.detailMacroName, { color: tokens.textPrimary }]}>Fat</Text>
                <ProgressRing
                  size={64}
                  strokeWidth={7}
                  progress={1}
                  label={`${Math.round(detailRecipe.totalFatG)}`}
                  sublabel="g"
                  color="#F59E0B"
                />
              </Card>
            </View>

            {!!detailRecipe.notes && (
              <Text style={[styles.detailNotes, { color: tokens.textSecondary }]}>
                {detailRecipe.notes}
              </Text>
            )}

            <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
              Ingredients ({detailRecipe.items.length})
            </Text>
            {detailRecipe.items.length === 0 ? (
              <Text style={[styles.emptyIngredientsHint, { color: tokens.textSecondary }]}>
                No ingredient breakdown saved for this meal.
              </Text>
            ) : (
              <View style={styles.detailIngredientsList}>
                {detailRecipe.items.map((it) => (
                  <View
                    key={it.id}
                    style={[
                      styles.detailIngredientRow,
                      {
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text
                        style={[styles.addedIngredientName, { color: tokens.textPrimary }]}
                        numberOfLines={1}
                      >
                        {it.foodName}
                      </Text>
                      <Text style={[styles.addedIngredientMeta, { color: tokens.textSecondary }]}>
                        {it.grams}g · P: {Math.round(it.proteinPer100g * it.grams / 100 * 10) / 10}g | C: {Math.round(it.carbsPer100g * it.grams / 100 * 10) / 10}g | F: {Math.round(it.fatPer100g * it.grams / 100 * 10) / 10}g
                      </Text>
                    </View>
                    <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>
                      {Math.round((it.kcalPer100g * it.grams) / 100)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            </ScrollView>

            <View
              style={[
                styles.detailFooter,
                {
                  borderTopColor: tokens.border,
                  backgroundColor: tokens.surface,
                },
              ]}
            >
              <Button
                onPress={handleConfirmDetailLog}
                fullWidth
                icon={<Plus size={18} color={tokens.onAccent} />}
              >
                Log to {mealSlot.charAt(0).toUpperCase() + mealSlot.slice(1)}
              </Button>
            </View>
          </View>
        )}
      </BottomSheet>

      {/* Custom Macro Input Modal - for food NOT in database */}
      <BottomSheet
        isOpen={showCustomMacroInputModal}
        onClose={() => setShowCustomMacroInputModal(false)}
        title="Enter Macros"
        size="md"
        scroll={false}
      >
        <ScrollView
          style={styles.customMacroModalScroll}
          contentContainerStyle={styles.customMacroModalContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.customMacroNotice, { color: tokens.textSecondary }]}>
            "{pendingIngredientName || ingredientSearchQuery}" is not in our database. Please enter macros per 100g:
          </Text>

          {/* Calories Input */}
          <View style={styles.customMacroField}>
            <Text style={[styles.customMacroFieldLabel, { color: tokens.textSecondary }]}>
              Calories (kcal per 100g)
            </Text>
            <TextInput
              keyboardType="numeric"
              value={String(ingredientCustomMacros.kcalPer100g)}
              onChangeText={(text) =>
                setIngredientCustomMacros((prev) => ({
                  ...prev,
                  kcalPer100g: parseInt(text, 10) || 0,
                }))
              }
              placeholder="0"
              placeholderTextColor={tokens.textDisabled}
              style={[
                styles.customMacroInput,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  color: tokens.textPrimary,
                },
              ]}
            />
          </View>

          {/* Protein Input */}
          <View style={styles.customMacroField}>
            <Text style={[styles.customMacroFieldLabel, { color: tokens.textSecondary }]}>
              Protein (g per 100g)
            </Text>
            <TextInput
              keyboardType="numeric"
              value={String(ingredientCustomMacros.proteinPer100g)}
              onChangeText={(text) =>
                setIngredientCustomMacros((prev) => ({
                  ...prev,
                  proteinPer100g: parseInt(text, 10) || 0,
                }))
              }
              placeholder="0"
              placeholderTextColor={tokens.textDisabled}
              style={[
                styles.customMacroInput,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  color: tokens.textPrimary,
                },
              ]}
            />
          </View>

          {/* Carbs Input */}
          <View style={styles.customMacroField}>
            <Text style={[styles.customMacroFieldLabel, { color: tokens.textSecondary }]}>
              Carbs (g per 100g)
            </Text>
            <TextInput
              keyboardType="numeric"
              value={String(ingredientCustomMacros.carbsPer100g)}
              onChangeText={(text) =>
                setIngredientCustomMacros((prev) => ({
                  ...prev,
                  carbsPer100g: parseInt(text, 10) || 0,
                }))
              }
              placeholder="0"
              placeholderTextColor={tokens.textDisabled}
              style={[
                styles.customMacroInput,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  color: tokens.textPrimary,
                },
              ]}
            />
          </View>

          {/* Fat Input */}
          <View style={styles.customMacroField}>
            <Text style={[styles.customMacroFieldLabel, { color: tokens.textSecondary }]}>
              Fat (g per 100g)
            </Text>
            <TextInput
              keyboardType="numeric"
              value={String(ingredientCustomMacros.fatPer100g)}
              onChangeText={(text) =>
                setIngredientCustomMacros((prev) => ({
                  ...prev,
                  fatPer100g: parseInt(text, 10) || 0,
                }))
              }
              placeholder="0"
              placeholderTextColor={tokens.textDisabled}
              style={[
                styles.customMacroInput,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  color: tokens.textPrimary,
                },
              ]}
            />
          </View>

          {/* Action Buttons */}
          <View style={styles.customMacroBtnRow}>
            <Pressable
              onPress={() => setShowCustomMacroInputModal(false)}
              style={({ pressed }) => [
                styles.customMacroBtn,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.customMacroBtnText, { color: tokens.textPrimary }]}>
                Cancel
              </Text>
            </Pressable>

            <Pressable
              onPress={handleConfirmCustomMacroIngredient}
              style={({ pressed }) => [
                styles.customMacroBtn,
                {
                  backgroundColor: tokens.accent,
                  borderColor: tokens.accent,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={[styles.customMacroBtnText, { color: tokens.onAccent }]}>
                Add Ingredient
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </BottomSheet>
    </View>
  );
};

export const AddFoodModal: React.FC<AddFoodModalProps> = ({
  isOpen,
  onClose,
  date,
  customFoods,
  recipes,
  initialMealSlot = 'breakfast',
}) => {
  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Log Food & Meals" size="lg" scroll={false}>
      <AddFoodForm
        date={date}
        customFoods={customFoods}
        recipes={recipes}
        initialMealSlot={initialMealSlot}
        onClose={onClose}
      />
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  fillRoot: {
    flex: 1,
  },
  container: {
    paddingBottom: SPACING.xl,
    gap: SPACING.lg,
  },
  containerFill: {
    flex: 1,
    paddingBottom: 0,
  },
  flexScroll: {
    flex: 1,
    maxHeight: undefined,
  },
  // Full-page mode: content wrappers must also stretch so inner
  // flex:1 scroll lists get a bounded height instead of collapsing.
  flexFill: {
    flex: 1,
  },
  modeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  modeButton: {
    flex: 1,
  },
  content: {
    gap: SPACING.md,
  },
  makeMealScroll: {
    maxHeight: 460,
  },
  makeMealContent: {
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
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
    paddingVertical: SPACING.xxxl,
    gap: SPACING.md,
  },
  emptyText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  scrollList: {
    maxHeight: 320,
  },
  itemRow: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  itemInfo: {
    flex: 1,
    marginRight: SPACING.md,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  itemNote: {
    fontSize: 11,
    marginTop: 4,
    fontStyle: 'italic',
    lineHeight: 15,
  },
  detailFooterWrap: {
    flex: 1,
  },
  detailScroll: {
    flex: 1,
  },
  detailScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
  },
  detailFooter: {
    paddingHorizontal: 20,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  detailRingCenter: {
    alignItems: 'center',
  },
  detailRingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.lg,
  },
  detailMacroRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  detailMacroCard: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: SPACING.md,
  },
  detailMacroName: {
    fontSize: 11,
    fontWeight: '700',
  },
  detailNotes: {
    fontSize: 13,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  detailIngredientsList: {
    gap: SPACING.sm,
  },
  detailIngredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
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
    marginTop: 2,
  },
  ingredientsSection: {
    gap: SPACING.sm,
  },
  addIngredientTrigger: {
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  addIngredientTriggerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  ingredientSearchCard: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.md,
  },
  searchBoxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
  },
  ingredientSearchInput: {
    flex: 1,
    fontSize: 13,
    height: 44,
  },
  searchResultsList: {
    gap: SPACING.xs,
    maxHeight: 180,
  },
  searchResultItem: {
    padding: SPACING.sm + 2,
    borderRadius: BORDER_RADIUS.sm,
    borderWidth: 1,
    gap: 2,
  },
  searchResultFoodName: {
    fontSize: 12,
    fontWeight: '700',
  },
  searchResultFoodMeta: {
    fontSize: 10,
  },
  notFoundNotice: {
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notFoundNoticeText: {
    fontSize: 12,
    textAlign: 'center',
  },
  weightSection: {
    gap: SPACING.sm,
    marginTop: 4,
  },
  weightLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weightLabelText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  weightValueDisplay: {
    fontSize: 13,
    fontWeight: '800',
  },
  weightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualWeightInput: {
    flex: 1,
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: SPACING.sm,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  presetButton: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  actionBtn: {
    flex: 1,
    height: 42,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  ingredientsList: {
    gap: SPACING.sm,
    marginTop: 4,
  },
  emptyIngredientsHint: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: SPACING.md,
    fontStyle: 'italic',
  },
  addedIngredientItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
  },
  addedIngredientName: {
    fontSize: 13,
    fontWeight: '700',
  },
  addedIngredientMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  deleteIngredientBtn: {
    padding: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: 'transparent',
  },
  totalsPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  totalKcal: {
    fontSize: 15,
    fontWeight: '800',
  },
  macroRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  macroText: {
    fontSize: 11,
    fontWeight: '600',
  },
  selectionCard: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  selectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  selectionInfo: {
    flex: 1,
    marginRight: SPACING.md,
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
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveKcal: {
    fontSize: 16,
    fontWeight: '800',
  },
  customMacroModalScroll: {
    maxHeight: 380,
  },
  customMacroModalContent: {
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  customMacroNotice: {
    fontSize: 13,
    lineHeight: 18,
  },
  customMacroField: {
    gap: 4,
  },
  customMacroFieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  customMacroInput: {
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    fontWeight: '600',
  },
  customMacroBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  customMacroBtn: {
    flex: 1,
    height: 44,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customMacroBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  mealActionButtons: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
