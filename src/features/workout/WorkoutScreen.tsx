import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  BackHandler,
  Modal,
  RefreshControl,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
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
import { syncEngine } from '../../sync/syncEngine';
import { tap } from '../../lib/feedback';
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
import { Dialog } from '../../components/ui/Modals';
import { WorkoutPreviewModal } from './WorkoutPreviewModal';
import {
  Play,
  Plus,
  Trash2,
  Edit2,
  Compass,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Bot,
} from 'lucide-react-native';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import { TemplateDetailScreen } from './TemplateDetailScreen';
import { formatPrescription, buildPlannedSets } from './prescription';
import { canCreateTemplate } from '../../lib/premium';
import { PremiumSheet } from '../explore/PremiumSheet';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { ReploopFeedbackScreen } from '../feedback/ReploopFeedbackScreen';
import { WorkoutCompletionScreen } from './WorkoutCompletionScreen';
import { captureAnalyticsEvent } from '../../lib/analytics';

export function shouldRequestFirstWorkoutFeedback(
  sessions: Pick<WorkoutSession, 'id' | 'status' | 'deletedAt'>[],
  activeSessionId: string
): boolean {
  return !sessions.some(
    (session) =>
      session.id !== activeSessionId &&
      session.status === 'completed' &&
      !session.deletedAt
  );
}

/** Templates assigned by the coach (synced rows stamped with assignedBy). */
export function getAssignedTemplates(templates: WorkoutTemplate[]): WorkoutTemplate[] {
  return templates.filter((t) => t.assignedBy && !t.deletedAt);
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

interface WorkoutScreenProps {
  onOpenExplore: () => void;
  onTemplateEditorVisibilityChange?: (visible: boolean) => void;
  onCompletionVisibilityChange?: (visible: boolean) => void;
  onAskAiAboutExercise?: (prompt: string) => void;
  onCreateWorkoutWithAi?: (prompt: string) => void;
}

export const WorkoutScreen: React.FC<WorkoutScreenProps> = ({
  onOpenExplore,
  onTemplateEditorVisibilityChange,
  onCompletionVisibilityChange,
  onAskAiAboutExercise,
  onCreateWorkoutWithAi,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const insets = useSafeAreaInsets();

  // Top Section: 'templates' | 'coach'
  // (Library tab removed — exercise search lives in the ExercisePickerScreen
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

  // Assigned programs remain visible even if the local pairing cache is stale
  // or unavailable; the coach assignment stamp is the authoritative marker.
  const assignedTemplates = useMemo(() => getAssignedTemplates(templates), [templates]);
  const hasLiveCoach = (getLiveLinkedCoachIds(linkedCoaches, coachLinksFetchedAt)?.size ?? 0) > 0;

  // Active Session Timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Modals & Editors
  const [isTemplateEditorOpen, setIsTemplateEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [templateEditorInitial, setTemplateEditorInitial] = useState<WorkoutTemplate | null>(null);
  const [showTemplateDiscardConfirm, setShowTemplateDiscardConfirm] = useState(false);
  const [isCreateWorkoutOptionsOpen, setIsCreateWorkoutOptionsOpen] = useState(false);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [showPremium, setShowPremium] = useState(false);
  const [feedbackWorkoutName, setFeedbackWorkoutName] = useState('');
  const [showWorkoutFeedback, setShowWorkoutFeedback] = useState(false);
  const [feedbackAfterCompletion, setFeedbackAfterCompletion] = useState(false);
  const [completionSession, setCompletionSession] = useState<WorkoutSession | null>(null);
  const [isWorkoutPreviewOpen, setIsWorkoutPreviewOpen] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<WorkoutTemplate | null>(null);
  // Full-screen template detail (ActiveWorkoutView-style, read-only).
  // Set when a template card's info area is tapped; cleared on back/start.
  const [detailTemplateId, setDetailTemplateId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutTemplate | null>(null);

  useEffect(() => () => onCompletionVisibilityChange?.(false), [onCompletionVisibilityChange]);

  const finishTemplateEditor = () => {
    setIsTemplateEditorOpen(false);
    setEditingTemplate(null);
    setTemplateEditorInitial(null);
    setExercisePickerOpen(false);
    setShowTemplateDiscardConfirm(false);
    onTemplateEditorVisibilityChange?.(false);
  };

  const templateEditorDirty = Boolean(
    editingTemplate &&
    templateEditorInitial &&
    (
      editingTemplate.name !== templateEditorInitial.name ||
      (editingTemplate.notes ?? '') !== (templateEditorInitial.notes ?? '') ||
      editingTemplate.exercises.length !== templateEditorInitial.exercises.length ||
      editingTemplate.exercises.some((exercise, index) => {
        const initial = templateEditorInitial.exercises[index];
        return !initial || exercise.id !== initial.id ||
          exercise.exerciseId !== initial.exerciseId ||
          exercise.sortOrder !== initial.sortOrder ||
          exercise.plannedSets !== initial.plannedSets ||
          exercise.plannedReps !== initial.plannedReps ||
          exercise.plannedWeightKg !== initial.plannedWeightKg ||
          exercise.note !== initial.note;
      })
    )
  );

  const requestCloseTemplateEditor = () => {
    Keyboard.dismiss();
    if (templateEditorDirty) {
      setShowTemplateDiscardConfirm(true);
      return;
    }
    finishTemplateEditor();
  };

  useEffect(() => {
    if (!isTemplateEditorOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (exercisePickerOpen) return false;
      if (showTemplateDiscardConfirm) {
        setShowTemplateDiscardConfirm(false);
        return true;
      }
      requestCloseTemplateEditor();
      return true;
    });
    return () => sub.remove();
  }, [exercisePickerOpen, isTemplateEditorOpen, showTemplateDiscardConfirm, templateEditorDirty]);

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

  // Pull-to-refresh: force a cloud sync, then repaint from the store.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    tap();
    setRefreshing(true);
    syncEngine
      .triggerSync('workout_ptr')
      .catch(() => {})
      .finally(() => {
        reloadData();
        setRefreshing(false);
      });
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
    setDetailTemplateId(null);
  };

  const startNewTemplateCreation = () => {
    setIsCreateWorkoutOptionsOpen(false);
    if (!canCreateTemplate(localDb.getTemplates(), localDb.getUser())) {
      setShowPremium(true);
      return;
    }
    const template: WorkoutTemplate = {
      id: generateId(),
      userId: localDb.getUser()?.id || 'default_user',
      name: '',
      notes: '',
      sortOrder: templates.length,
      exercises: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setEditingTemplate(template);
    setTemplateEditorInitial(template);
    setShowTemplateDiscardConfirm(false);
    setIsTemplateEditorOpen(true);
    onTemplateEditorVisibilityChange?.(true);
  };

  const detailTemplate = detailTemplateId
    ? templates.find((t) => t.id === detailTemplateId && !t.deletedAt) ?? null
    : null;

  // Android system back closes the detail screen first (no nav stack here).
  useEffect(() => {
    if (!detailTemplate) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setDetailTemplateId(null);
      return true;
    });
    return () => sub.remove();
  }, [detailTemplate]);

  const confirmEndSession = () => {
    if (!activeSession) return;
    const shouldAskForFeedback = shouldRequestFirstWorkoutFeedback(
      localDb.getSessions(),
      activeSession.id
    );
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
    const user = localDb.getUser();
    captureAnalyticsEvent('workout_logged', {
      unit: user?.unitPrefs?.weight === 'lb' ? 'lbs' : 'kg',
      sets_count: localDb.getSets().filter((set) => set.sessionId === activeSession.id && !set.deletedAt).length,
      duration_minutes: Math.max(1, Math.round(duration / 60)),
    });
    setActiveSession(null);
    setFeedbackWorkoutName(activeSession.name);
    setFeedbackAfterCompletion(shouldAskForFeedback);
    setCompletionSession(updated);
    onCompletionVisibilityChange?.(true);
  };

  const handleCompletionDone = () => {
    setCompletionSession(null);
    onCompletionVisibilityChange?.(false);
    if (feedbackAfterCompletion) {
      setFeedbackAfterCompletion(false);
      setShowWorkoutFeedback(true);
    }
  };

  const confirmDiscardSession = () => {
    if (!activeSession) return;
    localDb.deleteSession(activeSession.id);
    setActiveSession(null);
  };

  // Add exercise to template being created or edited. Exercise-only:
  // no rep/weight targets at creation — sets default to 3 and the athlete
  // fills performance in during the workout.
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

  const moveTemplateExercise = (index: number, direction: -1 | 1) => {
    if (!editingTemplate) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= editingTemplate.exercises.length) return;
    const exercises = [...editingTemplate.exercises];
    [exercises[index], exercises[targetIndex]] = [exercises[targetIndex], exercises[index]];
    setEditingTemplate({
      ...editingTemplate,
      exercises: exercises.map((exercise, sortOrder) => ({ ...exercise, sortOrder })),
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
        onAskAiAboutExercise={onAskAiAboutExercise}
      />
    );
  }

  if (completionSession) {
    return (
      <WorkoutCompletionScreen
        session={completionSession}
        allSessions={sessions}
        allSets={allSets}
        weightUnit={localDb.getUser()?.unitPrefs?.weight === 'lb' ? 'lb' : 'kg'}
        onDone={handleCompletionDone}
        onAskAiAboutExercise={onAskAiAboutExercise}
      />
    );
  }

  // ==========================================
  // VIEW: TEMPLATE DETAIL (ActiveWorkoutView-style, read-only)
  // ==========================================
  if (detailTemplate) {
    return (
      <TemplateDetailScreen
        template={detailTemplate}
        sessions={sessions}
        sets={allSets}
        onBack={() => setDetailTemplateId(null)}
        onStartWorkout={(tmpl) => handleStartSession(tmpl)}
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
          onPress={onOpenExplore}
          size="sm"
          icon={<Compass size={14} color="#000000" />}
          style={{ backgroundColor: '#00B4D8', borderColor: '#00B4D8' }}
          textColor="#000000"
        >
          Explore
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
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.textSecondary} />
        }
      >
        {/* SECTION 1: TEMPLATES */}
        {activeTab === 'templates' && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                YOUR ROUTINES
              </Text>
              <Button
                onPress={() => setIsCreateWorkoutOptionsOpen(true)}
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
                      <Pressable
                        style={{ flex: 1 }}
                        accessibilityLabel={`Open ${tmpl.name} details`}
                        onPress={() => setDetailTemplateId(tmpl.id)}
                      >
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
                      </Pressable>
                      <View style={styles.templateActions}>
                        <IconButton
                          size="sm"
                          label="Edit Template"
                          icon={<Edit2 size={15} color={tokens.textPrimary} />}
                          onPress={() => {
                            const draft = { ...tmpl, exercises: tmpl.exercises.map((exercise) => ({ ...exercise })) };
                            setEditingTemplate(draft);
                            setTemplateEditorInitial(draft);
                            setShowTemplateDiscardConfirm(false);
                            setIsTemplateEditorOpen(true);
                            onTemplateEditorVisibilityChange?.(true);
                          }}
                        />
                        <IconButton
                          size="sm"
                          variant="destructive"
                          label="Delete Template"
                          icon={<Trash2 size={15} color="#EF4444" />}
                          onPress={() => setDeleteTarget(tmpl)}
                        />
                      </View>
                    </View>

                    {/* Exercises in template preview — tap opens the detail screen */}
                    <Pressable
                      accessibilityLabel={`Open ${tmpl.name} details`}
                      onPress={() => setDetailTemplateId(tmpl.id)}
                      style={styles.templateExerciseList}
                    >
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
                    </Pressable>

                    <Button
                      fullWidth
                      onPress={() => handleOpenPreview(tmpl)}
                      icon={<Play size={15} color="#000000" />}
                      style={{ backgroundColor: '#00B4D8', borderColor: '#00B4D8' }}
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
                    <Pressable
                      accessibilityLabel={`Open ${tmpl.name} details`}
                      onPress={() => setDetailTemplateId(tmpl.id)}
                    >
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

                      {/* Exercises in template preview — tap opens the detail screen */}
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
                    </Pressable>

                    <Button
                      fullWidth
                      onPress={() => handleOpenPreview(tmpl)}
                      icon={<Play size={15} color="#000000" />}
                      style={{ backgroundColor: '#00B4D8', borderColor: '#00B4D8' }}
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

      {/* Guided template builder: name and order exercises. */}
      {editingTemplate && (
        <KeyboardAvoidingView
          testID="template-builder-screen"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.templateBuilderScreen, { backgroundColor: tokens.bg }]}
        >
          <View testID="template-builder-header" style={styles.templateBuilderHeader}>
            <Pressable
              onPress={requestCloseTemplateEditor}
              accessibilityRole="button"
              accessibilityLabel="Back to templates"
              style={[styles.templateBuilderBack, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
            >
              <ChevronLeft size={20} color={tokens.textPrimary} />
            </Pressable>
            <Text style={[styles.templateBuilderTitle, { color: tokens.textPrimary }]}>
              {templateEditorInitial?.name ? 'Edit Template' : 'New Template'}
            </Text>
            <Button
              size="sm"
              disabled={!editingTemplate.name.trim()}
              onPress={() => {
                localDb.upsertTemplate({
                  ...editingTemplate,
                  name: editingTemplate.name.trim(),
                  exercises: editingTemplate.exercises.map((exercise, sortOrder) => ({
                    ...exercise,
                    templateId: editingTemplate.id,
                    sortOrder,
                  })),
                  updatedAt: new Date().toISOString(),
                });
                finishTemplateEditor();
              }}
            >
              Save
            </Button>
          </View>
          <View style={styles.editorWrap}>
            <ScrollView
              testID="template-builder-fields"
              style={styles.editorScroll}
              contentContainerStyle={[
                styles.editorScrollContent,
                { paddingBottom: Math.max(insets.bottom, SPACING.md) + 48 },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View testID="template-builder-details" style={styles.templateBuilderSection}>
                <Card style={styles.templateDetailsCard}>
                  <Input
                    label="Template Name"
                    placeholder="e.g. Upper Body Hypertrophy"
                    value={editingTemplate.name}
                    onChange={(val) => setEditingTemplate({ ...editingTemplate, name: val })}
                  />
                  <Input
                    label="Notes"
                    placeholder="Focus, progression scheme, week of cycle…"
                    value={editingTemplate.notes || ''}
                    onChange={(val) => setEditingTemplate({ ...editingTemplate, notes: val })}
                  />
                </Card>
              </View>

              <View testID="template-exercise-section" style={styles.modalSubSection}>
                <View style={styles.modalSubHeader}>
                  <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                    EXERCISES ({editingTemplate.exercises.length})
                  </Text>
                </View>

                {editingTemplate.exercises.length === 0 ? (
                  <Pressable
                    testID="template-empty-exercises"
                    style={[
                      styles.emptyExerciseArea,
                      {
                        borderColor: tokens.border,
                        backgroundColor: tokens.surfaceElevated,
                      },
                    ]}
                    onPress={() => {
                      Keyboard.dismiss();
                      setExercisePickerOpen(true);
                    }}
                  >
                    <Dumbbell size={28} color={tokens.textDisabled} style={{ marginBottom: 8 }} />
                    <Text style={[styles.emptyExerciseTitle, { color: tokens.textPrimary }]}>No exercises yet</Text>
                    <Text style={[styles.emptyExerciseSubtitle, { color: tokens.textSecondary }]}>
                      Tap to browse the library and add exercises to your routine.
                    </Text>
                  </Pressable>
                ) : (
                  <View style={styles.modalExerciseList}>
                    {editingTemplate.exercises.map((te, index) => {
                      const ex = EXERCISE_LIBRARY.find((e) => e.id === te.exerciseId);
                      return (
                        <View
                          key={te.id || index}
                          testID={`template-exercise-card-${te.id || index}`}
                          style={styles.templateExerciseCardWrap}
                        >
                          <Card style={styles.exerciseCard}>
                            <View testID={`template-exercise-header-${te.id || index}`} style={styles.exerciseCardHeader}>
                              <ExerciseThumbnail name={ex?.name || 'Exercise'} images={ex?.images} size={40} />
                              <View style={styles.editorExText}>
                                <Text numberOfLines={1} style={[styles.editorExName, { color: tokens.textPrimary }]}>
                                  {ex?.name || 'Exercise'}
                                </Text>
                                <Text style={[styles.editorExMeta, { color: tokens.textSecondary }]}>
                                  {ex?.primaryMuscle || ''}{ex?.equipment ? ` • ${ex.equipment}` : ''}
                                </Text>
                              </View>
                              <IconButton
                                size="sm"
                                variant="destructive"
                                label={`Remove ${ex?.name || 'exercise'}`}
                                icon={<Trash2 size={14} color={tokens.destructive} />}
                                onPress={() => {
                                  const updated = editingTemplate.exercises
                                    .filter((_, exerciseIndex) => exerciseIndex !== index)
                                    .map((exercise, sortOrder) => ({ ...exercise, sortOrder }));
                                  setEditingTemplate({ ...editingTemplate, exercises: updated });
                                }}
                              />
                            </View>

                            <View testID={`template-exercise-actions-${te.id || index}`} style={styles.exerciseOrderActions}>
                              <IconButton
                                size="sm"
                                label={`Move ${ex?.name || 'exercise'} up`}
                                disabled={index === 0}
                                icon={<ChevronUp size={15} color={tokens.textPrimary} />}
                                onPress={() => moveTemplateExercise(index, -1)}
                              />
                              <IconButton
                                size="sm"
                                label={`Move ${ex?.name || 'exercise'} down`}
                                disabled={index === editingTemplate.exercises.length - 1}
                                icon={<ChevronDown size={15} color={tokens.textPrimary} />}
                                onPress={() => moveTemplateExercise(index, 1)}
                              />
                            </View>
                            <Text style={[styles.exercisePrescription, { color: tokens.textSecondary }]}>
                              → {formatPrescription({ ...te, plannedSets: te.plannedSets || 3 })}
                            </Text>
                          </Card>
                        </View>
                      );
                    })}
                  </View>
                )}

                <Button
                  fullWidth
                  size="lg"
                  variant="secondary"
                  onPress={() => {
                    Keyboard.dismiss();
                    setExercisePickerOpen(true);
                  }}
                  icon={<Plus size={16} color={tokens.textPrimary} />}
                >
                  Add Exercise
                </Button>
              </View>
            </ScrollView>
          </View>
          <Dialog
            isOpen={showTemplateDiscardConfirm}
            onClose={() => setShowTemplateDiscardConfirm(false)}
            title="Discard changes?"
            description="Your unsaved template changes will be lost."
            confirmText="Discard"
            confirmVariant="destructive"
            onConfirm={finishTemplateEditor}
            cancelText="Keep editing"
          />
        </KeyboardAvoidingView>
      )}

      {/* Exercise Picker Modal for Template Creation / Editing */}
      <ExercisePickerScreen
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
        sessions={sessions}
        sets={allSets}
        onStartWorkout={(tmpl) => handleStartSession(tmpl)}
      />

      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="workout" />

      <Dialog
        isOpen={isCreateWorkoutOptionsOpen}
        onClose={() => setIsCreateWorkoutOptionsOpen(false)}
        title="Create a workout"
        description="Choose how you want to get started."
        cancelText="Cancel"
      >
        <View style={{ gap: SPACING.sm }}>
          <Button
            fullWidth
            onPress={startNewTemplateCreation}
            icon={<Plus size={16} color="#000000" />}
          >
            Create New Template
          </Button>
          <Button
            fullWidth
            variant="secondary"
            onPress={() => {
              setIsCreateWorkoutOptionsOpen(false);
              handleStartSession();
            }}
            icon={<Dumbbell size={16} color={tokens.accent} />}
          >
            Start Empty Workout
          </Button>
          <Button
            fullWidth
            variant="secondary"
            onPress={() => {
              setIsCreateWorkoutOptionsOpen(false);
              onCreateWorkoutWithAi?.(
                'Help me create a workout template in REPLOOP. Ask about my training goal, experience, available equipment, and preferred session length if needed, then suggest a clear routine with exercises, sets, reps, and rest periods.',
              );
            }}
            icon={<Bot size={16} color={tokens.accent} />}
          >
            Create with AI
          </Button>
        </View>
      </Dialog>

      <Dialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete template?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be removed from this device and the cloud. Logged workouts stay untouched.`
            : undefined
        }
        confirmText="Delete"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteTarget) localDb.deleteTemplate(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
      <Modal
        visible={showWorkoutFeedback}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowWorkoutFeedback(false)}
      >
        <ReploopFeedbackScreen
          workoutName={feedbackWorkoutName}
          themeMode={resolvedMode}
          onClose={() => setShowWorkoutFeedback(false)}
          onContinue={() => setShowWorkoutFeedback(false)}
        />
      </Modal>
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  templateBuilderScreen: {
    ...StyleSheet.absoluteFill,
    left: -SPACING.screenPadding,
    right: -SPACING.screenPadding,
    minWidth: 0,
    boxSizing: 'border-box',
    zIndex: 50,
  },
  templateBuilderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    paddingHorizontal: 16,
    marginBottom: SPACING.lg,
  },
  templateBuilderBack: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  templateBuilderTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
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
  editorWrap: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  editorScroll: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  editorScrollContent: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    gap: 16,
    paddingBottom: SPACING.md,
  },
  templateBuilderSection: {
    marginHorizontal: 16,
    minWidth: 0,
  },
  templateDetailsCard: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    gap: 12,
  },
  modalSubSection: {
    minWidth: 0,
    marginHorizontal: 16,
    gap: 16,
  },
  modalSubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exerciseCard: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    alignSelf: 'stretch',
    boxSizing: 'border-box',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  templateExerciseCardWrap: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    alignSelf: 'stretch',
    boxSizing: 'border-box',
  },
  exerciseCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  },
  exerciseOrderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
    justifyContent: 'flex-end',
  },
  exercisePrescription: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyExerciseArea: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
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
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    gap: 16,
  },
  editorExText: {
    flex: 1,
    minWidth: 0,
  },
  editorExName: {
    fontSize: 13,
    fontWeight: '700',
  },
  editorExMeta: {
    fontSize: 10,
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
