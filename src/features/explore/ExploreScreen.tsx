import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card } from '../../components/ui/BasicComponents';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { BottomSheet } from '../../components/ui/Modals';
import { ProgressRing } from '../../components/ui/DataVisuals';
import { localDb, generateId } from '../../db/localDb';
import { toLocalDateKey } from '../../lib/dates';
import { defaultMealSlot } from '../../lib/mealSlot';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { formatPrescription } from '../workout/prescription';
import { EXPLORE_PACKS, EXPLORE_TEMPLATES, type ExplorePack, type ExploreTemplate } from '../../data/exploreTemplates';
import { MEAL_PACKS, EXPLORE_MEALS, mealTotals, type MealPack, type ExploreMeal } from '../../data/exploreMeals';
import { canCreateTemplate, isPremiumUser } from '../../lib/premium';
import { PremiumSheet } from './PremiumSheet';
import { ChevronLeft, Lock, Plus, Check, Dumbbell, UtensilsCrossed, Bookmark } from 'lucide-react-native';
import type { FoodLog, Recipe } from '../../types';

export type ExploreTab = 'workouts' | 'meals';

interface ExploreScreenProps {
  onBack: () => void;
  initialTab?: ExploreTab;
  /** Diary date used when logging a meal. Defaults to today. */
  date?: string;
}

type FilterId = ExplorePack | 'all';
type MealFilterId = MealPack | 'all';

/** Pack identity colors. Premium resolves from the theme (gold both modes). */
const WORKOUT_PACK_COLORS: Record<ExplorePack, string> = {
  home: '#22C55E',
  dumbbell: '#0EA5E9',
  gym: '#A855F7',
  premium: '',
};

const MEAL_PACK_COLORS: Record<MealPack, string> = {
  fatloss: '#22C55E',
  bulking: '#F59E0B',
  highprotein: '#0EA5E9',
  highcarbs: '#A855F7',
  premium: '',
};

function packColor(pack: string, tokens: { accent: string; premium?: string }): string {
  if (pack === 'all') return tokens.accent;
  if (pack === 'premium') return tokens.premium ?? tokens.accent;
  return WORKOUT_PACK_COLORS[pack as ExplorePack] ?? MEAL_PACK_COLORS[pack as MealPack] ?? tokens.accent;
}

/** Readable text on a pack-color fill (gold always takes dark text). */
function packOnColor(pack: string, tokens: { onAccent: string }): string {
  if (pack === 'premium') return '#000000';
  if (pack === 'all') return tokens.onAccent;
  return '#FFFFFF';
}

export const ExploreScreen: React.FC<ExploreScreenProps> = ({
  onBack,
  initialTab = 'workouts',
  date,
}) => {
  const { tokens } = useTheme();
  const diaryDate = date ?? toLocalDateKey();
  const [tab, setTab] = useState<ExploreTab>(initialTab);
  const [filter, setFilter] = useState<FilterId>('all');
  const [mealFilter, setMealFilter] = useState<MealFilterId>('all');
  const [detail, setDetail] = useState<ExploreTemplate | null>(null);
  const [mealDetail, setMealDetail] = useState<ExploreMeal | null>(null);
  const [showPremium, setShowPremium] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  // Rerender when the store changes (e.g. premium activated, template added).
  const [, setStoreTick] = useState(0);
  useEffect(() => localDb.subscribe(() => setStoreTick((t) => t + 1)), []);

  const premium = isPremiumUser(localDb.getUser());

  const visible = useMemo(
    () => EXPLORE_TEMPLATES.filter((t) => filter === 'all' || t.pack === filter),
    [filter]
  );

  const musclesOf = (t: ExploreTemplate): string => {
    const seen: string[] = [];
    for (const it of t.exercises) {
      const m = EXERCISE_LIBRARY.find((e) => e.id === it.exerciseId)?.primaryMuscle;
      if (m && !seen.includes(m)) seen.push(m);
      if (seen.length >= 3) break;
    }
    return seen.join(' • ');
  };

  const totalSets = (t: ExploreTemplate): number =>
    t.exercises.reduce((sum, it) => sum + (it.plannedSets || 0), 0);

  const handleCardPress = (t: ExploreTemplate) => {
    if (t.premium && !premium) {
      setShowPremium(true);
      return;
    }
    setDetail(t);
  };

  const handleAddToMine = () => {
    const t = detail;
    if (!t) return;
    if (!canCreateTemplate(localDb.getTemplates(), localDb.getUser())) {
      setDetail(null);
      setShowPremium(true);
      return;
    }
    const now = new Date().toISOString();
    const id = generateId();
    localDb.upsertTemplate({
      id,
      userId: localDb.getUser()?.id || 'default_user',
      name: t.name,
      notes: t.notes,
      sortOrder: localDb.getTemplates().length,
      exercises: t.exercises.map((it, idx) => ({
        id: generateId(),
        templateId: id,
        exerciseId: it.exerciseId,
        plannedSets: it.plannedSets,
        plannedReps: it.plannedReps ?? null,
        plannedWeightKg: null,
        note: it.note ?? null,
        sortOrder: idx,
      })),
      createdAt: now,
      updatedAt: now,
    });
    setDetail(null);
    setJustAddedId(t.id);
    setTimeout(() => {
      setJustAddedId((prev) => (prev === t.id ? null : prev));
    }, 1500);
  };

  // ── Meals tab ───────────────────────────────────────────────────────
  const visibleMeals = useMemo(
    () => EXPLORE_MEALS.filter((m) => mealFilter === 'all' || m.pack === mealFilter),
    [mealFilter]
  );

  const buildRecipeFromMeal = (m: ExploreMeal): Recipe => {
    const now = new Date().toISOString();
    const recipeId = generateId();
    const totals = mealTotals(m);
    return {
      id: recipeId,
      userId: localDb.getUser()?.id || 'default_user',
      name: m.name,
      totalGrams: totals.totalGrams,
      totalKcal: totals.totalKcal,
      totalProteinG: totals.totalProteinG,
      totalCarbsG: totals.totalCarbsG,
      totalFatG: totals.totalFatG,
      notes: m.notes,
      items: m.items.map((it, idx) => ({
        id: generateId(),
        recipeId,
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
  };

  const markMealDone = (id: string) => {
    setMealDetail(null);
    setJustAddedId(id);
    setTimeout(() => {
      setJustAddedId((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  const handleMealCardPress = (m: ExploreMeal) => {
    if (m.premium && !premium) {
      setShowPremium(true);
      return;
    }
    setMealDetail(m);
  };

  /** Save to My Meals without logging (mirrors the meal builder). */
  const handleSaveMealOnly = () => {
    const m = mealDetail;
    if (!m) return;
    localDb.upsertRecipe(buildRecipeFromMeal(m));
    markMealDone(m.id);
  };

  /** Save to My Meals AND log into the diary at the time-based slot. */
  const handleSaveAndLogMeal = () => {
    const m = mealDetail;
    if (!m) return;
    const recipe = buildRecipeFromMeal(m);
    localDb.upsertRecipe(recipe);
    const now = new Date().toISOString();
    const log: FoodLog = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      date: diaryDate,
      mealSlot: defaultMealSlot(),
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
    markMealDone(m.id);
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: tokens.border,
          gap: 12,
        }}
      >
        <Pressable
          onPress={onBack}
          accessibilityLabel="Back"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: tokens.surfaceElevated,
            borderWidth: 1,
            borderColor: tokens.border,
          }}
        >
          <ChevronLeft size={20} color={tokens.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: tokens.textPrimary }}>
            Explore
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
            {premium ? 'Premium active' : tab === 'workouts' ? 'Workout packs' : 'Meal packs'}
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <GlassToggle<ExploreTab>
          options={[
            { value: 'workouts', label: 'Workouts' },
            { value: 'meals', label: 'Meals' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      {tab === 'workouts' && (
        <>
      {/* Pack filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}
      >
        {EXPLORE_PACKS.map((p) => {
          const active = filter === p.id;
          const color = packColor(p.id, tokens);
          return (
            <Pressable
              key={p.id}
              onPress={() => setFilter(p.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? color : tokens.surfaceElevated,
                  borderColor: active ? color : tokens.border,
                },
              ]}
            >
              {p.locked && !premium && (
                <Lock size={11} color={active ? packOnColor(p.id, tokens) : tokens.textSecondary} />
              )}
              <Text
                style={[
                  styles.chipText,
                  { color: active ? packOnColor(p.id, tokens) : tokens.textSecondary },
                ]}
              >
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Template cards */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {visible.map((t) => {
          const locked = t.premium && !premium;
          const added = justAddedId === t.id;
          const color = packColor(t.pack, tokens);
          const packLabel = EXPLORE_PACKS.find((p) => p.id === t.pack)?.label ?? t.pack;
          return (
            <Pressable
              key={t.id}
              onPress={() => handleCardPress(t)}
              style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
            >
              <Card style={styles.card}>
                <View style={[styles.cardAccent, { backgroundColor: color }]} />
                <View style={[styles.cardBody, { paddingLeft: 12 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={[styles.packPill, { backgroundColor: `${color}22`, borderColor: `${color}55` }]}>
                      <Text style={[styles.packPillText, { color }]}>
                        {packLabel.toUpperCase()}
                      </Text>
                    </View>
                    {locked && <Lock size={12} color={tokens.textSecondary} />}
                    {added && <Check size={14} color={tokens.success} />}
                  </View>
                  <Text
                    style={[styles.cardName, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {t.name}
                  </Text>
                  {!!t.notes && (
                    <Text
                      style={[styles.cardNotes, { color: tokens.textSecondary }]}
                      numberOfLines={2}
                    >
                      {t.notes}
                    </Text>
                  )}
                  <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                    {t.exercises.length} exercises • {totalSets(t)} sets
                    {musclesOf(t) ? ` • ${musclesOf(t)}` : ''}
                  </Text>
                  {added && (
                    <Text style={[styles.addedHint, { color: tokens.success }]}>
                      Added to My Templates
                    </Text>
                  )}
                </View>
                <View
                  style={[
                    styles.addBadge,
                    {
                      backgroundColor: locked ? tokens.surfaceElevated : `${color}18`,
                      borderColor: locked ? tokens.border : `${color}66`,
                    },
                  ]}
                >
                  {locked ? (
                    <Lock size={14} color={tokens.textSecondary} />
                  ) : (
                    <Plus size={14} color={color} />
                  )}
                  <Text style={[styles.addText, { color: locked ? tokens.textSecondary : color }]}>
                    {locked ? 'Locked' : added ? 'Added' : 'Add'}
                  </Text>
                </View>
              </Card>
            </Pressable>
          );
        })}
        {visible.length === 0 && (
          <View style={styles.emptyWrap}>
            <Dumbbell size={32} color={tokens.textDisabled} />
            <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
              No packs here yet — check back soon.
            </Text>
          </View>
        )}
      </ScrollView>
        </>
      )}

      {tab === 'meals' && (
        <>
      {/* Meal pack filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}
      >
        {MEAL_PACKS.map((p) => {
          const active = mealFilter === p.id;
          const color = packColor(p.id, tokens);
          return (
            <Pressable
              key={p.id}
              onPress={() => setMealFilter(p.id)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? color : tokens.surfaceElevated,
                  borderColor: active ? color : tokens.border,
                },
              ]}
            >
              {p.locked && !premium && (
                <Lock size={11} color={active ? packOnColor(p.id, tokens) : tokens.textSecondary} />
              )}
              <Text
                style={[
                  styles.chipText,
                  { color: active ? packOnColor(p.id, tokens) : tokens.textSecondary },
                ]}
              >
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Demo meal cards */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {visibleMeals.map((m) => {
          const locked = m.premium && !premium;
          const done = justAddedId === m.id;
          const color = packColor(m.pack, tokens);
          const packLabel = MEAL_PACKS.find((p) => p.id === m.pack)?.label ?? m.pack;
          const totals = mealTotals(m);
          return (
            <Pressable
              key={m.id}
              onPress={() => handleMealCardPress(m)}
              style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
            >
              <Card style={styles.card}>
                <View style={[styles.cardAccent, { backgroundColor: color }]} />
                <View style={[styles.cardBody, { paddingLeft: 12 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={[styles.packPill, { backgroundColor: `${color}22`, borderColor: `${color}55` }]}>
                      <Text style={[styles.packPillText, { color }]}>
                        {packLabel.toUpperCase()}
                      </Text>
                    </View>
                    {locked && <Lock size={12} color={tokens.textSecondary} />}
                    {done && <Check size={14} color={tokens.success} />}
                  </View>
                  <Text
                    style={[styles.cardName, { color: tokens.textPrimary }]}
                    numberOfLines={1}
                  >
                    {m.name}
                  </Text>
                  <Text
                    style={[styles.cardNotes, { color: tokens.textSecondary }]}
                    numberOfLines={2}
                  >
                    {m.notes}
                  </Text>
                  <Text style={[styles.cardMeta, { color: tokens.textSecondary }]}>
                    {totals.totalKcal} kcal • P {totals.totalProteinG}g • C {totals.totalCarbsG}g • F {totals.totalFatG}g
                  </Text>
                  {done && (
                    <Text style={[styles.addedHint, { color: tokens.success }]}>
                      Logged to your diary
                    </Text>
                  )}
                </View>
                <View
                  style={[
                    styles.addBadge,
                    {
                      backgroundColor: locked ? tokens.surfaceElevated : `${color}18`,
                      borderColor: locked ? tokens.border : `${color}66`,
                    },
                  ]}
                >
                  {locked ? (
                    <Lock size={14} color={tokens.textSecondary} />
                  ) : (
                    <Plus size={14} color={color} />
                  )}
                  <Text style={[styles.addText, { color: locked ? tokens.textSecondary : color }]}>
                    {locked ? 'Locked' : done ? 'Logged' : 'Log'}
                  </Text>
                </View>
              </Card>
            </Pressable>
          );
        })}
        {visibleMeals.length === 0 && (
          <View style={styles.emptyWrap}>
            <UtensilsCrossed size={32} color={tokens.textDisabled} />
            <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
              No meals here yet — check back soon.
            </Text>
          </View>
        )}
      </ScrollView>
        </>
      )}

      {/* Template detail: exercises + Add to My Templates */}
      <BottomSheet
        isOpen={detail !== null}
        onClose={() => setDetail(null)}
        title={detail?.name ?? 'Template'}
        size="md"
        scroll={false}
      >
        {detail && (
          <View style={styles.detailWrap}>
            <ScrollView
              style={styles.detailScroll}
              contentContainerStyle={styles.detailScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {!!detail.notes && (
                <Text style={[styles.detailNotes, { color: tokens.textSecondary }]}>
                  {detail.notes}
                </Text>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[styles.packPill, { backgroundColor: `${packColor(detail.pack, tokens)}22`, borderColor: `${packColor(detail.pack, tokens)}55` }]}>
                  <Text style={[styles.packPillText, { color: packColor(detail.pack, tokens) }]}>
                    {(EXPLORE_PACKS.find((p) => p.id === detail.pack)?.label ?? detail.pack).toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.detailLabel, { color: tokens.textSecondary }]}>
                  Exercises ({detail.exercises.length})
                </Text>
              </View>
              <View style={styles.detailList}>
                {detail.exercises.map((it, idx) => {
                  const ex = EXERCISE_LIBRARY.find((e) => e.id === it.exerciseId);
                  return (
                    <View
                      key={`${it.exerciseId}-${idx}`}
                      style={[
                        styles.detailRow,
                        {
                          backgroundColor: tokens.surfaceElevated,
                          borderColor: tokens.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text
                          style={[styles.detailName, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {ex?.name || 'Exercise'}
                        </Text>
                        <Text style={[styles.detailMeta, { color: tokens.textSecondary }]}>
                          {ex ? `${ex.primaryMuscle} • ${ex.equipment}` : ''}
                          {it.note ? ` • ${it.note}` : ''}
                        </Text>
                      </View>
                      <Text style={[styles.detailSets, { color: tokens.textPrimary }]}>
                        {formatPrescription({
                          id: '',
                          templateId: '',
                          exerciseId: it.exerciseId,
                          plannedSets: it.plannedSets,
                          plannedReps: it.plannedReps ?? null,
                          sortOrder: idx,
                        })}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </ScrollView>
            <View
              style={[
                styles.detailFooter,
                { borderTopColor: tokens.border, backgroundColor: tokens.surface },
              ]}
            >
              <Button
                fullWidth
                onPress={handleAddToMine}
                style={{ backgroundColor: packColor(detail.pack, tokens), borderColor: packColor(detail.pack, tokens) }}
                textColor={packOnColor(detail.pack, tokens)}
                icon={<Plus size={18} color={packOnColor(detail.pack, tokens)} />}
              >
                Add to My Templates
              </Button>
            </View>
          </View>
        )}
      </BottomSheet>

      {/* Demo meal detail: macros, ingredients, Log + Save */}
      <BottomSheet
        isOpen={mealDetail !== null}
        onClose={() => setMealDetail(null)}
        title={mealDetail?.name ?? 'Meal'}
        size="md"
        scroll={false}
      >
        {mealDetail && (() => {
          const totals = mealTotals(mealDetail);
          const color = packColor(mealDetail.pack, tokens);
          const slotLabel = defaultMealSlot();
          const slotName = slotLabel.charAt(0).toUpperCase() + slotLabel.slice(1);
          return (
            <View style={styles.detailWrap}>
              <ScrollView
                style={styles.detailScroll}
                contentContainerStyle={styles.detailScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <View style={{ alignItems: 'center' }}>
                  <ProgressRing
                    size={120}
                    strokeWidth={10}
                    progress={1}
                    label={`${totals.totalKcal}`}
                    sublabel="kcal"
                    color="#EC4899"
                  />
                </View>
                <View style={styles.detailMacroRow}>
                  {[
                    { name: 'Protein', grams: totals.totalProteinG, ringColor: tokens.success },
                    { name: 'Carbs', grams: totals.totalCarbsG, ringColor: '#0EA5E9' },
                    { name: 'Fat', grams: totals.totalFatG, ringColor: '#F59E0B' },
                  ].map((macro) => (
                    <Card compact key={macro.name} style={styles.detailMacroCard}>
                      <Text style={[styles.detailMacroName, { color: tokens.textPrimary }]}>
                        {macro.name}
                      </Text>
                      <ProgressRing
                        size={64}
                        strokeWidth={7}
                        progress={1}
                        label={`${Math.round(macro.grams)}`}
                        sublabel="g"
                        color={macro.ringColor}
                      />
                    </Card>
                  ))}
                </View>
                <Text style={[styles.detailNotes, { color: tokens.textSecondary }]}>
                  {mealDetail.notes}
                </Text>
                <Text style={[styles.detailLabel, { color: tokens.textSecondary }]}>
                  Ingredients ({mealDetail.items.length})
                </Text>
                <View style={styles.detailList}>
                  {mealDetail.items.map((it, idx) => (
                    <View
                      key={`${it.foodName}-${idx}`}
                      style={[
                        styles.detailRow,
                        {
                          backgroundColor: tokens.surfaceElevated,
                          borderColor: tokens.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text
                          style={[styles.detailName, { color: tokens.textPrimary }]}
                          numberOfLines={1}
                        >
                          {it.foodName}
                        </Text>
                        <Text style={[styles.detailMeta, { color: tokens.textSecondary }]}>
                          {it.grams}g • P: {Math.round(it.proteinPer100g * it.grams / 100 * 10) / 10}g | C: {Math.round(it.carbsPer100g * it.grams / 100 * 10) / 10}g | F: {Math.round(it.fatPer100g * it.grams / 100 * 10) / 10}g
                        </Text>
                      </View>
                      <Text style={[styles.detailSets, { color: tokens.textPrimary }]}>
                        {Math.round((it.kcalPer100g * it.grams) / 100)}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
              <View
                style={[
                  styles.detailFooter,
                  { borderTopColor: tokens.border, backgroundColor: tokens.surface },
                ]}
              >
                <Button
                  fullWidth
                  onPress={handleSaveAndLogMeal}
                  style={{ backgroundColor: color, borderColor: color }}
                  textColor={packOnColor(mealDetail.pack, tokens)}
                  icon={<Plus size={18} color={packOnColor(mealDetail.pack, tokens)} />}
                >
                  {`Log to ${slotName}`}
                </Button>
                <Button
                  fullWidth
                  variant="secondary"
                  onPress={handleSaveMealOnly}
                  icon={<Bookmark size={16} color={tokens.textPrimary} />}
                >
                  Save to My Meals
                </Button>
              </View>
            </View>
          );
        })()}
      </BottomSheet>

      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  chipScroll: {
    flexGrow: 0,
    maxHeight: 38,
  },
  chipRow: {
    flexGrow: 0,
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  listContent: {
    gap: SPACING.md,
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    overflow: 'hidden',
  },
  cardAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
    borderTopLeftRadius: BORDER_RADIUS.lg,
    borderBottomLeftRadius: BORDER_RADIUS.lg,
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  packPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  packPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  cardName: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardNotes: {
    fontSize: 12,
    marginTop: 2,
  },
  cardMeta: {
    fontSize: 11,
    marginTop: 4,
  },
  addedHint: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  addBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  addText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: SPACING.sm,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  detailWrap: {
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
  detailNotes: {
    fontSize: 13,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  detailLabel: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  detailList: {
    gap: SPACING.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
  },
  detailName: {
    fontSize: 13,
    fontWeight: '700',
  },
  detailMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  detailSets: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  detailFooter: {
    paddingHorizontal: 20,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    gap: SPACING.sm,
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
});
