import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Recipe, CustomFood } from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { USDA_CACHED_FOODS } from '../../data/usdaFoods';
import {
  Button,
  Card,
  Input,
  NumberInput,
  IconButton,
} from '../../components/ui/BasicComponents';
import { BottomSheet, Dialog } from '../../components/ui/Modals';
import { warn } from '../../lib/feedback';
import { Plus, Trash2, Search } from 'lucide-react-native';

interface RecipeBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipes: Recipe[];
  customFoods: CustomFood[];
}

/** One ingredient line, before it is persisted as a RecipeItem. */
interface DraftIngredient {
  key: string;
  foodName: string;
  grams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

/** A searchable food, normalised to the per-100g shape both sources share. */
type FoodOption = Omit<DraftIngredient, 'key' | 'grams'> & { source: 'usda' | 'custom' };

const DEFAULT_SERVING_G = 100;

export const RecipeBuilderModal: React.FC<RecipeBuilderModalProps> = ({
  isOpen,
  onClose,
  recipes,
  customFoods,
}) => {
  const { tokens } = useTheme();
  const [isCreating, setIsCreating] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [recipeNotes, setRecipeNotes] = useState('');
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([]);
  const [isPicking, setIsPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Recipe | null>(null);

  /** Built-in foods plus the athlete's own custom foods, deduplicated by name. */
  const foodOptions = useMemo<FoodOption[]>(() => {
    const seen = new Set<string>();
    const out: FoodOption[] = [];
    for (const f of USDA_CACHED_FOODS) {
      const key = f.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        foodName: f.name,
        kcalPer100g: f.kcalPer100g,
        proteinPer100g: f.proteinPer100g,
        carbsPer100g: f.carbsPer100g,
        fatPer100g: f.fatPer100g,
        source: 'usda',
      });
    }
    for (const f of customFoods) {
      const key = f.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        foodName: f.name,
        kcalPer100g: f.kcalPer100g,
        proteinPer100g: f.proteinPer100g,
        carbsPer100g: f.carbsPer100g,
        fatPer100g: f.fatPer100g,
        source: 'custom',
      });
    }
    return out;
  }, [customFoods]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return foodOptions.slice(0, 40);
    return foodOptions
      .filter((f) => f.foodName.toLowerCase().includes(q))
      .slice(0, 40);
  }, [foodOptions, query]);

  const totals = useMemo(() => {
    let grams = 0;
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    for (const it of ingredients) {
      grams += it.grams;
      const factor = it.grams / 100;
      kcal += it.kcalPer100g * factor;
      protein += it.proteinPer100g * factor;
      carbs += it.carbsPer100g * factor;
      fat += it.fatPer100g * factor;
    }
    return {
      totalGrams: Math.round(grams),
      totalKcal: Math.round(kcal),
      totalProteinG: Math.round(protein),
      totalCarbsG: Math.round(carbs),
      totalFatG: Math.round(fat),
    };
  }, [ingredients]);

  const addIngredient = (food: FoodOption) => {
    setIngredients((prev) => [
      ...prev,
      {
        key: generateId(),
        foodName: food.foodName,
        grams: DEFAULT_SERVING_G,
        kcalPer100g: food.kcalPer100g,
        proteinPer100g: food.proteinPer100g,
        carbsPer100g: food.carbsPer100g,
        fatPer100g: food.fatPer100g,
      },
    ]);
    setQuery('');
  };

  const updateGrams = (key: string, grams: number) => {
    setIngredients((prev) => prev.map((it) => (it.key === key ? { ...it, grams } : it)));
  };

  const removeIngredient = (key: string) => {
    setIngredients((prev) => prev.filter((it) => it.key !== key));
  };

  const resetForm = () => {
    setRecipeName('');
    setRecipeNotes('');
    setIngredients([]);
    setQuery('');
    setIsPicking(false);
  };

  const handleSaveRecipe = () => {
    if (!recipeName.trim() || ingredients.length === 0) return;
    const now = new Date().toISOString();
    const id = generateId();
    const trimmedNotes = recipeNotes.trim().slice(0, 500);
    const recipe: Recipe = {
      id,
      userId: localDb.getUser()?.id || 'default_user',
      name: recipeName.trim(),
      ...totals,
      notes: trimmedNotes ? trimmedNotes : undefined,
      items: ingredients.map((it, idx) => ({
        id: generateId(),
        recipeId: id,
        foodName: it.foodName,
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
    resetForm();
    setIsCreating(false);
  };

  const perIngredient = (it: DraftIngredient) => {
    const factor = it.grams / 100;
    return {
      kcal: Math.round(it.kcalPer100g * factor),
      protein: Math.round(it.proteinPer100g * factor),
    };
  };

  return (
    <>
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Meal Library">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            Combine ingredients into saved meals
          </Text>
          <Button
            size="sm"
            onPress={() => {
              if (isCreating) resetForm();
              setIsCreating(!isCreating);
            }}
            icon={<Plus size={14} color={isCreating ? tokens.textPrimary : tokens.onAccent} />}
            variant={isCreating ? 'secondary' : 'primary'}
          >
            {isCreating ? 'Cancel' : 'New Meal'}
          </Button>
        </View>

        {isCreating ? (
          <Card elevated style={styles.formCard}>
            <Input
              label="Recipe Title"
              placeholder="e.g. High Protein Power Oats"
              value={recipeName}
              onChange={setRecipeName}
            />
            <Input
              label="Note (optional)"
              placeholder="e.g. Soak oats overnight, top with berries…"
              value={recipeNotes}
              onChange={setRecipeNotes}
              multiline
              numberOfLines={3}
              maxLength={500}
            />

            <View style={styles.ingredientsHeader}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                Ingredients
              </Text>
              <Button
                size="sm"
                variant="secondary"
                onPress={() => setIsPicking(true)}
                icon={<Plus size={14} color={tokens.textPrimary} />}
              >
                Add
              </Button>
            </View>

            {ingredients.length === 0 ? (
              <View
                style={[
                  styles.emptyIngredients,
                  { borderColor: tokens.border, backgroundColor: tokens.surface },
                ]}
              >
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  No ingredients yet. Add foods to calculate this meal's macros.
                </Text>
              </View>
            ) : (
              <View style={styles.ingredientList}>
                {ingredients.map((it) => {
                  const per = perIngredient(it);
                  return (
                    <View
                      key={it.key}
                      style={[
                        styles.ingredientRow,
                        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                      ]}
                    >
                      <View style={styles.ingredientInfo}>
                        <Text
                          style={[styles.ingredientName, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {it.foodName}
                        </Text>
                        <Text style={[styles.ingredientMeta, { color: tokens.textSecondary }]}>
                          {per.kcal} kcal · P {per.protein}g
                        </Text>
                      </View>
                      <NumberInput
                        value={it.grams}
                        onChange={(g) => updateGrams(it.key, g)}
                        step={5}
                        min={0}
                        unit="g"
                        style={styles.gramsInput}
                      />
                      <IconButton
                        size="sm"
                        variant="destructive"
                        label={`Remove ${it.foodName}`}
                        icon={<Trash2 size={14} color="#FFFFFF" />}
                        onPress={() => removeIngredient(it.key)}
                      />
                    </View>
                  );
                })}
              </View>
            )}

            <View style={[styles.totalsBadge, { backgroundColor: tokens.surface }]}>
              <Text style={[styles.totalsLabel, { color: tokens.textSecondary }]}>Combined Total:</Text>
              <Text style={[styles.totalsValue, { color: tokens.textPrimary }]}>
                {totals.totalKcal} kcal · {totals.totalGrams}g · P: {totals.totalProteinG}g | C:{' '}
                {totals.totalCarbsG}g | F: {totals.totalFatG}g
              </Text>
            </View>

            <Button
              onPress={handleSaveRecipe}
              disabled={!recipeName.trim() || ingredients.length === 0}
              fullWidth
              style={styles.saveButton}
            >
              Save Recipe Unit
            </Button>
          </Card>
        ) : (
          <View style={styles.list}>
            {recipes.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  No recipes saved yet.{'\n'}Combine foods into single logged items.
                </Text>
              </View>
            ) : (
              recipes.map((r) => (
                <View
                  key={r.id}
                  style={[
                    styles.itemRow,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                  ]}
                >
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, { color: tokens.textPrimary }]}>{r.name}</Text>
                    <Text style={[styles.itemMeta, { color: tokens.textSecondary }]}>
                      {r.totalGrams}g total · {r.items.length} ingredient
                      {r.items.length === 1 ? '' : 's'} · P: {r.totalProteinG}g | C: {r.totalCarbsG}g | F:{' '}
                      {r.totalFatG}g
                    </Text>
                    {!!r.notes && (
                      <Text style={[styles.itemNote, { color: tokens.textSecondary }]} numberOfLines={2}>
                        {r.notes}
                      </Text>
                    )}
                  </View>
                  <View style={styles.itemActions}>
                    <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>{r.totalKcal} kcal</Text>
                    <IconButton
                      size="sm"
                      variant="destructive"
                      label="Delete recipe"
                      icon={<Trash2 size={16} color="#FFFFFF" />}
                      onPress={() => {
                        warn();
                        setDeleteTarget(r);
                      }}
                    />
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </View>

      {/* Ingredient picker */}
      <BottomSheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        title="Add Ingredient"
        size="lg"
        scroll={false}
      >
        <View style={styles.picker}>
          <Input
            placeholder="Search foods..."
            value={query}
            onChange={setQuery}
          />
          <ScrollView
            style={styles.pickerList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {searchResults.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  {`No foods match "${query.trim()}".`}
                </Text>
              </View>
            ) : (
              searchResults.map((f) => (
                <Pressable
                  key={`${f.source}-${f.foodName}`}
                  onPress={() => addIngredient(f)}
                  style={({ pressed }) => [
                    styles.pickerRow,
                    {
                      backgroundColor: pressed ? tokens.surfaceElevated : tokens.surface,
                      borderColor: tokens.border,
                    },
                  ]}
                >
                  <View style={styles.ingredientInfo}>
                    <Text
                      style={[styles.ingredientName, { color: tokens.textPrimary }]}
                      numberOfLines={1}
                    >
                      {f.foodName}
                    </Text>
                    <Text style={[styles.ingredientMeta, { color: tokens.textSecondary }]}>
                      per 100g · {f.kcalPer100g} kcal · P {f.proteinPer100g}g C {f.carbsPer100g}g F{' '}
                      {f.fatPer100g}g
                    </Text>
                  </View>
                  <Search size={14} color={tokens.textDisabled} />
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </BottomSheet>
    </BottomSheet>
    <Dialog
      isOpen={deleteTarget !== null}
      onClose={() => setDeleteTarget(null)}
      title="Delete saved meal?"
      description={deleteTarget ? `"${deleteTarget.name}" will be removed from your meal library.` : undefined}
      confirmText="Delete"
      confirmVariant="destructive"
      onConfirm={() => {
        if (deleteTarget) localDb.deleteRecipe(deleteTarget.id);
        setDeleteTarget(null);
      }}
    />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 20,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subtitle: {
    fontSize: 12,
    flex: 1,
    marginRight: 12,
  },
  formCard: {
    padding: 16,
    gap: 12,
  },
  ingredientsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  emptyIngredients: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  ingredientList: {
    gap: 8,
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    fontSize: 13,
    fontWeight: '600',
  },
  ingredientMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  gramsInput: {
    width: 92,
  },
  totalsBadge: {
    padding: 12,
    borderRadius: 12,
    gap: 4,
  },
  totalsLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  totalsValue: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  saveButton: {
    marginTop: 8,
  },
  list: {
    gap: 8,
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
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
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  itemNote: {
    fontSize: 11,
    marginTop: 4,
    fontStyle: 'italic',
    lineHeight: 15,
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  itemKcal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  picker: {
    maxHeight: 420,
    gap: 12,
  },
  pickerList: {
    flexGrow: 0,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 6,
  },
});
