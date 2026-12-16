import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING } from '../../theme/spacing';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { localDb, generateId } from '../../db/localDb';
import { toLocalDateKey } from '../../lib/dates';
import { defaultMealSlot } from '../../lib/mealSlot';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { EXPLORE_PACKS, EXPLORE_TEMPLATES, type ExplorePack, type ExploreTemplate } from '../../data/exploreTemplates';
import { MEAL_PACKS, EXPLORE_MEALS, mealTotals, type MealPack, type ExploreMeal } from '../../data/exploreMeals';
import {
  WORKOUT_PROGRAMS,
  DIET_PROGRAMS,
  programTemplates,
  programMeals,
  type ExploreWorkoutProgram,
  type ExploreDietProgram,
} from '../../data/explorePrograms';
import { canCreateTemplate, countBillableTemplates, FREE_TEMPLATE_LIMIT, isPremiumUser } from '../../lib/premium';
import { buildPlannedSets } from '../workout/prescription';
import { PremiumSheet } from './PremiumSheet';
import { Dialog } from '../../components/ui/Modals';
import { ChevronLeft, Crown, Dumbbell, UtensilsCrossed } from 'lucide-react-native';
import type { FoodLog, LoggedSet, Recipe, WorkoutTemplate } from '../../types';
import {
  ExploreSearchBar,
  ExploreFilterChips,
  ExploreSortRow,
  WorkoutExploreCard,
  MealExploreCard,
} from './ExploreCard';
import { WorkoutDetailSheet, MealDetailSheet } from './ExploreDetailSheets';
import { WorkoutProgramSheet, DietProgramSheet } from './ExploreProgramSheets';
import { WorkoutProgramCard, DietProgramCard } from './ExploreProgramCard';
import {
  filterMeals,
  filterWorkouts,
  sortMeals,
  sortWorkouts,
  type MealSortId,
  type WorkoutSortId,
} from './exploreHelpers';
import { MEAL_SORTS, WORKOUT_SORTS } from './exploreHelpers';

export type ExploreTab = 'workouts' | 'meals';

interface ExploreScreenProps {
  onBack: () => void;
  initialTab?: ExploreTab;
  /** Diary date used when logging a meal. Defaults to today. */
  date?: string;
  /** Called after a workout is started from Explore (host navigates to the workout tab). */
  onStartWorkout?: () => void;
}

type FilterId = ExplorePack | 'all';
type MealFilterId = MealPack | 'all';

export const ExploreScreen: React.FC<ExploreScreenProps> = ({
  onBack,
  initialTab = 'workouts',
  date,
  onStartWorkout,
}) => {
  const { tokens } = useTheme();
  const diaryDate = date ?? toLocalDateKey();
  const [tab, setTab] = useState<ExploreTab>(initialTab);
  const [filter, setFilter] = useState<FilterId>('all');
  const [mealFilter, setMealFilter] = useState<MealFilterId>('all');
  const [workoutQuery, setWorkoutQuery] = useState('');
  const [mealQuery, setMealQuery] = useState('');
  const [workoutSort, setWorkoutSort] = useState<WorkoutSortId>('recommended');
  const [mealSort, setMealSort] = useState<MealSortId>('recommended');
  const [detail, setDetail] = useState<ExploreTemplate | null>(null);
  const [mealDetail, setMealDetail] = useState<ExploreMeal | null>(null);
  const [programDetail, setProgramDetail] = useState<ExploreWorkoutProgram | null>(null);
  const [dietProgramDetail, setDietProgramDetail] = useState<ExploreDietProgram | null>(null);
  const [showPremium, setShowPremium] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  // Re-add confirm: set when the user tries to copy/start an explore workout
  // that is already in My Templates.
  const [duplicateConfirm, setDuplicateConfirm] = useState<{
    item: ExploreTemplate;
    action: 'add' | 'start';
  } | null>(null);
  // Rerender when the store changes (e.g. premium activated, template added).
  const [storeTick, setStoreTick] = useState(0);
  useEffect(() => localDb.subscribe(() => setStoreTick((t) => t + 1)), []);
  // One-time: stamp copies made before source tracking existed, so they also
  // show as already added instead of prompting a duplicate.
  useEffect(() => {
    if (localDb.backfillTemplateSources(EXPLORE_TEMPLATES.map((t) => ({ id: t.id, name: t.name }))) > 0) {
      setStoreTick((t) => t + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const premium = isPremiumUser(localDb.getUser());
  // Free-tier quick start: only while the user holds fewer than
  // FREE_TEMPLATE_LIMIT billable templates.
  const templateCount = countBillableTemplates(localDb.getTemplates());
  const canQuickStart = templateCount < FREE_TEMPLATE_LIMIT;
  const myTemplateNames = useMemo(
    () => new Set(localDb.getTemplates().map((t) => t.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [justAddedId, premium, storeTick],
  );
  // Exact already-added tracking via the stamped explore source id. Falls back
  // to the legacy name match for copies made before source stamping existed.
  const isExploreAdded = (id: string, name: string): boolean =>
    localDb.getTemplates().some((t) => t.sourceExploreId === id) || myTemplateNames.has(name);
  const myRecipeNames = useMemo(
    () => new Set(localDb.getRecipes().map((r) => r.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [justAddedId],
  );

  const workoutCounts = useMemo(() => {
    const counts: Record<string, number> = { all: EXPLORE_TEMPLATES.length };
    for (const p of EXPLORE_PACKS) {
      if (p.id === 'all') continue;
      counts[p.id] = EXPLORE_TEMPLATES.filter((t) => t.pack === p.id).length;
    }
    return counts;
  }, []);

  const mealCounts = useMemo(() => {
    const counts: Record<string, number> = { all: EXPLORE_MEALS.length };
    for (const p of MEAL_PACKS) {
      if (p.id === 'all') continue;
      counts[p.id] = EXPLORE_MEALS.filter((m) => m.pack === p.id).length;
    }
    return counts;
  }, []);

  const visible = useMemo(
    () => sortWorkouts(filterWorkouts(EXPLORE_TEMPLATES, filter, workoutQuery), workoutSort),
    [filter, workoutQuery, workoutSort],
  );
  const featuredWorkouts = useMemo(() => visible.slice(0, 3), [visible]);

  const visibleMeals = useMemo(
    () => sortMeals(filterMeals(EXPLORE_MEALS, mealFilter, mealQuery), mealSort),
    [mealFilter, mealQuery, mealSort],
  );
  const featuredMeals = useMemo(() => visibleMeals.slice(0, 3), [visibleMeals]);

  const handleCardPress = (t: ExploreTemplate) => {
    // Locked packs open a teaser preview with an unlock CTA instead of the paywall.
    setDetail(t);
  };

  const buildTemplateFromExplore = (t: ExploreTemplate): WorkoutTemplate => {
    const now = new Date().toISOString();
    const id = generateId();
    return {
      id,
      userId: localDb.getUser()?.id || 'default_user',
      name: t.name,
      notes: t.notes,
      sourceExploreId: t.id,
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
    };
  };

  /**
   * Quick start from a free explore workout. Saves the blueprint to
   * My Templates (counts toward the free cap) and opens an active session,
   * mirroring WorkoutScreen.handleStartSession. Gated to free packs while
   * the user holds fewer than FREE_TEMPLATE_LIMIT templates.
   */
  const handleStartExploreWorkout = (t: ExploreTemplate) => {
    if (t.premium && !premium) {
      setDetail(null);
      setShowPremium(true);
      return;
    }
    if (!canCreateTemplate(localDb.getTemplates(), localDb.getUser())) {
      setDetail(null);
      setShowPremium(true);
      return;
    }
    if (isExploreAdded(t.id, t.name)) {
      setDuplicateConfirm({ item: t, action: 'start' });
      return;
    }
    doStartWorkout(t);
  };

  const doStartWorkout = (t: ExploreTemplate) => {
    const template = buildTemplateFromExplore(t);
    localDb.upsertTemplate(template);
    const now = new Date().toISOString();
    const session = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      templateId: template.id,
      name: template.name,
      startedAt: now,
      durationSeconds: 0,
      status: 'in_progress' as const,
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertSession(session);
    const historyByExercise = new Map<string, LoggedSet[]>();
    const done = localDb
      .getSessions()
      .filter((s) => s.status === 'completed')
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    for (const te of template.exercises || []) {
      if (historyByExercise.has(te.exerciseId)) continue;
      for (const s of done) {
        const rows = localDb
          .getSets()
          .filter((st) => st.sessionId === s.id && st.exerciseId === te.exerciseId && !st.deletedAt);
        if (rows.length > 0) {
          historyByExercise.set(te.exerciseId, rows);
          break;
        }
      }
    }
    for (const set of buildPlannedSets(template, session.userId, session.id, now, undefined, historyByExercise)) {
      localDb.upsertSet(set);
    }
    setDetail(null);
    if (onStartWorkout) onStartWorkout();
    else onBack();
  };

  const handleAddToMine = () => {
    const t = detail;
    if (!t) return;
    if (t.premium && !premium) {
      setDetail(null);
      setShowPremium(true);
      return;
    }
    if (!canCreateTemplate(localDb.getTemplates(), localDb.getUser())) {
      setDetail(null);
      setShowPremium(true);
      return;
    }
    if (isExploreAdded(t.id, t.name)) {
      setDuplicateConfirm({ item: t, action: 'add' });
      return;
    }
    doAddCopy(t);
  };

  const handleConfirmDuplicate = () => {
    const target = duplicateConfirm;
    setDuplicateConfirm(null);
    if (!target) return;
    if (target.action === 'start') doStartWorkout(target.item);
    else doAddCopy(target.item);
  };

  const doAddCopy = (t: ExploreTemplate) => {
    const now = new Date().toISOString();
    const id = generateId();
    localDb.upsertTemplate({
      id,
      userId: localDb.getUser()?.id || 'default_user',
      name: t.name,
      notes: t.notes,
      sourceExploreId: t.id,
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
    setMealDetail(m);
  };

  /** Save to My Meals without logging (mirrors the meal builder). */
  const handleSaveMealOnly = () => {
    const m = mealDetail;
    if (!m) return;
    if (m.premium && !premium) {
      setMealDetail(null);
      setShowPremium(true);
      return;
    }
    localDb.upsertRecipe(buildRecipeFromMeal(m));
    markMealDone(m.id);
  };

  /** Save to My Meals AND log into the diary at the time-based slot. */
  const handleSaveAndLogMeal = () => {
    const m = mealDetail;
    if (!m) return;
    if (m.premium && !premium) {
      setMealDetail(null);
      setShowPremium(true);
      return;
    }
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
    captureAnalyticsEvent('diet_logged', {
      meal_type: log.mealSlot,
      calories: log.kcal,
      input_method: 'quick_add',
    });
    markMealDone(m.id);
  };

  const detailLocked = !!detail?.premium && !premium;
  const mealDetailLocked = !!mealDetail?.premium && !premium;
  /** Add every missing member of a workout program to My Templates. */
  const handleAddProgramAll = () => {
    const p = programDetail;
    if (!p || !premium) return;
    for (const t of programTemplates(p)) {
      if (isExploreAdded(t.id, t.name)) continue;
      localDb.upsertTemplate(buildTemplateFromExplore(t));
    }
    setProgramDetail(null);
  };

  /** Save every meal of a diet program to My Meals. */
  const handleSaveDietProgramDay = () => {
    const p = dietProgramDetail;
    if (!p || !premium) return;
    for (const { meal } of programMeals(p)) {
      localDb.upsertRecipe(buildRecipeFromMeal(meal));
    }
    setDietProgramDetail(null);
  };

  const programAddedCount = (p: ExploreWorkoutProgram): number =>
    programTemplates(p).filter((t) => isExploreAdded(t.id, t.name)).length;
  const programLocked = programDetail !== null && !premium;
  const dietProgramLocked = dietProgramDetail !== null && !premium;
  const slotLabel = defaultMealSlot();
  const slotName = slotLabel.charAt(0).toUpperCase() + slotLabel.slice(1);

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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: tokens.textPrimary }}>
              Explore
            </Text>
            {premium && <Crown size={14} color={tokens.premium ?? tokens.accent} />}
          </View>
          <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
            {premium
              ? `Premium active • ${tab === 'workouts' ? visible.length : visibleMeals.length} ideas`
              : tab === 'workouts'
                ? `${visible.length} workout ideas`
                : `${visibleMeals.length} meal ideas`}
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
          <ExploreSearchBar
            value={workoutQuery}
            onChange={setWorkoutQuery}
            placeholder="Search workouts, muscles, goals…"
          />
          <ExploreFilterChips
            packs={EXPLORE_PACKS.map((p) => ({ ...p, count: workoutCounts[p.id] ?? 0 }))}
            active={filter}
            onChange={(id) => setFilter(id as FilterId)}
            premiumActive={premium}
          />
          <ExploreSortRow
            options={WORKOUT_SORTS}
            value={workoutSort}
            onChange={(id) => setWorkoutSort(id as WorkoutSortId)}
          />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {workoutQuery === '' && filter === 'all' && WORKOUT_PROGRAMS.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>PROGRAMS</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                  {WORKOUT_PROGRAMS.map((p) => (
                    <View key={`prog-${p.id}`} style={{ width: 320 }}>
                      <WorkoutProgramCard
                        hero
                        program={p}
                        locked={!premium}
                        onPress={() => setProgramDetail(p)}
                      />
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
            {workoutQuery === '' && filter === 'all' && featuredWorkouts.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>FEATURED</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                  {featuredWorkouts.map((t) => (
                    <View key={`feat-${t.id}`} style={{ width: 320 }}>
                      <WorkoutExploreCard
                        hero
                        template={t}
                        packLabel={EXPLORE_PACKS.find((p) => p.id === t.pack)?.label ?? t.pack}
                        locked={t.premium && !premium}
                        added={justAddedId === t.id}
                        saved={isExploreAdded(t.id, t.name)}
                        onPress={() => handleCardPress(t)}
                        showStart={!t.premium && canQuickStart}
                        onStart={() => handleStartExploreWorkout(t)}
                      />
                    </View>
                  ))}
                </ScrollView>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary, marginTop: 4 }]}>ALL TEMPLATES</Text>
              </View>
            )}
            {visible.map((t) => (
              <WorkoutExploreCard
                key={t.id}
                template={t}
                packLabel={EXPLORE_PACKS.find((p) => p.id === t.pack)?.label ?? t.pack}
                locked={t.premium && !premium}
                added={justAddedId === t.id}
                saved={isExploreAdded(t.id, t.name)}
                onPress={() => handleCardPress(t)}
                showStart={!t.premium && canQuickStart}
                onStart={() => handleStartExploreWorkout(t)}
              />
            ))}
            {visible.length === 0 && (
              <View style={styles.emptyWrap}>
                <Dumbbell size={32} color={tokens.textDisabled} />
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  {workoutQuery ? `No matches for “${workoutQuery}” — try another muscle or goal.` : 'No packs here yet — check back soon.'}
                </Text>
                {workoutQuery ? (
                  <Pressable onPress={() => { setWorkoutQuery(''); setFilter('all'); }}>
                    <Text style={[styles.emptyLink, { color: tokens.textPrimary }]}>Clear search & filters</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </ScrollView>
        </>
      )}

      {tab === 'meals' && (
        <>
          <ExploreSearchBar
            value={mealQuery}
            onChange={setMealQuery}
            placeholder="Search meals, ingredients, tags…"
          />
          <ExploreFilterChips
            packs={MEAL_PACKS.map((p) => ({ ...p, count: mealCounts[p.id] ?? 0 }))}
            active={mealFilter}
            onChange={(id) => setMealFilter(id as MealFilterId)}
            premiumActive={premium}
          />
          <ExploreSortRow
            options={MEAL_SORTS}
            value={mealSort}
            onChange={(id) => setMealSort(id as MealSortId)}
          />
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {mealQuery === '' && mealFilter === 'all' && DIET_PROGRAMS.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>PROGRAMS</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                  {DIET_PROGRAMS.map((p) => (
                    <View key={`prog-${p.id}`} style={{ width: 320 }}>
                      <DietProgramCard
                        hero
                        program={p}
                        locked={!premium}
                        onPress={() => setDietProgramDetail(p)}
                      />
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}
            {mealQuery === '' && mealFilter === 'all' && featuredMeals.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>FEATURED</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }}>
                  {featuredMeals.map((m) => (
                    <View key={`feat-${m.id}`} style={{ width: 320 }}>
                      <MealExploreCard
                        hero
                        meal={m}
                        packLabel={MEAL_PACKS.find((p) => p.id === m.pack)?.label ?? m.pack}
                        locked={m.premium && !premium}
                        done={justAddedId === m.id}
                        onPress={() => handleMealCardPress(m)}
                      />
                    </View>
                  ))}
                </ScrollView>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary, marginTop: 4 }]}>ALL MEALS</Text>
              </View>
            )}
            {visibleMeals.map((m) => (
              <MealExploreCard
                key={m.id}
                meal={m}
                packLabel={MEAL_PACKS.find((p) => p.id === m.pack)?.label ?? m.pack}
                locked={m.premium && !premium}
                done={justAddedId === m.id || myRecipeNames.has(m.name)}
                onPress={() => handleMealCardPress(m)}
              />
            ))}
            {visibleMeals.length === 0 && (
              <View style={styles.emptyWrap}>
                <UtensilsCrossed size={32} color={tokens.textDisabled} />
                <Text style={[styles.emptyText, { color: tokens.textSecondary }]}>
                  {mealQuery ? `No matches for “${mealQuery}” — try another ingredient.` : 'No meals here yet — check back soon.'}
                </Text>
                {mealQuery ? (
                  <Pressable onPress={() => { setMealQuery(''); setMealFilter('all'); }}>
                    <Text style={[styles.emptyLink, { color: tokens.textPrimary }]}>Clear search & filters</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </ScrollView>
        </>
      )}

      <WorkoutDetailSheet
        template={detail}
        lockedPreview={detailLocked}
        alreadyAdded={detail ? isExploreAdded(detail.id, detail.name) : false}
        onClose={() => setDetail(null)}
        onAdd={handleAddToMine}
        onUnlock={() => { setDetail(null); setShowPremium(true); }}
        showStart={!!detail && !detail.premium && canQuickStart}
        onStart={() => detail && handleStartExploreWorkout(detail)}
      />
      <MealDetailSheet
        meal={mealDetail}
        lockedPreview={mealDetailLocked}
        slotName={slotName}
        onClose={() => setMealDetail(null)}
        onLog={handleSaveAndLogMeal}
        onSave={handleSaveMealOnly}
        onUnlock={() => { setMealDetail(null); setShowPremium(true); }}
      />
      <WorkoutProgramSheet
        program={programDetail}
        lockedPreview={programLocked}
        onClose={() => setProgramDetail(null)}
        onAddAll={handleAddProgramAll}
        onUnlock={() => { setProgramDetail(null); setShowPremium(true); }}
        addedCount={programDetail ? programAddedCount(programDetail) : 0}
      />
      <DietProgramSheet
        program={dietProgramDetail}
        lockedPreview={dietProgramLocked}
        onClose={() => setDietProgramDetail(null)}
        onSaveDay={handleSaveDietProgramDay}
        onUnlock={() => { setDietProgramDetail(null); setShowPremium(true); }}
      />

      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="explore" />

      <Dialog
        isOpen={duplicateConfirm !== null}
        onClose={() => setDuplicateConfirm(null)}
        title="Already in My Templates"
        description={
          duplicateConfirm
            ? `“${duplicateConfirm.item.name}” is already in My Templates. ${
                duplicateConfirm.action === 'start'
                  ? 'Start a new workout from another copy?'
                  : 'Add another copy?'
              }`
            : undefined
        }
        confirmText={duplicateConfirm?.action === 'start' ? 'Start Anyway' : 'Add Again'}
        cancelText="Cancel"
        onConfirm={handleConfirmDuplicate}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  listContent: {
    gap: SPACING.md,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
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
  emptyLink: {
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
});
