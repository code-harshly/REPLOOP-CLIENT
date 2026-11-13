import React, { useMemo, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowLeft, Check, Dumbbell, Play, X } from 'lucide-react-native';
import { BottomSheet } from '../../components/ui/Modals';
import { useTheme } from '../../theme/tokens';
import { Exercise, WorkoutTemplate } from '../../types';
import { generateId } from '../../db/localDb';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { ExerciseThumbnail } from './ExerciseThumbnail';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const MUSCLE_CHOICES = [
  'Chest',
  'Back',
  'Shoulders',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Biceps',
  'Triceps',
  'Core',
  'Calves',
];

const RECOMMENDED_EXERCISE_IDS: Record<string, string[]> = {
  Chest: ['ex_bb_bench', 'ex_incline_db_bench', 'ex_chest_press_machine', 'ex_db_fly', 'ex_pushups'],
  Back: ['ex_pull_up', 'ex_bb_bent_row', 'ex_lat_pulldown', 'ex_seated_cable_row', 'ex_face_pull'],
  Shoulders: ['ex_overhead_press', 'ex_db_lateral_raise', 'ex_seated_db_press', 'ex_reverse_pec_deck', 'ex_db_front_raise'],
  Quads: ['ex_bb_squat', 'ex_leg_press', 'ex_bulgarian_split_squat', 'ex_leg_extension', 'ex_front_squat'],
  Hamstrings: ['ex_rdl', 'ex_lying_leg_curl', 'ex_seated_leg_curl', 'ex_db_rdl'],
  Glutes: ['ex_barbell_hip_thrust', 'ex_bulgarian_split_squat', 'ex_rdl', 'ex_glute_kickback', 'ex_walking_lunges'],
  Biceps: ['ex_bb_bicep_curl', 'ex_db_bicep_curl', 'ex_db_hammer_curl', 'ex_preacher_curl', 'ex_cable_bicep_curl'],
  Triceps: ['ex_close_grip_bench', 'ex_tricep_rope_pushdown', 'ex_skull_crushers', 'ex_overhead_db_tricep_ext', 'ex_straight_bar_pushdown'],
  Core: ['ex_ab_wheel_rollout', 'ex_hanging_leg_raise', 'ex_cable_woodchopper'],
  Calves: ['ex_standing_calf_raise', 'ex_seated_calf_raise'],
};

const FULL_BODY_ORDER = ['ex_bb_squat', 'ex_bb_bench', 'ex_bb_deadlift', 'ex_overhead_press', 'ex_bb_bent_row', 'ex_ab_wheel_rollout'];
const exerciseById = new Map(EXERCISE_LIBRARY.map((exercise) => [exercise.id, exercise]));
const QUICK_WORKOUT_MUSCLE_OPTIONS = [
  ...MUSCLE_CHOICES.filter((muscle) => EXERCISE_LIBRARY.some((exercise) => exercise.primaryMuscle === muscle)),
  'Full Body',
];

export function getQuickWorkoutExercises(muscle: string): Exercise[] {
  if (muscle === 'Full Body') {
    return FULL_BODY_ORDER
      .map((id) => exerciseById.get(id))
      .filter((exercise): exercise is Exercise => Boolean(exercise));
  }

  const available = EXERCISE_LIBRARY.filter((exercise) => exercise.primaryMuscle === muscle);
  const availableIds = new Set(available.map((exercise) => exercise.id));
  const preferred = (RECOMMENDED_EXERCISE_IDS[muscle] ?? [])
    .filter((id) => availableIds.has(id))
    .map((id) => exerciseById.get(id))
    .filter((exercise): exercise is Exercise => Boolean(exercise));
  const preferredIds = new Set(preferred.map((exercise) => exercise.id));
  return [...preferred, ...available.filter((exercise) => !preferredIds.has(exercise.id))].slice(0, 5);
}

export function createQuickWorkoutTemplate(muscle: string, userId: string, now = new Date().toISOString()): WorkoutTemplate {
  const id = generateId();
  return {
    id,
    userId,
    name: `${muscle} Workout`,
    notes: 'Suggested workout started from Quick Start.',
    sortOrder: 0,
    exercises: getQuickWorkoutExercises(muscle).map((exercise, index) => ({
      id: `${id}_${exercise.id}`,
      templateId: id,
      exerciseId: exercise.id,
      plannedSets: 3,
      plannedReps: 8,
      sortOrder: index,
    })),
    createdAt: now,
    updatedAt: now,
  };
}

interface QuickWorkoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onStartWorkout: (template: WorkoutTemplate) => void;
}

export const QuickWorkoutModal: React.FC<QuickWorkoutModalProps> = ({
  isOpen,
  onClose,
  userId,
  onStartWorkout,
}) => {
  const { tokens } = useTheme();
  const [selectedMuscle, setSelectedMuscle] = useState<string | null>(null);
  const recommendations = useMemo(
    () => selectedMuscle ? getQuickWorkoutExercises(selectedMuscle) : [],
    [selectedMuscle]
  );
  const featuredExercises = useMemo(
    () => new Map(QUICK_WORKOUT_MUSCLE_OPTIONS.map((muscle) => [muscle, getQuickWorkoutExercises(muscle)[0]])),
    []
  );

  const handleClose = () => {
    setSelectedMuscle(null);
    onClose();
  };

  const handleStart = () => {
    if (!selectedMuscle || recommendations.length === 0) return;
    onStartWorkout(createQuickWorkoutTemplate(selectedMuscle, userId));
    handleClose();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={handleClose}
      maxHeight={Math.round(SCREEN_HEIGHT * 0.88)}
      scroll={false}
      header={
        <View style={[styles.header, { borderBottomColor: tokens.border }]}>
          {selectedMuscle ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose a different muscle"
              onPress={() => setSelectedMuscle(null)}
              style={styles.headerButton}
            >
              <ArrowLeft size={21} color={tokens.textSecondary} />
            </Pressable>
          ) : (
            <View style={styles.headerIcon}>
              <Dumbbell size={20} color={tokens.accent} />
            </View>
          )}
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>
              {selectedMuscle ? `${selectedMuscle} workout` : 'Quick Start'}
            </Text>
            <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
              {selectedMuscle ? 'A workout picked for your target' : 'What would you like to train today?'}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close quick start" onPress={handleClose} style={styles.headerButton}>
            <X size={21} color={tokens.textSecondary} />
          </Pressable>
        </View>
      }
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {!selectedMuscle ? (
          <>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Choose a muscle group</Text>
            <Text style={[styles.helperText, { color: tokens.textSecondary }]}>
              We’ll suggest a balanced workout using exercises for that area.
            </Text>
            <View style={styles.muscleGrid}>
              {QUICK_WORKOUT_MUSCLE_OPTIONS.map((muscle) => {
                const featuredExercise = featuredExercises.get(muscle);
                return (
                <Pressable
                  key={muscle}
                  accessibilityRole="button"
                  accessibilityLabel={`Choose ${muscle}`}
                  onPress={() => setSelectedMuscle(muscle)}
                  style={({ pressed }) => [
                    styles.muscleCard,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  {featuredExercise && (
                    <ExerciseThumbnail
                      name={featuredExercise.name}
                      images={featuredExercise.images}
                      size={150}
                      contentFit="cover"
                      style={styles.muscleCardArtFallback}
                      imageStyle={[
                        styles.muscleCardArt,
                        { backgroundColor: tokens.surfaceElevated },
                      ]}
                    />
                  )}
                  <View style={styles.muscleCardLabel}>
                    <Text style={[styles.muscleName, { color: tokens.textPrimary }]}>{muscle}</Text>
                    <Text style={[styles.muscleCardHint, { color: tokens.textSecondary }]}>
                      View workout
                    </Text>
                  </View>
                </Pressable>
                );
              })}
            </View>
          </>
        ) : (
          <>
            <View style={[styles.recommendationBanner, { backgroundColor: tokens.surfaceElevated }]}>
              <Check size={17} color={tokens.accent} />
              <Text style={[styles.recommendationText, { color: tokens.textSecondary }]}>
                Recommended for {selectedMuscle.toLowerCase()} · 3 sets × 8 reps each
              </Text>
            </View>
            <View style={styles.exerciseList}>
              {recommendations.map((exercise, index) => (
                <View
                  key={exercise.id}
                  style={[styles.exerciseRow, { borderBottomColor: tokens.border }]}
                >
                  <Text style={[styles.exerciseNumber, { color: tokens.accent }]}>{index + 1}</Text>
                  <ExerciseThumbnail name={exercise.name} images={exercise.images} size={52} />
                  <View style={styles.exerciseInfo}>
                    <Text numberOfLines={2} style={[styles.exerciseName, { color: tokens.textPrimary }]}>
                      {exercise.name}
                    </Text>
                    <Text style={[styles.exerciseMeta, { color: tokens.textSecondary }]}>
                      {exercise.equipment} · 3 sets × 8 reps
                    </Text>
                  </View>
                </View>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start Workout"
              onPress={handleStart}
              style={({ pressed }) => [
                styles.startButton,
                { backgroundColor: tokens.accent, opacity: pressed ? 0.82 : 1 },
              ]}
            >
              <Play size={17} color={tokens.onAccent} fill={tokens.onAccent} />
              <Text style={[styles.startButtonText, { color: tokens.onAccent }]}>Start Workout</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
  },
  headerButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    paddingHorizontal: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 18,
    paddingBottom: 28,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
    marginBottom: 18,
  },
  muscleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  muscleCard: {
    width: '48%',
    overflow: 'hidden',
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  muscleCardArt: {
    width: '100%',
    height: 160,
    borderRadius: 12,
  },
  muscleCardArtFallback: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muscleCardLabel: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 3,
  },
  muscleName: {
    fontSize: 14,
    fontWeight: '700',
  },
  muscleCardHint: {
    fontSize: 11,
  },
  recommendationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
  },
  recommendationText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  exerciseList: {
    marginBottom: 16,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    minHeight: 76,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  exerciseNumber: {
    width: 18,
    fontSize: 13,
    fontWeight: '800',
  },
  exerciseInfo: {
    flex: 1,
    gap: 4,
  },
  exerciseName: {
    fontSize: 13,
    fontWeight: '700',
  },
  exerciseMeta: {
    fontSize: 11,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    minHeight: 50,
    borderRadius: 14,
  },
  startButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
