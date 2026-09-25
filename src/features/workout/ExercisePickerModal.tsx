import React, { useState, useMemo } from 'react';
import { View, Text, Modal, StyleSheet, Pressable, TextInput, ScrollView, Dimensions } from 'react-native';
import { useTheme } from '../../theme/tokens';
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

  const handleExerciseClick = (exercise: Exercise) => {
    onSelectExercise(exercise);
    setJustAddedId(exercise.id);
    setTimeout(() => {
      setJustAddedId((prev) => (prev === exercise.id ? null : prev));
    }, 1500);
  };

  return (
    <Modal visible={isOpen} animationType="slide" transparent>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalContent, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <View>
              <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>{title}</Text>
              <Text style={[styles.headerSubtitle, { color: tokens.textSecondary }]}>
                {filteredExercises.length} exercises available
                {selectedExerciseIds.length > 0 && ` • ${selectedExerciseIds.length} added`}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                onPress={onClose}
                style={[styles.doneHeaderBtn, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
              >
                <Text style={[styles.doneHeaderBtnText, { color: tokens.textPrimary }]}>Done</Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <X size={22} color={tokens.textSecondary} />
              </Pressable>
            </View>
          </View>

          {/* Search & Filters */}
          <View style={[styles.filtersContainer, { backgroundColor: tokens.surfaceElevated, borderBottomColor: tokens.border }]}>
            <View style={[styles.searchBox, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
              <Search size={18} color={tokens.textSecondary} style={styles.searchIcon} />
              <TextInput
                placeholder="Search exercises..."
                placeholderTextColor={tokens.textDisabled}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={[styles.searchInput, { color: tokens.textPrimary }]}
              />
              {searchQuery !== '' && (
                <Pressable onPress={() => setSearchQuery('')}>
                  <X size={16} color={tokens.textSecondary} />
                </Pressable>
              )}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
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
                    <Text style={[styles.filterChipText, { color: active ? '#FFFFFF' : tokens.textSecondary }]}>
                      {m}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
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
          </View>

          {/* Exercise List */}
          <ScrollView style={styles.listScroll} contentContainerStyle={styles.listContent}>
            {filteredExercises.length === 0 ? (
              <View style={styles.emptyState}>
                <Dumbbell size={48} color={tokens.textSecondary} opacity={0.3} style={styles.emptyIcon} />
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>No exercises found</Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  Try adjusting your search query or muscle filter
                </Text>
              </View>
            ) : (
              filteredExercises.map((ex) => {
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
                      <ExerciseThumbnail name={ex.name} category={ex.category} size={44} />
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
              })
            )}
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footer, { backgroundColor: tokens.surfaceElevated, borderTopColor: tokens.border }]}>
            <Text style={[styles.footerHint, { color: tokens.textSecondary }]}>
              Tap to add exercises to your workout
            </Text>
            <Pressable
              onPress={onClose}
              style={[styles.doneFooterBtn, { backgroundColor: tokens.success }]}
            >
              <Text style={styles.doneFooterBtnText}>Finish Adding</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    height: SCREEN_HEIGHT * 0.85,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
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
    padding: 16,
    gap: 12,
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
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  equipChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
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
  footer: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
  },
  footerHint: {
    fontSize: 12,
    flex: 1,
    marginRight: 16,
  },
  doneFooterBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
  },
  doneFooterBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
