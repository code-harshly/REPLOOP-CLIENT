import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  WorkoutTemplate,
  WorkoutSession,
  LoggedSet,
  Exercise,
  TemplateExercise,
  CoachClientLink,
} from '../../types';
import { isLinkLive } from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { fetchMyLinks } from '../mycoach/myCoachService';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import {
  Button,
  IconButton,
  Card,
  Input,
  Screen,
} from '../../components/ui/BasicComponents';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { BottomSheet } from '../../components/ui/Modals';
import { WorkoutPreviewModal } from './WorkoutPreviewModal';
import {
  Play,
  Plus,
  Trash2,
  Edit2,
  Dumbbell,
} from 'lucide-react-native';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { formatPrescription, buildPlannedSets } from './prescription';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ExerciseThumbnail } from './ExerciseThumbnail';

/** Templates assigned by the coach (synced rows stamped with assignedBy). */
export function getAssignedTemplates(templates: WorkoutTemplate[]): WorkoutTemplate[] {
  return templates.filter((t) => t.assignedBy && !t.deletedAt);
}

/**
 * Coach tab visibility: only programs stamped by a currently-linked (live)
 * coach. Pass null when pairings have never been fetched (offline / fresh) —
 * then nothing is hidden so synced programs are never lost behind an
 * unknown link state. Stale stamps from old test shares stay in the store
 * but are hidden once links are known.
 */
export function getVisibleAssignedTemplates(
  templates: WorkoutTemplate[],
  liveCoachIds: Set<string> | null
): WorkoutTemplate[] {
  const assigned = getAssignedTemplates(templates);
  if (liveCoachIds === null) return assigned;
  return assigned.filter((t) => t.assignedBy && liveCoachIds.has(t.assignedBy));
}

/** Live coach ids from the cached pairing mirror (null = never fetched). */
export function getLiveLinkedCoachIds(
  links: Pick<CoachClientLink, 'coachId' | 'status' | 'expiresAt'>[],
  fetchedAt: string | null
): Set<string> | null {
  if (!fetchedAt) return null;
  const ids = new Set<string>();
  for (const l of links) {
    if (isLinkLive(l)) ids.add(l.coachId);
  }
  return ids;
}

export const WorkoutScreen: React.FC = () => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  // Top Section: 'templates' | 'coach'
  // (Library tab removed — exercise search lives in the ExercisePickerModal
  // used by template editing, preview and active sessions. History lives on
  // Home — this tab's second section shows coach-assigned programs.)
  const [activeTab, setActiveTab] = useState<'templates' | 'coach'>('templates');

  // Database states
  // Seeded synchronously — see the note in HomeScreen. The store is already
  // loaded by the time a tab mounts, so starting empty costs an extra render.
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(() => localDb.getTemplates());
  const [sessions, setSessions] = useState<WorkoutSession[]>(() => localDb.getSessions());
  const [allSets, setAllSets] = useState<LoggedSet[]>(() => localDb.getSets());
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [linkedCoaches, setLinkedCoaches] = useState(() => localDb.getLinkedCoaches());
  const [coachLinksFetchedAt, setCoachLinksFetchedAt] = useState<string | null>(() => localDb.getCoachLinksFetchedAt());

  // Coach programs: only rows stamped by a currently-linked (live) coach.
  // While pairings have never been fetched (offline/fresh), nothing is
  // hidden so synced programs are never lost behind an unknown link state.
  const assignedTemplates = useMemo(
    () => getVisibleAssignedTemplates(
      templates,
      getLiveLinkedCoachIds(linkedCoaches, coachLinksFetchedAt)
    ),
    [templates, linkedCoaches, coachLinksFetchedAt]
  );
  const hasLiveCoach = (getLiveLinkedCoachIds(linkedCoaches, coachLinksFetchedAt)?.size ?? 0) > 0;

  // Active Session Timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Modals & Editors
  const [isTemplateEditorOpen, setIsTemplateEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [isWorkoutPreviewOpen, setIsWorkoutPreviewOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<WorkoutTemplate | null>(null);

  const handleOpenPreview = (template?: WorkoutTemplate) => {
    setPreviewTemplate(template || null);
    setIsWorkoutPreviewOpen(true);
  };

  // Reload data from localDb
  const reloadData = () => {
    setTemplates(localDb.getTemplates());
    setSessions(localDb.getSessions());
    setAllSets(localDb.getSets());
    setActiveSession(localDb.getActiveSession());
    setLinkedCoaches(localDb.getLinkedCoaches());
    setCoachLinksFetchedAt(localDb.getCoachLinksFetchedAt());
  };

  useEffect(() => {
    reloadData();
    const unsub = localDb.subscribe(() => {
      reloadData();
    });
    return unsub;
  }, []);

  // One-time best-effort pairing refresh: MyCoachScreen is the writer, but if
  // the user never opens it the link cache stays unknown and stale stamps
  // stay visible. Failures (offline) are ignored — the cache still applies.
  useEffect(() => {
    if (localDb.getCoachLinksFetchedAt() !== null) return;
    let cancelled = false;
    void fetchMyLinks()
      .then((rows) => {
        if (cancelled) return;
        localDb.setLinkedCoaches(rows);
      })
      .catch(() => {});
    return () => { cancelled = true; };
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
    // Pre-expand the session: performed exercises reopen with their last
    // performance (same set count, previous weights/reps); new ones use the
    // prescription (blank where unassigned). Nothing counts as logged until
    // the athlete checks it off.
    if (template) {
      const historyByExercise = new Map<string, LoggedSet[]>();
      const done = localDb
        .getSessions()
        .filter((s) => s.status === 'completed')
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
      for (const te of template.exercises || []) {
        if (historyByExercise.has(te.exerciseId)) continue;
        for (const s of done) {
          const rows = localDb
            .getSets()
            .filter((st) => st.sessionId === s.id && st.exerciseId === te.exerciseId && !st.deletedAt);
          if (rows.length > 0) {
            historyByExercise.set(te.exerciseId, rows);
            break;
          }
        }
      }
      for (const set of buildPlannedSets(template, session.userId, session.id, now, undefined, historyByExercise)) {
        localDb.upsertSet(set);
      }
    }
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
  // VIEW: MAIN WORKOUT HUB (Templates / History)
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
            Templates & coach programs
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

      {/* Main Mode Toggle: Templates | Coach */}
      <View style={styles.tabContainer}>
        <GlassToggle<'templates' | 'coach'>
          options={[
            { value: 'templates', label: `Templates (${templates.length})` },
            { value: 'coach', label: `Coach (${assignedTemplates.length})` },
          ]}
          value={activeTab}
          onChange={setActiveTab}
        />
      </View>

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
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={[styles.templateName, { color: tokens.textPrimary, flexShrink: 1 }]}>
                            {tmpl.name}
                          </Text>
                          {tmpl.assignedBy ? (
                            <View
                              style={{
                                borderWidth: 1, borderRadius: 999,
                                paddingHorizontal: 8, paddingVertical: 2,
                                borderColor: tokens.border,
                              }}
                            >
                              <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.5, color: tokens.textSecondary }}>
                                FROM COACH
                              </Text>
                            </View>
                          ) : null}
                        </View>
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
                            <View style={{ flex: 1, marginRight: 8 }}>
                              <Text numberOfLines={1} style={[styles.templateExerciseName, { color: tokens.textSecondary }]}>
                                {ex?.name || 'Exercise'}
                              </Text>
                            </View>
                            <Text style={[styles.templateExerciseSets, { color: tokens.textSecondary }]}>
                              {formatPrescription(te)}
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

        {/* SECTION 2: COACH — programs assigned by the coach (start-only) */}
        {activeTab === 'coach' && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                COACH PROGRAMS
              </Text>
            </View>

            {assignedTemplates.length === 0 ? (
              <Card style={styles.emptyCard}>
                <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>
                  {hasLiveCoach ? 'No programs from your coach yet' : 'No coach programs yet'}
                </Text>
                <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
                  {hasLiveCoach
                    ? 'Your coach has not assigned any workouts. New programs appear here automatically.'
                    : 'Pair with a coach to get training plans here.'}
                </Text>
              </Card>
            ) : (
              <View style={styles.list}>
                {assignedTemplates.map((tmpl) => (
                  <Card key={tmpl.id} style={styles.templateCard}>
                    <View style={styles.templateHeader}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={[styles.templateName, { color: tokens.textPrimary, flexShrink: 1 }]}>
                            {tmpl.name}
                          </Text>
                          <View
                            style={{
                              borderWidth: 1, borderRadius: 999,
                              paddingHorizontal: 8, paddingVertical: 2,
                              borderColor: tokens.border,
                            }}
                          >
                            <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.5, color: tokens.textSecondary }}>
                              FROM COACH
                            </Text>
                          </View>
                        </View>
                        {tmpl.notes ? (
                          <Text style={[styles.templateNotes, { color: tokens.textSecondary }]}>
                            {tmpl.notes}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {/* Exercises in template preview */}
                    <View style={styles.templateExerciseList}>
                      {tmpl.exercises.map((te, idx) => {
                        const ex = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
                        return (
                          <View key={te.id || idx} style={styles.templateExerciseRow}>
                            <View style={{ flex: 1, marginRight: 8 }}>
                              <Text numberOfLines={1} style={[styles.templateExerciseName, { color: tokens.textSecondary }]}>
                                {ex?.name || 'Exercise'}
                              </Text>
                            </View>
                            <Text style={[styles.templateExerciseSets, { color: tokens.textSecondary }]}>
                              {formatPrescription(te)}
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
      </ScrollView>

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
                          <ExerciseThumbnail name={ex?.name || 'Exercise'} size={34} />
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
  scrollContent: {},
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

