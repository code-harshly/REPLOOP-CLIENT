import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ScrollView,
  Keyboard,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/tokens';
import { SPACING } from '../../theme/spacing';
import { Exercise } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { Search, X, Check, Plus, Dumbbell, Info, ChevronLeft } from 'lucide-react-native';

const REPDB_IMAGE_BASE = 'https://exercise-dataset.com/';

function repdbImageUri(path: string): string {
  return `${REPDB_IMAGE_BASE}${path.replace(/^\/+/, '')}`;
}

interface ExercisePickerScreenProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectExercise: (exercise: Exercise) => void;
  selectedExerciseIds?: string[];
  title?: string;
}

export const ExercisePickerScreen: React.FC<ExercisePickerScreenProps> = ({
  isOpen,
  onClose,
  onSelectExercise,
  selectedExerciseIds = [],
  title = 'Add Exercise',
}) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [detailsExercise, setDetailsExercise] = useState<Exercise | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchingMuscle = useMemo(
    () => EXERCISE_LIBRARY.find((exercise) => exercise.primaryMuscle.toLowerCase() === normalizedQuery)?.primaryMuscle,
    [normalizedQuery]
  );
  const filteredExercises = useMemo(() => {
    if (!normalizedQuery) return [];
    return EXERCISE_LIBRARY
      .filter((exercise) =>
        exercise.name.toLowerCase().includes(normalizedQuery) ||
        exercise.primaryMuscle.toLowerCase().includes(normalizedQuery) ||
        exercise.equipment.toLowerCase().includes(normalizedQuery) ||
        exercise.secondaryMuscles.some((muscle) => muscle.toLowerCase().includes(normalizedQuery))
      )
      .sort((left, right) => {
        if (!matchingMuscle) return 0;
        return Number(right.primaryMuscle === matchingMuscle) - Number(left.primaryMuscle === matchingMuscle);
      });
  }, [matchingMuscle, normalizedQuery]);

  // Cap rendered rows — even a broad query mounts dozens, never hundreds.
  const MAX_VISIBLE_RESULTS = 40;
  const hasActiveSearch = searchQuery.trim() !== '';
  const suggestedExercises = useMemo(() => {
    const suggestionIds = [
      'ex_bb_bench',
      'ex_incline_db_bench',
      'ex_pec_deck',
      'ex_bb_bent_row',
      'ex_bb_squat',
      'ex_bb_deadlift',
      'ex_overhead_press',
      'ex_lat_pulldown',
    ];
    return suggestionIds
      .map((id) => EXERCISE_LIBRARY.find((exercise) => exercise.id === id))
      .filter((exercise): exercise is Exercise => Boolean(
        exercise && (exercise.images?.main || exercise.images?.start || exercise.images?.peak)
      ));
  }, []);
  const visibleExercises = hasActiveSearch
    ? matchingMuscle
      ? filteredExercises
      : filteredExercises.slice(0, MAX_VISIBLE_RESULTS)
    : suggestedExercises;

  const resetPicker = () => {
    setSearchQuery('');
    setJustAddedId(null);
    setDetailsExercise(null);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    resetPicker();
    onClose();
  };

  const handleExerciseClick = (exercise: Exercise) => {
    onSelectExercise(exercise);
    setJustAddedId(exercise.id);
    setTimeout(() => {
      setJustAddedId((prev) => (prev === exercise.id ? null : prev));
    }, 1500);
  };

  useEffect(() => {
    if (!isOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (detailsExercise) {
        setDetailsExercise(null);
        return true;
      }
      handleClose();
      return true;
    });
    return () => subscription.remove();
  }, [detailsExercise, isOpen]);

  if (!isOpen) return null;

  return (
    <KeyboardAvoidingView
      testID="exercise-picker-screen"
      style={[styles.screen, { backgroundColor: tokens.bg, paddingBottom: insets.bottom }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {detailsExercise ? (
          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <Pressable
              onPress={() => setDetailsExercise(null)}
              accessibilityRole="button"
              accessibilityLabel="Back to exercises"
              style={styles.closeBtn}
            >
              <ChevronLeft size={22} color={tokens.textSecondary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.headerTitle, { color: tokens.textPrimary }]}>
                {detailsExercise.name}
              </Text>
              <Text style={[styles.headerSubtitle, { color: tokens.textSecondary }]}>
                {detailsExercise.primaryMuscle} · {detailsExercise.equipment}
              </Text>
            </View>
            <Pressable onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close exercise details">
              <X size={22} color={tokens.textSecondary} />
            </Pressable>
          </View>
        ) : (
          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <Pressable onPress={handleClose} accessibilityRole="button" accessibilityLabel="Back to workout" style={styles.closeBtn}>
              <ChevronLeft size={22} color={tokens.textSecondary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>{title}</Text>
              <Text style={[styles.headerSubtitle, { color: tokens.textSecondary }]}>
                {hasActiveSearch
                  ? (
                      filteredExercises.length > visibleExercises.length
                        ? `Showing ${visibleExercises.length} of ${filteredExercises.length}`
                        : `${filteredExercises.length} found`
                    )
                  : `${EXERCISE_LIBRARY.length} exercises to browse`}
                {selectedExerciseIds.length > 0 && ` • ${selectedExerciseIds.length} added`}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                onPress={handleClose}
                style={[styles.doneHeaderBtn, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
              >
                <Text style={[styles.doneHeaderBtnText, { color: tokens.textPrimary }]}>Done</Text>
              </Pressable>
            </View>
          </View>
        )}
      <View style={styles.content}>
          {detailsExercise ? (
            <ExerciseDetailsContent
              exercise={detailsExercise}
              alreadyAdded={selectedExerciseIds.includes(detailsExercise.id)}
              justAdded={justAddedId === detailsExercise.id}
              onAdd={() => handleExerciseClick(detailsExercise)}
            />
          ) : (
            <>
          <View testID="exercise-search-container" style={[styles.searchContainer, { backgroundColor: tokens.surfaceElevated }]}>
            <View style={[styles.searchBox, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
              <Search size={18} color={tokens.textSecondary} style={styles.searchIcon} />
              <TextInput
                placeholder="Search exercises..."
                placeholderTextColor={tokens.textDisabled}
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
                onSubmitEditing={() => Keyboard.dismiss()}
                style={[styles.searchInput, { color: tokens.textPrimary }]}
              />
              {searchQuery !== '' && (
                <Pressable onPress={() => setSearchQuery('')}>
                  <X size={16} color={tokens.textSecondary} />
                </Pressable>
              )}
            </View>
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          >
            {hasActiveSearch && filteredExercises.length === 0 ? (
              <View style={styles.emptyState}>
                <Dumbbell size={48} color={tokens.textSecondary} opacity={0.3} style={styles.emptyIcon} />
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>No exercises found</Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  Try a different exercise name or muscle
                </Text>
              </View>
            ) : (
              <>
              {!hasActiveSearch && (
                <View testID="exercise-suggestions-heading" style={styles.suggestionsHeading}>
                  <Text style={[styles.suggestionsTitle, { color: tokens.textPrimary }]}>Popular exercises</Text>
                  <Text style={[styles.suggestionsSubtitle, { color: tokens.textSecondary }]}>
                    Start with a suggestion or search the full library
                  </Text>
                </View>
              )}
              <View testID="exercise-result-grid" style={styles.exerciseGrid}>
                {visibleExercises.map((ex) => {
                  const isAlreadyAdded = selectedExerciseIds.includes(ex.id);
                  const isJustAdded = justAddedId === ex.id;

                  return (
                    <View
                      key={ex.id}
                      testID={`exercise-result-card-${ex.id}`}
                      style={[
                        styles.exerciseCard,
                        {
                          backgroundColor: isJustAdded ? tokens.surfaceElevated : tokens.surface,
                          borderColor: isJustAdded ? tokens.success : tokens.border,
                        },
                      ]}
                    >
                      <Pressable
                        onPress={() => setDetailsExercise(ex)}
                        accessibilityRole="button"
                        accessibilityLabel={`View details for ${ex.name}`}
                        style={styles.exerciseCardDetails}
                      >
                        <ExerciseThumbnail
                          name={ex.name}
                          images={ex.images}
                          size={84}
                          style={styles.resultThumbnailFallback}
                          imageStyle={styles.resultThumbnail}
                        />
                        <View style={styles.exerciseText}>
                          <Text numberOfLines={2} style={[styles.exerciseName, { color: tokens.textPrimary }]}>{ex.name}</Text>
                          <Text numberOfLines={1} style={[styles.exerciseSub, { color: tokens.textSecondary }]}>
                            {ex.primaryMuscle} • {ex.equipment}
                          </Text>
                          <View style={styles.viewDetailsHint}>
                            <Info size={12} color={tokens.accent} />
                            <Text style={[styles.viewDetailsText, { color: tokens.accent }]}>View details</Text>
                          </View>
                        </View>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={isAlreadyAdded ? `Add another ${ex.name}` : `Add ${ex.name}`}
                        onPress={() => handleExerciseClick(ex)}
                        style={({ pressed }) => [
                          styles.cardAddButton,
                          {
                            backgroundColor: isJustAdded ? tokens.success : tokens.accent,
                            opacity: pressed ? 0.78 : 1,
                          },
                        ]}
                      >
                        {isJustAdded ? (
                          <Check size={15} color={tokens.onAccent} />
                        ) : (
                          <Plus size={15} color={tokens.onAccent} />
                        )}
                        <Text style={[styles.cardAddText, { color: tokens.onAccent }]}>
                          {isJustAdded ? 'Added' : isAlreadyAdded ? 'Add again' : 'Add'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              {hasActiveSearch && filteredExercises.length > visibleExercises.length && (
                <Text style={[styles.truncatedHint, { color: tokens.textSecondary }]}>
                  Showing first {visibleExercises.length} of {filteredExercises.length} — keep typing to narrow
                </Text>
              )}
              </>
            )}
          </ScrollView>
            </>
          )}
      </View>
    </KeyboardAvoidingView>
  );
};

const ExerciseDetailsContent: React.FC<{
  exercise: Exercise;
  alreadyAdded: boolean;
  justAdded: boolean;
  onAdd: () => void;
}> = ({ exercise, alreadyAdded, justAdded, onAdd }) => {
  const { tokens } = useTheme();
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const poses = exercise.images?.main
    ? [{ label: 'Illustration', path: exercise.images.main }]
    : [
        ...(exercise.images?.start ? [{ label: 'Start', path: exercise.images.start }] : []),
        ...(exercise.images?.peak ? [{ label: 'Finish', path: exercise.images.peak }] : []),
      ];
  const availablePoses = poses.filter((pose) => !failedImages.includes(pose.path));

  return (
    <View style={styles.detailsContainer}>
      <ScrollView
        testID="exercise-details-scroll"
        style={styles.detailsScroll}
        contentContainerStyle={styles.detailsContent}
        showsVerticalScrollIndicator={false}
      >
      {availablePoses.length > 0 ? (
        <View style={styles.poseRow}>
          {availablePoses.map((pose) => (
            <View
              key={pose.path}
              style={[
                styles.poseCard,
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
              ]}
            >
              <Image
                source={{ uri: repdbImageUri(pose.path) }}
                cachePolicy="disk"
                contentFit="contain"
                style={styles.poseImage}
                onError={() => setFailedImages((previous) => [...previous, pose.path])}
                accessibilityLabel={`${exercise.name} ${pose.label.toLowerCase()} illustration`}
              />
              <Text style={[styles.poseLabel, { color: tokens.textSecondary }]}>{pose.label}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.fallbackThumbnail, { backgroundColor: tokens.surfaceElevated }]}>
          <ExerciseThumbnail name={exercise.name} size={88} />
          <Text style={[styles.fallbackText, { color: tokens.textSecondary }]}>
            Exercise reference
          </Text>
        </View>
      )}

      {exercise.description ? (
        <Text style={[styles.detailsDescription, { color: tokens.textSecondary }]}>
          {exercise.description}
        </Text>
      ) : null}

      <View testID="exercise-details-meta" style={[styles.detailsMeta, { borderColor: tokens.border, backgroundColor: tokens.surfaceElevated }]}>
        <Text style={[styles.detailsMetaText, { color: tokens.textPrimary }]}>
          Target: {exercise.primaryMuscle}
          {exercise.secondaryMuscles.length > 0 ? ` · ${exercise.secondaryMuscles.join(', ')}` : ''}
        </Text>
        <Text style={[styles.detailsMetaText, { color: tokens.textPrimary }]}>
          Equipment: {exercise.equipment}
          {exercise.difficulty ? ` · ${exercise.difficulty}` : ''}
        </Text>
      </View>

      {exercise.instructions && exercise.instructions.length > 0 && (
        <View testID="exercise-details-instructions" style={styles.instructionSection}>
          <Text style={[styles.detailsSectionTitle, { color: tokens.textPrimary }]}>How to do it</Text>
          {exercise.instructions.map((instruction, index) => (
            <View key={`${index}-${instruction}`} style={styles.instructionRow}>
              <Text style={[styles.instructionNumber, { color: tokens.accent }]}>{index + 1}.</Text>
              <Text style={[styles.instructionText, { color: tokens.textSecondary }]}>{instruction}</Text>
            </View>
          ))}
        </View>
      )}

      {exercise.tips && exercise.tips.length > 0 && (
        <View testID="exercise-details-tips" style={[styles.tipsCard, { backgroundColor: tokens.surfaceElevated }]}>
          <Text style={[styles.detailsSectionTitle, { color: tokens.textPrimary }]}>Form tips</Text>
          {exercise.tips.map((tip, index) => (
            <Text key={`${index}-${tip}`} style={[styles.instructionText, { color: tokens.textSecondary }]}>
              · {tip}
            </Text>
          ))}
        </View>
      )}

      <Text style={[styles.repdbCredit, { color: tokens.textDisabled }]}>
        Exercise data and illustrations by RepDB.
      </Text>
      </ScrollView>
      <View
        testID="exercise-details-footer"
        style={[styles.detailsFooter, { backgroundColor: tokens.bg, borderTopColor: tokens.border }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add exercise to workout"
          onPress={onAdd}
          style={[styles.addExerciseButton, { backgroundColor: tokens.accent }]}
        >
          <Text style={[styles.addExerciseButtonText, { color: tokens.onAccent }]}>
            {justAdded ? 'Added to workout' : alreadyAdded ? 'Add another set of this exercise' : 'Add exercise to workout'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    left: -SPACING.screenPadding,
    right: -SPACING.screenPadding,
    minWidth: 0,
    boxSizing: 'border-box',
    zIndex: 60,
  },
  content: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    minWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  doneHeaderBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  doneHeaderBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  searchContainer: {
    minWidth: 0,
    marginHorizontal: 16,
    paddingVertical: 12,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    fontSize: 14,
    fontWeight: '500',
  },
  listScroll: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  listContent: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    paddingBottom: 24,
  },
  suggestionsHeading: {
    marginHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 4,
    gap: 4,
    alignSelf: 'stretch',
    minWidth: 0,
  },
  suggestionsTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  suggestionsSubtitle: {
    fontSize: 12,
  },
  truncatedHint: {
    fontSize: 11,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  emptyState: {
    padding: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIcon: {
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
  },
  exerciseGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  exerciseCard: {
    width: '48%',
    maxWidth: '48%',
    minWidth: 0,
    boxSizing: 'border-box',
    marginBottom: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  exerciseCardDetails: {
    width: '100%',
    minWidth: 0,
    gap: 10,
  },
  resultThumbnail: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  resultThumbnailFallback: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  exerciseText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  exerciseName: {
    fontSize: 14,
    fontWeight: '700',
  },
  exerciseSub: {
    fontSize: 11,
  },
  viewDetailsHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  viewDetailsText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 11,
  },
  cardAddText: {
    fontSize: 12,
    fontWeight: '800',
  },
  detailsScroll: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  detailsContainer: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  detailsContent: {
    alignSelf: 'stretch',
    minWidth: 0,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 16,
    gap: 16,
  },
  detailsFooter: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  poseRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    minWidth: 0,
    alignSelf: 'stretch',
  },
  poseCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  poseImage: {
    width: '100%',
    height: 190,
  },
  poseLabel: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    paddingVertical: 8,
  },
  fallbackThumbnail: {
    minHeight: 150,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
  fallbackText: {
    fontSize: 12,
    textAlign: 'center',
  },
  detailsDescription: {
    alignSelf: 'stretch',
    minWidth: 0,
    fontSize: 14,
    lineHeight: 21,
  },
  detailsMeta: {
    alignSelf: 'stretch',
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  detailsMetaText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  instructionSection: {
    alignSelf: 'stretch',
    minWidth: 0,
    gap: 10,
  },
  detailsSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  instructionRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  instructionNumber: {
    fontSize: 13,
    fontWeight: '800',
  },
  instructionText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 19,
  },
  tipsCard: {
    alignSelf: 'stretch',
    minWidth: 0,
    padding: 14,
    borderRadius: 14,
    gap: 8,
  },
  addExerciseButton: {
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  addExerciseButtonText: {
    fontWeight: '800',
    fontSize: 14,
    textAlign: 'center',
  },
  repdbCredit: {
    fontSize: 11,
    textAlign: 'center',
  },
  justAddedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  justAddedText: {
    fontSize: 12,
    fontWeight: '800',
  },
  addedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  addedText: {
    fontSize: 11,
    fontWeight: '700',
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
});
