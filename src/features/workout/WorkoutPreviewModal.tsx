import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Dimensions } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { BottomSheet } from '../../components/ui/Modals';
import { WorkoutTemplate, Exercise } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import {
  Play,
  Clock,
  ChevronDown,
  ArrowUp,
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
  onStartWorkout: (template: WorkoutTemplate) => void;
}

interface MuscleVolumeStatus {
  muscle: string;
  name: string;
  addedSets: number;
  currentSets: number;
  optimalSets: number;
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

export const WorkoutPreviewModal: React.FC<WorkoutPreviewModalProps> = ({
  isOpen,
  onClose,
  initialTemplate,
  templates,
  onStartWorkout,
}) => {
  const { tokens } = useTheme();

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
    if (!activeTemplate || activeTemplate.exercises.length === 0) {
      return [
        { muscle: 'Front delts', name: 'Front delts', addedSets: 6, currentSets: 4, optimalSets: 18 },
        { muscle: 'Chest', name: 'Chest', addedSets: 6, currentSets: 6, optimalSets: 18 },
        { muscle: 'Side delts', name: 'Side delts', addedSets: 4, currentSets: 8, optimalSets: 18 },
      ];
    }

    const muscleSetsMap: Record<string, { sets: number; exercise: Exercise }> = {};

    activeTemplate.exercises.forEach((te) => {
      const ex = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
      if (!ex) return;
      const primary = ex.primaryMuscle;
      const sets = te.plannedSets || 3;
      const primaryEntry = muscleSetsMap[primary];
      muscleSetsMap[primary] = {
        sets: (primaryEntry?.sets || 0) + sets,
        // Keep the first planned movement as the card artwork so the preview
        // represents the actual workout, rather than a generic muscle SVG.
        exercise: primaryEntry?.exercise || ex,
      };

      ex.secondaryMuscles.forEach((sm: string) => {
        const secondaryEntry = muscleSetsMap[sm];
        muscleSetsMap[sm] = {
          sets: (secondaryEntry?.sets || 0) + Math.ceil(sets * 0.5),
          exercise: secondaryEntry?.exercise || ex,
        };
      });
    });

    const results: MuscleVolumeStatus[] = [];
    const entries = Object.entries(muscleSetsMap).sort((a, b) => b[1].sets - a[1].sets);

    entries.slice(0, 4).forEach(([muscle, entry]) => {
      let displayName = muscle;
      if (muscle.toLowerCase() === 'shoulders') {
        displayName = 'Front delts';
      }
      results.push({
        muscle: displayName,
        name: displayName,
        addedSets: entry.sets,
        currentSets: 4,
        optimalSets: 18,
        exercise: entry.exercise,
      });
    });

    if (results.length === 1) {
      results.push({
        muscle: 'Side delts',
        name: 'Side delts',
        addedSets: 4,
        currentSets: 6,
        optimalSets: 18,
      });
    }

    return results;
  }, [activeTemplate]);

  const progressiveOverloadHints = useMemo(() => {
    return {
      ex_bb_bench: '↑ 2.5 kg',
      ex_incline_db_bench: '↑ 1.0 kg',
      ex_overhead_press: '↑ 2.5 kg',
      ex_db_lateral_raise: '↑ 1.0 kg',
      ex_bb_squat: '↑ 5.0 kg',
      ex_bb_deadlift: '↑ 5.0 kg',
      ex_rdl: '↑ 2.5 kg',
      ex_pull_up: '↑ 1 rep',
      ex_bb_bent_row: '↑ 2.5 kg',
    };
  }, []);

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
            <View style={styles.headerLeft}>
              <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>Today's workout</Text>
              <Pressable
                onPress={() => setIsDayDropdownOpen(!isDayDropdownOpen)}
                style={[styles.dayPicker, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
              >
                <Text style={[styles.dayPickerText, { color: tokens.textSecondary }]}>{selectedDay}</Text>
                <ChevronDown size={14} color={tokens.textSecondary} />
              </Pressable>

              {isDayDropdownOpen && (
                <View style={[styles.dropdownMenu, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                  {WEEKDAYS.map((w) => (
                    <Pressable
                      key={w.day}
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
                        { backgroundColor: selectedDay === w.day ? tokens.surfaceElevated : 'transparent' }
                      ]}
                    >
                      <Text style={[styles.dropdownItemText, { color: selectedDay === w.day ? tokens.accent : tokens.textPrimary }]}>
                        {w.day}
                      </Text>
                      <Text style={[styles.dropdownItemSub, { color: tokens.textSecondary }]}>{w.routineName}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: tokens.surfaceElevated }]}>
              <X size={20} color={tokens.textSecondary} />
            </Pressable>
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
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.muscleScroll}>
              {targetMuscles.map((tm, idx) => {
                const totalDots = 18;
                const filledDots = Math.min(tm.currentSets, totalDots);
                const addingDots = Math.min(tm.addedSets, totalDots - filledDots);

                return (
                  <View
                    key={tm.muscle + idx}
                    style={[styles.muscleCard, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
                  >
                    <View
                      style={[
                        styles.exerciseArtwork,
                        { backgroundColor: tokens.surface, borderColor: tokens.border },
                      ]}
                    >
                      <ExerciseThumbnail
                        name={tm.exercise?.name || tm.name}
                        images={tm.exercise?.images}
                        size={68}
                        imageStyle={styles.exerciseArtworkImage}
                      />
                    </View>

                    <Text style={[styles.muscleName, { color: tokens.textPrimary }]}>{tm.name}</Text>
                    <View style={styles.muscleStatus}>
                      <View style={[styles.arrowCircle, { backgroundColor: tokens.border }]}>
                        <ArrowUp size={10} color={tokens.textPrimary} />
                      </View>
                      <Text style={[styles.muscleStatusText, { color: tokens.textSecondary }]}>Growing</Text>
                    </View>

                    <View style={styles.dotsContainer}>
                      <View style={styles.dotsRow}>
                        {Array.from({ length: totalDots }).map((_, dIdx) => (
                          <View
                            key={dIdx}
                            style={[
                              styles.dot,
                              {
                                backgroundColor: dIdx < filledDots + addingDots && dIdx >= filledDots
                                  ? tokens.accent
                                  : dIdx < filledDots
                                  ? tokens.textPrimary
                                  : tokens.border,
                              }
                            ]}
                          />
                        ))}
                      </View>
                      <View style={styles.dotLabels}>
                        <Text style={[styles.dotLabel, { color: tokens.textSecondary }]}>0</Text>
                        <Text style={[styles.dotLabel, { color: tokens.accent }]}>+{tm.addedSets}</Text>
                        <Text style={[styles.dotLabel, { color: tokens.textSecondary }]}>{tm.optimalSets}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </ScrollView>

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
                  const ex = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
                  const overloadHint = progressiveOverloadHints[te.exerciseId as keyof typeof progressiveOverloadHints] || (index === 0 ? '2.5 kg' : null);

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
                        {overloadHint && (
                          <View style={[styles.overloadBadge, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1 }]}>
                            <ArrowUp size={10} color={tokens.textSecondary} />
                            <Text style={[styles.overloadText, { color: tokens.textSecondary }]}>{overloadHint}</Text>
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    zIndex: 100,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    zIndex: 100,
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
    position: 'absolute',
    top: 40,
    left: 0,
    width: 180,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 4,
    zIndex: 100,
    elevation: 10,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  dropdownItemText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dropdownItemSub: {
    fontSize: 10,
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
    marginBottom: 24,
  },
  muscleCard: {
    width: 148,
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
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
  },
  muscleStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  arrowCircle: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muscleStatusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dotsContainer: {
    marginTop: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 2,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  dotLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  dotLabel: {
    fontSize: 10,
    fontWeight: '600',
    fontFamily: 'monospace',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    maxWidth: '60%',
  },
  overloadBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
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
