import React, { useState, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Recipe, CustomFood } from '../../types';
import { localDb, generateId } from '../../db/localDb';
import {
  Button,
  Card,
  Input,
  IconButton,
} from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { Plus, Trash2 } from 'lucide-react-native';

interface RecipeBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipes: Recipe[];
  customFoods: CustomFood[];
}

export const RecipeBuilderModal: React.FC<RecipeBuilderModalProps> = ({ isOpen, onClose, recipes }) => {
  const { tokens } = useTheme();
  const [isCreating, setIsCreating] = useState(false);
  const [recipeName, setRecipeName] = useState('');
  const [items, setItems] = useState<{
    foodName: string;
    grams: number;
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
  }[]>([
    { foodName: 'Oats', grams: 80, kcalPer100g: 389, proteinPer100g: 16.9, carbsPer100g: 66.3, fatPer100g: 6.9 },
    { foodName: 'Whey Protein', grams: 35, kcalPer100g: 375, proteinPer100g: 88, carbsPer100g: 2, fatPer100g: 1 },
  ]);

  const recipeTotals = useMemo(() => {
    let totalGrams = 0;
    let totalKcal = 0;
    let totalProteinG = 0;
    let totalCarbsG = 0;
    let totalFatG = 0;

    items.forEach((it) => {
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
      totalProteinG: Math.round(totalProteinG),
      totalCarbsG: Math.round(totalCarbsG),
      totalFatG: Math.round(totalFatG),
    };
  }, [items]);

  const handleSaveRecipe = () => {
    if (!recipeName.trim()) return;
    const now = new Date().toISOString();
    const recipe: Recipe = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      name: recipeName.trim(),
      ...recipeTotals,
      items: items.map((it, idx) => ({
        id: generateId(),
        recipeId: '',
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
    setIsCreating(false);
    setRecipeName('');
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Meal Library">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            Combine ingredients into saved meals
          </Text>
          <Button
            size="sm"
            onPress={() => setIsCreating(!isCreating)}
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

            <View style={[styles.totalsBadge, { backgroundColor: tokens.surface }]}>
              <Text style={[styles.totalsLabel, { color: tokens.textSecondary }]}>Combined Total:</Text>
              <Text style={[styles.totalsValue, { color: tokens.textPrimary }]}>
                {recipeTotals.totalKcal} kcal | P: {recipeTotals.totalProteinG}g | C: {recipeTotals.totalCarbsG}g | F: {recipeTotals.totalFatG}g
              </Text>
            </View>

            <Button onPress={handleSaveRecipe} disabled={!recipeName.trim()} fullWidth style={styles.saveButton}>
              Save Recipe Unit
            </Button>
          </Card>
        ) : (
          <ScrollView style={styles.list}>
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
                    <Text style={[styles.itemName, { color: tokens.textPrimary }]}>
                      {r.name}
                    </Text>
                    <Text style={[styles.itemMeta, { color: tokens.textSecondary }]}>
                      {r.totalGrams}g total • P: {r.totalProteinG}g | C: {r.totalCarbsG}g | F: {r.totalFatG}g
                    </Text>
                  </View>
                  <View style={styles.itemActions}>
                    <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>
                      {r.totalKcal} kcal
                    </Text>
                    <IconButton
                      size="sm"
                      variant="destructive"
                      label="Delete recipe"
                      icon={<Trash2 size={16} color="#FFFFFF" />}
                      onPress={() => localDb.deleteRecipe(r.id)}
                    />
                  </View>
                </View>
              ))
            )}
          </ScrollView>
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
    maxHeight: 400,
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
});
