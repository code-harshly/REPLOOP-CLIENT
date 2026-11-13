import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Dimensions } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { BottomSheet } from '../../components/ui/Modals';
import { WorkoutTemplate, Exercise, LoggedSet, WorkoutSession } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { localDb } from '../../db/localDb';
import { kgToLb } from '../../lib/calc';
import { getTemplateExerciseHistory, sumVolumeKg } from './templateHistory';
import type { ExerciseHistory } from './templateHistory';
import {
  Play,
  Clock,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Minus,
  Plus,
  X,
  Dumbbell,
  Trash2,
} from 'lucide-react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface WorkoutPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTemplate?: WorkoutTemplate | null;
  templates: WorkoutTemplate[];
  sessions: WorkoutSession[];
  sets: LoggedSet[];
  onStartWorkout: (template: WorkoutTemplate) => void;
}

interface MuscleVolumeStatus {
  muscle: string;
  plannedSets: number;
  recentSets: number;
  exercise?: Exercise;
}

const WEEKDAYS = [
  { day: 'Monday', routineName: 'Push day' },
  { day: 'Tuesday', routineName: 'Pull day' },
  { day: 'Wednesday', routineName: 'Push day' },
  { day: 'Thursday', routineName: 'Legs day' },
  { day: 'Friday', routineName: 'Upper day' },
  { day: 'Saturday', routineName: 'Lower day' },
  { day: 'Sunday', routineName: 'Rest & Recovery' },
];

const EXERCISE_BY_ID = new Map(EXERCISE_LIBRARY.map((exercise) => [exercise.id, exercise]));

export const WorkoutPreviewModal: React.FC<WorkoutPreviewModalProps> = ({
  isOpen,
  onClose,
  initialTemplate,
  templates,
  sessions,
  sets,
  onStartWorkout,
}) => {
  const { tokens } = useTheme();
  const weightUnit = localDb.getUser()?.unitPrefs?.weight || 'kg';

  const currentDayIndex = new Date().getDay();
  const todayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][currentDayIndex];

  const [selectedDay, setSelectedDay] = useState<string>(todayName);
  const [isDayDropdownOpen, setIsDayDropdownOpen] = useState(false);
  const [isExercisePickerOpen, setIsExercisePickerOpen] = useState(false);

  const defaultSelectedTemplate = useMemo(() => {
    if (initialTemplate) return initialTemplate;
    if (selectedDay.includes('Wed') || selectedDay.includes('Mon')) {
      const pushTmpl = templates.find((t) => t.name.toLowerCase().includes('push'));
      if (pushTmpl) return pushTmpl;
    } else if (selectedDay.includes('Tue')) {
      const pullTmpl = templates.find((t) => t.name.toLowerCase().includes('pull'));
      if (pullTmpl) return pullTmpl;
    } else if (selectedDay.includes('Thu') || selectedDay.includes('Sat')) {
      const legsTmpl = templates.find((t) => t.name.toLowerCase().includes('leg'));
      if (legsTmpl) return legsTmpl;
    }
    return templates[0] || null;
  }, [initialTemplate, selectedDay, templates]);

  const [activeTemplate, setActiveTemplate] = useState<WorkoutTemplate | null>(defaultSelectedTemplate);

  React.useEffect(() => {
    if (defaultSelectedTemplate) {
      setActiveTemplate(defaultSelectedTemplate);
    }
  }, [defaultSelectedTemplate]);

  const totalPlannedSets = useMemo(() => {
    if (!activeTemplate) return 0;
    return activeTemplate.exercises.reduce((acc, e) => acc + (e.plannedSets || 3), 0);
  }, [activeTemplate]);

  const estimatedMinutes = useMemo(() => {
    return Math.max(30, Math.min(120, totalPlannedSets * 3.5));
  }, [totalPlannedSets]);

  const targetMuscles = useMemo<MuscleVolumeStatus[]>(() => {
    const planned = new Map<string, { sets: number; exercise: Exercise }>();
    for (const te of activeTemplate?.exercises || []) {
      const exercise = EXERCISE_BY_ID.get(te.exerciseId);
      if (!exercise) continue;
      const muscle = exercise.primaryMuscle;
      const current = planned.get(muscle);
      planned.set(muscle, {
        sets: (current?.sets || 0) + (te.plannedSets || 3),
        exercise: current?.exercise || exercise,
      });
    }

    const completedSessionIds = new Set(
      sessions
        .filter((session) => session.status === 'completed' && !session.deletedAt)
        .map((session) => session.id)
    );
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recentSets = new Map<string, number>();
    for (const set of sets) {
      if (
        !completedSessionIds.has(set.sessionId) ||
        set.deletedAt ||
        set.completed === false ||
        set.type === 'warmup'
      ) continue;
      const performedAt = new Date(set.performedAt).getTime();
      if (!Number.isFinite(performedAt) || performedAt < cutoff) continue;
      const muscle = EXERCISE_BY_ID.get(set.exerciseId)?.primaryMuscle;
      if (muscle) recentSets.set(muscle, (recentSets.get(muscle) || 0) + 1);
    }

    return [...planned.entries()]
      .sort((a, b) => b[1].sets - a[1].sets)
      .slice(0, 4)
      .map(([muscle, entry]) => ({
        muscle,
        plannedSets: entry.sets,
        recentSets: recentSets.get(muscle) || 0,
        exercise: entry.exercise,
      }));
  }, [activeTemplate, sessions, sets]);

  const exerciseHistory = useMemo(
    () => activeTemplate
      ? getTemplateExerciseHistory(activeTemplate, sessions, sets)
      : new Map<string, ExerciseHistory>(),
    [activeTemplate, sessions, sets]
  );

  const handleStart = () => {
    if (activeTemplate) {
      onStartWorkout(activeTemplate);
    } else {
      const fallbackTemplate: WorkoutTemplate = {
        id: 'tmpl_quick_start',
        userId: 'default_user',
        name: `${selectedDay} Workout`,
        notes: 'Quick started session',
        sortOrder: 0,
        exercises: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      onStartWorkout(fallbackTemplate);
    }
  };

  const handleAddExercise = (exercise: Exercise) => {
    if (!activeTemplate) return;
    const newTe = {
      id: `te_${Date.now()}`,
      templateId: activeTemplate.id,
      exerciseId: exercise.id,
      plannedSets: 3,
      sortOrder: activeTemplate.exercises.length,
    };
    setActiveTemplate({
      ...activeTemplate,
      exercises: [...activeTemplate.exercises, newTe],
    });
  };

  const handleRemoveExercise = (index: number) => {
    if (!activeTemplate) return;
    const updated = activeTemplate.exercises.filter((_, i) => i !== index);
    setActiveTemplate({
      ...activeTemplate,
      exercises: updated,
    });
  };

  return (
    <>
      <BottomSheet
        isOpen={isOpen && !isExercisePickerOpen}
        onClose={onClose}
        maxHeight={Math.round(SCREEN_HEIGHT * 0.92)}
        scroll={false}
        header={
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <View style={styles.headerLeft}>
                <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>Today's workout</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Workout day: ${selectedDay}`}
                accessibilityState={{ expanded: isDayDropdownOpen }}
                testID="workout-day-picker"
                onPress={() => setIsDayDropdownOpen(!isDayDropdownOpen)}
                style={[styles.dayPicker, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
              >
                <Text style={[styles.dayPickerText, { color: tokens.textSecondary }]}>{selectedDay}</Text>
                <ChevronDown size={14} color={tokens.textSecondary} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close workout preview"
                onPress={onClose}
                style={[styles.closeBtn, { backgroundColor: tokens.surfaceElevated }]}
              >
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>

            {isDayDropdownOpen && (
              <View
                testID="workout-day-options"
                style={[styles.dropdownMenu, { backgroundColor: tokens.surface, borderColor: tokens.border }]}
              >
                {WEEKDAYS.map((w) => {
                  const selected = selectedDay === w.day;
                  return (
                    <Pressable
                      key={w.day}
                      testID={`workout-day-option-${w.day.toLowerCase()}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Select ${w.day}, ${w.routineName}`}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        setSelectedDay(w.day);
                        setIsDayDropdownOpen(false);
                        const matched = templates.find((t) =>
                          t.name.toLowerCase().includes(w.routineName.split(' ')[0].toLowerCase())
                        );
                        if (matched) setActiveTemplate(matched);
                      }}
                      style={[
                        styles.dropdownItem,
                        {
                          backgroundColor: selected ? tokens.accent : tokens.surfaceElevated,
                          borderColor: selected ? tokens.accent : tokens.border,
                        }
                      ]}
                    >
                      <Text style={[styles.dropdownItemText, { color: selected ? tokens.onAccent : tokens.textPrimary }]}>
                        {w.day}
                      </Text>
                      <Text style={[styles.dropdownItemSub, { color: selected ? tokens.onAccent : tokens.textSecondary }]}>{w.routineName}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        }
      >

          <View style={styles.routineMeta}>
            <Text style={[styles.routineName, { color: tokens.textPrimary }]}>
              {activeTemplate?.name ? activeTemplate.name.split('(')[0].trim() : 'Push day'}
            </Text>
            <View style={styles.durationBox}>
              <Clock size={12} color={tokens.textSecondary} />
              <Text style={[styles.durationText, { color: tokens.textSecondary }]}>{Math.round(estimatedMinutes)} min</Text>
            </View>
          </View>

          <ScrollView style={styles.contentScroll} contentContainerStyle={styles.contentPadding}>
            {targetMuscles.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.muscleScroll}>
                {targetMuscles.map((tm) => (
                  <View
                    key={tm.muscle}
                    style={[styles.muscleCard, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
                  >
                    <View
                      style={[
                        styles.exerciseArtwork,
                        { backgroundColor: tokens.surface, borderColor: tokens.border },
                      ]}
                    >
                      <ExerciseThumbnail
                        name={tm.exercise?.name || tm.muscle}
                        images={tm.exercise?.images}
                        size={68}
                        imageStyle={styles.exerciseArtworkImage}
                      />
                    </View>

                    <Text style={[styles.muscleName, { color: tokens.textPrimary }]}>{tm.muscle}</Text>
                    <Text style={[styles.muscleMetric, { color: tokens.textSecondary }]}>
                      {tm.plannedSets} planned {tm.plannedSets === 1 ? 'set' : 'sets'}
                    </Text>
                    <Text style={[styles.muscleMetric, { color: tokens.textSecondary }]}>
                      {tm.recentSets} {tm.recentSets === 1 ? 'set' : 'sets'} · last 7 days
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.exerciseHeader}>
              <Text style={[styles.exerciseHeaderText, { color: tokens.textSecondary }]}>
                EXERCISES ({activeTemplate?.exercises.length || 0})
              </Text>
              <Pressable onPress={() => setIsExercisePickerOpen(true)} style={styles.addExBtn}>
                <Plus size={16} color={tokens.accent} />
                <Text style={[styles.addExBtnText, { color: tokens.accent }]}>Add</Text>
              </Pressable>
            </View>

            <View style={styles.exerciseList}>
              {activeTemplate?.exercises && activeTemplate.exercises.length > 0 ? (
                activeTemplate.exercises.map((te, index) => {
                  const ex = EXERCISE_BY_ID.get(te.exerciseId);
                  const history = exerciseHistory.get(te.exerciseId);
                  const recent = (history?.recent || [])
                    .filter((set) => set.type !== 'warmup' && set.completed !== false);
                  const previous = (history?.previous || [])
                    .filter((set) => set.type !== 'warmup' && set.completed !== false);
                  const recentVolume = sumVolumeKg(recent);
                  const previousVolume = sumVolumeKg(previous);
                  const compareReps = recentVolume === 0 && previousVolume === 0;
                  const currentMeasure = compareReps
                    ? recent.reduce((total, set) => total + set.reps, 0)
                    : recentVolume;
                  const previousMeasure = compareReps
                    ? previous.reduce((total, set) => total + set.reps, 0)
                    : previousVolume;
                  const trendPercent = previous.length > 0 && previousMeasure > 0
                    ? Math.round(((currentMeasure - previousMeasure) / previousMeasure) * 100)
                    : null;
                  const trendLabel = trendPercent === null
                    ? null
                    : `${trendPercent > 0 ? '+' : ''}${trendPercent}% ${compareReps ? 'reps' : 'volume'}`;
                  const lastSet = recent[0];
                  const lastPerformance = lastSet
                    ? lastSet.weightKg > 0
                      ? `Last: ${lastSet.reps} × ${weightUnit === 'lb'
                        ? Math.round(kgToLb(lastSet.weightKg) * 10) / 10
                        : lastSet.weightKg} ${weightUnit}`
                      : `Last: ${lastSet.reps} reps`
                    : 'No history yet';

                  return (
                    <View key={te.id || index} style={[styles.exerciseItem, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                      <ExerciseThumbnail
                        name={ex?.name || 'Exercise'}
                        images={ex?.images}
                        size={48}
                        style={styles.exerciseThumbnailFallback}
                        imageStyle={styles.exerciseThumbnail}
                      />
                      <View style={styles.exerciseItemLeft}>
                        <Text style={[styles.exerciseItemName, { color: tokens.textPrimary }]} numberOfLines={1}>
                          {ex?.name || 'Exercise'}
                        </Text>
                        <Text style={[styles.performanceText, { color: tokens.textSecondary }]} numberOfLines={1}>
                          {lastPerformance}
                        </Text>
                        {trendLabel !== null && (
                          <View style={[styles.overloadBadge, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                            {trendPercent === 0 ? (
                              <Minus size={10} color={tokens.textSecondary} />
                            ) : (trendPercent ?? 0) > 0 ? (
                              <ArrowUp size={10} color={tokens.success} />
                            ) : (
                              <ArrowDown size={10} color={tokens.destructive} />
                            )}
                            <Text style={[styles.overloadText, {
                              color: trendPercent === 0
                                ? tokens.textSecondary
                                : (trendPercent ?? 0) > 0 ? tokens.success : tokens.destructive,
                            }]}>
                              {trendLabel} vs last time
                            </Text>
                          </View>
                        )}
                      </View>

                      <View style={styles.exerciseItemRight}>
                        <Text style={[styles.setsCount, { color: tokens.textSecondary }]}>{te.plannedSets || 3} sets</Text>
                        <Pressable onPress={() => handleRemoveExercise(index)} style={styles.removeBtn}>
                          <Trash2 size={16} color={tokens.destructive} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              ) : (
                <Pressable
                  onPress={() => setIsExercisePickerOpen(true)}
                  style={[styles.emptyExercises, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
                >
                  <Dumbbell size={24} color={tokens.textSecondary} opacity={0.5} />
                  <Text style={[styles.emptyExercisesTitle, { color: tokens.textPrimary }]}>No exercises added yet</Text>
                  <Text style={[styles.emptyExercisesSub, { color: tokens.textSecondary }]}>Tap to choose exercises for today</Text>
                </Pressable>
              )}
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: tokens.border }]}>
            <Pressable onPress={handleStart} style={[styles.startBtn, { backgroundColor: tokens.textPrimary }]}>
              <Play size={16} color={tokens.surface} fill={tokens.surface} />
              <Text style={[styles.startBtnText, { color: tokens.surface }]}>Start workout</Text>
            </Pressable>
          </View>
      </BottomSheet>

        <ExercisePickerScreen
          isOpen={isExercisePickerOpen}
          onClose={() => setIsExercisePickerOpen(false)}
          title="Add to Workout"
          selectedExerciseIds={activeTemplate?.exercises.map((te) => te.exerciseId) || []}
          onSelectExercise={handleAddExercise}
        />
    </>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  dayPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  dayPickerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dropdownMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  dropdownItem: {
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: 42,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  dropdownItemText: {
    fontSize: 12,
    fontWeight: '800',
  },
  dropdownItemSub: {
    fontSize: 10,
    fontWeight: '600',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineMeta: {
    paddingHorizontal: 20,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  routineName: {
    fontSize: 14,
    fontWeight: '600',
  },
  durationBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  durationText: {
    fontSize: 12,
    fontWeight: '500',
  },
  contentScroll: {
    flex: 1,
    marginTop: 16,
  },
  contentPadding: {
    paddingBottom: 40,
  },
  muscleScroll: {
    paddingLeft: 20,
    marginBottom: 20,
  },
  muscleCard: {
    width: 164,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    marginRight: 12,
  },
  exerciseArtwork: {
    width: 76,
    height: 76,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    overflow: 'hidden',
    marginBottom: 8,
  },
  exerciseArtworkImage: {
    width: 68,
    height: 68,
  },
  muscleName: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 5,
  },
  muscleMetric: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  exerciseHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  addExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addExBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  exerciseList: {
    paddingHorizontal: 20,
    gap: 10,
  },
  exerciseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  exerciseItemLeft: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 3,
    marginHorizontal: 10,
  },
  exerciseThumbnailFallback: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  exerciseThumbnail: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  exerciseItemName: {
    fontSize: 14,
    fontWeight: '700',
    maxWidth: '100%',
  },
  performanceText: {
    fontSize: 10,
    fontWeight: '600',
  },
  overloadBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 2,
  },
  overloadText: {
    fontSize: 10,
    fontWeight: '800',
  },
  exerciseItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  setsCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  removeBtn: {
    padding: 2,
  },
  emptyExercises: {
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyExercisesTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  emptyExercisesSub: {
    fontSize: 11,
    marginTop: 2,
  },
  footer: {
    padding: 20,
    paddingBottom: 32,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingVertical: 16,
    borderRadius: 30,
    gap: 10,
  },
  startBtnText: {
    fontSize: 16,
    fontWeight: '800',
  },
});
