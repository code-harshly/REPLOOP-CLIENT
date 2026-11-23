import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, Animated, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { BottomSheet, Dialog } from '../../components/ui/Modals';
import {
  WorkoutSession,
  LoggedSet,
  Exercise,
  SetType,
  WorkoutTemplate,
} from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { kgToLb, lbToKg } from '../../lib/calc';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { ExercisePickerScreen } from './ExercisePickerScreen';
import { carryWeightToFollowingSets, formatPrescription } from './prescription';
import { isSetReadyToComplete } from './setCompletion';
import { warn } from '../../lib/feedback';
import {
  ChevronDown,
  Clock,
  MoreVertical,
  Plus,
  ArrowLeftRight,
  Check,
  Dumbbell,
  Trash2,
  Trophy,
} from 'lucide-react-native';
import { getActiveWorkoutDiagnostics, type WorkoutDiagnostic } from './workoutDiagnostics';
import { WorkoutDiagnosticCard } from './WorkoutDiagnosticCard';
import { useWorkoutDiagnosticCooldowns } from './useWorkoutDiagnosticCooldowns';

interface ActiveWorkoutViewProps {
  session: WorkoutSession;
  allSets: LoggedSet[];
  allSessions: WorkoutSession[];
  templates: WorkoutTemplate[];
  onFinishSession: () => void;
  onDiscardSession: () => void;
  onMinimize: () => void;
  elapsedSeconds: number;
  onAskAiAboutExercise?: (prompt: string) => void;
}

const SET_TYPE_OPTIONS: { value: SetType; label: string }[] = [
  { value: 'working', label: 'Working set' },
  { value: 'warmup', label: 'Warmup set' },
  { value: 'failure', label: 'Failure set' },
  { value: 'dropset', label: 'Drop set' },
];

/**
 * Fixed label hues for special set types, chosen to read on both light and
 * dark rows (the theme has no amber/blue tokens). Failure reuses the
 * theme-aware destructive red; working follows primary text.
 */
const SET_TYPE_FIXED_COLORS: Partial<Record<SetType, string>> = {
  warmup: '#EAB308',
  dropset: '#3B82F6',
};

const SetCompletionControl: React.FC<{
  completed: boolean;
  disabled: boolean;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  backgroundColor: string;
  borderColor: string;
  successColor: string;
  disabledOpacity: number;
}> = ({ completed, disabled, onPress, style, backgroundColor, borderColor, successColor, disabledOpacity }) => {
  const checkScale = React.useRef(new Animated.Value(1)).current;
  const wasCompleted = React.useRef(completed);

  useEffect(() => {
    if (completed && !wasCompleted.current) {
      checkScale.setValue(0.65);
      Animated.spring(checkScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 24,
        bounciness: 12,
      }).start();
    } else if (!completed) {
      checkScale.setValue(1);
    }
    wasCompleted.current = completed;
  }, [completed, checkScale]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled, selected: completed }}
      style={[
        style,
        {
          backgroundColor: completed ? successColor : backgroundColor,
          borderColor: completed ? successColor : borderColor,
          opacity: completed || !disabled ? 1 : disabledOpacity,
        },
      ]}
    >
      {completed ? (
        <Animated.View style={{ transform: [{ scale: checkScale }] }}>
          <Check size={16} color="#FFFFFF" />
        </Animated.View>
      ) : null}
    </Pressable>
  );
};

/**
 * Primary action blue for workout CTAs (Finish, Add Set, rest timer).
 * Blue-600 with white text stays legible in both themes; rows stay neutral.
 */
const ACTION_BLUE = '#2563EB';
const ON_ACTION_BLUE = '#FFFFFF';

export const ActiveWorkoutView: React.FC<ActiveWorkoutViewProps> = ({
  session,
  allSets,
  allSessions,
  templates,
  onFinishSession,
  onDiscardSession,
  elapsedSeconds,
  onAskAiAboutExercise,
}) => {
  const { tokens } = useTheme();

  // Unit preference (kg vs lb)
  const user = localDb.getUser();
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(user?.unitPrefs?.weight || 'kg');
  const [weightDrafts, setWeightDrafts] = useState<Record<string, string>>({});
  const autoFilledWeightSetIds = React.useRef(new Set<string>());
  const { isCoolingDown, suppress } = useWorkoutDiagnosticCooldowns(session.userId);

  // Exercise notes state: { [exerciseId]: string }
  const [exerciseNotes, setExerciseNotes] = useState<Record<string, string>>(() => {
    return session.exerciseNotes || {};
  });

  // Rest Timer durations per exercise in seconds (default 120s = 2min)
  const [restDurations, setRestDurations] = useState<Record<string, number>>({});

  // Active Rest Timer state
  const [isRestTimerActive, setIsRestTimerActive] = useState<boolean>(false);
  const [restTotalSeconds, setRestTotalSeconds] = useState<number>(120);
  const [restRemainingSeconds, setRestRemainingSeconds] = useState<number>(120);

  // Exercise picker modal
  const [isExercisePickerOpen, setIsExercisePickerOpen] = useState(false);

  // Discard confirmation modal
  const [showDiscardModal, setShowDiscardModal] = useState(false);

  // Finish Workout modal
  const [showFinishSummary, setShowFinishSummary] = useState(false);

  // 3-dots exercise menu state
  const [activeMenuExId, setActiveMenuExId] = useState<string | null>(null);

  // Set options popup state (opened by tapping a set number)
  const [setMenuSetId, setSetMenuSetId] = useState<string | null>(null);
  const [setDeleteConfirmId, setSetDeleteConfirmId] = useState<string | null>(null);

  // Rest timer setting modal per exercise
  const [editingRestTimerExId, setEditingRestTimerExId] = useState<string | null>(null);

  // Active sets for this session
  const currentSets = useMemo(() => {
    return allSets.filter((s) => s.sessionId === session.id);
  }, [allSets, session.id]);

  const setTypeColor = (type: SetType): string => {
    if (type === 'failure') return tokens.destructive;
    return SET_TYPE_FIXED_COLORS[type] ?? tokens.textPrimary;
  };

  // Distinct exercise IDs in this session
  const activeExerciseIds = useMemo(() => {
    const ids: string[] = [];
    if (session.templateId) {
      const tmpl = templates.find((t) => t.id === session.templateId);
      if (tmpl) {
        tmpl.exercises.forEach((te) => {
          if (!ids.includes(te.exerciseId)) ids.push(te.exerciseId);
        });
      }
    }
    currentSets.forEach((st) => {
      if (!ids.includes(st.exerciseId)) ids.push(st.exerciseId);
    });
    return ids;
  }, [session, templates, currentSets]);

  const activeDiagnostics = useMemo(() => {
    const diagnostics = new Map<string, WorkoutDiagnostic[]>();
    activeExerciseIds.forEach((exerciseId) => {
      const exercise = EXERCISE_LIBRARY.find((item) => item.id === exerciseId);
      if (!exercise) return;
      const exerciseDiagnostics = getActiveWorkoutDiagnostics(
        exerciseId,
        exercise.name,
        session.id,
        allSessions,
        allSets,
        weightUnit,
      );
      if (exerciseDiagnostics.length > 0) diagnostics.set(exerciseId, exerciseDiagnostics);
    });
    return diagnostics;
  }, [activeExerciseIds, session.id, allSessions, allSets, weightUnit]);

  const handleConfirmFinish = () => {
    onFinishSession();
  };

  // REST TIMER TICKER
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (isRestTimerActive && restRemainingSeconds > 0) {
      timer = setInterval(() => {
        setRestRemainingSeconds((prev) => {
          if (prev <= 1) {
            // Timer finished
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isRestTimerActive, restRemainingSeconds]);

  // Start rest timer helper
  const startRestTimer = (seconds?: number) => {
    const total = seconds ?? restTotalSeconds;
    setRestTotalSeconds(total);
    setRestRemainingSeconds(total);
    setIsRestTimerActive(true);
  };

  // Adjust rest timer (+15s / -15s)
  const adjustRestTimer = (delta: number) => {
    setRestRemainingSeconds((prev) => {
      const next = Math.max(0, prev + delta);
      if (next > restTotalSeconds) {
        setRestTotalSeconds(next);
      }
      return next;
    });
  };

  const skipRestTimer = () => {
    setIsRestTimerActive(false);
    setRestRemainingSeconds(0);
  };

  const formatDurationCol = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    if (mins === 0) return `${s}s`;
    return `${mins}min ${s}s`;
  };

  const formatRestMMSS = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const completedSets = useMemo(() => {
    return currentSets.filter((s) => s.completed !== false);
  }, [currentSets]);

  const totalVolumeKg = useMemo(() => {
    return completedSets.reduce((sum, s) => {
      return sum + (s.weightKg || 0) * (s.reps || 0);
    }, 0);
  }, [completedSets]);

  const displayVolume = useMemo(() => {
    if (weightUnit === 'lb') {
      const volLb = Math.round(kgToLb(totalVolumeKg));
      return `${volLb.toLocaleString()} lb`;
    }
    return `${Math.round(totalVolumeKg).toLocaleString()} kg`;
  }, [totalVolumeKg, weightUnit]);

  const getLastTimeSets = (exerciseId: string) => {
    const completedSessions = allSessions
      .filter((s) => s.status === 'completed' && s.id !== session.id)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

    for (const prevSession of completedSessions) {
      const sSets = allSets.filter((st) => st.sessionId === prevSession.id && st.exerciseId === exerciseId);
      if (sSets.length > 0) {
        return sSets.sort((a, b) => a.setIndex - b.setIndex);
      }
    }
    return null;
  };

  /** Most recent non-empty note logged for this exercise (any past session). */
  const getLastTimeNote = (exerciseId: string): string | null => {
    const completedSessions = allSessions
      .filter((s) => s.status === 'completed' && s.id !== session.id)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

    for (const prevSession of completedSessions) {
      const note = prevSession.exerciseNotes?.[exerciseId]?.trim();
      if (note) return note;
    }
    return null;
  };

  const handleToggleSetComplete = (set: LoggedSet, exerciseId: string) => {
    const newStatus = !(set.completed ?? false);
    if (newStatus && !isSetReadyToComplete(set)) {
      warn();
      return;
    }
    const updatedSet: LoggedSet = {
      ...set,
      completed: newStatus,
      updatedAt: new Date().toISOString(),
    };
    localDb.upsertSet(updatedSet);

    if (newStatus) {
      const exRest = restDurations[exerciseId] || 120;
      startRestTimer(exRest);
    }
  };

  const handleUpdateSet = (setId: string, updates: Partial<LoggedSet>) => {
    const existing = localDb.getSets(session.id).find((s) => s.id === setId);
    if (!existing) return;
    const updatedAt = new Date().toISOString();
    const updated: LoggedSet = {
      ...existing,
      ...updates,
      updatedAt,
    };
    // Editing a previously completed row back to an empty value must not
    // leave an invalid completed set in the workout history.
    if (updated.completed && !isSetReadyToComplete(updated)) {
      updated.completed = false;
    }
    localDb.upsertSet(updated);
    if (updates.weightKg != null) {
      autoFilledWeightSetIds.current.delete(setId);
      const propagatedSets = carryWeightToFollowingSets(
        localDb.getSets(session.id),
        setId,
        updates.weightKg,
        updatedAt,
        autoFilledWeightSetIds.current,
      );
      propagatedSets.forEach((set) => {
        localDb.upsertSet(set);
        if (set.weightKg === 0) {
          autoFilledWeightSetIds.current.delete(set.id);
        } else {
          autoFilledWeightSetIds.current.add(set.id);
        }
      });
    }
  };

  const handleAddSet = (exerciseId: string) => {
    const exSets = currentSets
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.setIndex - b.setIndex);

    // Copy the previous row so logging stays fast; brand-new rows stay
    // blank (0 renders as empty) instead of inventing a default load.
    let nextWeight = 0;
    let nextReps = 0;
    let nextType: SetType = 'working';

    if (exSets.length > 0) {
      const last = exSets[exSets.length - 1];
      nextWeight = last.weightKg;
      nextReps = last.reps;
      nextType = 'working';
    }

    const newSet: LoggedSet = {
      id: generateId(),
      userId: session.userId,
      sessionId: session.id,
      exerciseId,
      setIndex: exSets.length + 1,
      weightKg: nextWeight,
      reps: nextReps,
      type: nextType,
      completed: false,
      performedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    localDb.upsertSet(newSet);
  };

  const handleRemoveExercise = (exerciseId: string) => {
    const exSets = currentSets.filter((s) => s.exerciseId === exerciseId);
    exSets.forEach((s) => localDb.deleteSet(s.id));
    setActiveMenuExId(null);
  };

  const handleRemoveSet = (setId: string) => {
    localDb.deleteSet(setId);
    setSetDeleteConfirmId(null);
    setSetMenuSetId(null);
  };

  // Set options popup: resolve the target set plus its display position and
  // exercise name. Position is positional (same as the rendered number), so
  // deletions never leave visual gaps.
  const menuSet = setMenuSetId ? currentSets.find((s) => s.id === setMenuSetId) ?? null : null;
  const menuSetPosition = menuSet
    ? currentSets
        .filter((s) => s.exerciseId === menuSet.exerciseId)
        .sort((a, b) => a.setIndex - b.setIndex)
        .findIndex((s) => s.id === menuSet.id) + 1
    : 0;
  const menuSetExerciseName = menuSet
    ? EXERCISE_LIBRARY.find((e) => e.id === menuSet.exerciseId)?.name ?? 'Exercise'
    : '';
  const deleteTargetSet = setDeleteConfirmId
    ? currentSets.find((s) => s.id === setDeleteConfirmId) ?? null
    : null;
  const deleteTargetPosition = deleteTargetSet
    ? currentSets
        .filter((s) => s.exerciseId === deleteTargetSet.exerciseId)
        .sort((a, b) => a.setIndex - b.setIndex)
        .findIndex((s) => s.id === deleteTargetSet.id) + 1
    : 0;

  const handleSetExerciseRest = (exerciseId: string, seconds: number) => {
    setRestDurations((prev) => ({ ...prev, [exerciseId]: seconds }));
    setEditingRestTimerExId(null);
  };

  const handleSelectExercise = (exercise: Exercise) => {
    const exSets = currentSets.filter((s) => s.exerciseId === exercise.id);
    if (exSets.length !== 0) return;
    const now = new Date().toISOString();
    const lastSets = getLastTimeSets(exercise.id);
    // Performed before: expand with the last performance (same count,
    // previous weights/reps). Otherwise one prescription-seeded row.
    if (lastSets && lastSets.length > 0) {
      lastSets.forEach((prev, i) => {
        localDb.upsertSet({
          id: generateId(),
          userId: session.userId,
          sessionId: session.id,
          exerciseId: exercise.id,
          setIndex: i + 1,
          weightKg: prev.weightKg || 0,
          reps: prev.reps || 0,
          type: prev.type || 'working',
          completed: false,
          performedAt: now,
          createdAt: now,
          updatedAt: now,
        });
      });
      return;
    }
    // Coach prescription wins when present; unprescribed fields stay blank
    // (0 renders as empty). Exercises outside any template start blank too.
    const prescribed = session.templateId
      ? templates
        .find((t) => t.id === session.templateId)
        ?.exercises.find((te) => te.exerciseId === exercise.id)
      : undefined;
    const initialWeight = prescribed ? (prescribed.plannedWeightKg ?? 0) : 0;
    const initialReps = prescribed ? (prescribed.plannedReps ?? 0) : 0;

    const newSet: LoggedSet = {
      id: generateId(),
      userId: session.userId,
      sessionId: session.id,
      exerciseId: exercise.id,
      setIndex: 1,
      weightKg: initialWeight,
      reps: initialReps,
      type: 'working',
      completed: false,
      performedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertSet(newSet);
  };

  return (
    <View style={[styles.container, { backgroundColor: tokens.bg }]}>
      {/* 1. TOP HEADER */}
      <View style={[styles.header, { backgroundColor: tokens.surface, borderBottomColor: tokens.border }]}>
        <View style={styles.headerLeft}>
          <Pressable onPress={() => setShowDiscardModal(true)} style={styles.headerIcon}>
            <ChevronDown size={24} color={tokens.textPrimary} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
            {session.name || 'Log Workout'}
          </Text>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            onPress={() => {
              if (isRestTimerActive) skipRestTimer();
              else startRestTimer(120);
            }}
            style={[
              styles.restTimerToggle,
              { backgroundColor: isRestTimerActive ? ACTION_BLUE : tokens.surfaceElevated }
            ]}
          >
            <Clock size={20} color={isRestTimerActive ? ON_ACTION_BLUE : tokens.textPrimary} />
          </Pressable>

          <Pressable
            onPress={() => setShowFinishSummary(true)}
            style={[styles.finishButton, { backgroundColor: ACTION_BLUE }]}
          >
            <Text style={[styles.finishButtonText, { color: ON_ACTION_BLUE }]}>Finish</Text>
          </Pressable>
        </View>
      </View>

      {/* 2. STATS SUMMARY BAR */}
      <View style={[styles.statsBar, { backgroundColor: tokens.surface, borderBottomColor: tokens.border }]}>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Duration</Text>
          <Text style={[styles.statValue, { color: tokens.accent }]}>{formatDurationCol(elapsedSeconds)}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Volume</Text>
          <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{displayVolume}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Sets</Text>
          <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{completedSets.length}</Text>
        </View>
      </View>

      {/* 3. EXERCISE CARDS CONTAINER */}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {activeExerciseIds.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
            <View style={[styles.emptyIconBox, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1 }]}>
              <Dumbbell size={28} color={tokens.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>Start Your Workout</Text>
            <Text style={[styles.emptySubtitle, { color: tokens.textSecondary }]}>
              Add exercises to record your weights, reps, and track your rest timers.
            </Text>
            <Pressable
              onPress={() => setIsExercisePickerOpen(true)}
              style={[styles.addExButton, { backgroundColor: tokens.accent }]}
            >
              <Plus size={20} color={tokens.onAccent} />
              <Text style={[styles.addExButtonText, { color: tokens.onAccent }]}>Add Exercise</Text>
            </Pressable>
          </View>
        ) : (
          activeExerciseIds.map((exId) => {
            const exercise = EXERCISE_LIBRARY.find((e) => e.id === exId);
            if (!exercise) return null;

            const exSets = currentSets
              .filter((s) => s.exerciseId === exId)
              .sort((a, b) => a.setIndex - b.setIndex);

            const lastTimeSets = getLastTimeSets(exId);
            const currentRestSec = restDurations[exId] || 120;
            const noteText = exerciseNotes[exId] || '';
            const lastNote = getLastTimeNote(exId);
            // Coach prescription from the source template, if any.
            const sourceTemplate = session.templateId
              ? templates.find((t) => t.id === session.templateId)
              : undefined;
            const prescription = sourceTemplate?.exercises.find((te) => te.exerciseId === exId);
            const exerciseDiagnostics = activeDiagnostics.get(exId) ?? [];
            const diagnostic = exerciseDiagnostics.find(
              (item) => !isCoolingDown(item.type, item.cooldownScopeId),
            );
            const suppressExerciseDiagnostics = () => {
              exerciseDiagnostics.forEach((item) => suppress(item.type, item.cooldownScopeId));
            };

            return (
              <View key={exId} style={[styles.exerciseCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                {/* Exercise Header */}
                <View style={styles.exHeader}>
                  <View style={styles.exInfo}>
                    <ExerciseThumbnail name={exercise.name} images={exercise.images} size={40} />
                    <Pressable onPress={() => setIsExercisePickerOpen(true)}>
                      <Text style={[styles.exName, { color: tokens.accent }]}>{exercise.name}</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => setActiveMenuExId(activeMenuExId === exId ? null : exId)}
                    style={styles.menuButton}
                  >
                    <MoreVertical size={20} color={tokens.textSecondary} />
                  </Pressable>

                  {/* Menu Overlay */}
                  {activeMenuExId === exId && (
                    <View style={[styles.menuOverlay, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                      <Pressable style={styles.menuItem} onPress={() => { setActiveMenuExId(null); setIsExercisePickerOpen(true); }}>
                        <Text style={[styles.menuItemText, { color: tokens.textPrimary }]}>Replace Exercise</Text>
                      </Pressable>
                      <Pressable style={styles.menuItem} onPress={() => { setActiveMenuExId(null); setEditingRestTimerExId(exId); }}>
                        <Text style={[styles.menuItemText, { color: tokens.textPrimary }]}>Change Rest Timer</Text>
                      </Pressable>
                      <View style={[styles.menuDivider, { backgroundColor: tokens.border }]} />
                      <Pressable style={styles.menuItem} onPress={() => handleRemoveExercise(exId)}>
                        <Text style={[styles.menuItemText, { color: tokens.destructive }]}>Remove Exercise</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Notes: coach/last note as the editable placeholder */}
                <TextInput
                  placeholder={prescription?.note?.trim() || lastNote || 'Add notes here...'}
                  placeholderTextColor={tokens.textDisabled}
                  value={noteText}
                  onChangeText={(val) => {
                    const nextNotes = { ...exerciseNotes, [exId]: val };
                    setExerciseNotes(nextNotes);
                    localDb.upsertSession({ ...session, exerciseNotes: nextNotes, updatedAt: new Date().toISOString() });
                  }}
                  style={[styles.notesInput, { color: tokens.textPrimary }]}
                />

                {/* Coach prescription target */}
                {prescription && (prescription.plannedReps || prescription.plannedWeightKg) ? (
                  <View style={styles.targetBox}>
                    <Text style={[styles.targetText, { color: tokens.accent }]}>
                      Target: {formatPrescription(prescription)}
                    </Text>
                  </View>
                ) : null}

                {/* Rest Timer Toggle */}
                <Pressable onPress={() => setEditingRestTimerExId(exId)} style={styles.restTimerIndicator}>
                  <Clock size={14} color={ACTION_BLUE} />
                  <Text style={[styles.restTimerText, { color: ACTION_BLUE }]}>Rest: {formatDurationCol(currentRestSec)}</Text>
                </Pressable>

                {/* Table Header */}
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableLabel, styles.setColumn, { color: tokens.textSecondary }]}>SET</Text>
                  <Text style={[styles.tableLabel, { color: tokens.textSecondary, flex: 1 }]}>PREVIOUS</Text>
                  <Pressable
                    onPress={() => {
                      setWeightDrafts({});
                      setWeightUnit((unit) => unit === 'kg' ? 'lb' : 'kg');
                    }}
                    style={styles.unitToggle}
                  >
                    <ArrowLeftRight size={10} color={tokens.textSecondary} />
                    <Text style={[styles.tableLabel, { color: tokens.textSecondary }]}>{weightUnit.toUpperCase()}</Text>
                  </Pressable>
                  <Text style={[styles.tableLabel, styles.repsColumn, { color: tokens.textSecondary }]}>REPS</Text>
                  <View style={styles.checkColumn}>
                    <Check size={14} color={tokens.textSecondary} />
                  </View>
                </View>

                {/* Sets List */}
                <View style={styles.setsList}>
                  {exSets.map((st, sIdx) => {
                    const isCompleted = st.completed === true;
                    const canComplete = isSetReadyToComplete(st);
                    const prevSet = lastTimeSets && lastTimeSets[sIdx];
                    const prevText = prevSet ? `${prevSet.weightKg} × ${prevSet.reps}` : '-';
                    const displayWeight = weightUnit === 'lb'
                      ? Math.round(kgToLb(st.weightKg) * 2) / 2
                      : st.weightKg;

                    return (
                      <View
                        key={st.id}
                        style={[
                          styles.setRow,
                          {
                            backgroundColor: isCompleted ? tokens.surfaceElevated : tokens.surface,
                            borderColor: isCompleted ? tokens.success : tokens.border,
                          }
                        ]}
                      >
                      <Pressable
                          onPress={() => setSetMenuSetId(st.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`Set options for set ${sIdx + 1}`}
                          style={styles.setTypeBox}
                        >
                          <Text style={[styles.setTypeText, { color: setTypeColor(st.type) }]}>
                            {st.type === 'warmup' ? 'W' : st.type === 'dropset' ? 'D' : st.type === 'failure' ? 'F' : sIdx + 1}
                          </Text>
                        </Pressable>

                        <Text style={[styles.prevSetText, { color: tokens.textSecondary, flex: 1 }]}>{prevText}</Text>

                        <TextInput
                          keyboardType="decimal-pad"
                          value={weightDrafts[st.id] ?? String(displayWeight || '')}
                          onChangeText={(val) => {
                            if (!/^\d*\.?\d*$/.test(val)) return;
                            setWeightDrafts((previous) => ({ ...previous, [st.id]: val }));
                            if (val === '') {
                              handleUpdateSet(st.id, { weightKg: 0 });
                              return;
                            }
                            const value = Number.parseFloat(val);
                            if (Number.isFinite(value)) {
                              const kgVal = weightUnit === 'lb'
                                ? Math.round(lbToKg(value) * 10) / 10
                                : value;
                              handleUpdateSet(st.id, { weightKg: kgVal });
                            }
                          }}
                          onEndEditing={() => {
                            setWeightDrafts((previous) => {
                              const next = { ...previous };
                              delete next[st.id];
                              return next;
                            });
                          }}
                          style={[
                            styles.setWeightInput,
                            {
                              color: tokens.textPrimary,
                              backgroundColor: tokens.surfaceElevated,
                              borderColor: tokens.border,
                            },
                          ]}
                        />

                        <TextInput
                          keyboardType="numeric"
                          value={String(st.reps || '')}
                          onChangeText={(val) => handleUpdateSet(st.id, { reps: parseInt(val) || 0 })}
                          style={[
                            styles.setRepsInput,
                            {
                              color: tokens.textPrimary,
                              backgroundColor: tokens.surfaceElevated,
                              borderColor: tokens.border,
                            },
                          ]}
                        />

                        <View style={styles.checkColumn}>
                          <SetCompletionControl
                            completed={isCompleted}
                            disabled={!isCompleted && !canComplete}
                            onPress={() => handleToggleSetComplete(st, exId)}
                            style={styles.setCheck}
                            backgroundColor={tokens.surface}
                            borderColor={ACTION_BLUE}
                            successColor={tokens.success}
                            disabledOpacity={0.35}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>

                {/* Add Set Button */}
                <Pressable
                  onPress={() => handleAddSet(exId)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add Set for ${exercise.name}`}
                  style={[styles.addSetRow, { backgroundColor: tokens.surfaceElevated, borderColor: ACTION_BLUE }]}
                >
                  <Plus size={16} color={ACTION_BLUE} />
                  <Text style={[styles.addSetText, { color: ACTION_BLUE }]}>Add Set</Text>
                </Pressable>
                {diagnostic ? (
                  <WorkoutDiagnosticCard
                    diagnostic={diagnostic}
                    accessibilityPrefix={exercise.name}
                    onDismiss={suppressExerciseDiagnostics}
                    onFix={() => {
                      suppressExerciseDiagnostics();
                      onAskAiAboutExercise?.(diagnostic.prompt);
                    }}
                  />
                ) : null}
              </View>
            );
          })
        )}

        <View style={styles.footerActions}>
          <Pressable
            onPress={() => setIsExercisePickerOpen(true)}
            style={[styles.bottomAddEx, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
          >
            <Plus size={20} color={tokens.accent} />
            <Text style={[styles.bottomAddExText, { color: tokens.textPrimary }]}>Add Exercise</Text>
          </Pressable>

          <Pressable onPress={() => setShowDiscardModal(true)} style={styles.cancelButton}>
            <Text style={[styles.cancelButtonText, { color: tokens.destructive }]}>Cancel Workout</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* 4. REST TIMER OVERLAY */}
      {isRestTimerActive && (
        <View style={styles.restOverlay}>
          <View style={[styles.restCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
            <View style={styles.restTop}>
              <Pressable onPress={() => adjustRestTimer(-15)} style={[styles.restAdjust, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1 }]}>
                <Text style={[styles.restAdjustText, { color: ACTION_BLUE }]}>-15</Text>
              </Pressable>

              <Text style={[styles.restTime, { color: tokens.textPrimary }]}>{formatRestMMSS(restRemainingSeconds)}</Text>

              <Pressable onPress={() => adjustRestTimer(15)} style={[styles.restAdjust, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1 }]}>
                <Text style={[styles.restAdjustText, { color: ACTION_BLUE }]}>+15</Text>
              </Pressable>

              <Pressable onPress={skipRestTimer} style={[styles.restSkip, { backgroundColor: ACTION_BLUE }]}>
                <Text style={[styles.restSkipText, { color: ON_ACTION_BLUE }]}>Skip</Text>
              </Pressable>
            </View>

            <View style={[styles.restProgressTrack, { backgroundColor: tokens.surfaceElevated }]}>
              <View
                style={[
                  styles.restProgressFill,
                  {
                    backgroundColor: ACTION_BLUE,
                    width: `${restTotalSeconds > 0 ? (restRemainingSeconds / restTotalSeconds) * 100 : 0}%`,
                  }
                ]}
              />
            </View>
          </View>
        </View>
      )}

      {/* 5. MODALS */}
      <ExercisePickerScreen
        isOpen={isExercisePickerOpen}
        onClose={() => setIsExercisePickerOpen(false)}
        selectedExerciseIds={activeExerciseIds}
        title="Add Exercise"
        onSelectExercise={handleSelectExercise}
      />

      {/* Rest Timer Config Sheet */}
      <BottomSheet
        isOpen={!!editingRestTimerExId}
        onClose={() => setEditingRestTimerExId(null)}
        size="sm"
        title="Set Rest Timer"
      >
        <View style={styles.restOptionGrid}>
          {[30, 60, 90, 120, 150, 180, 240, 300].map(sec => (
            <Pressable
              key={sec}
              onPress={() => handleSetExerciseRest(editingRestTimerExId!, sec)}
              style={[
                styles.restOption,
                { backgroundColor: (restDurations[editingRestTimerExId!] || 120) === sec ? ACTION_BLUE : tokens.surfaceElevated }
              ]}
            >
              <Text style={[styles.restOptionText, { color: (restDurations[editingRestTimerExId!] || 120) === sec ? ON_ACTION_BLUE : tokens.textPrimary }]}>
                {formatDurationCol(sec)}
              </Text>
            </Pressable>
          ))}
        </View>
      </BottomSheet>

      {/* Discard Confirmation */}
      <Dialog
        isOpen={showDiscardModal}
        onClose={() => setShowDiscardModal(false)}
        title="Discard Workout?"
        description="Are you sure you want to cancel? Any unsaved sets will be lost."
        confirmText="Discard"
        confirmVariant="destructive"
        cancelText="Resume"
        onConfirm={() => { setShowDiscardModal(false); onDiscardSession(); }}
      />

      {/* Finish Summary */}
      <Dialog
        isOpen={showFinishSummary}
        onClose={() => setShowFinishSummary(false)}
        title="Workout Complete!"
        description="Great job! Here is your summary:"
        confirmText="Save Workout"
        cancelText="Continue Working Out"
        onConfirm={handleConfirmFinish}
      >
        <View style={styles.summaryTrophyRow}>
          <View style={[styles.trophyIcon, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1 }]}>
            <Trophy size={32} color={tokens.accent} />
          </View>
        </View>
        <View style={[styles.summaryStats, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
          <View style={styles.summaryStat}>
            <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Time</Text>
            <Text style={[styles.statValue, { color: tokens.accent }]}>{formatDurationCol(elapsedSeconds)}</Text>
          </View>
          <View style={styles.summaryStat}>
            <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Volume</Text>
            <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{displayVolume}</Text>
          </View>
          <View style={styles.summaryStat}>
            <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Sets</Text>
            <Text style={[styles.statValue, { color: tokens.textPrimary }]}>{completedSets.length}</Text>
          </View>
        </View>
      </Dialog>

      {/* Set Options Sheet (opened by tapping a set number) */}
      <BottomSheet
        isOpen={menuSet !== null}
        onClose={() => setSetMenuSetId(null)}
        size="sm"
        title={menuSet ? `Set ${menuSetPosition}` : 'Set options'}
        subtitle={menuSet ? menuSetExerciseName : undefined}
      >
        {menuSet && (
          <View>
            {SET_TYPE_OPTIONS.map((opt) => {
              const selected = menuSet.type === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    handleUpdateSet(menuSet.id, { type: opt.value });
                    setSetMenuSetId(null);
                  }}
                  style={[styles.menuItem, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
                >
                  <Text style={[styles.menuItemText, { color: tokens.textPrimary }]}>
                    {opt.label}
                  </Text>
                  {selected && <Check size={16} color={tokens.accent} />}
                </Pressable>
              );
            })}
            <View style={[styles.menuDivider, { backgroundColor: tokens.border }]} />
            <Pressable
              style={[styles.menuItem, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}
              accessibilityRole="button"
              accessibilityLabel={`Remove set ${menuSetPosition}`}
              onPress={() => {
                setSetMenuSetId(null);
                setSetDeleteConfirmId(menuSet.id);
              }}
            >
              <Trash2 size={16} color={tokens.destructive} />
              <Text style={[styles.menuItemText, { color: tokens.destructive }]}>Remove set</Text>
            </Pressable>
          </View>
        )}
      </BottomSheet>

      {/* Remove Set Confirmation */}
      <Dialog
        isOpen={deleteTargetSet !== null}
        onClose={() => setSetDeleteConfirmId(null)}
        title="Remove set?"
        description={
          deleteTargetSet
            ? `Set ${deleteTargetPosition} will be removed from this workout. Logged history stays untouched.`
            : undefined
        }
        confirmText="Remove"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteTargetSet) handleRemoveSet(deleteTargetSet.id);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    zIndex: 40,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerIcon: {
    padding: 4,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  restTimerToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  finishButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  statsBar: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 120,
  },
  emptyCard: {
    padding: 32,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyIconBox: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  addExButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
  },
  addExButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  exerciseCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  exHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  exInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exName: {
    fontSize: 16,
    fontWeight: '700',
  },
  menuButton: {
    padding: 4,
  },
  menuOverlay: {
    position: 'absolute',
    right: 0,
    top: 30,
    width: 180,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 4,
  },
  menuItem: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  menuItemText: {
    fontSize: 13,
    fontWeight: '500',
  },
  menuDivider: {
    height: 1,
    marginVertical: 4,
  },
  notesInput: {
    fontSize: 12,
    padding: 0,
  },
  targetBox: {
    gap: 2,
  },
  targetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  restTimerIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  restTimerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
  },
  setColumn: {
    width: 40,
    textAlign: 'center',
  },
  repsColumn: {
    width: 56,
    textAlign: 'center',
  },
  checkColumn: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  unitToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 64,
    justifyContent: 'center',
  },
  setsList: {
    gap: 8,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  setTypeBox: {
    width: 40,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTypeText: {
    fontSize: 14,
    fontWeight: '800',
  },
  prevSetText: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  setWeightInput: {
    width: 56,
    marginHorizontal: 4,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  setRepsInput: {
    width: 48,
    marginHorizontal: 4,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  setCheck: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    marginTop: 4,
  },
  addSetText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerActions: {
    gap: 12,
    marginTop: 8,
  },
  bottomAddEx: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  bottomAddExText: {
    fontSize: 15,
    fontWeight: '700',
  },
  cancelButton: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  restOverlay: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    zIndex: 100,
  },
  restCard: {
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
  },
  restTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  restAdjust: {
    width: 40,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restAdjustText: {
    fontSize: 13,
    fontWeight: '700',
  },
  restTime: {
    fontSize: 24,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  restSkip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  restSkipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  restProgressTrack: {
    height: 4,
    borderRadius: 2,
    marginTop: 12,
    overflow: 'hidden',
  },
  restProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  restOptionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  restOption: {
    width: '47%',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  restOptionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  summaryTrophyRow: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 4,
  },
  trophyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  summaryStats: {
    flexDirection: 'row',
    width: '100%',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 24,
  },
  summaryStat: {
    flex: 1,
    alignItems: 'center',
  },
});
