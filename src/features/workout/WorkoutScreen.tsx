import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Pressable,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  WorkoutTemplate,
  WorkoutSession,
  LoggedSet,
  Exercise,
  SetType,
  TemplateExercise,
} from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { calculateE1RM, kgToLb } from '../../lib/calc';
import {
  Button,
  IconButton,
  Card,
  Chip,
  Input,
  NumberInput,
  Screen,
} from '../../components/ui/BasicComponents';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { BottomSheet } from '../../components/ui/Modals';
import { WorkoutPreviewModal } from './WorkoutPreviewModal';
import { WorkoutAnalysisModal } from './WorkoutAnalysisModal';
import {
  Play,
  Plus,
  Trash2,
  Edit2,
  Dumbbell,
  ChevronRight,
  BarChart2,
  Award,
} from 'lucide-react-native';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ExerciseThumbnail } from './ExerciseThumbnail';

// Fixed library row height (card 72 + 8 gap) so FlatList can skip
// measurement entirely during scroll.
const LIBRARY_ROW_HEIGHT = 80;

// Memoized so search keystrokes only re-render rows whose props changed.
const LibraryRow = React.memo(
  ({ exercise, onPress }: { exercise: Exercise; onPress: (ex: Exercise) => void }) => {
    const { tokens } = useTheme();
    return (
      <View style={{ height: LIBRARY_ROW_HEIGHT, paddingBottom: 8 }}>
        <Card
          onPress={() => onPress(exercise)}
          style={[styles.libraryCard, { flex: 1 }]}
        >
          <View style={styles.libraryCardContent}>
            <ExerciseThumbnail name={exercise.name} category={exercise.category} size={40} />
            <View style={styles.libraryCardText}>
              <Text style={[styles.libraryExName, { color: tokens.textPrimary }]}>
                {exercise.name}
              </Text>
              <Text style={[styles.libraryExMeta, { color: tokens.textSecondary }]}>
                {exercise.primaryMuscle} • {exercise.equipment}
              </Text>
            </View>
          </View>
          <ChevronRight size={16} color={tokens.textSecondary} />
        </Card>
      </View>
    );
  }
);

export const WorkoutScreen: React.FC = () => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const weightUnit: 'kg' | 'lb' = localDb.getUser()?.unitPrefs?.weight === 'lb' ? 'lb' : 'kg';
  const displayVol = (kg: number) =>
    weightUnit === 'lb' ? `${Math.round(kgToLb(kg))} lb` : `${Math.round(kg)} kg`;
  const displayLoad = (kg: number) =>
    weightUnit === 'lb' ? `${Math.round(kgToLb(kg))} lb` : `${kg} kg`;

  // Top Section: 'templates' | 'history' | 'library'
  const [activeTab, setActiveTab] = useState<'templates' | 'history' | 'library'>('templates');

  // Library rows mount only after the tab-switch animation completes, so the
  // toggle animation never competes with SVG row mounting on the JS thread.
  const [libraryReady, setLibraryReady] = useState(false);
  useEffect(() => {
    if (activeTab !== 'library') {
      setLibraryReady(false);
      return;
    }
    let cancelled = false;
    let idleId: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const markReady = () => {
      if (!cancelled) setLibraryReady(true);
    };
    if (typeof requestIdleCallback === 'function') {
      idleId = requestIdleCallback(markReady, { timeout: 500 });
    } else {
      timer = setTimeout(markReady, 60);
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined && typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(idleId);
      }
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [activeTab]);

  // Database states
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [allSets, setAllSets] = useState<LoggedSet[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);

  // Active Session Timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Modals & Editors
  const [isTemplateEditorOpen, setIsTemplateEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [selectedExerciseForLibrary, setSelectedExerciseForLibrary] = useState<Exercise | null>(null);
  const [viewingHistorySession, setViewingHistorySession] = useState<WorkoutSession | null>(null);
  const [analyzingSession, setAnalyzingSession] = useState<WorkoutSession | null>(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [isWorkoutPreviewOpen, setIsWorkoutPreviewOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<WorkoutTemplate | null>(null);

  const handleOpenPreview = (template?: WorkoutTemplate) => {
    setPreviewTemplate(template || null);
    setIsWorkoutPreviewOpen(true);
  };

  // Library filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string>('All');
  const [selectedEquipment, setSelectedEquipment] = useState<string>('All');

  // Reload data from localDb
  const reloadData = () => {
    setTemplates(localDb.getTemplates());
    setSessions(localDb.getSessions());
    setAllSets(localDb.getSets());
    setActiveSession(localDb.getActiveSession());
  };

  useEffect(() => {
    reloadData();
    const unsub = localDb.subscribe(() => {
      reloadData();
    });
    return unsub;
  }, []);

  // Elapsed timer for active session
  useEffect(() => {
    if (!activeSession) {
      setElapsedSeconds(0);
      return;
    }

    const updateTimer = () => {
      const startMs = new Date(activeSession.startedAt).getTime();
      const nowMs = Date.now();
      const diffSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
      setElapsedSeconds(diffSec);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeSession]);

  // --- START / RESUME / END SESSION ---
  const handleStartSession = (template?: WorkoutTemplate) => {
    if (template) {
      localDb.upsertTemplate(template);
    }
    const now = new Date().toISOString();
    const session: WorkoutSession = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      templateId: template ? template.id : null,
      name: template ? template.name : 'Log Workout',
      startedAt: now,
      durationSeconds: 0,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    };

    localDb.upsertSession(session);
    setActiveSession(session);
    setIsWorkoutPreviewOpen(false);
  };

  const confirmEndSession = () => {
    if (!activeSession) return;
    const now = new Date().toISOString();
    const duration = Math.max(1, Math.floor((new Date(now).getTime() - new Date(activeSession.startedAt).getTime()) / 1000));

    const updated: WorkoutSession = {
      ...activeSession,
      endedAt: now,
      durationSeconds: duration,
      status: 'completed',
      updatedAt: now,
    };

    localDb.upsertSession(updated);
    setActiveSession(null);
  };

  const confirmDiscardSession = () => {
    if (!activeSession) return;
    localDb.deleteSession(activeSession.id);
    setActiveSession(null);
  };

  // Add exercise to template being created or edited
  const handleAddExerciseToTemplate = (exercise: Exercise) => {
    if (!editingTemplate) return;
    const newExercise: TemplateExercise = {
      id: generateId(),
      templateId: editingTemplate.id,
      exerciseId: exercise.id,
      plannedSets: 3,
      sortOrder: editingTemplate.exercises.length,
    };
    setEditingTemplate({
      ...editingTemplate,
      exercises: [...editingTemplate.exercises, newExercise],
    });
  };

  // --- FILTERED EXERCISES FOR LIBRARY & PICKER ---
  const filteredExercises = useMemo(() => {
    return EXERCISE_LIBRARY.filter((ex) => {
      const matchSearch =
        !searchQuery ||
        ex.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ex.primaryMuscle.toLowerCase().includes(searchQuery.toLowerCase());
      const matchMuscle =
        selectedMuscle === 'All' ||
        ex.primaryMuscle.toLowerCase() === selectedMuscle.toLowerCase() ||
        ex.secondaryMuscles.some((m) => m.toLowerCase() === selectedMuscle.toLowerCase());
      const matchEquipment =
        selectedEquipment === 'All' ||
        ex.equipment.toLowerCase() === selectedEquipment.toLowerCase();
      return matchSearch && matchMuscle && matchEquipment;
    });
  }, [searchQuery, selectedMuscle, selectedEquipment]);

  // Virtualized library list: only visible rows mount.
  const renderLibraryRow = useCallback(
    ({ item }: { item: Exercise }) => (
      <LibraryRow exercise={item} onPress={setSelectedExerciseForLibrary} />
    ),
    []
  );

  const renderLibraryHeader = useCallback(
    () => (
      <View style={styles.section}>
        <Input
          placeholder="Search exercises or muscles..."
          value={searchQuery}
          onChange={setSearchQuery}
        />

        {/* Muscle filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {['All', 'Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Biceps', 'Triceps', 'Core'].map((m) => (
            <Chip
              key={m}
              label={m}
              selected={selectedMuscle === m}
              onPress={() => setSelectedMuscle(m)}
            />
          ))}
        </ScrollView>

        {/* Equipment filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {['All', 'Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight'].map((eq) => (
            <Chip
              key={eq}
              label={eq}
              selected={selectedEquipment === eq}
              onPress={() => setSelectedEquipment(eq)}
            />
          ))}
        </ScrollView>

        <Text style={[styles.sectionLabel, { color: tokens.textSecondary, marginBottom: 12 }]}>
          {filteredExercises.length} EXERCISES AVAILABLE
        </Text>
      </View>
    ),
    [searchQuery, selectedMuscle, selectedEquipment, filteredExercises.length, tokens]
  );

  // ==========================================
  // VIEW: FULL SCREEN ACTIVE SESSION LOGGING
  // ==========================================
  if (activeSession) {
    return (
      <ActiveWorkoutView
        session={activeSession}
        allSets={allSets}
        allSessions={sessions}
        templates={templates}
        onFinishSession={confirmEndSession}
        onDiscardSession={confirmDiscardSession}
        onMinimize={() => {}}
        elapsedSeconds={elapsedSeconds}
      />
    );
  }

  // ==========================================
  // VIEW: MAIN WORKOUT HUB (Templates / History / Library)
  // ==========================================
  return (
    <Screen style={styles.container}>
      {/* Top Header & Ad-hoc start */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.headerTitle, { color: tokens.textPrimary }]}>
            Workout
          </Text>
          <Text style={[styles.headerSubtitle, { color: tokens.textSecondary }]}>
            Templates, lifting history & exercise index
          </Text>
        </View>

        <Button
          onPress={() => handleOpenPreview()}
          size="sm"
          icon={<Play size={14} color="#000000" />}
          style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
          textColor="#000000"
        >
          Quick Start
        </Button>
      </View>

      {/* Main Mode Toggle: Templates | History | Library */}
      <View style={styles.tabContainer}>
        <GlassToggle<'templates' | 'history' | 'library'>
          options={[
            { value: 'templates', label: `Templates (${templates.length})` },
            { value: 'history', label: `History (${sessions.filter((s) => s.status === 'completed').length})` },
            { value: 'library', label: 'Library' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
        />
      </View>

      {/* Library gets its own virtualized list so opening the tab mounts
          ~12 rows instead of the full index. Other tabs keep the ScrollView. */}
      {activeTab === 'library' ? (
        <FlatList
          data={libraryReady ? filteredExercises : []}
          keyExtractor={(ex) => ex.id}
          renderItem={renderLibraryRow}
          getItemLayout={(_, index) => ({
            length: LIBRARY_ROW_HEIGHT,
            offset: LIBRARY_ROW_HEIGHT * index,
            index,
          })}
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={3}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 96 }}
          ListHeaderComponent={renderLibraryHeader}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 32 }}>
              {libraryReady ? (
                <>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
                    No exercises match
                  </Text>
                  <Text style={{ fontSize: 12, marginTop: 4, color: tokens.textSecondary }}>
                    Try a different search or filter.
                  </Text>
                </>
              ) : (
                <ActivityIndicator size="small" color={tokens.textSecondary} />
              )}
            </View>
          }
        />
      ) : (
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 12) + 96 },
        ]}
      >
        {/* SECTION 1: TEMPLATES */}
        {activeTab === 'templates' && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                YOUR ROUTINES
              </Text>
              <Button
                onPress={() => {
                  setEditingTemplate({
                    id: generateId(),
                    userId: localDb.getUser()?.id || 'default_user',
                    name: '',
                    notes: '',
                    sortOrder: templates.length,
                    exercises: [],
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  });
                  setIsTemplateEditorOpen(true);
                }}
                size="sm"
                variant="secondary"
                icon={<Plus size={14} color={tokens.textPrimary} />}
              >
                New Template
              </Button>
            </View>

            {templates.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  No templates saved
                </Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  Create structured routines to speed up daily logging.
                </Text>
              </Card>
            ) : (
              <View style={styles.list}>
                {templates.map((tmpl) => (
                  <Card key={tmpl.id} style={styles.templateCard}>
                    <View style={styles.templateHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.templateName, { color: tokens.textPrimary }]}>
                          {tmpl.name}
                        </Text>
                        {tmpl.notes ? (
                          <Text style={[styles.templateNotes, { color: tokens.textSecondary }]}>
                            {tmpl.notes}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.templateActions}>
                        <IconButton
                          size="sm"
                          label="Edit Template"
                          icon={<Edit2 size={15} color={tokens.textPrimary} />}
                          onPress={() => {
                            setEditingTemplate(tmpl);
                            setIsTemplateEditorOpen(true);
                          }}
                        />
                        <IconButton
                          size="sm"
                          variant="destructive"
                          label="Delete Template"
                          icon={<Trash2 size={15} color="#EF4444" />}
                          onPress={() => localDb.deleteTemplate(tmpl.id)}
                        />
                      </View>
                    </View>

                    {/* Exercises in template preview */}
                    <View style={styles.templateExerciseList}>
                      {tmpl.exercises.map((te, idx) => {
                        const ex = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
                        return (
                          <View key={te.id || idx} style={styles.templateExerciseRow}>
                            <Text numberOfLines={1} style={[styles.templateExerciseName, { color: tokens.textSecondary }]}>
                              {ex?.name || 'Exercise'}
                            </Text>
                            <Text style={[styles.templateExerciseSets, { color: tokens.textSecondary }]}>
                              {te.plannedSets} sets
                            </Text>
                          </View>
                        );
                      })}
                    </View>

                    <Button
                      fullWidth
                      onPress={() => handleOpenPreview(tmpl)}
                      icon={<Play size={15} color="#000000" />}
                      style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
                      textColor="#000000"
                    >
                      Start Workout
                    </Button>
                  </Card>
                ))}
              </View>
            )}
          </View>
        )}

        {/* SECTION 2: HISTORY */}
        {activeTab === 'history' && (
          <View style={styles.section}>
            {sessions.filter((s) => s.status === 'completed').length === 0 ? (
              <Card style={styles.emptyCard}>
                <Dumbbell size={32} color={tokens.textDisabled} style={{ marginBottom: 12 }} />
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  No completed sessions yet
                </Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  Start a session or log an ad-hoc workout to build your history logbook.
                </Text>
                <Button onPress={() => handleOpenPreview()}>Start First Workout</Button>
              </Card>
            ) : (
              <View style={styles.list}>
                {sessions
                  .filter((s) => s.status === 'completed')
                  .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
                  .map((session) => {
                    const sSets = allSets.filter((s) => s.sessionId === session.id);
                    const workingSets = sSets.filter((s) => s.type !== 'warmup');
                    const totalVolumeKg = workingSets.reduce(
                      (sum, s) => sum + s.weightKg * s.reps,
                      0
                    );
                    const dateFormatted = new Date(session.startedAt).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    });

                    return (
                      <Card
                        key={session.id}
                        style={styles.historyCard}
                        onPress={() => setViewingHistorySession(session)}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.historyName, { color: tokens.textPrimary }]}>
                            {session.name}
                          </Text>
                          <Text style={[styles.historyMeta, { color: tokens.textSecondary }]}>
                            {dateFormatted} • {Math.round(session.durationSeconds / 60)} mins
                          </Text>
                          <Text style={[styles.historyStats, { color: tokens.textSecondary }]}>
                            {workingSets.length} working sets • {displayVol(totalVolumeKg)} volume
                          </Text>
                        </View>

                        <View style={styles.historyActions}>
                          <Button
                            size="sm"
                            variant="secondary"
                            onPress={() => {
                              setAnalyzingSession(session);
                            }}
                            icon={<BarChart2 size={14} color={tokens.textPrimary} />}
                          >
                            Analysis
                          </Button>
                          <ChevronRight size={18} color={tokens.textSecondary} />
                        </View>
                      </Card>
                    );
                  })}
              </View>
            )}
          </View>
        )}

        {/* SECTION 3: EXERCISE LIBRARY (virtualized above) */}
      </ScrollView>
      )}

      {/* Template Editor Modal */}
      {editingTemplate && (
        <BottomSheet
          isOpen={isTemplateEditorOpen}
          onClose={() => {
            setIsTemplateEditorOpen(false);
            setEditingTemplate(null);
          }}
          title={editingTemplate.name ? 'Edit Template' : 'New Workout Template'}
          size="lg"
        >
          <View style={styles.modalContent}>
            <Input
              label="Template Name"
              placeholder="e.g. Upper Body Hypertrophy"
              value={editingTemplate.name}
              onChange={(val) => setEditingTemplate({ ...editingTemplate, name: val })}
            />
            <Input
              label="Notes"
              placeholder="Focus on high tension RDLs and paused bench"
              value={editingTemplate.notes || ''}
              onChange={(val) => setEditingTemplate({ ...editingTemplate, notes: val })}
            />

            <View style={styles.modalSubSection}>
              <View style={styles.modalSubHeader}>
                <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                  EXERCISES ({editingTemplate.exercises.length})
                </Text>
                <Pressable
                  onPress={() => setExercisePickerOpen(true)}
                  style={styles.addExerciseTrigger}
                >
                  <Plus size={14} color={tokens.accent} />
                  <Text style={[styles.addExerciseText, { color: tokens.accent }]}>Add Exercise</Text>
                </Pressable>
              </View>

              {editingTemplate.exercises.length === 0 ? (
                <Pressable
                  style={[
                    styles.emptyExerciseArea,
                    {
                      borderColor: tokens.border,
                      backgroundColor: tokens.surfaceElevated,
                    },
                  ]}
                  onPress={() => setExercisePickerOpen(true)}
                >
                  <Dumbbell size={28} color={tokens.textDisabled} style={{ marginBottom: 8 }} />
                  <Text style={[styles.emptyExerciseTitle, { color: tokens.textPrimary }]}>
                    No exercises added yet
                  </Text>
                  <Text style={[styles.emptyExerciseSubtitle, { color: tokens.textSecondary }]}>
                    Tap to browse 150+ exercises and build your custom routine.
                  </Text>
                </Pressable>
              ) : (
                <View style={styles.modalExerciseList}>
                  {editingTemplate.exercises.map((te, index) => {
                    const ex = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
                    return (
                      <View
                        key={te.id || index}
                        style={[
                          styles.editorExRow,
                          {
                            backgroundColor: tokens.surfaceElevated,
                            borderColor: tokens.border,
                          },
                        ]}
                      >
                        <View style={styles.editorExInfo}>
                          <ExerciseThumbnail name={ex?.name || 'Exercise'} category={ex?.category} size={34} />
                          <View style={styles.editorExText}>
                            <Text numberOfLines={1} style={[styles.editorExName, { color: tokens.textPrimary }]}>
                              {ex?.name || 'Exercise'}
                            </Text>
                            <Text style={[styles.editorExMeta, { color: tokens.textSecondary }]}>
                              {ex?.primaryMuscle} • {ex?.equipment}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.editorExControls}>
                          <View style={styles.editorSetsContainer}>
                            <Text style={[styles.editorSetsLabel, { color: tokens.textSecondary }]}>Sets:</Text>
                            <TextInput
                              keyboardType="numeric"
                              value={String(te.plannedSets)}
                              onChangeText={(val) => {
                                const sets = Math.max(1, parseInt(val) || 1);
                                const updated = [...editingTemplate.exercises];
                                updated[index].plannedSets = sets;
                                setEditingTemplate({ ...editingTemplate, exercises: updated });
                              }}
                              style={[styles.editorSetsInput, { color: tokens.textPrimary, backgroundColor: tokens.border }]}
                            />
                          </View>
                          <IconButton
                            size="sm"
                            variant="destructive"
                            label="Remove exercise"
                            icon={<Trash2 size={14} color="#EF4444" />}
                            onPress={() => {
                              const updated = editingTemplate.exercises.filter((_, i) => i !== index);
                              setEditingTemplate({ ...editingTemplate, exercises: updated });
                            }}
                          />
                        </View>
                      </View>
                    );
                  })}

                  <Pressable
                    onPress={() => setExercisePickerOpen(true)}
                    style={[
                      styles.addAnotherButton,
                      {
                        borderColor: tokens.border,
                        backgroundColor: tokens.surfaceElevated,
                      },
                    ]}
                  >
                    <Plus size={14} color={tokens.accent} />
                    <Text style={[styles.addAnotherText, { color: tokens.accent }]}>Add Another Exercise</Text>
                  </Pressable>
                </View>
              )}
            </View>

            <Button
              fullWidth
              disabled={!editingTemplate.name.trim()}
              onPress={() => {
                localDb.upsertTemplate(editingTemplate);
                setIsTemplateEditorOpen(false);
                setEditingTemplate(null);
              }}
            >
              Save Template
            </Button>
          </View>
        </BottomSheet>
      )}

      {/* History Session Detail Sheet */}
      {viewingHistorySession && (
        <BottomSheet
          isOpen={!!viewingHistorySession}
          onClose={() => setViewingHistorySession(null)}
          title={viewingHistorySession.name}
        >
          <View style={styles.modalContent}>
            <View style={styles.historyDetailHeader}>
              <Text style={[styles.historyDetailMeta, { color: tokens.textSecondary }]}>
                {new Date(viewingHistorySession.startedAt).toLocaleString()}
              </Text>
              <Text style={[styles.historyDetailMeta, { color: tokens.textSecondary }]}>
                {Math.round(viewingHistorySession.durationSeconds / 60)} minutes
              </Text>
            </View>

            <View style={styles.historyDetailList}>
              {allSets
                .filter((s) => s.sessionId === viewingHistorySession.id)
                .map((st) => {
                  const ex = EXERCISE_LIBRARY.find((e) => e.id === st.exerciseId);
                  return (
                    <View
                      key={st.id}
                      style={[styles.historyDetailRow, { backgroundColor: tokens.surfaceElevated }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.historyDetailExName, { color: tokens.textPrimary }]}>
                          {ex?.name}
                        </Text>
                        <Text style={[styles.historyDetailExMeta, { color: tokens.textSecondary }]}>
                          Set {st.setIndex} • {st.type}
                          {st.note && ` • "${st.note}"`}
                        </Text>
                      </View>
                      <View style={styles.historyDetailExStats}>
                        <Text style={[styles.historyDetailExLoad, { color: tokens.textPrimary }]}>
                          {displayLoad(st.weightKg)} × {st.reps}
                        </Text>
                      </View>
                    </View>
                  );
                })}
            </View>

            <View style={styles.historyDetailFooter}>
              <Button
                variant="destructive"
                fullWidth
                onPress={() => {
                  localDb.deleteSession(viewingHistorySession.id);
                  setViewingHistorySession(null);
                }}
              >
                Delete Session
              </Button>
              <Button variant="secondary" fullWidth onPress={() => setViewingHistorySession(null)}>
                Close
              </Button>
            </View>
          </View>
        </BottomSheet>
      )}

      {/* Exercise Detail in Library */}
      {selectedExerciseForLibrary && (
        <BottomSheet
          isOpen={!!selectedExerciseForLibrary}
          onClose={() => setSelectedExerciseForLibrary(null)}
          title={selectedExerciseForLibrary.name}
          size="md"
        >
          <View style={styles.modalContent}>
            <View style={styles.exDetailGrid}>
              <Card elevated style={styles.exDetailCard}>
                <Text style={[styles.exDetailLabel, { color: tokens.textSecondary }]}>
                  PRIMARY MUSCLE
                </Text>
                <Text style={[styles.exDetailValue, { color: tokens.textPrimary }]}>
                  {selectedExerciseForLibrary.primaryMuscle}
                </Text>
              </Card>
              <Card elevated style={styles.exDetailCard}>
                <Text style={[styles.exDetailLabel, { color: tokens.textSecondary }]}>
                  EQUIPMENT
                </Text>
                <Text style={[styles.exDetailValue, { color: tokens.textPrimary }]}>
                  {selectedExerciseForLibrary.equipment}
                </Text>
              </Card>
            </View>

            {selectedExerciseForLibrary.secondaryMuscles.length > 0 && (
              <Card elevated style={styles.exDetailSecondaryCard}>
                <Text style={[styles.exDetailLabel, { color: tokens.textSecondary, marginBottom: 8 }]}>
                  SECONDARY MUSCLES
                </Text>
                <View style={styles.tagList}>
                  {selectedExerciseForLibrary.secondaryMuscles.map((m) => (
                    <View key={m} style={[styles.tag, { backgroundColor: tokens.border }]}>
                      <Text style={[styles.tagText, { color: tokens.textPrimary }]}>{m}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}

            <Button
              fullWidth
              onPress={() => {
                const ex = selectedExerciseForLibrary;
                setSelectedExerciseForLibrary(null);
                handleStartSession();
              }}
              icon={<Play size={14} color="#000000" />}
              style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
              textColor="#000000"
            >
              Start Workout With Exercise
            </Button>
          </View>
        </BottomSheet>
      )}

      {/* Exercise Picker Modal for Template Creation / Editing */}
      <ExercisePickerModal
        isOpen={exercisePickerOpen}
        onClose={() => setExercisePickerOpen(false)}
        title="Add Exercise to Routine"
        selectedExerciseIds={editingTemplate?.exercises.map((te) => te.exerciseId) || []}
        onSelectExercise={handleAddExerciseToTemplate}
      />

      {/* Today's Workout Preview Modal (Screenshot Design) */}
      <WorkoutPreviewModal
        isOpen={isWorkoutPreviewOpen}
        onClose={() => setIsWorkoutPreviewOpen(false)}
        initialTemplate={previewTemplate}
        templates={templates}
        onStartWorkout={(tmpl) => handleStartSession(tmpl)}
      />

      {/* Workout Analysis Modal */}
      <WorkoutAnalysisModal
        isOpen={!!analyzingSession}
        onClose={() => setAnalyzingSession(null)}
        session={analyzingSession}
        allSets={allSets}
      />
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 0,
    marginBottom: SPACING.lg,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  tabContainer: {
    marginBottom: SPACING.lg,
  },
  scrollContent: {
  },
  section: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  list: {
    gap: SPACING.elementGap,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    borderRadius: BORDER_RADIUS.lg,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  templateCard: {
    padding: SPACING.cardPadding,
    gap: SPACING.elementGap,
    borderRadius: BORDER_RADIUS.lg,
  },
  templateHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  templateName: {
    fontSize: 16,
    fontWeight: '700',
  },
  templateNotes: {
    fontSize: 12,
    marginTop: 2,
  },
  templateActions: {
    flexDirection: 'row',
    gap: 4,
  },
  templateExerciseList: {
    gap: 4,
    paddingVertical: 4,
  },
  templateExerciseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  templateExerciseName: {
    fontSize: 12,
    flex: 1,
    marginRight: 8,
  },
  templateExerciseSets: {
    fontSize: 12,
    fontWeight: '500',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.cardPadding,
    gap: SPACING.elementGap,
    borderRadius: BORDER_RADIUS.lg,
  },
  historyName: {
    fontSize: 15,
    fontWeight: '700',
  },
  historyMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  historyStats: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '500',
  },
  historyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterRow: {
    flexDirection: 'row',
    marginBottom: SPACING.md,
  },
  libraryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.cardPadding,
    borderRadius: BORDER_RADIUS.lg,
  },
  libraryCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  libraryCardText: {
    flex: 1,
  },
  libraryExName: {
    fontSize: 14,
    fontWeight: '700',
  },
  libraryExMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  modalContent: {
    gap: 16,
    paddingBottom: 20,
  },
  modalSubSection: {
    gap: 12,
    marginBottom: 8,
  },
  modalSubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addExerciseTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addExerciseText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyExerciseArea: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  emptyExerciseTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptyExerciseSubtitle: {
    fontSize: 11,
    textAlign: 'center',
  },
  modalExerciseList: {
    gap: 8,
  },
  editorExRow: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editorExInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  editorExText: {
    flex: 1,
  },
  editorExName: {
    fontSize: 13,
    fontWeight: '700',
  },
  editorExMeta: {
    fontSize: 10,
  },
  editorExControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  editorSetsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editorSetsLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  editorSetsInput: {
    width: 40,
    height: 32,
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    padding: 0,
  },
  addAnotherButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: 4,
  },
  addAnotherText: {
    fontSize: 13,
    fontWeight: '700',
  },
  historyDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  historyDetailMeta: {
    fontSize: 12,
  },
  historyDetailList: {
    gap: 8,
  },
  historyDetailRow: {
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyDetailExName: {
    fontSize: 13,
    fontWeight: '700',
  },
  historyDetailExMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  historyDetailExStats: {
    alignItems: 'flex-end',
  },
  historyDetailExLoad: {
    fontSize: 14,
    fontWeight: '800',
  },
  historyDetailFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  exDetailGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  exDetailCard: {
    flex: 1,
    padding: 12,
  },
  exDetailLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  exDetailValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  exDetailSecondaryCard: {
    padding: 12,
  },
  tagList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
  },
});

