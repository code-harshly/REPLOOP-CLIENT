import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { CustomFood } from '../../types';
import { localDb, generateId } from '../../db/localDb';
import {
  Button,
  Card,
  Input,
  NumberInput,
  IconButton,
} from '../../components/ui/BasicComponents';
import { BottomSheet, Dialog } from '../../components/ui/Modals';
import { warn } from '../../lib/feedback';
import { Plus, Trash2 } from 'lucide-react-native';

interface CustomFoodsModalProps {
  isOpen: boolean;
  onClose: () => void;
  customFoods: CustomFood[];
}

export const CustomFoodsModal: React.FC<CustomFoodsModalProps> = ({ isOpen, onClose, customFoods }) => {
  const { tokens } = useTheme();
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number>(200);
  const [protein, setProtein] = useState<number>(20);
  const [carbs, setCarbs] = useState<number>(10);
  const [fat, setFat] = useState<number>(5);
  const [deleteTarget, setDeleteTarget] = useState<CustomFood | null>(null);

  const handleSave = () => {
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const food: CustomFood = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      name: name.trim(),
      kcalPer100g: kcal,
      proteinPer100g: protein,
      carbsPer100g: carbs,
      fatPer100g: fat,
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertCustomFood(food);
    setIsCreating(false);
    setName('');
  };

  return (
    <>
      <BottomSheet isOpen={isOpen} onClose={onClose} title="Custom Foods Library">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            Nutrition facts per 100g
          </Text>
          <Button
            size="sm"
            onPress={() => setIsCreating(!isCreating)}
            icon={<Plus size={14} color={isCreating ? tokens.textPrimary : tokens.onAccent} />}
            variant={isCreating ? 'secondary' : 'primary'}
          >
            {isCreating ? 'Cancel' : 'New Food'}
          </Button>
        </View>

        {isCreating ? (
          <Card elevated style={styles.formCard}>
            <Input
              label="Food Name"
              placeholder="e.g. Grandma's Sourdough"
              value={name}
              onChange={setName}
            />
            <View style={styles.macroGrid}>
              <View style={styles.macroItem}>
                <NumberInput
                  label="Kcal / 100g"
                  value={kcal}
                  onChange={setKcal}
                  step={10}
                />
              </View>
              <View style={styles.macroItem}>
                <NumberInput
                  label="Protein (g)"
                  value={protein}
                  onChange={setProtein}
                  step={1}
                />
              </View>
              <View style={styles.macroItem}>
                <NumberInput
                  label="Carbs (g)"
                  value={carbs}
                  onChange={setCarbs}
                  step={1}
                />
              </View>
              <View style={styles.macroItem}>
                <NumberInput
                  label="Fat (g)"
                  value={fat}
                  onChange={setFat}
                  step={1}
                />
              </View>
            </View>
            <Button onPress={handleSave} disabled={!name.trim()} fullWidth style={styles.saveButton}>
              Save Custom Food
            </Button>
          </Card>
        ) : (
          <View style={styles.list}>
            {customFoods.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  No custom foods logged.{'\n'}Add foods with your exact per-100g nutrition facts.
                </Text>
              </View>
            ) : (
              customFoods.map((cf) => (
                <View
                  key={cf.id}
                  style={[
                    styles.itemRow,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                  ]}
                >
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, { color: tokens.textPrimary }]}>
                      {cf.name}
                    </Text>
                    <Text style={[styles.itemMeta, { color: tokens.textSecondary }]}>
                      P: {cf.proteinPer100g}g | C: {cf.carbsPer100g}g | F: {cf.fatPer100g}g
                    </Text>
                  </View>
                  <View style={styles.itemActions}>
                    <Text style={[styles.itemKcal, { color: tokens.textPrimary }]}>
                      {cf.kcalPer100g} kcal
                    </Text>
                    <IconButton
                      size="sm"
                      variant="destructive"
                      label="Delete custom food"
                      icon={<Trash2 size={16} color="#FFFFFF" />}
                      onPress={() => {
                        warn();
                        setDeleteTarget(cf);
                      }}
                    />
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </View>
      </BottomSheet>
      <Dialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete custom food?"
        description={deleteTarget ? `"${deleteTarget.name}" will be removed from your library.` : undefined}
        confirmText="Delete"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteTarget) localDb.deleteCustomFood(deleteTarget.id);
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
  macroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  macroItem: {
    width: '47%',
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
