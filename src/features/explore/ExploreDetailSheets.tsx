import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card } from '../../components/ui/BasicComponents';
import { ProgressRing } from '../../components/ui/DataVisuals';
import { BottomSheet } from '../../components/ui/Modals';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { formatPrescription } from '../workout/prescription';
import type { ExploreTemplate } from '../../data/exploreTemplates';
import { EXPLORE_PACKS } from '../../data/exploreTemplates';
import { mealTotals, MEAL_PACKS, type ExploreMeal } from '../../data/exploreMeals';
import { ExerciseThumbnail } from '../workout/ExerciseThumbnail';
import { CardArtHeader } from '../../components/ui/CardArtHeader';
import { musclesOf, packColor, packOnColor, totalSets } from './exploreHelpers';
import { Plus, Bookmark, Lock, Crown, Play, UtensilsCrossed } from 'lucide-react-native';

export const WorkoutDetailSheet: React.FC<{
  template: ExploreTemplate | null;
  lockedPreview: boolean;
  onClose: () => void;
  onAdd: () => void;
  onUnlock: () => void;
  /** Shown only on free workouts while the user is under the free template cap. */
  showStart?: boolean;
  onStart?: () => void;
  /** True when this catalog item is already in My Templates. */
  alreadyAdded?: boolean;
}> = ({ template: detail, lockedPreview, onClose, onAdd, onUnlock, showStart = false, onStart, alreadyAdded = false }) => {
  const { tokens } = useTheme();
  const color = detail ? packColor(detail.pack, tokens) : tokens.accent;
  const detailFirstEx = detail
    ? EXERCISE_LIBRARY.find((e) => e.id === detail.exercises[0]?.exerciseId)
    : undefined;
  const detailStats = detail
    ? [
        `${detail.exercises.length} exercises`,
        `${totalSets(detail)} sets`,
        detail.minutes ? `~${detail.minutes} min` : null,
        detail.level ?? null,
      ].filter((s): s is string => Boolean(s))
    : [];
  return (
    <BottomSheet
      isOpen={detail !== null}
      onClose={onClose}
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
            <CardArtHeader
              color={color}
              height={120}
              pictogram={
                <View style={styles.sheetArtThumb}>
                  {detailFirstEx ? (
                    <ExerciseThumbnail name={detailFirstEx.name} size={52} />
                  ) : null}
                </View>
              }
              topLeft={
                <View style={styles.sheetArtPill}>
                  <Text style={styles.sheetArtPillText}>
                    {(EXPLORE_PACKS.find((p) => p.id === detail.pack)?.label ?? detail.pack).toUpperCase()}
                  </Text>
                </View>
              }
              bottomLeft={
                <View style={styles.sheetStatRow}>
                  {detailStats.map((s) => (
                    <View key={s} style={styles.sheetStatPill}>
                      <Text style={styles.sheetStatText}>{s}</Text>
                    </View>
                  ))}
                </View>
              }
            />
            {!!detail.notes && (
              <Text style={[styles.detailNotes, { color: tokens.textSecondary }]}>
                {detail.notes}
              </Text>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <View style={[styles.packPill, { backgroundColor: `${color}22`, borderColor: `${color}55` }]}>
                <Text style={[styles.packPillText, { color }]}>
                  {(EXPLORE_PACKS.find((p) => p.id === detail.pack)?.label ?? detail.pack).toUpperCase()}
                </Text>
              </View>
              {detail.goal ? (
                <Text style={[styles.detailLabel, { color: tokens.textSecondary }]}>{detail.goal}</Text>
              ) : null}
              {musclesOf(detail).map((m) => (
                <View key={m} style={[styles.musclePill, { borderColor: tokens.border }]}>
                  <Text style={[styles.muscleText, { color: tokens.textSecondary }]}>{m}</Text>
                </View>
              ))}
            </View>
            <Text style={[styles.detailLabel, { color: tokens.textSecondary }]}>
              Exercises ({lockedPreview ? `${Math.min(2, detail.exercises.length)} of ${detail.exercises.length} · preview` : detail.exercises.length})
            </Text>
            <View style={styles.detailList}>
              {(lockedPreview ? detail.exercises.slice(0, 2) : detail.exercises).map((it, idx) => {
                const ex = EXERCISE_LIBRARY.find((e) => e.id === it.exerciseId);
                return (
                  <View
                    key={`${it.exerciseId}-${idx}`}
                    style={[
                      styles.detailRow,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                    ]}
                  >
                    <ExerciseThumbnail name={ex?.name ?? 'Exercise'} size={38} />
                    <View style={{ flex: 1, marginHorizontal: 8 }}>
                      <Text style={[styles.detailName, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {ex?.name || 'Exercise'}
                      </Text>
                      <Text style={[styles.detailMeta, { color: tokens.textSecondary }]} numberOfLines={1}>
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
            {lockedPreview && (
              <Card style={[styles.lockNote, { borderColor: tokens.border }]}>
                <Crown size={16} color={tokens.premium ?? tokens.accent} />
                <Text style={[styles.lockText, { color: tokens.textSecondary }]}>
                  Unlock Premium to see all {detail.exercises.length} exercises and add this pack.
                </Text>
              </Card>
            )}
          </ScrollView>
          <View style={[styles.detailFooter, { borderTopColor: tokens.border, backgroundColor: tokens.surface }]}>
            {lockedPreview ? (
              <Button
                fullWidth
                onPress={onUnlock}
                style={{ backgroundColor: tokens.premium ?? tokens.accent, borderColor: tokens.premium ?? tokens.accent }}
                textColor="#000000"
                icon={<Lock size={16} color="#000000" />}
              >
                Unlock Premium
              </Button>
            ) : (
              <>
                {showStart && onStart ? (
                  <Button
                    fullWidth
                    onPress={onStart}
                    style={{ backgroundColor: color, borderColor: color }}
                    textColor="#FFFFFF"
                    icon={<Play size={16} color="#FFFFFF" fill="#FFFFFF" />}
                  >
                    Start Workout
                  </Button>
                ) : null}
                <Button
                  fullWidth
                  variant={showStart && onStart ? 'secondary' : 'primary'}
                  onPress={onAdd}
                  style={showStart && onStart ? undefined : { backgroundColor: color, borderColor: color }}
                  textColor={showStart && onStart ? undefined : packOnColor(detail.pack, tokens)}
                  icon={
                    showStart && onStart ? (
                      <Plus size={18} color={tokens.textPrimary} />
                    ) : (
                      <Plus size={18} color={packOnColor(detail.pack, tokens)} />
                    )
                  }
                >
                  {alreadyAdded ? 'Add Again' : 'Add to My Templates'}
                </Button>
              </>
            )}
          </View>
        </View>
      )}
    </BottomSheet>
  );
};

export const MealDetailSheet: React.FC<{
  meal: ExploreMeal | null;
  lockedPreview: boolean;
  slotName: string;
  onClose: () => void;
  onLog: () => void;
  onSave: () => void;
  onUnlock: () => void;
}> = ({ meal: mealDetail, lockedPreview, slotName, onClose, onLog, onSave, onUnlock }) => {
  const { tokens } = useTheme();
  return (
    <BottomSheet
      isOpen={mealDetail !== null}
      onClose={onClose}
      title={mealDetail?.name ?? 'Meal'}
      size="md"
      scroll={false}
    >
      {mealDetail &&
        (() => {
          const totals = mealTotals(mealDetail);
          const color = packColor(mealDetail.pack, tokens);
          const macroSum = Math.max(1, totals.totalProteinG + totals.totalCarbsG + totals.totalFatG);
          const macros = [
            { name: 'Protein', grams: totals.totalProteinG, ringColor: tokens.success, frac: totals.totalProteinG / macroSum },
            { name: 'Carbs', grams: totals.totalCarbsG, ringColor: '#0EA5E9', frac: totals.totalCarbsG / macroSum },
            { name: 'Fat', grams: totals.totalFatG, ringColor: '#F59E0B', frac: totals.totalFatG / macroSum },
          ];
          const visibleItems = lockedPreview ? mealDetail.items.slice(0, 2) : mealDetail.items;
          return (
            <View style={styles.detailWrap}>
              <ScrollView
                style={styles.detailScroll}
                contentContainerStyle={styles.detailScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <CardArtHeader
                  color={color}
                  height={120}
                  pictogram={
                    <View style={styles.sheetArtThumb}>
                      <UtensilsCrossed size={26} color="#FFFFFF" />
                    </View>
                  }
                  topLeft={
                    <View style={styles.sheetArtPill}>
                      <Text style={styles.sheetArtPillText}>
                        {(MEAL_PACKS.find((p) => p.id === mealDetail.pack)?.label ?? mealDetail.pack).toUpperCase()}
                      </Text>
                    </View>
                  }
                  bottomLeft={
                    <View>
                      <Text style={styles.sheetKcalValue}>{totals.totalKcal}</Text>
                      <Text style={styles.sheetKcalUnit}>KCAL</Text>
                    </View>
                  }
                  bottomRight={
                    <View style={styles.sheetMacroDots}>
                      {[
                        { g: totals.totalProteinG, dot: '#4ADE80' },
                        { g: totals.totalCarbsG, dot: '#7DD3FC' },
                        { g: totals.totalFatG, dot: '#FCD34D' },
                      ].map((mc, i) => (
                        <View key={i} style={styles.sheetMacroDot}>
                          <View style={[styles.sheetDot, { backgroundColor: mc.dot }]} />
                          <Text style={styles.sheetMacroText}>{Math.round(mc.g)}g</Text>
                        </View>
                      ))}
                    </View>
                  }
                />
                <View style={styles.detailMacroRow}>
                  {macros.map((macro) => (
                    <Card compact key={macro.name} style={styles.detailMacroCard}>
                      <Text style={[styles.detailMacroName, { color: tokens.textPrimary }]}>
                        {macro.name}
                      </Text>
                      <ProgressRing
                        size={64}
                        strokeWidth={7}
                        progress={Math.max(0.08, Math.min(1, macro.frac))}
                        label={`${Math.round(macro.grams)}`}
                        sublabel="g"
                        color={macro.ringColor}
                      />
                    </Card>
                  ))}
                </View>
                <Text style={[styles.detailNotes, { color: tokens.textSecondary }]}>
                  {mealDetail.notes}
                  {mealDetail.minutes ? ` · ~${mealDetail.minutes} min` : ''}
                  {mealDetail.tag ? ` · ${mealDetail.tag}` : ''}
                </Text>
                <Text style={[styles.detailLabel, { color: tokens.textSecondary }]}>
                  Ingredients ({lockedPreview ? `${visibleItems.length} of ${mealDetail.items.length} · preview` : `${mealDetail.items.length}`})
                </Text>
                <View style={styles.detailList}>
                  {visibleItems.map((it, idx) => (
                    <View
                      key={`${it.foodName}-${idx}`}
                      style={[
                        styles.detailRow,
                        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                      ]}
                    >
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={[styles.detailName, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {it.foodName}
                        </Text>
                        <Text style={[styles.detailMeta, { color: tokens.textSecondary }]} numberOfLines={1}>
                          {it.grams}g • P: {Math.round((it.proteinPer100g * it.grams) / 100 * 10) / 10}g | C:{' '}
                          {Math.round((it.carbsPer100g * it.grams) / 100 * 10) / 10}g | F:{' '}
                          {Math.round((it.fatPer100g * it.grams) / 100 * 10) / 10}g
                        </Text>
                      </View>
                      <Text style={[styles.detailSets, { color: tokens.textPrimary }]}>
                        {Math.round((it.kcalPer100g * it.grams) / 100)}
                      </Text>
                    </View>
                  ))}
                </View>
                {lockedPreview && (
                  <Card style={[styles.lockNote, { borderColor: tokens.border }]}>
                    <Crown size={16} color={tokens.premium ?? tokens.accent} />
                    <Text style={[styles.lockText, { color: tokens.textSecondary }]}>
                      Unlock Premium to see all {mealDetail.items.length} ingredients and log this meal.
                    </Text>
                  </Card>
                )}
              </ScrollView>
              <View style={[styles.detailFooter, { borderTopColor: tokens.border, backgroundColor: tokens.surface }]}>
                {lockedPreview ? (
                  <Button
                    fullWidth
                    onPress={onUnlock}
                    style={{ backgroundColor: tokens.premium ?? tokens.accent, borderColor: tokens.premium ?? tokens.accent }}
                    textColor="#000000"
                    icon={<Lock size={16} color="#000000" />}
                  >
                    Unlock Premium
                  </Button>
                ) : (
                  <>
                    <Button
                      fullWidth
                      onPress={onLog}
                      style={{ backgroundColor: color, borderColor: color }}
                      textColor={packOnColor(mealDetail.pack, tokens)}
                      icon={<Plus size={18} color={packOnColor(mealDetail.pack, tokens)} />}
                    >
                      {`Log to ${slotName}`}
                    </Button>
                    <Button fullWidth variant="secondary" onPress={onSave} icon={<Bookmark size={16} color={tokens.textPrimary} />}>
                      Save to My Meals
                    </Button>
                  </>
                )}
              </View>
            </View>
          );
        })()}
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  detailWrap: { flex: 1 },
  detailScroll: { flex: 1 },
  detailScrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: SPACING.md, gap: SPACING.md },
  detailNotes: { fontSize: 13, fontStyle: 'italic', lineHeight: 18 },
  detailLabel: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  detailList: { gap: SPACING.sm },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderRadius: BORDER_RADIUS.md, borderWidth: 1 },
  detailName: { fontSize: 13, fontWeight: '700' },
  detailMeta: { fontSize: 10, marginTop: 2 },
  detailSets: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  detailFooter: { paddingHorizontal: 20, paddingTop: SPACING.md, borderTopWidth: 1, gap: SPACING.sm },
  detailMacroRow: { flexDirection: 'row', gap: SPACING.sm },
  detailMacroCard: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: SPACING.md },
  detailMacroName: { fontSize: 11, fontWeight: '700' },
  packPill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  packPillText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  musclePill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  muscleText: { fontSize: 10, fontWeight: '600' },
  sheetArtThumb: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 14,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetArtPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  sheetArtPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#FFFFFF',
  },
  sheetStatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sheetStatPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
  },
  sheetStatText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetKcalValue: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  sheetKcalUnit: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  sheetMacroDots: {
    gap: 6,
    alignItems: 'flex-end',
  },
  sheetMacroDot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sheetDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sheetMacroText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lockText: { fontSize: 12, flex: 1, lineHeight: 17 },
});
