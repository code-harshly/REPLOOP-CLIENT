import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { WorkoutTemplate, WorkoutSession, LoggedSet } from '../../types';
import { localDb } from '../../db/localDb';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { kgToLb } from '../../lib/calc';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { formatPrescription, countTemplateSets } from './prescription';
import { getTemplateExerciseHistory, formatSetPair, sumVolumeKg } from './templateHistory';
import { ChevronLeft, Play, ArrowLeftRight } from 'lucide-react-native';

interface TemplateDetailScreenProps {
  template: WorkoutTemplate;
  sessions: WorkoutSession[];
  sets: LoggedSet[];
  onBack: () => void;
  onStartWorkout: (template: WorkoutTemplate) => void;
}

/**
 * Read-only template detail mirroring ActiveWorkoutView's layout:
 * header + Duration/Volume/Sets bar + one exercise card per template
 * exercise with a SET | BEST | KG | REPS table pre-filled from the best
 * performance per set (blank when never performed).
 */
export const TemplateDetailScreen: React.FC<TemplateDetailScreenProps> = ({
  template,
  sessions,
  sets,
  onBack,
  onStartWorkout,
}) => {
  const { tokens } = useTheme();
  const user = localDb.getUser();
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(user?.unitPrefs?.weight || 'kg');

  const history = useMemo(
    () => getTemplateExerciseHistory(template, sessions, sets),
    [template, sessions, sets]
  );

  const plannedSets = useMemo(() => countTemplateSets(template.exercises), [template]);
  const estimatedMin = Math.max(30, Math.min(120, Math.round(plannedSets * 3.5)));

  const lastVolumeKg = useMemo(() => {
    let total = 0;
    for (const [, h] of history) total += sumVolumeKg(h.recent);
    return total;
  }, [history]);

  const displayVolume = useMemo(() => {
    if (weightUnit === 'lb') return `${Math.round(kgToLb(lastVolumeKg)).toLocaleString()} lb`;
    return `${Math.round(lastVolumeKg).toLocaleString()} kg`;
  }, [lastVolumeKg, weightUnit]);

  const formatWeight = (kg: number): string => {
    if (!(kg > 0)) return '';
    return String(weightUnit === 'lb' ? Math.round(kgToLb(kg)) : kg);
  };

  const formatDate = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      {/* 1. TOP HEADER — same 60px bar as ActiveWorkoutView */}
      <View style={[styles.header, { backgroundColor: tokens.surface, borderBottomColor: tokens.border }]}>
        <View style={styles.headerLeft}>
          <Pressable onPress={onBack} accessibilityLabel="Back to templates" style={styles.headerIcon}>
            <ChevronLeft size={24} color={tokens.textPrimary} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
            {template.name}
          </Text>
        </View>
        <Pressable
          onPress={() => onStartWorkout(template)}
          accessibilityLabel="Start workout"
          style={[styles.startButton, { backgroundColor: '#22C55E' }]}
        >
          <Play size={14} color="#000000" />
          <Text style={styles.startButtonText}>Start</Text>
        </Pressable>
      </View>

      {/* 2. STATS SUMMARY BAR — same 3-column bar */}
      <View style={[styles.statsBar, { backgroundColor: tokens.surface, borderBottomColor: tokens.border }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Duration</Text>
          <Text style={[styles.statValue, { color: tokens.accent }]}>~{estimatedMin}min</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Volume</Text>
          <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{displayVolume}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Sets</Text>
          <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{plannedSets}</Text>
        </View>
      </View>

      {/* 3. EXERCISE CARDS — same card layout as ActiveWorkoutView */}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {template.notes ? (
          <Text style={[styles.templateNotes, { color: tokens.textSecondary }]}>{template.notes}</Text>
        ) : null}
        {(template.exercises || []).map((te) => {
          const exercise = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
          if (!exercise) return null;
          const h = history.get(te.exerciseId);
          const recent = h?.recent ?? [];
          const best = h?.best ?? null;
          const bestByIndex = h?.bestByIndex ?? [];
          const bestText = formatSetPair(best, weightUnit);
          const lastDate = formatDate(h?.recentSession?.startedAt);
          const rows = Math.max(1, te.plannedSets || 1);

          return (
            <View key={te.id} style={[styles.exerciseCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
              <View style={styles.exHeader}>
                <View style={styles.exInfo}>
                  <ExerciseThumbnail name={exercise.name} images={exercise.images} size={40} />
                  <Text style={[styles.exName, { color: tokens.accent }]}>{exercise.name}</Text>
                </View>
              </View>

              {te.plannedReps || te.plannedWeightKg || te.note ? (
                <Text style={[styles.targetText, { color: tokens.accent }]}>
                  Target: {formatPrescription(te)}
                  {te.note?.trim() ? ` · ${te.note.trim()}` : ''}
                </Text>
              ) : null}

              {/* Last + best summary */}
              <View style={styles.historyRow}>
                <Text style={[styles.historyLabel, { color: tokens.textSecondary }]}>
                  Last{lastDate ? ` (${lastDate})` : ''}:{' '}
                  <Text style={{ color: tokens.textPrimary }}>
                    {recent.length > 0 && formatSetPair(recent[0], weightUnit)
                      ? `${formatSetPair(recent[0], weightUnit)}${weightUnit === 'lb' ? ' lb' : ' kg'}`
                      : '—'}
                  </Text>
                </Text>
                <Text style={[styles.historyLabel, { color: tokens.textSecondary }]}>
                  Best:{' '}
                  <Text style={{ color: tokens.textPrimary }}>
                    {bestText ? `${bestText}${weightUnit === 'lb' ? ' lb' : ' kg'}` : '—'}
                  </Text>
                </Text>
              </View>
              {recent.length === 0 ? (
                <Text style={[styles.neverText, { color: tokens.textDisabled }]}>Not performed yet</Text>
              ) : null}

              {/* Table header — mirrors ActiveWorkoutView, BEST holds best performance */}
              <View style={styles.tableHeader}>
                <Text style={[styles.tableLabel, { color: tokens.textSecondary, width: 40 }]}>SET</Text>
                <Text style={[styles.tableLabel, { color: tokens.textSecondary, flex: 1 }]}>BEST</Text>
                <Pressable onPress={() => setWeightUnit((u) => (u === 'kg' ? 'lb' : 'kg'))} style={styles.unitToggle}>
                  <ArrowLeftRight size={10} color={tokens.textSecondary} />
                  <Text style={[styles.tableLabel, { color: tokens.textSecondary }]}>{weightUnit.toUpperCase()}</Text>
                </Pressable>
                <Text style={[styles.tableLabel, { color: tokens.textSecondary, width: 50, textAlign: 'center' }]}>REPS</Text>
              </View>

              <View style={styles.setsList}>
                {Array.from({ length: rows }).map((_, i) => {
                  const prev = bestByIndex[i];
                  const prevText = prev && (prev.weightKg > 0 || prev.reps > 0)
                    ? `${formatWeight(prev.weightKg)} × ${prev.reps > 0 ? prev.reps : ''}`.trim()
                    : '-';
                  const w = prev ? formatWeight(prev.weightKg) : '';
                  const r = prev && prev.reps > 0 ? String(prev.reps) : '';
                  return (
                    <View key={i} style={[styles.setRow, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                      <View style={styles.setTypeBox}>
                        <Text style={[styles.setTypeText, { color: tokens.textPrimary }]}>{i + 1}</Text>
                      </View>
                      <Text style={[styles.prevSetText, { color: tokens.textSecondary, flex: 1 }]}>
                        {prevText === '×' ? '-' : prevText}
                      </Text>
                      <Text style={[styles.setWeightText, { color: tokens.textPrimary }]}>{w}</Text>
                      <Text style={[styles.setRepsText, { color: tokens.textPrimary }]}>{r}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}

        <Pressable
          onPress={() => onStartWorkout(template)}
          accessibilityLabel="Start workout"
          style={[styles.bottomStart, { backgroundColor: '#22C55E' }]}
        >
          <Play size={16} color="#000000" />
          <Text style={styles.bottomStartText}>Start Workout</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerIcon: { padding: 4, marginRight: 8 },
  headerTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  startButtonText: { color: '#000000', fontSize: 14, fontWeight: '700' },
  statsBar: { flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1 },
  statItem: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase' },
  statValue: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  scrollContent: { padding: 16, paddingBottom: 100 },
  templateNotes: { fontSize: 12, marginBottom: 12 },
  exerciseCard: { borderRadius: 20, borderWidth: 1, padding: 16, marginBottom: 16, gap: 12 },
  exHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  exInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  exName: { fontSize: 16, fontWeight: '700' },
  targetText: { fontSize: 12, fontWeight: '700' },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  historyLabel: { fontSize: 12, fontWeight: '600' },
  neverText: { fontSize: 12, fontStyle: 'italic' },
  tableHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  tableLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  unitToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, width: 60, justifyContent: 'center' },
  setsList: { gap: 8 },
  setRow: { flexDirection: 'row', alignItems: 'center', padding: 4, borderRadius: 12, borderWidth: 1 },
  setTypeBox: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  setTypeText: { fontSize: 14, fontWeight: '800' },
  prevSetText: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
  setWeightText: { width: 60, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  setRepsText: { width: 50, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  bottomStart: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
    marginTop: 8,
  },
  bottomStartText: { color: '#000000', fontSize: 15, fontWeight: '800' },
});
