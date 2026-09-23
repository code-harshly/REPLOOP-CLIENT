import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable, TextInput, Modal, Dimensions } from 'react-native';
import { useTheme } from '../../theme/tokens';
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
import { ExercisePickerModal } from './ExercisePickerModal';
import {
  ChevronDown,
  Clock,
  MoreVertical,
  Plus,
  Trash2,
  ArrowLeftRight,
  Check,
  X,
  Dumbbell,
  Trophy,
} from 'lucide-react-native';

const { width } = Dimensions.get('window');

interface ActiveWorkoutViewProps {
  session: WorkoutSession;
  allSets: LoggedSet[];
  allSessions: WorkoutSession[];
  templates: WorkoutTemplate[];
  onFinishSession: () => void;
  onDiscardSession: () => void;
  onMinimize: () => void;
  elapsedSeconds: number;
}

export const ActiveWorkoutView: React.FC<ActiveWorkoutViewProps> = ({
  session,
  allSets,
  allSessions,
  templates,
  onFinishSession,
  onDiscardSession,
  onMinimize,
  elapsedSeconds,
}) => {
  const { tokens } = useTheme();

  // Unit preference (kg vs lb)
  const user = localDb.getUser();
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(user?.unitPrefs?.weight || 'kg');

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

  // Rest timer setting modal per exercise
  const [editingRestTimerExId, setEditingRestTimerExId] = useState<string | null>(null);

  // Active sets for this session
  const currentSets = useMemo(() => {
    return allSets.filter((s) => s.sessionId === session.id);
  }, [allSets, session.id]);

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

  const handleToggleSetComplete = (set: LoggedSet, exerciseId: string) => {
    const newStatus = !(set.completed ?? false);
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
    const existing = currentSets.find((s) => s.id === setId);
    if (!existing) return;
    const updated = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    localDb.upsertSet(updated);
  };

  const handleAddSet = (exerciseId: string) => {
    const exSets = currentSets
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.setIndex - b.setIndex);

    let nextWeight = 60;
    let nextReps = 8;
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

  const handleSetExerciseRest = (exerciseId: string, seconds: number) => {
    setRestDurations((prev) => ({ ...prev, [exerciseId]: seconds }));
    setEditingRestTimerExId(null);
  };

  const handleSelectExercise = (exercise: Exercise) => {
    const exSets = currentSets.filter((s) => s.exerciseId === exercise.id);
    if (exSets.length === 0) {
      const lastSets = getLastTimeSets(exercise.id);
      const initialWeight = lastSets && lastSets.length > 0 ? lastSets[0].weightKg : 50;
      const initialReps = lastSets && lastSets.length > 0 ? lastSets[0].reps : 10;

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
        performedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      localDb.upsertSet(newSet);
    }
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
              { backgroundColor: isRestTimerActive ? tokens.accent + '20' : tokens.surfaceElevated }
            ]}
          >
            <Clock size={20} color={isRestTimerActive ? tokens.accent : tokens.textPrimary} />
          </Pressable>

          <Pressable
            onPress={() => setShowFinishSummary(true)}
            style={[styles.finishButton, { backgroundColor: tokens.accent }]}
          >
            <Text style={styles.finishButtonText}>Finish</Text>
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
            <View style={[styles.emptyIconBox, { backgroundColor: tokens.accent + '15' }]}>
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
              <Plus size={20} color="#FFFFFF" />
              <Text style={styles.addExButtonText}>Add Exercise</Text>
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

            return (
              <View key={exId} style={[styles.exerciseCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                {/* Exercise Header */}
                <View style={styles.exHeader}>
                  <View style={styles.exInfo}>
                    <ExerciseThumbnail name={exercise.name} category={exercise.category} size={40} />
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

                {/* Notes */}
                <TextInput
                  placeholder="Add notes here..."
                  placeholderTextColor={tokens.textDisabled}
                  value={noteText}
                  onChangeText={(val) => {
                    const nextNotes = { ...exerciseNotes, [exId]: val };
                    setExerciseNotes(nextNotes);
                    localDb.upsertSession({ ...session, exerciseNotes: nextNotes, updatedAt: new Date().toISOString() });
                  }}
                  style={[styles.notesInput, { color: tokens.textPrimary }]}
                />

                {/* Rest Timer Toggle */}
                <Pressable onPress={() => setEditingRestTimerExId(exId)} style={styles.restTimerIndicator}>
                  <Clock size={14} color={tokens.accent} />
                  <Text style={[styles.restTimerText, { color: tokens.accent }]}>Rest: {formatDurationCol(currentRestSec)}</Text>
                </Pressable>

                {/* Table Header */}
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableLabel, { color: tokens.textSecondary, width: 40 }]}>SET</Text>
                  <Text style={[styles.tableLabel, { color: tokens.textSecondary, flex: 1 }]}>PREVIOUS</Text>
                  <Pressable onPress={() => setWeightUnit(u => u === 'kg' ? 'lb' : 'kg')} style={styles.unitToggle}>
                    <ArrowLeftRight size={10} color={tokens.textSecondary} />
                    <Text style={[styles.tableLabel, { color: tokens.textSecondary }]}>{weightUnit.toUpperCase()}</Text>
                  </Pressable>
                  <Text style={[styles.tableLabel, { color: tokens.textSecondary, width: 50, textAlign: 'center' }]}>REPS</Text>
                  <View style={{ width: 40, alignItems: 'center' }}>
                    <Check size={14} color={tokens.textSecondary} />
                  </View>
                </View>

                {/* Sets List */}
                <View style={styles.setsList}>
                  {exSets.map((st, sIdx) => {
                    const isCompleted = st.completed === true;
                    const prevSet = lastTimeSets && lastTimeSets[sIdx];
                    const prevText = prevSet ? `${prevSet.weightKg} × ${prevSet.reps}` : '-';
                    const displayWeight = weightUnit === 'lb' ? Math.round(kgToLb(st.weightKg)) : st.weightKg;

                    return (
                      <View
                        key={st.id}
                        style={[
                          styles.setRow,
                          {
                            backgroundColor: isCompleted ? tokens.success + '15' : tokens.surfaceElevated,
                            borderColor: isCompleted ? tokens.success + '40' : 'transparent',
                          }
                        ]}
                      >
                        <Pressable
                          onPress={() => {
                            const nextTypes: SetType[] = ['working', 'warmup', 'dropset', 'failure'];
                            const currIdx = nextTypes.indexOf(st.type);
                            handleUpdateSet(st.id, { type: nextTypes[(currIdx + 1) % nextTypes.length] });
                          }}
                          style={styles.setTypeBox}
                        >
                          <Text style={[styles.setTypeText, { color: st.type === 'working' ? tokens.textPrimary : tokens.accent }]}>
                            {st.type === 'warmup' ? 'W' : st.type === 'dropset' ? 'D' : st.type === 'failure' ? 'F' : sIdx + 1}
                          </Text>
                        </Pressable>

                        <Text style={[styles.prevSetText, { color: tokens.textSecondary, flex: 1 }]}>{prevText}</Text>

                        <TextInput
                          keyboardType="numeric"
                          value={String(displayWeight || '')}
                          onChangeText={(val) => {
                            const v = parseFloat(val) || 0;
                            const kgVal = weightUnit === 'lb' ? Math.round(lbToKg(v) * 10) / 10 : v;
                            handleUpdateSet(st.id, { weightKg: kgVal });
                          }}
                          style={[styles.setWeightInput, { color: tokens.textPrimary }]}
                        />

                        <TextInput
                          keyboardType="numeric"
                          value={String(st.reps || '')}
                          onChangeText={(val) => handleUpdateSet(st.id, { reps: parseInt(val) || 0 })}
                          style={[styles.setRepsInput, { color: tokens.textPrimary }]}
                        />

                        <Pressable
                          onPress={() => handleToggleSetComplete(st, exId)}
                          style={[
                            styles.setCheck,
                            {
                              backgroundColor: isCompleted ? tokens.success : tokens.surface,
                              borderColor: tokens.border,
                            }
                          ]}
                        >
                          {isCompleted && <Check size={16} color="#FFFFFF" />}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                {/* Add Set Button */}
                <Pressable
                  onPress={() => handleAddSet(exId)}
                  style={[styles.addSetRow, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}
                >
                  <Plus size={16} color={tokens.textPrimary} />
                  <Text style={[styles.addSetText, { color: tokens.textPrimary }]}>Add Set</Text>
                </Pressable>
              </View>
            );
          })
        )}

        <View style={styles.footerActions}>
          <Pressable
            onPress={() => setIsExercisePickerOpen(true)}
            style={[styles.bottomAddEx, { backgroundColor: tokens.accent + '15', borderColor: tokens.accent + '40' }]}
          >
            <Plus size={20} color={tokens.accent} />
            <Text style={[styles.bottomAddExText, { color: tokens.accent }]}>Add Exercise</Text>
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
              <Pressable onPress={() => adjustRestTimer(-15)} style={[styles.restAdjust, { backgroundColor: tokens.accent + '15' }]}>
                <Text style={[styles.restAdjustText, { color: tokens.accent }]}>-15</Text>
              </Pressable>

              <Text style={[styles.restTime, { color: tokens.textPrimary }]}>{formatRestMMSS(restRemainingSeconds)}</Text>

              <Pressable onPress={() => adjustRestTimer(15)} style={[styles.restAdjust, { backgroundColor: tokens.accent + '15' }]}>
                <Text style={[styles.restAdjustText, { color: tokens.accent }]}>+15</Text>
              </Pressable>

              <Pressable onPress={skipRestTimer} style={[styles.restSkip, { backgroundColor: tokens.accent }]}>
                <Text style={styles.restSkipText}>Skip</Text>
              </Pressable>
            </View>

            <View style={[styles.restProgressTrack, { backgroundColor: tokens.surfaceElevated }]}>
              <View
                style={[
                  styles.restProgressFill,
                  {
                    backgroundColor: tokens.accent,
                    width: `${restTotalSeconds > 0 ? (restRemainingSeconds / restTotalSeconds) * 100 : 0}%`,
                  }
                ]}
              />
            </View>
          </View>
        </View>
      )}

      {/* 5. MODALS */}
      <ExercisePickerModal
        isOpen={isExercisePickerOpen}
        onClose={() => setIsExercisePickerOpen(false)}
        selectedExerciseIds={activeExerciseIds}
        title="Add Exercise"
        onSelectExercise={handleSelectExercise}
      />

      {/* Rest Timer Config Modal */}
      <Modal visible={!!editingRestTimerExId} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.restConfigCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>Set Rest Timer</Text>
              <Pressable onPress={() => setEditingRestTimerExId(null)}>
                <X size={20} color={tokens.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.restOptionGrid}>
              {[30, 60, 90, 120, 150, 180, 240, 300].map(sec => (
                <Pressable
                  key={sec}
                  onPress={() => handleSetExerciseRest(editingRestTimerExId!, sec)}
                  style={[
                    styles.restOption,
                    { backgroundColor: (restDurations[editingRestTimerExId!] || 120) === sec ? tokens.accent : tokens.surfaceElevated }
                  ]}
                >
                  <Text style={[styles.restOptionText, { color: (restDurations[editingRestTimerExId!] || 120) === sec ? '#FFF' : tokens.textPrimary }]}>
                    {formatDurationCol(sec)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* Discard Confirmation */}
      <Modal visible={showDiscardModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.confirmCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
            <Text style={[styles.confirmTitle, { color: tokens.textPrimary }]}>Discard Workout?</Text>
            <Text style={[styles.confirmText, { color: tokens.textSecondary }]}>
              Are you sure you want to cancel? Any unsaved sets will be lost.
            </Text>
            <View style={styles.confirmActions}>
              <Pressable onPress={() => { setShowDiscardModal(false); onDiscardSession(); }} style={[styles.confirmBtn, { backgroundColor: tokens.destructive }]}>
                <Text style={styles.confirmBtnText}>Discard</Text>
              </Pressable>
              <Pressable onPress={() => setShowDiscardModal(false)} style={[styles.confirmBtn, { backgroundColor: tokens.surfaceElevated }]}>
                <Text style={[styles.confirmBtnText, { color: tokens.textPrimary }]}>Resume</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Finish Summary */}
      <Modal visible={showFinishSummary} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.summaryCard, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
            <View style={[styles.trophyIcon, { backgroundColor: tokens.accent + '20' }]}>
              <Trophy size={32} color={tokens.accent} />
            </View>
            <Text style={[styles.summaryTitle, { color: tokens.textPrimary }]}>Workout Complete!</Text>
            <Text style={[styles.summaryText, { color: tokens.textSecondary }]}>Great job! Here is your summary:</Text>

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

            <Pressable onPress={handleConfirmFinish} style={[styles.saveBtn, { backgroundColor: tokens.accent }]}>
              <Text style={styles.saveBtnText}>Save Workout</Text>
            </Pressable>
            <Pressable onPress={() => setShowFinishSummary(false)} style={styles.continueBtn}>
              <Text style={[styles.continueBtnText, { color: tokens.textSecondary }]}>Continue Working Out</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
    paddingBottom: 100,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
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
    paddingHorizontal: 8,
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
    width: 60,
    justifyContent: 'center',
  },
  setsList: {
    gap: 8,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  setTypeBox: {
    width: 32,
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
    width: 60,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 4,
  },
  setRepsInput: {
    width: 50,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 4,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  restConfigCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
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
  confirmCard: {
    width: '100%',
    maxWidth: 300,
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
  },
  confirmTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  confirmText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  confirmActions: {
    width: '100%',
    gap: 12,
  },
  confirmBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  summaryCard: {
    width: '100%',
    maxWidth: 360,
    padding: 24,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
  },
  trophyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 4,
  },
  summaryText: {
    fontSize: 13,
    marginBottom: 24,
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
  saveBtn: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  continueBtn: {
    paddingVertical: 12,
  },
  continueBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
