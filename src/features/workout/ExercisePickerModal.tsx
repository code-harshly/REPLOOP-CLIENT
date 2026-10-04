import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, Dimensions, Keyboard } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { BottomSheet } from '../../components/ui/Modals';
import { Exercise } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { Search, X, Check, Plus, Dumbbell } from 'lucide-react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ExercisePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectExercise: (exercise: Exercise) => void;
  selectedExerciseIds?: string[];
  title?: string;
}

export const ExercisePickerModal: React.FC<ExercisePickerModalProps> = ({
  isOpen,
  onClose,
  onSelectExercise,
  selectedExerciseIds = [],
  title = 'Add Exercise',
}) => {
  const { tokens } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string>('All');
  const [selectedEquipment, setSelectedEquipment] = useState<string>('All');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  // While the keyboard is open the sheet shrinks — hide the chip rows so the
  // result list keeps a usable height. Text search already matches muscles
  // and equipment, so nothing is lost; chips return on dismiss.
  const [searchFocused, setSearchFocused] = useState(false);

  const muscleList = ['All', 'Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Biceps', 'Triceps', 'Core'];
  const equipmentList = ['All', 'Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight'];

  const filteredExercises = useMemo(() => {
    return EXERCISE_LIBRARY.filter((ex) => {
      const matchSearch =
        searchQuery.trim() === '' ||
        ex.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.primaryMuscle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.equipment.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.secondaryMuscles.some((m) => m.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchMuscle = selectedMuscle === 'All' || ex.primaryMuscle === selectedMuscle;
      const matchEquip = selectedEquipment === 'All' || ex.equipment === selectedEquipment;

      return matchSearch && matchMuscle && matchEquip;
    });
  }, [searchQuery, selectedMuscle, selectedEquipment]);

  // Lag guard: the full 129-row library (SVG thumbnails included) only
  // mounts once the athlete actually searches or picks a filter chip.
  const hasActiveFilter =
    searchQuery.trim() !== '' || selectedMuscle !== 'All' || selectedEquipment !== 'All';

  // Cap rendered rows — even a broad query mounts dozens, never hundreds.
  const MAX_VISIBLE_RESULTS = 40;
  const visibleExercises = filteredExercises.slice(0, MAX_VISIBLE_RESULTS);

  const resetPicker = () => {
    setSearchQuery('');
    setSelectedMuscle('All');
    setSelectedEquipment('All');
    setJustAddedId(null);
    setSearchFocused(false);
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

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      maxHeight={Math.round(SCREEN_HEIGHT * 0.88)}
      scroll={false}
      sideMargin={12}
      header={
          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <View>
              <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>{title}</Text>
              <Text style={[styles.headerSubtitle, { color: tokens.textSecondary }]}>
                {!hasActiveFilter
                  ? `${EXERCISE_LIBRARY.length} exercises — search to browse`
                  : filteredExercises.length > visibleExercises.length
                    ? `Showing ${visibleExercises.length} of ${filteredExercises.length}`
                    : `${filteredExercises.length} found`}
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
              <Pressable onPress={handleClose} style={styles.closeBtn}>
                <X size={22} color={tokens.textSecondary} />
              </Pressable>
            </View>
          </View>
        }
      >

          {/* Search & Filters */}
          <View style={[styles.filtersContainer, { backgroundColor: tokens.surfaceElevated, borderBottomColor: tokens.border }]}>
            <View style={[styles.searchBox, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
              <Search size={18} color={tokens.textSecondary} style={styles.searchIcon} />
              <TextInput
                placeholder="Search exercises..."
                placeholderTextColor={tokens.textDisabled}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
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

            {!searchFocused && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterScroll}
                keyboardShouldPersistTaps="handled"
              >
              {muscleList.map((m) => {
                const active = selectedMuscle === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => setSelectedMuscle(m)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surface,
                        borderColor: active ? tokens.accent : tokens.border,
                      }
                    ]}
                  >
                    <Text style={[styles.filterChipText, { color: active ? tokens.onAccent : tokens.textSecondary }]}>
                      {m}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            )}

            {!searchFocused && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterScroll}
                keyboardShouldPersistTaps="handled"
              >
              {equipmentList.map((eq) => {
                const active = selectedEquipment === eq;
                return (
                  <Pressable
                    key={eq}
                    onPress={() => setSelectedEquipment(eq)}
                    style={[
                      styles.equipChip,
                      {
                        backgroundColor: active ? tokens.surfaceElevated : 'transparent',
                        borderColor: active ? tokens.accent : tokens.border,
                      }
                    ]}
                  >
                    <Text style={[styles.equipChipText, { color: active ? tokens.accent : tokens.textSecondary }]}>
                      {eq}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            )}
          </View>

          {/* Exercise List — mounted only while searching/filtering */}
          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          >
            {!hasActiveFilter ? (
              <View style={styles.emptyState}>
                <Dumbbell size={48} color={tokens.textSecondary} opacity={0.3} style={styles.emptyIcon} />
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>Find your exercise</Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  Search above or pick a muscle to browse {EXERCISE_LIBRARY.length} exercises
                </Text>
              </View>
            ) : filteredExercises.length === 0 ? (
              <View style={styles.emptyState}>
                <Dumbbell size={48} color={tokens.textSecondary} opacity={0.3} style={styles.emptyIcon} />
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>No exercises found</Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  Try adjusting your search query or muscle filter
                </Text>
              </View>
            ) : (
              <>
              {visibleExercises.map((ex) => {
                const isAlreadyAdded = selectedExerciseIds.includes(ex.id);
                const isJustAdded = justAddedId === ex.id;

                return (
                  <Pressable
                    key={ex.id}
                    onPress={() => handleExerciseClick(ex)}
                    style={[
                      styles.exerciseItem,
                      {
                        backgroundColor: isJustAdded ? tokens.surfaceElevated : 'transparent',
                        borderBottomColor: tokens.border,
                      }
                    ]}
                  >
                    <View style={styles.exerciseInfo}>
                      <ExerciseThumbnail name={ex.name} size={44} />
                      <View style={styles.exerciseText}>
                        <Text style={[styles.exerciseName, { color: tokens.textPrimary }]}>{ex.name}</Text>
                        <Text style={[styles.exerciseSub, { color: tokens.textSecondary }]}>
                          {ex.primaryMuscle} • {ex.equipment}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.exerciseAction}>
                      {isJustAdded ? (
                        <View style={[styles.justAddedBadge, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.success, borderWidth: 1 }]}>
                          <Check size={14} color={tokens.success} />
                          <Text style={[styles.justAddedText, { color: tokens.success }]}>Added</Text>
                        </View>
                      ) : isAlreadyAdded ? (
                        <View style={[styles.addedBadge, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                          <Check size={12} color={tokens.textSecondary} />
                          <Text style={[styles.addedText, { color: tokens.textSecondary }]}>In Routine</Text>
                        </View>
                      ) : (
                        <View style={[styles.addBadge, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                          <Plus size={14} color={tokens.textPrimary} />
                          <Text style={[styles.addText, { color: tokens.textPrimary }]}>Add</Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })}
              {filteredExercises.length > visibleExercises.length && (
                <Text style={[styles.truncatedHint, { color: tokens.textSecondary }]}>
                  Showing first {visibleExercises.length} of {filteredExercises.length} — keep typing to narrow
                </Text>
              )}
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
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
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
  filtersContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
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
    fontSize: 14,
    fontWeight: '500',
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  equipChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 8,
  },
  equipChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 20,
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
  exerciseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  exerciseInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  exerciseText: {
    flex: 1,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '700',
  },
  exerciseSub: {
    fontSize: 12,
    marginTop: 2,
  },
  exerciseAction: {
    marginLeft: 12,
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
