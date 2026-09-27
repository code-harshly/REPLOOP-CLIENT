import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Dimensions,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/tokens';
import { User, LoggedSet, WorkoutSession, Exercise, WorkoutTemplate } from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { getRandomQuoteObject, MOTIVATIONAL_QUOTES, parseQuoteText } from '../../data/quotes';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { calculateE1RM, kgToLb } from '../../lib/calc';
import { useWeeklySteps } from '../../lib/useWeeklySteps';
import { useSleepLog, formatClockTime } from '../../lib/useSleepLog';
import { AnchoredMenu, BottomSheet } from '../../components/ui/Modals';
import { Card, SectionHeader, SegmentedControl, Button, NumberInput } from '../../components/ui/BasicComponents';
import { PRLineChart, ChartPoint, ProgressRing } from '../../components/ui/DataVisuals';
import { SPACING, BORDER_RADIUS, SHADOWS } from '../../theme/spacing';
import {
  Dumbbell,
  Trophy,
  ArrowUpRight,
  TrendingUp,
  Play,
  ChevronRight,
  Plus,
  Calendar,
  Flame,
  Award,
  Moon,
} from 'lucide-react-native';
import { WorkoutPreviewModal } from '../workout/WorkoutPreviewModal';
import { MotivationQuotesModal } from './MotivationQuotesModal';
import { safeStorage } from '../../storage/storageAdapter';

interface HomeScreenProps {
  user: User | null;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  onNavigateToWorkout: () => void;
  onOpenMuscleAnalysis: () => void;
}

interface TopLiftData {
  exercise: Exercise;
  workingSessionCount: number;
  bestWeightKg: number;
  bestE1rm: number;
  prDate: string;
  history: {
    sessionId: string;
    date: string;
    bestWeightKg: number;
    bestE1rm: number;
  }[];
  insight: string;
}

// Quote text -> author resolution now lives in src/data/quotes.ts (single source of truth).
// HomeScreen uses parseQuoteText() from the dataset — no duplicate author map.
const getQuoteAndAuthor = parseQuoteText;

// Quote-of-the-day storage: one pinned quote per calendar date.
const getTodayKey = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

const persistDailyQuote = async (quote: string) => {
  try {
    await safeStorage.setItem(
      'motivation_quote_of_day',
      JSON.stringify({ date: getTodayKey(), quote })
    );
  } catch {
    // ignore — quote still shown for this session
  }
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  user,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  onNavigateToWorkout,
  onOpenMuscleAnalysis,
}) => {
  const { tokens, resolvedMode } = useTheme();
  // Single source of truth for weight display: profile pref, default kg.
  const weightUnit: 'kg' | 'lb' = user?.unitPrefs?.weight === 'lb' ? 'lb' : 'kg';
  const displayWeightValue = (kg: number) =>
    weightUnit === 'lb' ? Math.round(kgToLb(kg)) : kg;
  const displayDelta = (deltaKg: number) =>
    weightUnit === 'lb' ? Math.round(kgToLb(Math.abs(deltaKg))) : Math.abs(deltaKg);
  const avatarButtonRef = useRef<View>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [quote, setQuote] = useState('');
  // True once the launch effect has resolved the quote of the day.
  // Until then the card shows neutral skeleton bars instead of the
  // placeholder text, so no wrong quote ever flashes on screen.
  const [quoteReady, setQuoteReady] = useState(false);
  const [isQuotesModalOpen, setIsQuotesModalOpen] = useState(false);
  const [customQuotes, setCustomQuotes] = useState<string[]>([]);
  const [selectedCustomQuote, setSelectedCustomQuote] = useState<string>('');

  const { text: quoteTextDisplay, author: quoteAuthor } = useMemo(() => {
    return getQuoteAndAuthor(quote);
  }, [quote]);

  const insets = useSafeAreaInsets();
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(localDb.getActiveSession());
  const [topLifts, setTopLifts] = useState<TopLiftData[]>([]);
  const [selectedLift, setSelectedLift] = useState<TopLiftData | null>(null);
  const [chartMetric, setChartMetric] = useState<'weight' | 'e1rm'>('weight');
  const [completedCount, setCompletedCount] = useState(0);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [allSets, setAllSets] = useState<LoggedSet[]>([]);
  const [isWorkoutPreviewOpen, setIsWorkoutPreviewOpen] = useState(false);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [isStepsModalOpen, setIsStepsModalOpen] = useState(false);
  const [isWorkoutHistoryOpen, setIsWorkoutHistoryOpen] = useState(false);
  const [isPrHistoryOpen, setIsPrHistoryOpen] = useState(false);
  const [isTotalSetsGraphOpen, setIsTotalSetsGraphOpen] = useState(false);

  // ── Live step counter (real device pedometer) ──────────────────────
  const { weeklySteps, todaySteps, weeklyTotal, stepGoal } = useWeeklySteps();
  const stepProgress = Math.min(todaySteps / stepGoal, 1);

  // ── Sleep log (bedtime mode + manual) ────────────────────────────────
  const {
    sleepHours, sleepTarget, setSleepHours, todayKey,
    bedtimeISO, elapsedHours, startSleep, endSleep, cancelSleep,
  } = useSleepLog();
  const sleepProgress = bedtimeISO != null
    ? Math.min(elapsedHours / sleepTarget, 1)
    : Math.min(sleepHours / sleepTarget, 1);
  const sleepRingLabel = bedtimeISO != null
    ? `${elapsedHours}h`
    : sleepHours > 0 ? `${sleepHours}h` : '—';
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [sleepInput, setSleepInput] = useState(7);

  // Apply a quote immediately AND pin it as today's pick so tab switches
  // and restarts (which remount Home and re-run the launch effect) can't
  // wipe out manual shuffle / pin actions.
  const applyQuote = (next: string) => {
    setQuote(next);
    void persistDailyQuote(next);
  };

  // Pick a fresh random quote (built-in library + user customs).
  // Used for manual Shuffle; the daily quote is handled by the launch effect.
  const shuffleQuote = (currentCustoms: string[] = customQuotes) => {
    const pool = [...MOTIVATIONAL_QUOTES, ...currentCustoms];
    if (pool.length === 0) return;
    if (pool.length === 1) {
      applyQuote(pool[0]);
      return;
    }

    let next = pool[Math.floor(Math.random() * pool.length)];
    let attempts = 0;
    while (next === quote && attempts < 5) {
      next = pool[Math.floor(Math.random() * pool.length)];
      attempts++;
    }
    // Guarantee a visible change when the pool allows it.
    if (next === quote) {
      const other = pool.find((q) => q !== quote);
      if (other !== undefined) next = other;
    }
    applyQuote(next);
  };

  // Load custom quotes, then show the quote of the day (fixed per date,
  // re-rolled once daily so it changes day-to-day, not every re-open).
  useEffect(() => {
    const loadSettings = async () => {
      let loadedCustoms: string[] = [];

      try {
        const savedCustomQuotes = await safeStorage.getItem('custom_motivation_quotes');
        if (savedCustomQuotes) {
          loadedCustoms = JSON.parse(savedCustomQuotes);
        }
        setCustomQuotes(loadedCustoms);

        const savedSelectedCustom = await safeStorage.getItem('selected_custom_quote');
        if (savedSelectedCustom) {
          setSelectedCustomQuote(savedSelectedCustom);
        } else if (loadedCustoms.length > 0) {
          setSelectedCustomQuote(loadedCustoms[0]);
        }
      } catch (e) {
        console.error('Home: Error loading settings', e);
      }

      const todayKey = getTodayKey();
      try {
        const saved = await safeStorage.getItem('motivation_quote_of_day');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.date === todayKey && typeof parsed.quote === 'string' && parsed.quote) {
            setQuote(parsed.quote);
            return;
          }
        }
      } catch {
        // fall through to re-roll
      }

      const pool = [...MOTIVATIONAL_QUOTES, ...loadedCustoms];
      const fresh = pool[Math.floor(Math.random() * pool.length)] ?? getRandomQuoteObject().text;
      setQuote(fresh);
      await persistDailyQuote(fresh);
    };

    loadSettings().finally(() => setQuoteReady(true));
  }, []);

  const handleAddCustomQuote = async (newQ: string) => {
    const updated = [newQ, ...customQuotes];
    setCustomQuotes(updated);
    setSelectedCustomQuote(newQ);
    applyQuote(newQ);
    await safeStorage.setItem('custom_motivation_quotes', JSON.stringify(updated));
    await safeStorage.setItem('selected_custom_quote', newQ);
  };

  const handleDeleteCustomQuote = async (index: number) => {
    const deletedQuote = customQuotes[index];
    const updated = customQuotes.filter((_, i) => i !== index);
    setCustomQuotes(updated);
    await safeStorage.setItem('custom_motivation_quotes', JSON.stringify(updated));

    if (deletedQuote === quote) {
      if (updated.length > 0) {
        setSelectedCustomQuote(updated[0]);
        applyQuote(updated[0]);
        await safeStorage.setItem('selected_custom_quote', updated[0]);
      } else {
        setSelectedCustomQuote('');
        const pool = [...MOTIVATIONAL_QUOTES];
        const fresh = pool[Math.floor(Math.random() * pool.length)];
        applyQuote(fresh);
      }
    } else if (deletedQuote === selectedCustomQuote && updated.length > 0) {
      setSelectedCustomQuote(updated[0]);
      await safeStorage.setItem('selected_custom_quote', updated[0]);
    }
  };

  const handleSelectCustomQuote = async (q: string) => {
    setSelectedCustomQuote(q);
    applyQuote(q);
    await safeStorage.setItem('selected_custom_quote', q);
  };

  // Compute Top 3 Lifts and Total workout count from localDb
  const refreshHomeData = () => {
    setTemplates(localDb.getTemplates());
    const allS = localDb.getSessions();
    setSessions(allS);
    const completed = allS.filter((s) => s.status === 'completed');
    setCompletedCount(completed.length);

    const sets = localDb.getSets();
    setAllSets(sets);
    const now = new Date().getTime();
    const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000;

    // Filter sets from last 90 days and working sets only
    const sessionMap = new Map<string, WorkoutSession>();
    sessions.forEach((s) => sessionMap.set(s.id, s));

    const workingSets = sets.filter((st) => {
      if (st.type === 'warmup') return false;
      const s = sessionMap.get(st.sessionId);
      if (!s) return false;
      const sessionTime = new Date(s.startedAt).getTime();
      return sessionTime >= ninetyDaysAgo;
    });

    // Group by exerciseId
    const exerciseSessionMap = new Map<string, Set<string>>();
    const exerciseSetsMap = new Map<string, LoggedSet[]>();

    workingSets.forEach((st) => {
      if (!exerciseSessionMap.has(st.exerciseId)) {
        exerciseSessionMap.set(st.exerciseId, new Set());
      }
      exerciseSessionMap.get(st.exerciseId)!.add(st.sessionId);

      if (!exerciseSetsMap.has(st.exerciseId)) {
        exerciseSetsMap.set(st.exerciseId, []);
      }
      exerciseSetsMap.get(st.exerciseId)!.push(st);
    });

    // Rank exercises
    const rankedList: TopLiftData[] = [];

    exerciseSessionMap.forEach((sessionIds, exId) => {
      const exercise = EXERCISE_LIBRARY.find((e) => e.id === exId);
      if (!exercise) return;

      const exSets = exerciseSetsMap.get(exId) || [];
      let bestWeight = 0;
      let bestE1rm = 0;
      let prDate = '';

      // Build session-by-session history for chart
      const sessionHistoryMap = new Map<string, { date: string; maxWeight: number; maxE1rm: number }>();

      exSets.forEach((st) => {
        const s = sessionMap.get(st.sessionId);
        const dateStr = s?.startedAt ? s.startedAt.slice(0, 10) : new Date().toISOString().slice(0, 10);

        if (st.weightKg > bestWeight) {
          bestWeight = st.weightKg;
          prDate = dateStr;
        }

        const { e1rm, isLowConfidence } = calculateE1RM(st.weightKg, st.reps);
        if (!isLowConfidence && e1rm > bestE1rm) {
          bestE1rm = e1rm;
        }

        if (!sessionHistoryMap.has(st.sessionId)) {
          sessionHistoryMap.set(st.sessionId, { date: dateStr, maxWeight: st.weightKg, maxE1rm: e1rm });
        } else {
          const prev = sessionHistoryMap.get(st.sessionId)!;
          if (st.weightKg > prev.maxWeight) prev.maxWeight = st.weightKg;
          if (e1rm > prev.maxE1rm) prev.maxE1rm = e1rm;
        }
      });

      const history = Array.from(sessionHistoryMap.entries())
        .map(([sessionId, data]) => ({
          sessionId,
          date: data.date,
          bestWeightKg: data.maxWeight,
          bestE1rm: data.maxE1rm,
        }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      // Deterministic rule-based text insight computed locally
      let insight = 'First working sessions logged.';
      if (history.length >= 2) {
        const first = history[0];
        const last = history[history.length - 1];
        const delta = Math.round((last.bestWeightKg - first.bestWeightKg) * 10) / 10;
        const weeks = Math.max(1, Math.round((new Date(last.date).getTime() - new Date(first.date).getTime()) / (7 * 24 * 3600 * 1000)));

        if (delta > 0) {
          insight = `Up ${displayDelta(delta)} ${weightUnit} over ${weeks} week${weeks === 1 ? '' : 's'} across ${history.length} sessions.`;
        } else if (delta === 0) {
          insight = `Consistent ${displayWeightValue(last.bestWeightKg)} ${weightUnit} load across ${history.length} logged sessions.`;
        } else {
          insight = `Volume prioritized; load adjusted by ${displayDelta(delta)} ${weightUnit} over ${history.length} sessions.`;
        }
      }

      rankedList.push({
        exercise,
        workingSessionCount: sessionIds.size,
        bestWeightKg: bestWeight,
        bestE1rm,
        prDate: prDate || 'Recently',
        history,
        insight,
      });
    });

    // Sort by workingSessionCount DESC, ties broken by bestE1rm DESC
    rankedList.sort((a, b) => {
      if (b.workingSessionCount !== a.workingSessionCount) {
        return b.workingSessionCount - a.workingSessionCount;
      }
      return b.bestE1rm - a.bestE1rm;
    });

    setTopLifts(rankedList.slice(0, 3));
  };

  useEffect(() => {
    refreshHomeData();
    setActiveSession(localDb.getActiveSession());
    const unsub = localDb.subscribe(() => {
      refreshHomeData();
      setActiveSession(localDb.getActiveSession());
    });
    return unsub;
  }, []);

  const personalRecords = useMemo(() => {
    const bigThree = [
      { id: 'ex_bb_bench', label: 'BENCH', displayName: 'Bench Press' },
      { id: 'ex_bb_squat', label: 'SQUAT', displayName: 'Squat' },
      { id: 'ex_bb_deadlift', label: 'DEADLIFT', displayName: 'Deadlift' },
    ];
    const workingSets = allSets.filter((s) => s.type !== 'warmup');

    const prMap = new Map<string, { maxWeightKg: number; maxReps: number; date: string }>();

    workingSets.forEach((st) => {
      const match = bigThree.find((b) => b.id === st.exerciseId);
      if (!match) return;
      const current = prMap.get(st.exerciseId) || { maxWeightKg: 0, maxReps: 0, date: '' };
      const session = sessions.find((s) => s.id === st.sessionId);
      const dateStr = session?.startedAt ? session.startedAt.slice(0, 10) : 'Recent';

      if (st.weightKg > current.maxWeightKg || (st.weightKg === current.maxWeightKg && st.reps > current.maxReps)) {
        prMap.set(st.exerciseId, {
          maxWeightKg: st.weightKg,
          maxReps: st.reps,
          date: dateStr,
        });
      }
    });

    return bigThree.map((item) => {
      const exercise = EXERCISE_LIBRARY.find((e) => e.id === item.id);
      const pr = prMap.get(item.id);

      return {
        exerciseId: item.id,
        exerciseName: item.displayName,
        shortLabel: item.label,
        muscle: exercise?.primaryMuscle || 'Strength',
        maxWeightKg: pr?.maxWeightKg || 0,
        maxReps: pr?.maxReps || 0,
        date: pr?.date || '—',
      };
    });
  }, [allSets, sessions]);

  // Construct lift data and progression history for any selected exercise
  const getLiftDataForExercise = (exerciseId: string): TopLiftData | null => {
    const exercise = EXERCISE_LIBRARY.find((e) => e.id === exerciseId);
    if (!exercise) return null;

    const sessionMap = new Map<string, WorkoutSession>();
    sessions.forEach((s) => sessionMap.set(s.id, s));

    const exSets = allSets.filter((st) => st.exerciseId === exerciseId && st.type !== 'warmup');

    let bestWeight = 0;
    let bestE1rm = 0;
    let prDate = '';

    const sessionHistoryMap = new Map<string, { date: string; maxWeight: number; maxE1rm: number }>();

    exSets.forEach((st) => {
      const s = sessionMap.get(st.sessionId);
      const dateStr = s?.startedAt ? s.startedAt.slice(0, 10) : new Date().toISOString().slice(0, 10);

      if (st.weightKg > bestWeight) {
        bestWeight = st.weightKg;
        prDate = dateStr;
      }

      const { e1rm, isLowConfidence } = calculateE1RM(st.weightKg, st.reps);
      if (!isLowConfidence && e1rm > bestE1rm) {
        bestE1rm = e1rm;
      }

      if (!sessionHistoryMap.has(st.sessionId)) {
        sessionHistoryMap.set(st.sessionId, { date: dateStr, maxWeight: st.weightKg, maxE1rm: e1rm });
      } else {
        const prev = sessionHistoryMap.get(st.sessionId)!;
        if (st.weightKg > prev.maxWeight) prev.maxWeight = st.weightKg;
        if (e1rm > prev.maxE1rm) prev.maxE1rm = e1rm;
      }
    });

    const history = Array.from(sessionHistoryMap.entries())
      .map(([sessionId, data]) => ({
        sessionId,
        date: data.date,
        bestWeightKg: data.maxWeight,
        bestE1rm: data.maxE1rm,
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // No logged sets yet — no fabricated curve. Caller shows an empty state.
    if (history.length === 0) {
      return null;
    }

    let insight = 'First working sessions logged.';
    if (history.length >= 2) {
      const first = history[0];
      const last = history[history.length - 1];
      const delta = Math.round((last.bestWeightKg - first.bestWeightKg) * 10) / 10;
      const weeks = Math.max(1, Math.round((new Date(last.date).getTime() - new Date(first.date).getTime()) / (7 * 24 * 3600 * 1000)));

      if (delta > 0) {
        insight = `Up ${displayDelta(delta)} ${weightUnit} over ${weeks} week${weeks === 1 ? '' : 's'} across ${history.length} sessions.`;
      } else if (delta === 0) {
        insight = `Consistent ${displayWeightValue(last.bestWeightKg)} ${weightUnit} load across ${history.length} logged sessions.`;
      } else {
        insight = `Volume prioritized; load adjusted by ${displayDelta(delta)} ${weightUnit} over ${history.length} sessions.`;
      }
    }

    return {
      exercise,
      workingSessionCount: sessionHistoryMap.size || history.length,
      bestWeightKg: bestWeight || history[history.length - 1].bestWeightKg,
      bestE1rm: bestE1rm || history[history.length - 1].bestE1rm,
      prDate: prDate || history[history.length - 1].date,
      history,
      insight,
    };
  };

  const bestLift = useMemo(() => {
    const logged = personalRecords.filter((r) => r.maxWeightKg > 0);
    if (logged.length === 0) return { name: 'No PRs yet', weight: 0 };
    const sorted = [...logged].sort((a, b) => b.maxWeightKg - a.maxWeightKg);
    return {
      name: sorted[0].exerciseName.replace(' (Barbell)', '').replace('Barbell ', '').replace('Dumbbell ', 'DB '),
      weight: sorted[0].maxWeightKg,
    };
  }, [personalRecords]);

  const recentCompletedSessions = useMemo(() => {
    return sessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, 3);
  }, [sessions]);

  const completedWorkoutsList = useMemo(() => {
    return sessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [sessions]);

  const allPrHistory = useMemo(() => {
    const workingSets = allSets.filter((s) => s.type !== 'warmup');
    const sessionMap = new Map<string, WorkoutSession>();
    sessions.forEach((s) => sessionMap.set(s.id, s));

    const prMap = new Map<string, { maxWeightKg: number; maxReps: number; maxE1rm: number; date: string }>();

    workingSets.forEach((st) => {
      const { e1rm } = calculateE1RM(st.weightKg, st.reps);
      const current = prMap.get(st.exerciseId) || { maxWeightKg: 0, maxReps: 0, maxE1rm: 0, date: '' };
      const s = sessionMap.get(st.sessionId);
      const dateStr = s?.startedAt ? s.startedAt.slice(0, 10) : 'Recent';

      if (st.weightKg > current.maxWeightKg || (st.weightKg === current.maxWeightKg && st.reps > current.maxReps)) {
        prMap.set(st.exerciseId, {
          maxWeightKg: st.weightKg,
          maxReps: st.reps,
          maxE1rm: Math.round(Math.max(current.maxE1rm, e1rm)),
          date: dateStr,
        });
      }
    });

    const results: {
      exerciseId: string;
      exerciseName: string;
      muscle: string;
      equipment: string;
      maxWeightKg: number;
      maxReps: number;
      maxE1rm: number;
      date: string;
    }[] = [];

    prMap.forEach((val, exerciseId) => {
      const ex = EXERCISE_LIBRARY.find((e) => e.id === exerciseId);
      results.push({
        exerciseId,
        exerciseName: ex?.name || 'Exercise',
        muscle: ex?.primaryMuscle || 'Strength',
        equipment: ex?.equipment || 'Free Weights',
        maxWeightKg: val.maxWeightKg,
        maxReps: val.maxReps,
        maxE1rm: val.maxE1rm || Math.round(val.maxWeightKg * 1.15),
        date: val.date,
      });
    });

    return results.sort((a, b) => b.maxWeightKg - a.maxWeightKg);
  }, [allSets, sessions]);

  const setsByDateData = useMemo(() => {
    const sessionMap = new Map<string, WorkoutSession>();
    sessions.forEach((s) => sessionMap.set(s.id, s));

    const dateMap = new Map<string, number>();

    allSets.forEach((st) => {
      const s = sessionMap.get(st.sessionId);
      const dateStr = s?.startedAt
        ? s.startedAt.slice(0, 10)
        : (st.createdAt ? st.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10));
      dateMap.set(dateStr, (dateMap.get(dateStr) || 0) + 1);
    });

    const sortedDates = Array.from(dateMap.keys()).sort();

    // Real logged data only — no fabricated week when history is thin.
    return sortedDates.map((date) => ({
      date,
      value: dateMap.get(date) || 0,
    }));
  }, [allSets, sessions]);

  // Consecutive days with a completed workout (today counts if trained).
  const workoutStreak = useMemo(() => {
    const days = new Set(
      sessions
        .filter((s) => s.status === 'completed' && s.startedAt)
        .map((s) => s.startedAt.slice(0, 10))
    );
    if (days.size === 0) return 0;
    const cursor = new Date();
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // Streak stays alive if today isn't trained yet but yesterday was.
    if (!days.has(iso(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (days.has(iso(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [sessions]);

  const handleStartEmptyWorkout = () => {
    const now = new Date().toISOString();
    const session: WorkoutSession = {
      id: generateId(),
      userId: user?.id || 'default_user',
      name: 'Quick Workout',
      startedAt: now,
      durationSeconds: 0,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertSession(session);
    setActiveSession(session);
    onNavigateToWorkout();
  };

  const formatRelativeDate = (dateStr?: string) => {
    if (!dateStr) return 'Recently';
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getInitials = (name?: string) => {
    const first = name?.trim().split(' ')[0] || '';
    if (!first) return 'RP';
    return first.slice(0, 2).toUpperCase();
  };

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg }]}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: SPACING.screenPadding,
            paddingBottom: Math.max(insets.bottom, 12) + 96,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Header with greeting and avatar */}
        <View style={styles.header}>
          <View style={[styles.headerInfo, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <Image
              source={require('../../../assets/splash.png')}
              style={{ width: 32, height: 32, borderRadius: 16 }}
              resizeMode="contain"
              accessibilityLabel="REPLOOP logo"
            />
            <Text style={[styles.brandText, { color: tokens.textPrimary }]}>
              REPLOOP
            </Text>
          </View>

          <Pressable
            ref={avatarButtonRef}
            onPress={() => setIsMenuOpen(!isMenuOpen)}
            style={({ pressed }) => [
              styles.avatarButton,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.border,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.avatarText, { color: tokens.textPrimary }]}>
              {getInitials(user?.name)}
            </Text>
          </Pressable>

          <AnchoredMenu
            isOpen={isMenuOpen}
            onClose={() => setIsMenuOpen(false)}
            anchorRef={avatarButtonRef}
            items={[
              { label: 'Profile', onPress: onOpenProfile },
              { label: 'Settings', onPress: onOpenSettings },
              { label: 'Logout', destructive: true, onPress: onLogout },
            ]}
          />
        </View>

        {/* 2. Motivation Hero */}
        <Card
          elevated
          style={[
            styles.motivationCard,
            { borderColor: tokens.border },
          ]}
        >
          <Pressable
            id="home-motivation-quote-card"
            onPress={() => setIsQuotesModalOpen(true)}
            style={({ pressed }) => [
              styles.quoteSection,
              { opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <View style={styles.quoteTopRow}>
              <View
                style={[
                  styles.quoteBadge,
                  {
                    backgroundColor: 'transparent',
                    borderColor: tokens.border,
                  },
                ]}
              >
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: '#000000',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Image
                    source={require('../../../assets/splash.png')}
                    style={{ width: 28, height: 28, borderRadius: 14 }}
                    resizeMode="contain"
                    accessibilityLabel="REPLOOP logo"
                  />
                </View>
                <Text
                  style={[
                    styles.quoteTag,
                    {
                      color: tokens.textPrimary,
                    },
                  ]}
                >
                  MOTIVATION
                </Text>
              </View>
            </View>

            <View style={styles.quoteBody}>
              <View
                style={[
                  styles.quoteAccentBar,
                  {
                    backgroundColor: tokens.accent,
                  },
                ]}
              />
              <View style={styles.quoteContentCol}>
                {!quoteReady ? (
                  <View style={{ gap: 8, paddingVertical: 4 }}>
                    <View
                      style={{
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: tokens.border,
                        opacity: 0.55,
                      }}
                    />
                    <View
                      style={{
                        height: 16,
                        width: '65%',
                        borderRadius: 8,
                        backgroundColor: tokens.border,
                        opacity: 0.55,
                      }}
                    />
                  </View>
                ) : (
                  <>
                    <Text
                      style={[
                        styles.quoteText,
                        { color: tokens.textPrimary },
                      ]}
                      numberOfLines={4}
                    >
                      "{quoteTextDisplay || 'Tap to set your daily motivation.'}"
                    </Text>

                    {/* Right bottom corner author */}
                    {quoteAuthor ? (
                      <View style={styles.quoteAuthorBottom}>
                        <Text
                          style={[styles.quoteAuthorText, { color: tokens.textSecondary }]}
                          numberOfLines={1}
                        >
                          — {quoteAuthor}
                        </Text>
                      </View>
                    ) : null}
                  </>
                )}
              </View>
            </View>
          </Pressable>
        </Card>

        {/* 3. Today's Training Card */}
        <Card
          elevated
          style={activeSession ? styles.activeSessionCard : styles.heroCard}
        >
          {activeSession ? (
            <View style={styles.trainingSection}>
              <View style={styles.activeSessionHeader}>
                <View style={styles.activeBadge}>
                  <Flame size={14} color={tokens.accent} />
                  <Text style={[styles.activeBadgeText, { color: tokens.accent }]}>
                    WORKOUT IN PROGRESS
                  </Text>
                </View>
                <View style={[styles.pulseDot, { backgroundColor: tokens.accent }]} />
              </View>
              <Text style={[styles.activeSessionTitle, { color: tokens.textPrimary }]}>
                {activeSession.name}
              </Text>
              <Text style={[styles.activeSessionSubtitle, { color: tokens.textSecondary }]}>
                Session is actively running. Tap to continue logging sets.
              </Text>
              <Button
                onPress={onNavigateToWorkout}
                size="md"
                icon={<Play size={16} color="#000000" fill="#000000" />}
                style={[styles.heroButton, { backgroundColor: '#22C55E', borderColor: '#22C55E' }]}
                textColor="#000000"
              >
                Resume Workout
              </Button>
            </View>
          ) : (
            <View style={styles.trainingSection}>
              <View style={styles.heroHeader}>
                <View style={[styles.heroIconBox, { backgroundColor: 'transparent', borderColor: tokens.border }]}>
                  <View style={{ position: 'relative', width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                    <Flame size={24} color="#EA580C" />
                    <View style={{ position: 'absolute', bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                      <Flame size={12} color="#FACC15" />
                    </View>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroPretitle, { color: tokens.textSecondary }]}>
                    {workoutStreak > 0 ? `${workoutStreak}-DAY STREAK` : "START YOUR STREAK"}
                  </Text>
                  <Text style={[styles.heroTitle, { color: tokens.textPrimary }]}>
                    Ready for your session?
                  </Text>
                </View>
          </View>
          <View style={styles.heroActionRow}>
                <Button
                  onPress={handleStartEmptyWorkout}
                  size="md"
                  icon={<Play size={15} color="#000000" fill="#000000" />}
                  style={{ flex: 1, backgroundColor: '#22C55E', borderColor: '#22C55E' }}
                  textColor="#000000"
                >
                  Quick Start
                </Button>
                <Button
                  onPress={() => setIsWorkoutPreviewOpen(true)}
                  variant="secondary"
                  size="md"
                  icon={<Plus size={15} color={tokens.textPrimary} />}
                  style={{ flex: 1 }}
                >
                  From Template
                </Button>
              </View>
            </View>
          )}
        </Card>

        {/* 3. Training Snapshot Strip (3 balanced metrics) */}
        <View style={styles.snapshotRow}>
          <Pressable
            onPress={() => setIsWorkoutHistoryOpen(true)}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.85 : 1 })}
          >
            <Card elevated style={styles.snapshotTile}>
              <View style={styles.snapshotHeader}>
                <Award size={14} color="#EC4899" />
                <Text style={[styles.snapshotLabel, { color: tokens.textSecondary }]}>
                  WORKOUTS
                </Text>
              </View>
              <Text style={[styles.snapshotValue, { color: tokens.textPrimary }]}>
                {completedCount}
              </Text>
              <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]}>
                Completed
              </Text>
            </Card>
          </Pressable>

          <Pressable
            onPress={() => setIsPrHistoryOpen(true)}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.85 : 1 })}
          >
            <Card elevated style={styles.snapshotTile}>
              <View style={styles.snapshotHeader}>
                <Trophy size={14} color={resolvedMode === 'dark' ? (tokens.premium ?? '#FFD700') : (tokens.premium ?? '#B8860B')} />
                <Text style={[styles.snapshotLabel, { color: tokens.textSecondary }]}>
                  TOP PR
                </Text>
              </View>
              <Text style={[styles.snapshotValue, { color: tokens.textPrimary }]}>
                {displayWeightValue(bestLift.weight)} <Text style={styles.snapshotUnit}>{weightUnit}</Text>
              </Text>
              <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]} numberOfLines={1}>
                {bestLift.name}
              </Text>
            </Card>
          </Pressable>

          <Pressable
            onPress={() => setIsTotalSetsGraphOpen(true)}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.85 : 1 })}
          >
            <Card elevated style={styles.snapshotTile}>
              <View style={styles.snapshotHeader}>
                <TrendingUp size={14} color="#22C55E" />
                <Text style={[styles.snapshotLabel, { color: tokens.textSecondary }]}>
                  TOTAL SETS
                </Text>
              </View>
              <Text style={[styles.snapshotValue, { color: tokens.textPrimary }]}>
                {allSets.length}
              </Text>
              <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]}>
                Logged
              </Text>
            </Card>
          </Pressable>
        </View>

        {/* 4. Recovery — Steps + Sleep */}
        <View style={styles.sectionWrap}>
          <SectionHeader title="Recovery" />
          <View style={styles.recoveryList}>
            <Pressable
              onPress={() => setIsStepsModalOpen(true)}
              style={({ pressed }) => [{ flex: 1 }, { opacity: pressed ? 0.88 : 1 }]}
            >
              <Card elevated style={styles.recoverySideCard}>
                <ProgressRing
                  size={88}
                  strokeWidth={9}
                  progress={stepProgress}
                  label={`${todaySteps.toLocaleString()}`}
                  color="#0EA5E9"
                />
                <Text style={[styles.recoverySideTitle, { color: tokens.textPrimary }]}>
                  Steps
                </Text>
              </Card>
            </Pressable>
            <Pressable
              onPress={() => {
                setSleepInput(sleepHours > 0 ? sleepHours : 7);
                setIsSleepModalOpen(true);
              }}
              style={({ pressed }) => [{ flex: 1 }, { opacity: pressed ? 0.88 : 1 }]}
            >
              <Card elevated style={styles.recoverySideCard}>
                <ProgressRing
                  size={88}
                  strokeWidth={9}
                  progress={sleepProgress}
                  label={sleepRingLabel}
                  color="#8B5CF6"
                />
                <Text style={[styles.recoverySideTitle, { color: tokens.textPrimary }]}>
                  {bedtimeISO != null ? 'Sleeping' : 'Sleep'}
                </Text>
              </Card>
            </Pressable>
          </View>
        </View>

        {/* 5. Personal Records (PRs) */}
        <View style={styles.sectionWrap}>
          <SectionHeader
            title="Personal Records"
          />

          <View style={styles.prCardsGrid}>
            {personalRecords.map((pr) => (
              <Pressable
                key={pr.exerciseId}
                onPress={() => {
                  const liftData = getLiftDataForExercise(pr.exerciseId);
                  if (liftData) setSelectedLift(liftData);
                }}
                style={({ pressed }) => [
                  styles.prCard,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.prCardTop}>
                  <View style={[styles.musclePill, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                    <Text style={[styles.muscleText, { color: tokens.accent }]}>
                      {pr.shortLabel}
                    </Text>
                  </View>
                  <Trophy size={13} color={resolvedMode === 'dark' ? (tokens.premium ?? '#FFD700') : (tokens.premium ?? '#B8860B')} />
                </View>

                <Text style={[styles.prCardName, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {pr.exerciseName}
                </Text>

                <View style={styles.prCardValueRow}>
                  <Text style={[styles.prCardWeight, { color: tokens.textPrimary }]}>
                    {displayWeightValue(pr.maxWeightKg)}
                  </Text>
                  <Text style={[styles.prCardUnit, { color: tokens.textSecondary }]}>
                    {weightUnit}
                  </Text>
                </View>

                <Text style={[styles.prCardSubtext, { color: tokens.textSecondary }]} numberOfLines={1}>
                  {pr.maxReps} reps • 1RM {displayWeightValue(Math.round(pr.maxWeightKg * 1.15))} {weightUnit}
                </Text>
              </Pressable>
            ))}
          </View>

          <Button
            fullWidth
            size="lg"
            onPress={onOpenMuscleAnalysis}
            icon={<ChevronRight size={18} color="#0A0A0A" strokeWidth={2.4} />}
            style={{ backgroundColor: '#FFFFFF', borderColor: tokens.border, marginTop: 12 }}
            textColor="#0A0A0A"
          >
            Analysis
          </Button>
        </View>

        {/* Quote card moved above — see section 2 */}

        {/* Steps Weekly Modal */}
        <BottomSheet
          isOpen={isStepsModalOpen}
          onClose={() => setIsStepsModalOpen(false)}
          title="Weekly Steps"
          maxHeight={Math.round(Dimensions.get('window').height * 0.65)}
        >
          <View style={styles.stepsModalBody}>
            {/* Summary row */}
            <View style={styles.stepsModalSummaryRow}>
              <Card elevated style={styles.stepsModalStatCard}>
                <Text style={[styles.stepsModalStatLabel, { color: tokens.textSecondary }]}>TODAY</Text>
                <Text style={[styles.stepsModalStatValue, { color: tokens.textPrimary }]}>
                  {todaySteps.toLocaleString()}
                </Text>
                <Text style={[styles.stepsModalStatSub, { color: tokens.textSecondary }]}>
                  Goal: {stepGoal.toLocaleString()}
                </Text>
              </Card>
              <Card elevated style={styles.stepsModalStatCard}>
                <Text style={[styles.stepsModalStatLabel, { color: tokens.textSecondary }]}>WEEKLY</Text>
                <Text style={[styles.stepsModalStatValue, { color: tokens.textPrimary }]}>
                  {weeklyTotal.toLocaleString()}
                </Text>
                <Text style={[styles.stepsModalStatSub, { color: tokens.textSecondary }]}>
                  Avg: {Math.round(weeklyTotal / 7).toLocaleString()}/day
                </Text>
              </Card>
            </View>

            {/* Bar chart */}
            <Card elevated style={styles.stepsBarChartCard}>
              <Text style={[styles.stepsBarChartTitle, { color: tokens.textSecondary }]}>STEPS PER DAY</Text>
              <View style={styles.stepsBarChart}>
                {weeklySteps.map((d, i) => {
                  const maxSteps = Math.max(...weeklySteps.map((x) => x.steps), stepGoal);
                  const barHeight = Math.max((d.steps / maxSteps) * 120, 4);
                  const isToday = i === weeklySteps.length - 1;
                  const hitGoal = d.steps >= stepGoal;
                  return (
                    <View key={d.date} style={styles.stepsBarColumn}>
                      <Text style={[styles.stepsBarValue, { color: tokens.textSecondary }]}>
                        {d.steps >= 1000 ? `${(d.steps / 1000).toFixed(1)}k` : d.steps}
                      </Text>
                      <View style={styles.stepsBarTrack}>
                        <View
                          style={[
                            styles.stepsBar,
                            {
                              height: barHeight,
                              backgroundColor: isToday
                                ? tokens.accent
                                : hitGoal
                                  ? (tokens.success ?? '#10B981')
                                  : tokens.surfaceElevated,
                              borderColor: tokens.border,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[
                        styles.stepsBarDay,
                        { color: isToday ? tokens.accent : tokens.textSecondary },
                        isToday && { fontWeight: '800' },
                      ]}>
                        {d.day}
                      </Text>
                    </View>
                  );
                })}
              </View>
              {/* Goal line label */}
              <View style={styles.stepsGoalLegend}>
                <View style={[styles.stepsGoalDot, { backgroundColor: tokens.success ?? '#10B981' }]} />
                <Text style={[styles.stepsGoalLegendText, { color: tokens.textSecondary }]}>
                  Green = goal reached ({stepGoal.toLocaleString()} steps)
                </Text>
              </View>
            </Card>
          </View>
        </BottomSheet>

        {/* Sleep BottomSheet — bedtime mode + manual entry */}
        <BottomSheet
          isOpen={isSleepModalOpen}
          onClose={() => setIsSleepModalOpen(false)}
          title={bedtimeISO != null ? 'Sleeping' : 'Log Sleep'}
          size="sm"
        >
          <View style={styles.modalBody}>
            {bedtimeISO != null ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Moon size={18} color="#8B5CF6" />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
                    In bed since {formatClockTime(bedtimeISO)}
                  </Text>
                </View>
                <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                  About {elapsedHours}h so far (target {sleepTarget}h)
                </Text>
                <Button
                  fullWidth
                  onPress={async () => {
                    await endSleep();
                    setIsSleepModalOpen(false);
                  }}
                >
                  Wake Up
                </Button>
                <Button
                  variant="secondary"
                  fullWidth
                  onPress={async () => {
                    await cancelSleep();
                    setIsSleepModalOpen(false);
                  }}
                >
                  Discard Night
                </Button>
              </>
            ) : (
              <>
                <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                  Tap below when you go to bed — duration is tracked automatically.
                </Text>
                <Button
                  fullWidth
                  onPress={async () => {
                    await startSleep();
                    setIsSleepModalOpen(false);
                  }}
                >
                  Start Sleep
                </Button>
                <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                  Or enter last night manually (target {sleepTarget}h)
                </Text>
                <NumberInput
                  label="Sleep (hours)"
                  value={sleepInput}
                  onChange={setSleepInput}
                  step={0.5}
                  min={0}
                  max={24}
                />
                <Button
                  variant="secondary"
                  fullWidth
                  onPress={() => {
                    setSleepHours(todayKey, sleepInput);
                    setIsSleepModalOpen(false);
                  }}
                >
                  Save Manually
                </Button>
              </>
            )}
            <Button variant="secondary" fullWidth onPress={() => setIsSleepModalOpen(false)}>
              Close
            </Button>
          </View>
        </BottomSheet>

        {/* Detail BottomSheet for Top Lift PR Chart & Insights */}
        {selectedLift && (
          <BottomSheet
            isOpen={!!selectedLift}
            onClose={() => setSelectedLift(null)}
            title={selectedLift.exercise.name}
            size="md"
          >
            <View style={styles.modalBody}>
              <View style={styles.modalStatsGrid}>
                <Card elevated style={styles.modalStatCard}>
                  <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                    Best Working Weight
                  </Text>
                  <Text style={[styles.modalStatValue, { color: tokens.textPrimary }]}>
                    {displayWeightValue(selectedLift.bestWeightKg)} {weightUnit}
                  </Text>
                  <Text style={[styles.modalStatDate, { color: tokens.textSecondary }]}>
                    Achieved {selectedLift.prDate}
                  </Text>
                </Card>

                <Card elevated style={styles.modalStatCard}>
                  <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                    Estimated 1RM (Epley)
                  </Text>
                  <Text style={[styles.modalStatValue, { color: tokens.textPrimary }]}>
                    {displayWeightValue(selectedLift.bestE1rm)} {weightUnit}
                  </Text>
                  <Text style={[styles.modalStatDate, { color: tokens.textSecondary }]}>
                    Working sets only
                  </Text>
                </Card>
              </View>

              <SegmentedControl
                options={[
                  { value: 'weight', label: 'Max Weight Logged' },
                  { value: 'e1rm', label: 'Estimated 1RM' },
                ]}
                value={chartMetric}
                onChange={(val) => setChartMetric(val as 'weight' | 'e1rm')}
              />

              <Card elevated style={styles.chartCard}>
                <View style={styles.chartHeader}>
                  <TrendingUp size={14} color={tokens.textPrimary} />
                  <Text style={[styles.chartTitle, { color: tokens.textPrimary }]}>
                    Progression History
                  </Text>
                </View>
                <PRLineChart
                  unit={weightUnit}
                  data={selectedLift.history.map((h) => ({
                    date: h.date,
                    value: chartMetric === 'weight' ? displayWeightValue(h.bestWeightKg) : displayWeightValue(h.bestE1rm),
                  }))}
                />
              </Card>

              <View
                style={[
                  styles.insightContainer,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.border,
                  },
                ]}
              >
                <Text style={[styles.insightLabel, { color: tokens.textSecondary }]}>
                  Data Insight
                </Text>
                <Text style={[styles.insightText, { color: tokens.textPrimary }]}>
                  {selectedLift.insight}
                </Text>
              </View>

              <Button onPress={() => setSelectedLift(null)} variant="secondary" fullWidth>
                Done
              </Button>
            </View>
          </BottomSheet>
        )}

        {/* Workout History Modal */}
        <BottomSheet
          isOpen={isWorkoutHistoryOpen}
          onClose={() => setIsWorkoutHistoryOpen(false)}
          title="Workout History"
          size="lg"
        >
          <View style={styles.modalBody}>
            <View style={styles.historyModalHeader}>
              <Card elevated style={styles.historyModalStatCard}>
                <Text style={[styles.historyModalStatLabel, { color: tokens.textSecondary }]}>TOTAL COMPLETED</Text>
                <Text style={[styles.historyModalStatValue, { color: tokens.textPrimary }]}>
                  {completedWorkoutsList.length}
                </Text>
                <Text style={[styles.historyModalStatSub, { color: tokens.textSecondary }]}>
                  Sessions finished
                </Text>
              </Card>
              <Card elevated style={styles.historyModalStatCard}>
                <Text style={[styles.historyModalStatLabel, { color: tokens.textSecondary }]}>TOTAL TIME</Text>
                <Text style={[styles.historyModalStatValue, { color: tokens.textPrimary }]}>
                  {Math.round(completedWorkoutsList.reduce((acc, s) => acc + (s.durationSeconds || 0), 0) / 60)}m
                </Text>
                <Text style={[styles.historyModalStatSub, { color: tokens.textSecondary }]}>
                  Workout duration
                </Text>
              </Card>
            </View>

            <Text style={[styles.historySectionLabel, { color: tokens.textSecondary }]}>
              Sessions
            </Text>

            {completedWorkoutsList.length > 0 ? (
              <View style={styles.historyFullList}>
                {completedWorkoutsList.map((session) => {
                  const sessionSets = allSets.filter((s) => s.sessionId === session.id);
                  const sessionDate = new Date(session.startedAt).toLocaleDateString('en-US', {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  const durationMins = Math.round((session.durationSeconds || 0) / 60);

                  return (
                    <Card key={session.id} elevated style={styles.historySessionCard}>
                      <View style={styles.historySessionTop}>
                        <View style={[styles.historyIconCircle, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
                          <Dumbbell size={16} color={tokens.accent} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.historySessionTitle, { color: tokens.textPrimary }]} numberOfLines={1}>
                            {session.name}
                          </Text>
                          <Text style={[styles.historySessionDate, { color: tokens.textSecondary }]}>
                            {sessionDate} • {durationMins > 0 ? `${durationMins} min` : '< 1 min'} • {sessionSets.length} {sessionSets.length === 1 ? 'set' : 'sets'}
                          </Text>
                        </View>
                        <View style={styles.completedDot} />
                      </View>
                    </Card>
                  );
                })}
              </View>
            ) : (
              <Card elevated style={styles.emptyRecentCard}>
                <Dumbbell size={28} color={tokens.textSecondary} style={{ marginBottom: 8 }} />
                <Text style={[styles.emptyRecentTitle, { color: tokens.textPrimary }]}>
                  No completed workouts yet
                </Text>
                <Text style={[styles.emptyRecentText, { color: tokens.textSecondary }]}>
                  Start and complete your workout sessions to see your full history here.
                </Text>
              </Card>
            )}

            <Button onPress={() => setIsWorkoutHistoryOpen(false)} variant="secondary" fullWidth style={{ marginTop: 8 }}>
              Close
            </Button>
          </View>
        </BottomSheet>

        {/* Personal Records History Modal */}
        <BottomSheet
          isOpen={isPrHistoryOpen}
          onClose={() => setIsPrHistoryOpen(false)}
          title="Personal Records History"
          size="lg"
        >
          <View style={styles.modalBody}>
            <View style={styles.historyModalHeader}>
              <Card elevated style={styles.historyModalStatCard}>
                <Text style={[styles.historyModalStatLabel, { color: tokens.textSecondary }]}>TOP PR LIFT</Text>
                <Text style={[styles.historyModalStatValue, { color: tokens.textPrimary }]}>
                  {displayWeightValue(bestLift.weight)} {weightUnit}
                </Text>
                <Text style={[styles.historyModalStatSub, { color: tokens.textSecondary }]} numberOfLines={1}>
                  {bestLift.name}
                </Text>
              </Card>
              <Card elevated style={styles.historyModalStatCard}>
                <Text style={[styles.historyModalStatLabel, { color: tokens.textSecondary }]}>PRs TRACKED</Text>
                <Text style={[styles.historyModalStatValue, { color: tokens.textPrimary }]}>
                  {allPrHistory.length}
                </Text>
                <Text style={[styles.historyModalStatSub, { color: tokens.textSecondary }]}>
                  Distinct exercises
                </Text>
              </Card>
            </View>

            <Text style={[styles.historySectionLabel, { color: tokens.textSecondary }]}>
              Recorded lifts
            </Text>

            <View style={styles.prHistoryList}>
              {allPrHistory.map((pr) => (
                <Pressable
                  key={pr.exerciseId}
                  onPress={() => {
                    const liftData = getLiftDataForExercise(pr.exerciseId);
                    if (liftData) {
                      setIsPrHistoryOpen(false);
                      setSelectedLift(liftData);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.prHistoryItem,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.prHistoryItemLeft}>
                    <View style={[styles.musclePill, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                      <Text style={[styles.muscleText, { color: tokens.accent }]}>
                        {pr.muscle.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.prHistoryExName, { color: tokens.textPrimary }]} numberOfLines={1}>
                      {pr.exerciseName}
                    </Text>
                    <Text style={[styles.prHistorySubtext, { color: tokens.textSecondary }]}>
                      {pr.maxReps} reps • Est. 1RM {displayWeightValue(pr.maxE1rm)} {weightUnit}
                    </Text>
                  </View>

                  <View style={styles.prHistoryItemRight}>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 2 }}>
                      <Text style={[styles.prHistoryWeight, { color: tokens.textPrimary }]}>
                        {displayWeightValue(pr.maxWeightKg)}
                      </Text>
                      <Text style={[styles.prHistoryUnit, { color: tokens.textSecondary }]}>
                        {weightUnit}
                      </Text>
                    </View>
                    <Text style={[styles.prHistoryDateText, { color: tokens.textSecondary }]}>
                      {pr.date}
                    </Text>
                  </View>
                  <ChevronRight size={15} color={tokens.textDisabled} />
                </Pressable>
              ))}
            </View>

            <Button onPress={() => setIsPrHistoryOpen(false)} variant="secondary" fullWidth style={{ marginTop: 8 }}>
              Close
            </Button>
          </View>
        </BottomSheet>

        {/* Total Sets Progression Graph Modal */}
        <BottomSheet
          isOpen={isTotalSetsGraphOpen}
          onClose={() => setIsTotalSetsGraphOpen(false)}
          title="Total Sets Progression"
          size="lg"
        >
          <View style={styles.modalBody}>
            <View style={styles.historyModalHeader}>
              <Card elevated style={styles.historyModalStatCard}>
                <Text style={[styles.historyModalStatLabel, { color: tokens.textSecondary }]}>TOTAL SETS</Text>
                <Text style={[styles.historyModalStatValue, { color: tokens.textPrimary }]}>
                  {allSets.length}
                </Text>
                <Text style={[styles.historyModalStatSub, { color: tokens.textSecondary }]}>
                  All time logged
                </Text>
              </Card>
              <Card elevated style={styles.historyModalStatCard}>
                <Text style={[styles.historyModalStatLabel, { color: tokens.textSecondary }]}>ACTIVE DAYS</Text>
                <Text style={[styles.historyModalStatValue, { color: tokens.textPrimary }]}>
                  {setsByDateData.length}
                </Text>
                <Text style={[styles.historyModalStatSub, { color: tokens.textSecondary }]}>
                  Logged dates
                </Text>
              </Card>
            </View>

            {/* Line Graph Card */}
            <Card elevated style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <TrendingUp size={15} color="#22C55E" />
                <Text style={[styles.chartTitle, { color: tokens.textPrimary }]}>
                  Sets Entered by Date
                </Text>
              </View>
              <PRLineChart
                unit="sets"
                data={setsByDateData}
              />
            </Card>

            <Text style={[styles.historySectionLabel, { color: tokens.textSecondary }]}>
              By date
            </Text>

            <View style={styles.setsDateList}>
              {[...setsByDateData].reverse().map((item, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.setsDateRow,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.border,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Calendar size={12} color={tokens.accent} />
                    <Text style={[styles.setsDateLabel, { color: tokens.textPrimary }]}>
                      {item.date}
                    </Text>
                  </View>
                  <Text style={[styles.setsCountText, { color: '#22C55E' }]}>
                    {item.value} {item.value === 1 ? 'set' : 'sets'}
                  </Text>
                </View>
              ))}
            </View>

            <Button onPress={() => setIsTotalSetsGraphOpen(false)} variant="secondary" fullWidth style={{ marginTop: 8 }}>
              Close
            </Button>
          </View>
        </BottomSheet>

        {/* Workout Preview Modal */}
        <WorkoutPreviewModal
          isOpen={isWorkoutPreviewOpen}
          onClose={() => setIsWorkoutPreviewOpen(false)}
          templates={templates}
          onStartWorkout={(tmpl) => {
            localDb.upsertTemplate(tmpl);
            const now = new Date().toISOString();
            const session: WorkoutSession = {
              id: generateId(),
              userId: user?.id || 'default_user',
              templateId: tmpl.id,
              name: tmpl.name,
              startedAt: now,
              durationSeconds: 0,
              status: 'in_progress',
              createdAt: now,
              updatedAt: now,
            };
            localDb.upsertSession(session);
            setActiveSession(session);
            setIsWorkoutPreviewOpen(false);
            onNavigateToWorkout();
          }}
        />

        {/* Motivational Quotes Management Modal */}
        <MotivationQuotesModal
          isOpen={isQuotesModalOpen}
          onClose={() => setIsQuotesModalOpen(false)}
          currentQuote={quote}
          customQuotes={customQuotes}
          onAddCustomQuote={handleAddCustomQuote}
          onDeleteCustomQuote={handleDeleteCustomQuote}
          onSelectCustomQuote={handleSelectCustomQuote}
          onNextQuote={() => shuffleQuote()}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
  },
  container: {
    width: '100%',
    maxWidth: 512,
    alignSelf: 'center',
    paddingHorizontal: SPACING.screenPadding,
    gap: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  headerInfo: {
    flex: 1,
    gap: 4,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 11,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  brandText: {
    fontSize: 24,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: 2,
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: BORDER_RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEEEEE',
  },
  avatarText: {
    fontSize: 16,
        fontFamily: "Inter",
    fontWeight: '700',
  },
  heroCard: {
    padding: SPACING.cardPadding,
    gap: SPACING.elementGap,
    borderRadius: BORDER_RADIUS.lg,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroIconBox: {
    width: 40,
    height: 40,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPretitle: {
    fontSize: 10,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  heroTitle: {
    fontSize: 16.5,
        fontFamily: "Inter",
    fontWeight: '700',
    letterSpacing: -0.2,
    marginTop: 1,
  },
  heroSubtitle: {
    fontSize: 12.5,
        fontFamily: "Inter",
    lineHeight: 18,
    fontWeight: '400',
  },
  heroActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  activeSessionCard: {
    padding: SPACING.cardPadding,
    gap: SPACING.elementGap,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
  },
  activeSessionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  activeBadgeText: {
    fontSize: 11,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 1,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  activeSessionTitle: {
    fontSize: 19,
        fontFamily: "Inter",
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  activeSessionSubtitle: {
    fontSize: 13,
        fontFamily: "Inter",
    lineHeight: 18,
    fontWeight: '400',
  },
  heroButton: {
    marginTop: SPACING.xs,
  },
  snapshotRow: {
    flexDirection: 'row',
    gap: 10,
  },
  snapshotTile: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 11,
    borderRadius: BORDER_RADIUS.lg,
    gap: 4,
  },
  snapshotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  snapshotLabel: {
    fontSize: 9.5,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  snapshotValue: {
    fontSize: 19,
        fontFamily: "Inter",
    fontWeight: '700',
    marginTop: 2,
    letterSpacing: -0.4,
  },
  snapshotUnit: {
    fontSize: 11,
        fontFamily: "Inter",
    fontWeight: '500',
  },
  snapshotSub: {
    fontSize: 10.5,
        fontFamily: "Inter",
    fontWeight: '400',
  },
  sectionWrap: {
    gap: 8,
  },
  prCardsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  prCard: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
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
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  prCardName: {
    fontSize: 12,
        fontFamily: "Inter",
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
        fontFamily: "Inter",
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  prCardUnit: {
    fontSize: 10.5,
        fontFamily: "Inter",
    fontWeight: '500',
  },
  prCardSubtext: {
    fontSize: 9.5,
        fontFamily: "Inter",
    lineHeight: 13,
    fontWeight: '400',
  },
  recentList: {
    gap: 8,
  },
  recentSessionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: BORDER_RADIUS.lg,
    gap: 12,
  },
  recentIconCircle: {
    width: 36,
    height: 36,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentSessionName: {
    fontSize: 14,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  recentSessionDate: {
    fontSize: 11.5,
        fontFamily: "Inter",
    fontWeight: '400',
    marginTop: 2,
  },
  completedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  emptyRecentCard: {
    padding: SPACING.xl,
    alignItems: 'center',
    borderRadius: BORDER_RADIUS.lg,
  },
  emptyRecentTitle: {
    fontSize: 14,
        fontFamily: "Inter",
    fontWeight: '700',
  },
  emptyRecentText: {
    fontSize: 12,
        fontFamily: "Inter",
    textAlign: 'center',
    marginTop: 4,
  },
  motivationCard: {
    padding: 22,
    borderRadius: BORDER_RADIUS.xl,
    borderWidth: 1,
  },
  unifiedCard: {
    padding: 20,
    borderRadius: BORDER_RADIUS.xl,
    borderWidth: 1,
  },
  quoteSection: {
    gap: 10,
    paddingVertical: 2,
  },
  quoteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quoteContentCol: {
    flex: 1,
  },
  quoteAuthorBottom: {
    alignSelf: 'flex-end',
    marginTop: 12,
    paddingRight: 12,
  },
  quoteAuthorText: {
    fontSize: 11.5,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 0.2,
    fontStyle: 'italic',
  },
  quoteBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
  },
  quoteTag: {
    fontSize: 10,
        fontFamily: "Inter",
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  quoteBody: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  quoteAccentBar: {
    width: 3.5,
    borderRadius: 2,
  },
  quoteText: {
    flex: 1,
    fontSize: 21,
        fontFamily: "Inter",
    lineHeight: 30,
    fontStyle: 'italic',
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  unifiedDivider: {
    height: 1,
    width: '100%',
    marginVertical: 16,
    opacity: 0.35,
  },
  trainingSection: {
    gap: 12,
  },
  modalBody: {
    gap: 16,
    paddingVertical: 8,
  },
  modalStatsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  modalStatCard: {
    flex: 1,
    padding: 12,
    gap: 4,
  },
  modalStatLabel: {
    fontSize: 9,
        fontFamily: "Inter",
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  modalStatValue: {
    fontSize: 18,
        fontFamily: "Inter",
    fontWeight: '700',
  },
  modalStatDate: {
    fontSize: 10,
    fontFamily: "Inter",
  },
  chartCard: {
    padding: 12,
    gap: 8,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartTitle: {
    fontSize: 12,
        fontFamily: "Inter",
    fontWeight: '700',
  },
  insightContainer: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  insightLabel: {
    fontSize: 11,
        fontFamily: "Inter",
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  insightText: {
    fontSize: 13,
        fontFamily: "Inter",
    lineHeight: 18,
  },
  // ── Recovery (Steps + Sleep side by side) ────────────────────────────────
  recoveryList: {
    flexDirection: 'row',
    gap: SPACING.elementGap,
  },
  recoverySideCard: {
    alignItems: 'center',
    gap: 8,
    padding: SPACING.cardPadding,
    borderRadius: BORDER_RADIUS.lg,
  },
  recoverySideTitle: {
    fontSize: 13,
        fontFamily: "Inter",
    fontWeight: '700',
  },
  // Modal
  stepsModalBody: {
    gap: SPACING.elementGap,
  },
  stepsModalSummaryRow: {
    flexDirection: 'row',
    gap: SPACING.elementGap,
  },
  stepsModalStatCard: {
    flex: 1,
    padding: SPACING.md,
    gap: 3,
  },
  stepsModalStatLabel: {
    fontSize: 9,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  stepsModalStatValue: {
    fontSize: 22,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  stepsModalStatSub: {
    fontSize: 10,
    fontFamily: "Inter",
  },
  stepsBarChartCard: {
    padding: SPACING.cardPadding,
    gap: SPACING.md,
  },
  stepsBarChartTitle: {
    fontSize: 9,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  stepsBarChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 150,
    paddingTop: SPACING.lg,
  },
  stepsBarColumn: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  stepsBarValue: {
    fontSize: 8,
        fontFamily: "Inter",
    fontWeight: '600',
  },
  stepsBarTrack: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    width: '80%',
  },
  stepsBar: {
    width: '100%',
    borderRadius: 4,
    borderWidth: 1,
    minHeight: 4,
  },
  stepsBarDay: {
    fontSize: 10,
        fontFamily: "Inter",
    fontWeight: '600',
  },
  stepsGoalLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepsGoalDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stepsGoalLegendText: {
    fontSize: 10,
    fontFamily: "Inter",
  },
  // ── History Modals (Workout History / PR History / Total Sets) ─────────
  historyModalHeader: {
    flexDirection: 'row',
    gap: 10,
  },
  historyModalStatCard: {
    flex: 1,
    padding: 12,
    gap: 3,
  },
  historyModalStatLabel: {
    fontSize: 9,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  historyModalStatValue: {
    fontSize: 22,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  historyModalStatSub: {
    fontSize: 10,
        fontFamily: "Inter",
    fontWeight: '400',
  },
  historySectionLabel: {
    fontSize: 12,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: 0.2,
    marginTop: 4,
  },
  historyFullList: {
    gap: 8,
  },
  historySessionCard: {
    padding: 12,
    borderRadius: BORDER_RADIUS.lg,
  },
  historySessionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyIconCircle: {
    width: 36,
    height: 36,
    borderRadius: BORDER_RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historySessionTitle: {
    fontSize: 14,
        fontFamily: "Inter",
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  historySessionDate: {
    fontSize: 11,
        fontFamily: "Inter",
    fontWeight: '400',
    marginTop: 2,
  },
  // ── PR History ──────────────────────────────────────────────────────────
  prHistoryList: {
    gap: 8,
  },
  prHistoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    gap: 8,
  },
  prHistoryItemLeft: {
    flex: 1,
    gap: 4,
    paddingRight: 12,
  },
  prHistoryExName: {
    fontSize: 13.5,
        fontFamily: "Inter",
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  prHistorySubtext: {
    fontSize: 10,
        fontFamily: "Inter",
    fontWeight: '400',
    lineHeight: 14,
  },
  prHistoryItemRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  prHistoryWeight: {
    fontSize: 20,
        fontFamily: "Inter",
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  prHistoryUnit: {
    fontSize: 11,
        fontFamily: "Inter",
    fontWeight: '500',
  },
  prHistoryDateText: {
    fontSize: 10,
        fontFamily: "Inter",
    fontWeight: '500',
  },
  // ── Total Sets Graph ──────────────────────────────────────────────────
  setsDateList: {
    gap: 6,
  },
  setsDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
  },
  setsDateLabel: {
    fontSize: 13,
        fontFamily: "Inter",
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  setsCountText: {
    fontSize: 12,
        fontFamily: "Inter",
    fontWeight: '700',
  },
});
