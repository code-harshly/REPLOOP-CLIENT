import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  Dimensions,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { localDb, generateId } from '../../db/localDb';
import { WorkoutSession, LoggedSet, WorkoutTemplate, Exercise } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { BottomSheet } from '../../components/ui/Modals';
import { SegmentedControl } from '../../components/ui/BasicComponents';
import { PRLineChart } from '../../components/ui/DataVisuals';
import {
  ArrowLeft,
  SlidersHorizontal,
  Plus,
  Dumbbell,
  Clock,
  X,
  Trophy,
  TrendingUp,
  ChevronRight,
  Flame,
  Award,
  Sparkles,
  Footprints,
} from 'lucide-react-native';
import { kgToLb, lbToKg } from '../../lib/calc';
import { useWeeklySteps } from '../../lib/useWeeklySteps';

const { width } = Dimensions.get('window');

interface MuscleGroupPR {
  groupId: string;
  name: string;
  category: 'Upper Body' | 'Lower Body' | 'Arms' | 'Core';
  exercise: Exercise;
  bestWeightKg: number;
  bestReps: number;
  bestE1rmKg: number;
  prDate: string;
  isLogged: boolean;
  workingSessionCount: number;
  history: { date: string; bestWeightKg: number; bestE1rm: number }[];
  allGroupExercises: {
    exercise: Exercise;
    bestWeightKg: number;
    bestReps: number;
    bestE1rmKg: number;
    prDate: string;
    isLogged: boolean;
  }[];
  insight: string;
}

interface MuscleAnalysisScreenProps {
  onBack: () => void;
}

export const MuscleAnalysisScreen: React.FC<MuscleAnalysisScreenProps> = ({ onBack }) => {
  const { tokens, resolvedMode } = useTheme();

  const [user, setUser] = useState(localDb.getUser());
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [allSets, setAllSets] = useState<LoggedSet[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);

  // Modals / interactions
  const [selectedWorkoutModal, setSelectedWorkoutModal] = useState<string | null>(null);
  const [isWeightEditOpen, setIsWeightEditOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [volumeUnit, setVolumeUnit] = useState<'kg' | 'lb'>('kg');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [isStepsModalOpen, setIsStepsModalOpen] = useState(false);

  // PR Section States
  const [selectedMusclePR, setSelectedMusclePR] = useState<MuscleGroupPR | null>(null);
  const [activeModalExercise, setActiveModalExercise] = useState<Exercise | null>(null);
  const [chartMetric, setChartMetric] = useState<'weight' | 'e1rm'>('weight');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<'All' | 'Upper Body' | 'Lower Body' | 'Arms' | 'Core'>('All');

  useEffect(() => {
    const syncUserUnit = (u: ReturnType<typeof localDb.getUser>) => {
      setUser(u);
      // Single source of truth: profile weight pref. Default kg.
      const pref = u?.unitPrefs?.weight;
      setVolumeUnit(pref === 'lb' ? 'lb' : 'kg');
      if (u?.weightKg) {
        setWeightInput(
          pref === 'lb' ? String(Math.round(kgToLb(u.weightKg))) : String(u.weightKg)
        );
      } else {
        setWeightInput('');
      }
    };
    const u = localDb.getUser();
    syncUserUnit(u);
    setSessions(localDb.getSessions());
    setAllSets(localDb.getSets());
    setTemplates(localDb.getTemplates());

    const unsub = localDb.subscribe(() => {
      syncUserUnit(localDb.getUser());
      setSessions(localDb.getSessions());
      setAllSets(localDb.getSets());
      setTemplates(localDb.getTemplates());
    });
    return unsub;
  }, []);

  // Compute Volume lifted last 7 days
  const last7DaysVolume = useMemo(() => {
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const sessionMap = new Map<string, WorkoutSession>();
    sessions.forEach((s) => sessionMap.set(s.id, s));

    const recentWorkingSets = allSets.filter((st) => {
      if (st.type === 'warmup') return false;
      const s = sessionMap.get(st.sessionId);
      if (!s) return false;
      return new Date(s.startedAt).getTime() >= sevenDaysAgo;
    });

    const volKg = recentWorkingSets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
    // Logged data only — no demo fallback. Empty state handled by callers.
    if (volKg === 0) return 0;
    return Math.round(volumeUnit === 'lb' ? kgToLb(volKg) : volKg);
  }, [allSets, sessions, volumeUnit]);

  // Formatted volume string (e.g. "3.200" with dot styling)
  const formattedVolume = useMemo(() => {
    if (last7DaysVolume >= 1000) {
      const thousands = Math.floor(last7DaysVolume / 1000);
      const remainder = last7DaysVolume % 1000;
      return `${thousands}.${String(remainder).padStart(3, '0')}`;
    }
    return String(last7DaysVolume);
  }, [last7DaysVolume]);

  const bodyWeightDisplay = user?.weightKg
    ? volumeUnit === 'lb'
      ? String(Math.round(kgToLb(user.weightKg)))
      : String(user.weightKg)
    : '—';
  const bodyWeightUnitLabel = volumeUnit === 'lb' ? 'lb' : 'kg';

  // Live step counter (real device pedometer, shared with Home)
  const { weeklySteps, todaySteps, weeklyTotal, stepGoal } = useWeeklySteps();
  const stepProgress = Math.min(todaySteps / stepGoal, 1);

  // Set of dates (YYYY-MM-DD) that have logged workouts
  const loggedWorkoutDates = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((s) => {
      if (s.startedAt) {
        const d = new Date(s.startedAt);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        set.add(`${year}-${month}-${day}`);
      }
    });
    return set;
  }, [sessions]);

  // Dynamic 3-month rolling activity calendar ending at current month
  const calendarMonths = useMemo(() => {
    const now = new Date();
    const result = [];

    for (let offset = 2; offset >= 0; offset--) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const year = monthDate.getFullYear();
      const month = monthDate.getMonth();
      const monthName = monthDate.toLocaleString('en-US', { month: 'short' });

      // Exact number of days in this specific month (e.g. 28/29 for Feb, 30 for Apr/Jun/Sep/Nov, 31 for Jan/Mar/May/Jul/Aug/Oct/Dec)
      const totalDays = new Date(year, month + 1, 0).getDate();

      // Determine active dots for this month based on exact days (1 to totalDays)
      const activeDotIndices = new Set<number>();
      for (let day = 1; day <= totalDays; day++) {
        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (loggedWorkoutDates.has(dateKey)) {
          activeDotIndices.add(day - 1);
        }
      }

      result.push({
        name: monthName,
        year,
        month,
        totalDays,
        activeDotIndices,
      });
    }

    return result;
  }, [loggedWorkoutDates]);

  const handleSaveWeight = () => {
    const parsed = parseFloat(weightInput);
    if (!isNaN(parsed) && parsed > 0 && user) {
      const kg = volumeUnit === 'lb' ? lbToKg(parsed) : parsed;
      const updated = { ...user, weightKg: kg, updatedAt: new Date().toISOString() };
      localDb.setUser(updated);
      setUser(updated);
    }
    setIsWeightEditOpen(false);
  };

  const handleStartTemplate = (name: string) => {
    const now = new Date().toISOString();
    const session: WorkoutSession = {
      id: generateId(),
      userId: user?.id || 'default_user',
      templateId: null,
      name,
      startedAt: now,
      durationSeconds: 0,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertSession(session);
    setSelectedWorkoutModal(null);
    onBack();
  };

  // 10 Muscle Groups Configuration with standard baseline benchmark exercises
  const muscleGroupsConfig = useMemo(() => [
    { id: 'chest', name: 'Chest', category: 'Upper Body' as const, defaultExId: 'ex_bb_bench', defaultKg: 80, defaultReps: 8 },
    { id: 'back', name: 'Back', category: 'Upper Body' as const, defaultExId: 'ex_bb_deadlift', defaultKg: 120, defaultReps: 5 },
    { id: 'shoulders', name: 'Shoulders', category: 'Upper Body' as const, defaultExId: 'ex_overhead_press', defaultKg: 50, defaultReps: 8 },
    { id: 'quads', name: 'Quads', category: 'Lower Body' as const, defaultExId: 'ex_bb_squat', defaultKg: 100, defaultReps: 6 },
    { id: 'hamstrings', name: 'Hamstrings', category: 'Lower Body' as const, defaultExId: 'ex_rdl', defaultKg: 75, defaultReps: 8 },
    { id: 'glutes', name: 'Glutes', category: 'Lower Body' as const, defaultExId: 'ex_barbell_hip_thrust', defaultKg: 110, defaultReps: 10 },
    { id: 'calves', name: 'Calves', category: 'Lower Body' as const, defaultExId: 'ex_standing_calf_raise', defaultKg: 80, defaultReps: 12 },
    { id: 'triceps', name: 'Triceps', category: 'Arms' as const, defaultExId: 'ex_close_grip_bench', defaultKg: 65, defaultReps: 8 },
    { id: 'biceps', name: 'Biceps', category: 'Arms' as const, defaultExId: 'ex_bb_bicep_curl', defaultKg: 35, defaultReps: 10 },
    { id: 'core', name: 'Core', category: 'Core' as const, defaultExId: 'ex_hanging_leg_raise', defaultKg: 25, defaultReps: 15 },
  ], []);

  const sessionMap = useMemo(() => {
    const map = new Map<string, WorkoutSession>();
    sessions.forEach((s) => map.set(s.id, s));
    return map;
  }, [sessions]);

  // Compute Personal Records for every muscle group
  const muscleGroupPRs: MuscleGroupPR[] = useMemo(() => {
    const workingSets = allSets.filter((s) => s.type !== 'warmup');

    return muscleGroupsConfig.map((group) => {
      const groupExercises = EXERCISE_LIBRARY.filter(
        (ex) => ex.primaryMuscle.toLowerCase() === group.name.toLowerCase()
      );

      const analyzedExercises = groupExercises.map((ex) => {
        const exSets = workingSets.filter((s) => s.exerciseId === ex.id);
        let bestWeightKg = 0;
        let bestReps = 0;
        let bestE1rmKg = 0;
        let prDate = '';
        let isLogged = false;

        exSets.forEach((st) => {
          const e1rm = Math.round(st.weightKg * (1 + st.reps / 30));
          if (st.weightKg > bestWeightKg || (st.weightKg === bestWeightKg && st.reps > bestReps)) {
            bestWeightKg = st.weightKg;
            bestReps = st.reps;
            const sess = sessionMap.get(st.sessionId);
            prDate = sess?.startedAt ? sess.startedAt.slice(0, 10) : 'Recent';
            isLogged = true;
          }
          if (e1rm > bestE1rmKg) {
            bestE1rmKg = e1rm;
          }
        });

        const isDefaultBenchmark = ex.id === group.defaultExId;
        // Logged data only — no fabricated benchmark numbers.
        // Unlogged exercises stay at 0 with prDate '—'; isLogged flags real data.
        if (bestWeightKg === 0 && isDefaultBenchmark) {
          prDate = '—';
        } else if (bestWeightKg === 0) {
          prDate = '—';
        }

        return {
          exercise: ex,
          bestWeightKg,
          bestReps,
          bestE1rmKg,
          prDate: prDate || 'Recent',
          isLogged,
          loggedSetCount: exSets.length,
        };
      });

      analyzedExercises.sort((a, b) => {
        if (b.loggedSetCount !== a.loggedSetCount) return b.loggedSetCount - a.loggedSetCount;
        if (a.exercise.id === group.defaultExId) return -1;
        if (b.exercise.id === group.defaultExId) return 1;
        return b.bestE1rmKg - a.bestE1rmKg;
      });

      const topExData = analyzedExercises[0] || {
        exercise: EXERCISE_LIBRARY.find((e) => e.id === group.defaultExId) || EXERCISE_LIBRARY[0],
        bestWeightKg: 0,
        bestReps: 0,
        bestE1rmKg: 0,
        prDate: '—',
        isLogged: false,
        loggedSetCount: 0,
      };

      const topExercise = topExData.exercise;
      const exSets = workingSets.filter((s) => s.exerciseId === topExercise.id);
      const sessionHistoryMap = new Map<string, { weight: number; e1rm: number; date: string }>();

      exSets.forEach((st) => {
        const sess = sessionMap.get(st.sessionId);
        const dateStr = sess?.startedAt ? sess.startedAt.slice(5, 10) : 'Recent';
        const current = sessionHistoryMap.get(st.sessionId) || { weight: 0, e1rm: 0, date: dateStr };
        const e1rm = Math.round(st.weightKg * (1 + st.reps / 30));
        if (st.weightKg > current.weight) current.weight = st.weightKg;
        if (e1rm > current.e1rm) current.e1rm = e1rm;
        sessionHistoryMap.set(st.sessionId, current);
      });

      const history = Array.from(sessionHistoryMap.values()).map((v) => ({
        date: v.date,
        bestWeightKg: v.weight,
        bestE1rm: v.e1rm,
      }));
      // Logged data only — no fabricated Wk1→PR curve.

      let insight = `Log ${topExercise.name} sessions to build overload analysis for ${group.name}.`;
      if (topExData.isLogged && history.length >= 2) {
        const ratio = topExData.bestWeightKg / (user?.weightKg || 80);
        if (ratio >= 1.5) {
          insight = `Elite bodyweight relative strength on ${topExercise.name} (${ratio.toFixed(2)}x BW).`;
        } else if (ratio >= 1.0) {
          insight = `Advanced neuromuscular foundation on ${topExercise.name}. Consistent overload achieved.`;
        } else {
          insight = `Solid progressive adaptation recorded for ${group.name}.`;
        }
      } else if (topExData.isLogged) {
        insight = `First working sessions logged for ${group.name}. Keep logging to unlock trends.`;
      }

      return {
        groupId: group.id,
        name: group.name,
        category: group.category,
        exercise: topExercise,
        bestWeightKg: topExData.bestWeightKg,
        bestReps: topExData.bestReps,
        bestE1rmKg: topExData.bestE1rmKg,
        prDate: topExData.prDate,
        isLogged: topExData.isLogged,
        workingSessionCount: sessionHistoryMap.size,
        history,
        allGroupExercises: analyzedExercises.map((ae) => ({
          exercise: ae.exercise,
          bestWeightKg: ae.bestWeightKg,
          bestReps: ae.bestReps,
          bestE1rmKg: ae.bestE1rmKg,
          prDate: ae.prDate,
          isLogged: ae.isLogged,
        })),
        insight,
      };
    });
  }, [allSets, sessions, muscleGroupsConfig, sessionMap, user]);

  const filteredMusclePRs = useMemo(() => {
    if (selectedCategoryFilter === 'All') return muscleGroupPRs;
    return muscleGroupPRs.filter((m) => m.category === selectedCategoryFilter);
  }, [muscleGroupPRs, selectedCategoryFilter]);

  const modalExerciseHistory = useMemo(() => {
    if (!selectedMusclePR || !activeModalExercise) return [];
    const workingSets = allSets.filter(
      (s) => s.exerciseId === activeModalExercise.id && s.type !== 'warmup'
    );
    const sessionHistoryMap = new Map<string, { weight: number; e1rm: number; date: string }>();

    workingSets.forEach((st) => {
      const sess = sessionMap.get(st.sessionId);
      const dateStr = sess?.startedAt ? sess.startedAt.slice(5, 10) : 'Recent';
      const current = sessionHistoryMap.get(st.sessionId) || { weight: 0, e1rm: 0, date: dateStr };
      const e1rm = Math.round(st.weightKg * (1 + st.reps / 30));
      if (st.weightKg > current.weight) current.weight = st.weightKg;
      if (e1rm > current.e1rm) current.e1rm = e1rm;
      sessionHistoryMap.set(st.sessionId, current);
    });

    const history = Array.from(sessionHistoryMap.values()).map((v) => ({
      date: v.date,
      bestWeightKg: v.weight,
      bestE1rm: v.e1rm,
    }));

    // Logged data only — empty history renders PRLineChart empty state.

    return history;
  }, [selectedMusclePR, activeModalExercise, allSets, sessionMap]);

  const formatWeight = (kg: number) => {
    if (volumeUnit === 'lb') {
      return `${Math.round(kgToLb(kg))} lb`;
    }
    return `${kg} kg`;
  };

  const activeExPr = useMemo(() => {
    if (!selectedMusclePR || !activeModalExercise) return null;
    return selectedMusclePR.allGroupExercises.find(
      (ae) => ae.exercise.id === activeModalExercise.id
    ) || null;
  }, [selectedMusclePR, activeModalExercise]);

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 24,
      backgroundColor: tokens.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 16,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.surfaceElevated,
      borderWidth: 1,
      borderColor: tokens.border,
      marginRight: 12,
    },
    title: {
      fontSize: 30,
      fontWeight: '800',
      color: tokens.textPrimary,
      letterSpacing: -0.5,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    actionButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.surfaceElevated,
      borderWidth: 1,
      borderColor: tokens.border,
      marginLeft: 10,
    },
    filterDropdown: {
      marginBottom: 16,
      padding: 12,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    filterLabel: {
      fontSize: 12,
      fontWeight: '500',
      color: tokens.textSecondary,
    },
    unitToggle: {
      flexDirection: 'row',
      gap: 6,
    },
    unitPill: {
      fontSize: 12,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 8,
      fontWeight: '600',
    },
    grid: {
      gap: 12,
    },
    row: {
      flexDirection: 'row',
      gap: 12,
    },
    cardHalf: {
      flex: 1,
      borderRadius: 28,
      borderWidth: 1,
      borderColor: tokens.border,
      padding: 16,
      backgroundColor: tokens.surface,
      minHeight: 148,
      justifyContent: 'space-between',
    },
    cardWide: {
      borderRadius: 28,
      borderWidth: 1,
      borderColor: tokens.border,
      padding: 20,
      backgroundColor: tokens.surface,
      gap: 14,
    },
    stepIconBox: {
      width: 36,
      height: 36,
      borderRadius: 18,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepGoalPill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 12,
      borderWidth: 1,
    },
    stepGoalPillText: {
      fontSize: 11,
      fontWeight: '700',
    },
    stepValue: {
      fontSize: 22,
      fontWeight: '800',
      color: tokens.textPrimary,
      letterSpacing: -0.5,
    },
    stepGoalText: {
      fontSize: 12,
      fontWeight: '500',
      color: tokens.textSecondary,
    },
    stepProgressTrack: {
      height: 4,
      borderRadius: 2,
      width: '100%',
      overflow: 'hidden',
    },
    stepProgressFill: {
      height: '100%',
      borderRadius: 2,
    },
    cardVolume: {
      borderRadius: 24,
      borderWidth: 1,
      borderColor: tokens.border,
      padding: 16,
      backgroundColor: tokens.surface,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    cardPRs: {
      marginTop: 4,
      borderRadius: 28,
      borderWidth: 1,
      borderColor: tokens.border,
      padding: 20,
      backgroundColor: tokens.surface,
      gap: 16,
    },
    ringContainer: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringText: {
      position: 'absolute',
      fontSize: 14,
      fontWeight: 'bold',
      color: tokens.textPrimary,
    },
    cardLabel: {
      fontSize: 15,
      fontWeight: '600',
      color: tokens.textPrimary,
    },
    cardSublabel: {
      fontSize: 12,
      fontWeight: '500',
      color: tokens.textSecondary,
      marginTop: 4,
    },
    weightValue: {
      fontSize: 32,
      fontWeight: '800',
      color: tokens.textPrimary,
      letterSpacing: -1,
    },
    weightUnit: {
      fontSize: 16,
      fontWeight: '400',
      color: tokens.textSecondary,
      marginLeft: 6,
    },
    calendarHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    monthLabel: {
      flex: 1,
      textAlign: 'center',
      fontSize: 12,
      fontWeight: '600',
      color: tokens.textSecondary,
    },
    calendarGridContainer: {
      flexDirection: 'row',
      gap: 8,
    },
    calendarMonth: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      justifyContent: 'center',
      paddingVertical: 4,
    },
    dotCell: {
      width: 10,
      height: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    workoutListItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 12,
      borderTopWidth: 1,
      borderColor: tokens.border,
    },
    workoutListInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    volumeStats: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
    },
    dividerVertical: {
      width: 1,
      height: 36,
      backgroundColor: tokens.border,
    },
    volumeValueContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    volumeValue: {
      fontSize: 24,
      fontWeight: '800',
      color: tokens.textPrimary,
    },
    volumeUnit: {
      fontSize: 14,
      fontWeight: '400',
      color: tokens.textSecondary,
      marginLeft: 6,
    },
    prsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    prsTitleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    trophyIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.surfaceElevated,
      borderWidth: 1,
      borderColor: tokens.border,
    },
    prsTitle: {
      fontSize: 16,
      fontWeight: 'bold',
      color: tokens.textPrimary,
    },
    prsSubtitle: {
      fontSize: 12,
      fontWeight: '500',
      color: tokens.textSecondary,
      marginTop: 2,
    },
    categoryFilters: {
      flexDirection: 'row',
      gap: 8,
      paddingVertical: 2,
    },
    filterChip: {
      height: 34,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: 17,
      borderWidth: 1,
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: '600',
    },
    prGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingTop: 8,
    },
    prCard: {
      width: '48%',
      flexGrow: 1,
      minWidth: 0,
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: 16,
      backgroundColor: tokens.surfaceElevated,
      borderWidth: 1,
      borderColor: tokens.border,
      gap: 3,
    },
    prCardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    musclePill: {
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderRadius: 6,
      borderWidth: 1,
    },
    muscleText: {
      fontSize: 8,
      fontWeight: '600',
      letterSpacing: 0.5,
    },
    prCardName: {
      fontSize: 12,
      fontWeight: '600',
      marginTop: 3,
      letterSpacing: -0.2,
    },
    prCardValueRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 2,
    },
    prCardWeight: {
      fontSize: 18,
      fontWeight: '700',
      letterSpacing: -0.4,
    },
    prCardUnit: {
      fontSize: 10.5,
      fontWeight: '500',
    },
    prCardSubtext: {
      fontSize: 9.5,
      lineHeight: 13,
      fontWeight: '400',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderColor: tokens.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: tokens.textPrimary,
    },
    modalSubtitle: {
      fontSize: 12,
      color: tokens.textSecondary,
      marginTop: 2,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tokens.surfaceElevated,
    },
    modalInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 16,
      backgroundColor: tokens.surfaceElevated,
    },
    modalInfoTitle: {
      fontSize: 12,
      fontWeight: '600',
      color: tokens.textPrimary,
    },
    modalInfoSubtitle: {
      fontSize: 12,
      color: tokens.textSecondary,
    },
    modalActions: {
      flexDirection: 'row',
      gap: 10,
      paddingTop: 8,
    },
    cancelButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: tokens.surfaceElevated,
    },
    cancelButtonText: {
      fontSize: 14,
      fontWeight: '600',
      color: tokens.textSecondary,
    },
    startButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: '#22C55E',
    },
    startButtonText: {
      fontSize: 14,
      fontWeight: 'bold',
      color: '#000000',
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: tokens.surfaceElevated,
      borderColor: tokens.border,
    },
    input: {
      flex: 1,
      fontSize: 18,
      fontWeight: 'bold',
      color: tokens.textPrimary,
    },
    inputUnit: {
      fontSize: 14,
      fontWeight: '600',
      color: tokens.textSecondary,
    },
    bsContent: {
      gap: 16,
      paddingBottom: 8,
    },
    exerciseList: {
      flexDirection: 'row',
      gap: 6,
      paddingBottom: 4,
    },
    exerciseChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 12,
      borderWidth: 1,
    },
    exerciseChipText: {
      fontSize: 12,
      fontWeight: '600',
    },
    exerciseHighlight: {
      padding: 16,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceElevated,
      gap: 12,
    },
    highlightHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    highlightTitle: {
      fontSize: 16,
      fontWeight: 'bold',
      color: tokens.textPrimary,
    },
    highlightSubtitle: {
      fontSize: 12,
      color: tokens.textSecondary,
      marginTop: 2,
    },
    statsGrid: {
      flexDirection: 'row',
      gap: 8,
      paddingTop: 4,
      borderTopWidth: 1,
      borderColor: tokens.border,
    },
    statBox: {
      flex: 1,
      padding: 10,
      borderRadius: 12,
      backgroundColor: tokens.surface,
    },
    statLabel: {
      fontSize: 11,
      fontWeight: '500',
      color: tokens.textSecondary,
    },
    statValue: {
      fontSize: 18,
      fontWeight: '800',
      color: tokens.textPrimary,
      marginTop: 2,
    },
    statReps: {
      fontSize: 12,
      fontWeight: '600',
      color: tokens.textSecondary,
      marginLeft: 4,
    },
    chartContainer: {
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceElevated,
    },
    chartHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    chartTitle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      fontSize: 12,
      fontWeight: '600',
      color: tokens.textPrimary,
    },
    insightCard: {
      padding: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: tokens.border,
      backgroundColor: tokens.surfaceElevated,
      flexDirection: 'row',
      gap: 10,
    },
    insightTitle: {
      fontSize: 12,
      fontWeight: 'bold',
      color: tokens.textPrimary,
      marginBottom: 2,
    },
    insightText: {
      fontSize: 12,
      color: tokens.textSecondary,
      lineHeight: 18,
    },
    exerciseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 10,
      borderRadius: 12,
      borderWidth: 1,
      marginBottom: 6,
    },
    exerciseRowInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    activeIndicator: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    exerciseRowValue: {
      fontSize: 12,
      fontWeight: 'bold',
      color: tokens.textPrimary,
    },
    exerciseRowE1rm: {
      fontSize: 10,
      fontWeight: '500',
      color: tokens.textSecondary,
    },
  });

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Top Header Bar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable onPress={onBack} style={styles.backButton}>
            <ArrowLeft size={18} color={tokens.textSecondary} />
          </Pressable>
          <Text style={styles.title}>Workouts</Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setFilterMenuOpen(!filterMenuOpen)}
            style={styles.actionButton}
          >
            <SlidersHorizontal size={17} color={tokens.textSecondary} />
          </Pressable>

          <Pressable
            onPress={() => setSelectedWorkoutModal('New Workout')}
            style={styles.actionButton}
          >
            <Plus size={20} color={tokens.textPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Optional Filter bar dropdown */}
      {filterMenuOpen && (
        <View style={styles.filterDropdown}>
          <Text style={styles.filterLabel}>Volume Metric</Text>
          <View style={styles.unitToggle}>
            <Pressable
              onPress={() => setVolumeUnit('lb')}
              style={[
                styles.unitPill,
                {
                  backgroundColor: volumeUnit === 'lb' ? tokens.accent : tokens.surfaceElevated,
                },
              ]}
            >
              <Text style={{ color: volumeUnit === 'lb' ? tokens.onAccent : tokens.textSecondary, fontSize: 12, fontWeight: '600' }}>lb</Text>
            </Pressable>
            <Pressable
              onPress={() => setVolumeUnit('kg')}
              style={[
                styles.unitPill,
                {
                  backgroundColor: volumeUnit === 'kg' ? tokens.accent : tokens.surfaceElevated,
                },
              ]}
            >
              <Text style={{ color: volumeUnit === 'kg' ? tokens.onAccent : tokens.textSecondary, fontSize: 12, fontWeight: '600' }}>kg</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Main Grid Layout */}
      <View style={styles.grid}>
        {/* ROW 1: Two cards side by side */}
        <View style={styles.row}>
          {/* Card 1: Total Steps */}
          <Pressable
            style={styles.cardHalf}
            onPress={() => setIsStepsModalOpen(true)}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={[styles.stepIconBox, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                <Footprints size={18} color="#0EA5E9" />
              </View>
              <View style={[styles.stepGoalPill, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                <Text style={[styles.stepGoalPillText, { color: tokens.textSecondary }]}>
                  {Math.round(stepProgress * 100)}%
                </Text>
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <View>
                <Text style={styles.cardLabel}>Total steps</Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 2 }}>
                  <Text style={styles.stepValue}>{todaySteps.toLocaleString()}</Text>
                  <Text style={styles.stepGoalText}> / {stepGoal.toLocaleString()}</Text>
                </View>
              </View>

              <View style={[styles.stepProgressTrack, { backgroundColor: tokens.border }]}>
                <View
                  style={[
                    styles.stepProgressFill,
                    {
                      width: `${Math.min(Math.round(stepProgress * 100), 100)}%`,
                      backgroundColor: resolvedMode === 'dark' ? '#FFFFFF' : tokens.accent,
                    },
                  ]}
                />
              </View>
            </View>
          </Pressable>

          {/* Card 2: Body weight */}
          <Pressable
            onPress={() => setIsWeightEditOpen(true)}
            style={styles.cardHalf}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={styles.weightValue}>{bodyWeightDisplay}</Text>
                <Text style={styles.weightUnit}>{bodyWeightUnitLabel}</Text>
              </View>
              <SlidersHorizontal size={15} color={tokens.textSecondary} />
            </View>
            <View>
              <Text style={styles.cardLabel}>Body weight</Text>
              <Text style={styles.cardSublabel}>{user?.weightKg ? 'From profile' : 'Tap to log'}</Text>
            </View>
          </Pressable>
        </View>

        {/* ROW 2: Wide Card (Activity Dot Matrix) */}
        <View style={styles.cardWide}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
            <Text style={styles.cardLabel}>Workout Activity</Text>
            <Text style={styles.cardSublabel}>
              {sessions.filter((s) => s.status === 'completed' || s.durationSeconds > 0).length} logged
            </Text>
          </View>
          <View style={styles.calendarHeader}>
            {calendarMonths.map((m) => (
              <Text key={`${m.year}-${m.month}`} style={styles.monthLabel}>
                {m.name}
              </Text>
            ))}
          </View>
          <View style={styles.calendarGridContainer}>
            {calendarMonths.map((month) => (
              <View key={`${month.year}-${month.month}`} style={styles.calendarMonth}>
                {Array.from({ length: month.totalDays }).map((_, index) => {
                  const isActive = month.activeDotIndices.has(index);
                  return (
                    <View key={index} style={styles.dotCell}>
                      <View
                        style={[
                          styles.dot,
                          {
                            backgroundColor: isActive
                              ? resolvedMode === 'dark' ? '#FFFFFF' : tokens.accent
                              : resolvedMode === 'dark' ? '#2A2A2E' : tokens.ringTrack,
                            transform: [{ scale: isActive ? 1.3 : 1 }],
                          },
                        ]}
                      />
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {/* ROW 3: Wide Volume lifted Card */}
        <View style={styles.cardVolume}>
          <View>
            <Text style={styles.cardLabel}>Volume lifted</Text>
            <Text style={styles.cardSublabel}>Last 7 days</Text>
          </View>
          <View style={styles.volumeStats}>
            <View style={styles.dividerVertical} />
            <View style={styles.volumeValueContainer}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={styles.volumeValue}>{formattedVolume}</Text>
                <Text style={styles.volumeUnit}>{volumeUnit}</Text>
              </View>
              <SlidersHorizontal size={15} color={tokens.textSecondary} />
            </View>
          </View>
        </View>

        {/* ROW 4: Personal Records (PRs) */}
        <View style={styles.cardPRs}>
          <View style={styles.prsHeader}>
            <View style={styles.prsTitleContainer}>
              <View style={styles.trophyIconContainer}>
                <Trophy size={20} color={resolvedMode === 'dark' ? '#FFFFFF' : tokens.accent} />
              </View>
              <View>
                <Text style={styles.prsTitle}>Muscle Group PRs</Text>
                <Text style={styles.prsSubtitle}>All-time records & 1RM progression</Text>
              </View>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryFilters}>
            {(['All', 'Upper Body', 'Lower Body', 'Arms', 'Core'] as const).map((cat) => {
              const count = cat === 'All'
                ? muscleGroupPRs.length
                : muscleGroupPRs.filter((m) => m.category === cat).length;
              const isSelected = selectedCategoryFilter === cat;

              return (
                <Pressable
                  key={cat}
                  onPress={() => setSelectedCategoryFilter(cat)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    {
                      backgroundColor: isSelected ? tokens.accent : 'transparent',
                      borderColor: isSelected ? tokens.accent : tokens.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.filterChipText, { color: isSelected ? tokens.onAccent : tokens.textSecondary }]}>
                    {cat}
                    <Text style={{ color: isSelected ? tokens.onAccent : tokens.textDisabled }}> · {count}</Text>
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.prGrid}>
            {filteredMusclePRs.map((groupPr) => {
              const shortExerciseName = groupPr.exercise.name
                .replace(' (Barbell)', '')
                .replace('Barbell ', '')
                .replace('Dumbbell ', 'DB ');

              const displayWeight = volumeUnit === 'lb'
                ? Math.round(groupPr.bestWeightKg * 2.20462)
                : groupPr.bestWeightKg;

              const displayE1rm = volumeUnit === 'lb'
                ? Math.round(groupPr.bestE1rmKg * 2.20462)
                : groupPr.bestE1rmKg;

              return (
                <Pressable
                  key={groupPr.groupId}
                  onPress={() => {
                    setSelectedMusclePR(groupPr);
                    setActiveModalExercise(groupPr.exercise);
                  }}
                  style={({ pressed }) => [
                    styles.prCard,
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <View style={styles.prCardTop}>
                  <View style={[styles.musclePill, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                    <Text style={[styles.muscleText, { color: tokens.accent }]}>
                      {groupPr.name.toUpperCase()}
                    </Text>
                  </View>
                  <Trophy size={13} color={resolvedMode === 'dark' ? (tokens.premium ?? '#FFD700') : (tokens.premium ?? '#C9A84C')} />
                </View>

                <Text style={[styles.prCardName, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {shortExerciseName}
                </Text>

                <View style={styles.prCardValueRow}>
                  <Text style={[styles.prCardWeight, { color: tokens.textPrimary }]}>
                    {displayWeight}
                  </Text>
                  <Text style={[styles.prCardUnit, { color: tokens.textSecondary }]}>
                    {volumeUnit}
                  </Text>
                </View>

                <Text style={[styles.prCardSubtext, { color: tokens.textSecondary }]} numberOfLines={1}>
                  {groupPr.bestReps} reps • e1RM {displayE1rm}
                </Text>
              </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Modals */}
      {!!selectedWorkoutModal && (
      <BottomSheet
        isOpen
        onClose={() => setSelectedWorkoutModal(null)}
        size="sm"
        header={
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>{selectedWorkoutModal}</Text>
              <Text style={styles.modalSubtitle}>Scheduled routine split</Text>
            </View>
            <Pressable onPress={() => setSelectedWorkoutModal(null)} style={styles.closeButton}>
              <X size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>
        }
      >

            <View style={{ gap: 8 }}>
              <View style={styles.modalInfoRow}>
                <Dumbbell size={18} color={tokens.accent} />
                <View>
                  <Text style={styles.modalInfoTitle}>Compound focus</Text>
                  <Text style={styles.modalInfoSubtitle}>3–4 primary working exercises</Text>
                </View>
              </View>
              <View style={styles.modalInfoRow}>
                <Clock size={18} color={tokens.accent} />
                <View>
                  <Text style={styles.modalInfoTitle}>Estimated time</Text>
                  <Text style={styles.modalInfoSubtitle}>45–60 minutes</Text>
                </View>
              </View>
            </View>

            <View style={styles.modalActions}>
              <Pressable onPress={() => setSelectedWorkoutModal(null)} style={styles.cancelButton}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => handleStartTemplate(selectedWorkoutModal!)}
                style={styles.startButton}
              >
                <Text style={styles.startButtonText}>Start Workout</Text>
              </Pressable>
            </View>
      </BottomSheet>
      )}

      <BottomSheet
        isOpen={isWeightEditOpen}
        onClose={() => setIsWeightEditOpen(false)}
        size="sm"
        title="Log Body Weight"
      >

            <View>
              <Text style={[styles.filterLabel, { marginBottom: 8 }]}>Weight in {volumeUnit === 'lb' ? 'pounds (lb)' : 'kilograms (kg)'}</Text>
              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={weightInput}
                  onChangeText={setWeightInput}
                  placeholderTextColor={tokens.textDisabled}
                />
                <Text style={styles.inputUnit}>{volumeUnit}</Text>
              </View>
            </View>

            <View style={styles.modalActions}>
              <Pressable onPress={() => setIsWeightEditOpen(false)} style={styles.cancelButton}>
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSaveWeight} style={styles.startButton}>
                <Text style={styles.startButtonText}>Save</Text>
              </Pressable>
            </View>
      </BottomSheet>

      {selectedMusclePR && activeModalExercise && (
        <BottomSheet
          isOpen={!!selectedMusclePR}
          onClose={() => {
            setSelectedMusclePR(null);
            setActiveModalExercise(null);
          }}
          title={`${selectedMusclePR.name} Personal Records`}
          size="lg"
        >
          <View style={styles.bsContent}>
            {selectedMusclePR.allGroupExercises.length > 1 && (
              <View>
                <Text style={[styles.filterLabel, { marginBottom: 8, fontWeight: 'bold' }]}>
                  Select Exercise ({selectedMusclePR.allGroupExercises.length} tracked)
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.exerciseList}>
                  {selectedMusclePR.allGroupExercises.map((ae) => {
                    const isActive = activeModalExercise.id === ae.exercise.id;
                    return (
                      <Pressable
                        key={ae.exercise.id}
                        onPress={() => setActiveModalExercise(ae.exercise)}
                        style={[
                          styles.exerciseChip,
                          {
                            backgroundColor: isActive ? tokens.accent : tokens.surfaceElevated,
                            borderColor: isActive ? tokens.accent : tokens.border,
                          },
                        ]}
                      >
                        <Text style={[styles.exerciseChipText, { color: isActive ? tokens.onAccent : tokens.textPrimary }]}>{ae.exercise.name}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={styles.exerciseHighlight}>
              <View style={styles.highlightHeader}>
                <View>
                  <Text style={styles.highlightTitle}>{activeModalExercise.name}</Text>
                  <Text style={styles.highlightSubtitle}>
                    Equipment: {activeModalExercise.equipment} • {selectedMusclePR.category}
                  </Text>
                </View>
                <View style={[styles.trophyIconContainer, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                  <Trophy size={18} color={tokens.accent} />
                </View>
              </View>

              <View style={styles.statsGrid}>
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Max Working Weight</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <Text style={styles.statValue}>
                      {formatWeight(activeExPr?.bestWeightKg || selectedMusclePR.bestWeightKg)}
                    </Text>
                    <Text style={styles.statReps}>× {activeExPr?.bestReps || selectedMusclePR.bestReps} reps</Text>
                  </View>
                </View>

                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Estimated 1RM</Text>
                  <Text style={[styles.statValue, { color: tokens.accent }]}>
                    {formatWeight(activeExPr?.bestE1rmKg || selectedMusclePR.bestE1rmKg)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
              <Text style={{ fontSize: 12, fontWeight: 'bold', color: tokens.textPrimary }}>Progression Metric</Text>
              <View style={{ width: 200 }}>
                <SegmentedControl
                  options={[
                    { value: 'weight', label: 'Max Weight' },
                    { value: 'e1rm', label: 'Estimated 1RM' },
                  ]}
                  value={chartMetric}
                  onChange={(v) => setChartMetric(v as 'weight' | 'e1rm')}
                />
              </View>
            </View>

            <View style={styles.chartContainer}>
              <View style={styles.chartHeader}>
                <View style={styles.chartTitle}>
                  <TrendingUp size={14} color={tokens.textPrimary} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: tokens.textPrimary }}>Historical Progression</Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '500', color: tokens.textSecondary }}>Unit: {volumeUnit}</Text>
              </View>

              <PRLineChart
                unit={volumeUnit}
                data={modalExerciseHistory.map((h) => ({
                  date: h.date,
                  value: chartMetric === 'weight'
                    ? volumeUnit === 'lb' ? Math.round(h.bestWeightKg * 2.20462) : h.bestWeightKg
                    : volumeUnit === 'lb' ? Math.round(h.bestE1rm * 2.20462) : h.bestE1rm,
                }))}
              />
            </View>

            <View style={styles.insightCard}>
              <Sparkles size={16} color={tokens.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.insightTitle}>Overload Analysis</Text>
                <Text style={styles.insightText}>{selectedMusclePR.insight}</Text>
              </View>
            </View>

            <View>
              <Text style={[styles.filterLabel, { marginBottom: 8, fontWeight: 'bold', textTransform: 'uppercase' }]}>
                All {selectedMusclePR.name} Exercises ({selectedMusclePR.allGroupExercises.length})
              </Text>
              <View style={{ gap: 6 }}>
                {selectedMusclePR.allGroupExercises.map((ae) => {
                  const isCurrent = activeModalExercise.id === ae.exercise.id;
                  return (
                    <Pressable
                      key={ae.exercise.id}
                      onPress={() => setActiveModalExercise(ae.exercise)}
                      style={[
                        styles.exerciseRow,
                        {
                          backgroundColor: isCurrent ? tokens.surface : tokens.surfaceElevated,
                          borderColor: isCurrent ? tokens.accent : tokens.border,
                        },
                      ]}
                    >
                      <View style={styles.exerciseRowInfo}>
                        <View style={[styles.activeIndicator, { backgroundColor: isCurrent ? tokens.accent : tokens.textDisabled }]} />
                        <View>
                          <Text style={styles.exerciseRowValue}>{ae.exercise.name}</Text>
                          <Text style={styles.exerciseRowE1rm}>{ae.exercise.equipment}</Text>
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.exerciseRowValue}>{formatWeight(ae.bestWeightKg)} × {ae.bestReps}</Text>
                        <Text style={styles.exerciseRowE1rm}>e1RM: {formatWeight(ae.bestE1rmKg)}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              onPress={() => {
                setSelectedMusclePR(null);
                setActiveModalExercise(null);
              }}
              style={[styles.startButton, { marginTop: 8, width: '100%' }]}
            >
              <Text style={styles.startButtonText}>Done</Text>
            </Pressable>
          </View>
        </BottomSheet>
      )}
      {/* Weekly Steps Modal */}
      <BottomSheet
        isOpen={isStepsModalOpen}
        onClose={() => setIsStepsModalOpen(false)}
        title="Weekly Steps"
        maxHeight={Math.round(Dimensions.get('window').height * 0.65)}
      >
        <View style={{ gap: 16, paddingVertical: 8 }}>
          {/* Summary row */}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={[styles.cardHalf, { flex: 1, padding: 12, gap: 4 }]}>
              <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color: tokens.textSecondary }}>TODAY</Text>
              <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>
                {todaySteps.toLocaleString()}
              </Text>
              <Text style={{ fontSize: 10, color: tokens.textSecondary }}>Goal: {stepGoal.toLocaleString()}</Text>
            </View>
            <View style={[styles.cardHalf, { flex: 1, padding: 12, gap: 4 }]}>
              <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color: tokens.textSecondary }}>WEEKLY</Text>
              <Text style={{ fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>
                {weeklyTotal.toLocaleString()}
              </Text>
              <Text style={{ fontSize: 10, color: tokens.textSecondary }}>Avg: {Math.round(weeklyTotal / 7).toLocaleString()}/day</Text>
            </View>
          </View>

          {/* Bar chart */}
          <View style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surfaceElevated, gap: 12 }}>
            <Text style={{ fontSize: 9, fontWeight: '800', letterSpacing: 0.8, color: tokens.textSecondary }}>STEPS PER DAY</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 120, paddingTop: 16 }}>
              {weeklySteps.map((d, i) => {
                const maxSteps = Math.max(...weeklySteps.map((x) => x.steps), stepGoal);
                const barHeight = Math.max((d.steps / maxSteps) * 100, 4);
                const isToday = i === weeklySteps.length - 1;
                const hitGoal = d.steps >= stepGoal;
                return (
                  <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                    <Text style={{ fontSize: 8, fontWeight: '600', color: tokens.textSecondary }}>
                      {d.steps >= 1000 ? `${(d.steps / 1000).toFixed(1)}k` : d.steps}
                    </Text>
                    <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', width: '80%' }}>
                      <View
                        style={{
                          width: '100%',
                          height: barHeight,
                          borderRadius: 4,
                          minHeight: 4,
                          backgroundColor: isToday
                            ? tokens.accent
                            : hitGoal
                              ? '#22C55E'
                              : tokens.border,
                        }}
                      />
                    </View>
                    <Text style={{ fontSize: 10, fontWeight: isToday ? '800' : '600', color: isToday ? tokens.accent : tokens.textSecondary }}>
                      {d.day}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' }} />
              <Text style={{ fontSize: 10, color: tokens.textSecondary }}>Green = goal reached ({stepGoal.toLocaleString()} steps)</Text>
            </View>
          </View>
        </View>
      </BottomSheet>

      <View style={{ height: 80 }} />
    </ScrollView>
  );
};

