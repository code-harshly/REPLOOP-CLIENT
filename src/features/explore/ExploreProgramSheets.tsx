import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card } from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { CardArtHeader } from '../../components/ui/CardArtHeader';
import { ExerciseThumbnail } from '../workout/ExerciseThumbnail';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import {
  programTemplates,
  workoutProgramTotals,
  programMeals,
  dietProgramTotals,
  type ExploreWorkoutProgram,
  type ExploreDietProgram,
} from '../../data/explorePrograms';
import { mealTotals } from '../../data/exploreMeals';
import { totalSets } from './exploreHelpers';
import { Crown, Lock, Dumbbell, UtensilsCrossed, Plus, Bookmark } from 'lucide-react-native';

function programGold(tokens: ReturnType<typeof useTheme>['tokens']): string {
  return tokens.premium ?? tokens.accent;
}

export const WorkoutProgramSheet: React.FC<{
  program: ExploreWorkoutProgram | null;
  lockedPreview: boolean;
  onClose: () => void;
  onAddAll: () => void;
  onUnlock: () => void;
  /** How many member templates are already in My Templates. */
  addedCount?: number;
}> = ({ program: detail, lockedPreview, onClose, onAddAll, onUnlock, addedCount = 0 }) => {
  const { tokens } = useTheme();
  const color = programGold(tokens);
  const members = detail ? programTemplates(detail) : [];
  const totals = detail ? workoutProgramTotals(detail) : null;
  const firstEx = detail
    ? EXERCISE_LIBRARY.find((e) => e.id === members[0]?.exercises[0]?.exerciseId)
    : undefined;
  return (
    <BottomSheet
      isOpen={detail !== null}
      onClose={onClose}
      title={detail?.name ?? 'Program'}
      size="md"
      scroll={false}
    >
      {detail && totals && (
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
                  {firstEx ? (
                    <ExerciseThumbnail name={firstEx.name} size={52} />
                  ) : (
                    <Dumbbell size={36} color="#FFFFFF" />
                  )}
                </View>
              }
              topLeft={
                <View style={styles.sheetArtPill}>
                  <Text style={styles.sheetArtPillText}>PROGRAM</Text>
                </View>
              }
              bottomLeft={
                <View style={styles.sheetStatRow}>
                  {[`${totals.templates} templates`, `${totals.exercises} exercises`, `${totals.sets} sets`].map((s) => (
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
            <Text style={[styles.detailLabel, { color: tokens.textSecondary }]}>
              Templates ({members.length})
            </Text>
            <View style={styles.detailList}>
              {members.map((t) => {
                const ex = EXERCISE_LIBRARY.find((e) => e.id === t.exercises[0]?.exerciseId);
                return (
                  <View
                    key={t.id}
                    style={[
                      styles.detailRow,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                    ]}
                  >
                    <ExerciseThumbnail name={ex?.name ?? 'Exercise'} size={38} />
                    <View style={{ flex: 1, marginHorizontal: 8 }}>
                      <Text style={[styles.detailName, { color: tokens.textPrimary }]} numberOfLines={1}>
                        {t.name}
                      </Text>
                      <Text style={[styles.detailMeta, { color: tokens.textSecondary }]} numberOfLines={1}>
                        {t.exercises.length} exercises • {totalSets(t)} sets
                        {t.level ? ` • ${t.level}` : ''}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
            {lockedPreview && (
              <Card style={[styles.lockNote, { borderColor: tokens.border }]}>
                <Crown size={16} color={programGold(tokens)} />
                <Text style={[styles.lockText, { color: tokens.textSecondary }]}>
                  Unlock Premium to add all {members.length} templates to My Templates at once.
                </Text>
              </Card>
            )}
          </ScrollView>
          <View style={[styles.detailFooter, { borderTopColor: tokens.border, backgroundColor: tokens.surface }]}>
            {lockedPreview ? (
              <Button
                fullWidth
                onPress={onUnlock}
                style={{ backgroundColor: color, borderColor: color }}
                textColor="#000000"
                icon={<Lock size={16} color="#000000" />}
              >
                Unlock Premium
              </Button>
            ) : (
              <Button
                fullWidth
                onPress={onAddAll}
                style={{ backgroundColor: color, borderColor: color }}
                textColor="#000000"
                icon={<Plus size={18} color="#000000" />}
              >
                {addedCount > 0
                  ? `Add all ${members.length} to My Templates (${addedCount} saved)`
                  : `Add all ${members.length} to My Templates`}
              </Button>
            )}
          </View>
        </View>
      )}
    </BottomSheet>
  );
};

export const DietProgramSheet: React.FC<{
  program: ExploreDietProgram | null;
  lockedPreview: boolean;
  onClose: () => void;
  onSaveDay: () => void;
  onUnlock: () => void;
}> = ({ program: detail, lockedPreview, onClose, onSaveDay, onUnlock }) => {
  const { tokens } = useTheme();
  const color = programGold(tokens);
  const members = detail ? programMeals(detail) : [];
  const totals = detail ? dietProgramTotals(detail) : null;
  return (
    <BottomSheet
      isOpen={detail !== null}
      onClose={onClose}
      title={detail?.name ?? 'Program'}
      size="md"
      scroll={false}
    >
      {detail && totals && (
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
                  <Text style={styles.sheetArtPillText}>FULL-DAY PROGRAM</Text>
                </View>
              }
              bottomLeft={
                <View>
                  <Text style={styles.sheetKcalValue}>{Math.round(totals.totalKcal)}</Text>
                  <Text style={styles.sheetKcalUnit}>KCAL / DAY</Text>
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
            {!!detail.notes && (
              <Text style={[styles.detailNotes, { color: tokens.textSecondary }]}>
                {detail.notes}
              </Text>
            )}
            {/* Per-slot meals: ingredient details blurred for free users. */}
            <View style={styles.blurWrap}>
              {members.map(({ slot, meal }) => {
                const mt = mealTotals(meal);
                return (
                  <View key={slot}>
                    <Text style={[styles.detailLabel, { color }]}>
                      {slot.toUpperCase()} — {meal.name}
                    </Text>
                    <View style={{ marginTop: 6, gap: 6 }}>
                      {meal.items.map((it, idx) => (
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
                              {it.grams}g • P {Math.round((it.proteinPer100g * it.grams) / 100)}g • C{' '}
                              {Math.round((it.carbsPer100g * it.grams) / 100)}g • F{' '}
                              {Math.round((it.fatPer100g * it.grams) / 100)}g
                            </Text>
                          </View>
                          <Text style={[styles.detailSets, { color: tokens.textPrimary }]}>
                            {Math.round((it.kcalPer100g * it.grams) / 100)}
                          </Text>
                        </View>
                      ))}
                    </View>
                    <Text style={[styles.slotTotal, { color: tokens.textSecondary }]}>
                      {slot} total: {Math.round(mt.totalKcal)} kcal
                    </Text>
                  </View>
                );
              })}
              {lockedPreview && (
                <BlurView intensity={80} tint="dark" style={StyleSheet.absoluteFill}>
                  <View style={styles.blurLock}>
                    <Lock size={20} color="#FFFFFF" />
                    <Text style={styles.blurLockText}>Premium full-day details</Text>
                    <Text style={styles.blurLockSub}>Unlock to see every ingredient and save the day</Text>
                  </View>
                </BlurView>
              )}
            </View>
            {lockedPreview && (
              <Card style={[styles.lockNote, { borderColor: tokens.border }]}>
                <Crown size={16} color={programGold(tokens)} />
                <Text style={[styles.lockText, { color: tokens.textSecondary }]}>
                  Unlock Premium to see all ingredients and save this full day to My Meals.
                </Text>
              </Card>
            )}
          </ScrollView>
          <View style={[styles.detailFooter, { borderTopColor: tokens.border, backgroundColor: tokens.surface }]}>
            {lockedPreview ? (
              <Button
                fullWidth
                onPress={onUnlock}
                style={{ backgroundColor: color, borderColor: color }}
                textColor="#000000"
                icon={<Lock size={16} color="#000000" />}
              >
                Unlock Premium
              </Button>
            ) : (
              <Button
                fullWidth
                onPress={onSaveDay}
                style={{ backgroundColor: color, borderColor: color }}
                textColor="#000000"
                icon={<Bookmark size={16} color="#000000" />}
              >
                Save full day to My Meals
              </Button>
            )}
          </View>
        </View>
      )}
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
  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: SPACING.md },
  lockText: { flex: 1, fontSize: 12, lineHeight: 17 },
  sheetArtThumb: { alignItems: 'center', justifyContent: 'center' },
  sheetArtPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheetArtPillText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color: '#FFFFFF' },
  sheetStatRow: { flexDirection: 'row', gap: 6 },
  sheetStatPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheetStatText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  sheetKcalValue: { fontSize: 28, fontWeight: '800', color: '#FFFFFF' },
  sheetKcalUnit: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: 'rgba(255,255,255,0.8)' },
  sheetMacroDots: { flexDirection: 'row', gap: 8 },
  sheetMacroDot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sheetDot: { width: 8, height: 8, borderRadius: 4 },
  sheetMacroText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  slotTotal: { fontSize: 11, marginTop: 6 },
  blurWrap: { position: 'relative', overflow: 'hidden', gap: SPACING.md },
  blurLock: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 60 },
  blurLockText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  blurLockSub: { fontSize: 11, color: 'rgba(255,255,255,0.8)', textAlign: 'center', paddingHorizontal: 32 },
});
