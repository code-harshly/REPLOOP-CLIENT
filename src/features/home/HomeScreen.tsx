import React, { useState, useEffect, useRef, useMemo } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { View, Text, ScrollView, Pressable, StyleSheet, Dimensions, RefreshControl, Platform, Modal, type ViewInstance } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/tokens';
import { User, LoggedSet, WorkoutSession, Exercise, WorkoutTemplate } from '../../types';
import { localDb, generateId } from '../../db/localDb';
import { syncEngine } from '../../sync/syncEngine';
import { tap } from '../../lib/feedback';
import { getRandomQuoteObject, MOTIVATIONAL_QUOTES, parseQuoteText } from '../../data/quotes';
import { QUOTE_PACK_IDS, resolveQuotePool } from '../../data/quotePacks';
import { isPremiumUser } from '../../lib/premium';
import { PremiumSheet } from '../explore/PremiumSheet';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { calculateE1RM, kgToLb, lbToKg } from '../../lib/calc';
import { recoveryColor, recoveryDisplay, recoveryProgress } from '../../lib/recovery';
import { shiftDateKey, toLocalDateKey } from '../../lib/dates';
import { useWeeklySteps, STEP_GOAL } from '../../lib/useWeeklySteps';
import { AnchoredMenu, BottomSheet } from '../../components/ui/Modals';
import { Card, SectionHeader, SegmentedControl, Button, NumberInput } from '../../components/ui/BasicComponents';
import { PRLineChart, ProgressRing } from '../../components/ui/DataVisuals';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import {
  Dumbbell,
  Trophy,
  TrendingUp,
  TrendingDown,
  Play,
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
  Flame,
  Award,
  User as UserIcon,
  Settings,
  LogOut,
  Sparkles,
  X,
} from 'lucide-react-native';
import { ProfilePicturePreview } from '../../components/ui/ProfilePicturePreview';
import { WorkoutCompletionScreen } from '../workout/WorkoutCompletionScreen';
import { WorkoutDiagnosticCard } from '../workout/WorkoutDiagnosticCard';
import type { WorkoutDiagnostic } from '../workout/workoutDiagnostics';
import { WorkoutPreviewModal } from '../workout/WorkoutPreviewModal';
import { QuickWorkoutModal } from '../workout/QuickWorkoutModal';
import { MotivationQuotesModal } from './MotivationQuotesModal';
import { syncProfileToCloud } from '../auth/authService';
import { safeStorage } from '../../storage/storageAdapter';
import { getMonthlyWorkoutStats } from './monthlyWorkoutStats';

interface HomeScreenProps {
  appOpenGeneration: number;
  user: User | null;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  onNavigateToWorkout: () => void;
  onOpenMuscleAnalysis: () => void;
  onOpenLeaderboard: () => void;
  onAskAiAboutDiagnostic?: (prompt: string) => void;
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

// Indexed exercise lookup: the memos below resolve metadata per logged set,
// and Array.find over the library on every hit is O(n*m). The library is
// static, so one module-level map serves every mount (also survives the
// mount-only-active tab unmounts).
const EXERCISE_BY_ID: Map<string, Exercise> = new Map(
  EXERCISE_LIBRARY.map((e) => [e.id, e])
);

const POST_WORKOUT_PREVIEW_SESSION_ID = 'post-workout-ui-preview';
const POST_WORKOUT_PREVIEW_STARTED_AT = new Date().toISOString();
const POST_WORKOUT_PREVIEW_SESSION: WorkoutSession = {
  id: POST_WORKOUT_PREVIEW_SESSION_ID,
  userId: 'preview-user',
  name: 'Full Body Preview',
  startedAt: POST_WORKOUT_PREVIEW_STARTED_AT,
  endedAt: POST_WORKOUT_PREVIEW_STARTED_AT,
  durationSeconds: 3180,
  status: 'completed',
  createdAt: POST_WORKOUT_PREVIEW_STARTED_AT,
  updatedAt: POST_WORKOUT_PREVIEW_STARTED_AT,
};
const POST_WORKOUT_PREVIEW_SETS: LoggedSet[] = [
  { exerciseId: 'ex_bb_bench', weightKg: 60, reps: 10 },
  { exerciseId: 'ex_lat_pulldown', weightKg: 50, reps: 12 },
  { exerciseId: 'ex_leg_press', weightKg: 140, reps: 10 },
].map((set, index) => ({
  ...set,
  id: `post-workout-ui-preview-set-${index + 1}`,
  userId: 'preview-user',
  sessionId: POST_WORKOUT_PREVIEW_SESSION_ID,
  setIndex: 1,
  type: 'working',
  completed: true,
  performedAt: POST_WORKOUT_PREVIEW_STARTED_AT,
  createdAt: POST_WORKOUT_PREVIEW_STARTED_AT,
  updatedAt: POST_WORKOUT_PREVIEW_STARTED_AT,
}));

const BENCH_DIAGNOSTIC_PREVIEWS: WorkoutDiagnostic[] = [
  {
    type: 'weight_plateau',
    title: 'WEIGHT PLATEAU',
    message: 'Stuck at 80 kg for 5 sessions? Let AI spot the bottleneck and fix your progression.',
    prompt: 'Workout diagnostic: same top working weight of 80 kg for 5 consecutive sessions\nExercise: Barbell Bench Press\nCurrent session completed sets: Set 1: 80 kg × 8 reps\nMost recent previous session sets: Set 1: 80 kg × 8 reps',
    exerciseId: 'ex_bb_bench',
    cooldownScopeId: 'preview-plateau',
  },
  {
    type: 'weight_drop',
    title: 'LOAD DROP',
    message: "Weight dropped on Barbell Bench Press today (50 kg → 45 kg). Want AI to check if it's fatigue, recovery, or pacing?",
    prompt: 'Workout diagnostic: top working weight dropped from 50 kg to 45 kg\nExercise: Barbell Bench Press\nCurrent session completed sets: Set 1: 45 kg × 8 reps\nMost recent previous session sets: Set 1: 50 kg × 8 reps',
    exerciseId: 'ex_bb_bench',
    cooldownScopeId: 'preview-weight-drop',
  },
  {
    type: 'rep_falloff',
    title: 'SET FATIGUE',
    message: 'Sharp rep drop across sets on Barbell Bench Press (12 → 9 → 6). Let AI optimize your rest times and set structure.',
    prompt: 'Workout diagnostic: rep falloff from 12 to 9 to 6 reps at 50 kg\nExercise: Barbell Bench Press\nCurrent session completed sets: Set 1: 50 kg × 12 reps; Set 2: 50 kg × 9 reps; Set 3: 50 kg × 6 reps',
    exerciseId: 'ex_bb_bench',
    cooldownScopeId: 'preview-rep-falloff',
  },
  {
    type: 'over_exertion',
    title: 'INTENSITY CHECK',
    message: 'That was a steep load jump from 50 kg to 65 kg on Barbell Bench Press. Let AI help protect your form and recovery.',
    prompt: 'Workout diagnostic: over-exertion risk from a steep load jump\nExercise: Barbell Bench Press\nCurrent session completed sets: Set 1: 50 kg × 8 reps; Set 2: 65 kg × 5 reps',
    exerciseId: 'ex_bb_bench',
    cooldownScopeId: 'preview-over-exertion',
  },
];

const POST_WORKOUT_DIAGNOSTIC_PREVIEWS: WorkoutDiagnostic[] = [
  {
    type: 'volume_intensity_dip',
    title: 'SESSION TREND',
    message: "Your volume is below your recent average and intensity is below your recent average. Let AI adjust your next session's targets.",
    prompt: 'Workout diagnostic: volume / intensity dip\nWorkout: Full Body Preview\nCurrent session: 2,600 kg volume, 3.4 exercises/hour\nRecent sessions: 3,200 kg volume; 4.1 exercises/hour',
    cooldownScopeId: 'preview-volume-intensity',
  },
  {
    type: 'muscle_group_skipped',
    title: 'MUSCLE GROUP SKIPPED',
    message: 'You skipped Quads compared with recent sessions. Let AI rebalance your next targets.',
    prompt: 'Workout diagnostic: key muscle groups were skipped\nWorkout: Full Body Preview\nSkipped muscle groups: Quads\nMuscles trained today: Chest, Back, Shoulders',
    cooldownScopeId: 'preview-muscle-group',
  },
  {
    type: 'return_after_break',
    title: 'WELCOME BACK',
    message: 'Back after 14 days away? Let AI recalibrate your targets for a safe return.',
    prompt: 'Workout diagnostic: returning after a training break\nWorkout: Full Body Preview\nDays since last completed workout: 14\nCurrent completed sets: Set 1: 60 kg × 10 reps',
    cooldownScopeId: 'preview-return-break',
  },
];

// Module-level cache survives Home tab unmounts, so ordinary tab switches do
// not reroll the quote.
let quoteCache: {
  date: string;
  quote: string;
  customs: string[];
  selected: string;
  appOpenGeneration: number;
} | null = null;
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

const pickQuoteDifferentFrom = (pool: readonly string[], previous: string) => {
  const alternatives = pool.filter((candidate) => candidate !== previous);
  const choices = alternatives.length > 0 ? alternatives : pool;
  return choices[Math.floor(Math.random() * choices.length)] ?? getRandomQuoteObject().text;
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  appOpenGeneration,
  user,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  onNavigateToWorkout,
  onOpenMuscleAnalysis,
  onOpenLeaderboard,
  onAskAiAboutDiagnostic,
}) => {
  const { tokens, resolvedMode } = useTheme();
  // Single source of truth for weight display: profile pref, default kg.
  const weightUnit: 'kg' | 'lb' = user?.unitPrefs?.weight === 'lb' ? 'lb' : 'kg';
  const displayWeightValue = (kg: number) =>
    weightUnit === 'lb' ? Math.round(kgToLb(kg)) : kg;
  const displayDelta = (deltaKg: number) =>
    weightUnit === 'lb' ? Math.round(kgToLb(Math.abs(deltaKg))) : Math.abs(deltaKg);
  const avatarButtonRef = useRef<ViewInstance>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // Reuse the in-memory quote on tab remounts within the same app open.
  const [quote, setQuote] = useState(() =>
    quoteCache?.appOpenGeneration === appOpenGeneration ? quoteCache.quote : ''
  );
  // True once the app-open quote has been resolved.
  // Until then the card shows neutral skeleton bars instead of the
  // placeholder text, so no wrong quote ever flashes on screen.
  const [quoteReady, setQuoteReady] = useState(() =>
    quoteCache?.appOpenGeneration === appOpenGeneration
  );
  const [isQuotesModalOpen, setIsQuotesModalOpen] = useState(false);
  const [customQuotes, setCustomQuotes] = useState<string[]>(() => quoteCache?.customs ?? []);
  const [selectedCustomQuote, setSelectedCustomQuote] = useState<string>(() => quoteCache?.selected ?? '');
  // Library packs enabled for the rotation (premium only). All on by default;
  // persisted so the choice survives restarts. Free users always resolve to
  // the base pool regardless of this list.
  const [enabledPackIds, setEnabledPackIds] = useState<string[]>(() => [...QUOTE_PACK_IDS]);
  const [showPremium, setShowPremium] = useState(false);
  // Premium activation writes localDb, which already triggers a rerender via
  // the store subscription below — so pack unlocks apply immediately.
  const premium = isPremiumUser(localDb.getUser());

  const { text: quoteTextDisplay, author: quoteAuthor } = useMemo(() => {
    return getQuoteAndAuthor(quote);
  }, [quote]);

  const insets = useSafeAreaInsets();
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(localDb.getActiveSession());
  const [selectedLift, setSelectedLift] = useState<TopLiftData | null>(null);
  const [chartMetric, setChartMetric] = useState<'weight' | 'e1rm'>('weight');
  // Seeded synchronously from the store. The app holds the boot gate until
  // localDb.init() has resolved (app/index.tsx returns null while `isBooting`),
  // so this data is already in memory — starting empty and filling it in an
  // effect just forces a second full render of the whole tab on first paint.
  const [sessions, setSessions] = useState<WorkoutSession[]>(() => localDb.getSessions());
  const [allSets, setAllSets] = useState<LoggedSet[]>(() => localDb.getSets());
  const [isWorkoutPreviewOpen, setIsWorkoutPreviewOpen] = useState(false);
  const [isPostWorkoutPreviewOpen, setIsPostWorkoutPreviewOpen] = useState(false);
  const [isAiDiagnosticsPreviewOpen, setIsAiDiagnosticsPreviewOpen] = useState(false);
  const [dismissedPreviewDiagnostics, setDismissedPreviewDiagnostics] = useState<string[]>([]);
  const [isQuickWorkoutOpen, setIsQuickWorkoutOpen] = useState(false);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>(() => localDb.getTemplates());
  const [isStepsModalOpen, setIsStepsModalOpen] = useState(false);
  const [isGoalEditing, setIsGoalEditing] = useState(false);
  const [goalInput, setGoalInput] = useState(STEP_GOAL);
  const [isWorkoutHistoryOpen, setIsWorkoutHistoryOpen] = useState(false);
  const [isPrHistoryOpen, setIsPrHistoryOpen] = useState(false);
  const [isTotalSetsGraphOpen, setIsTotalSetsGraphOpen] = useState(false);
  const [measurements, setMeasurements] = useState(() => localDb.getBodyMeasurements());
  const [isWeightOpen, setIsWeightOpen] = useState(false);
  const [weightDate, setWeightDate] = useState(() => toLocalDateKey());
  const [weightInput, setWeightInput] = useState(0);
  const [weightSaving, setWeightSaving] = useState(false);
  const [weightSyncMsg, setWeightSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Below-fold sections (PR grid) render one frame after first paint so the
  // Home tab answers the tap immediately on low-end Android; the user is at
  // the top of the list and never sees the deferred commit.
  const [belowFoldReady, setBelowFoldReady] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setBelowFoldReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Live step counter (real device pedometer) ──────────────────────
  const {
    weeklySteps,
    todaySteps,
    weeklyTotal,
    stepGoal,
    setStepGoal,
    isLive: stepsLive,
    hasStepHistoryAccess,
    isRequestingStepHistoryAccess,
    requestStepHistoryAccess,
  } = useWeeklySteps();
  const stepProgress = Math.min(todaySteps / stepGoal, 1);

  // ── Muscle recovery (24h from last workout end) ────────────────
  const lastWorkoutEnd = useMemo(() => {
    const done = sessions.filter((s) => s.status === 'completed' && !s.deletedAt);
    if (done.length === 0) return null;
    const latest = [...done].sort((a, b) =>
      ((b.endedAt || b.startedAt) < (a.endedAt || a.startedAt) ? -1 : 1)
    )[0];
    return latest.endedAt || latest.startedAt || null;
  }, [sessions]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const recoveryTime = lastWorkoutEnd ? recoveryProgress(lastWorkoutEnd, nowMs) : null;
  const recovery = recoveryTime == null ? null : recoveryDisplay(recoveryTime);
  const monthlyWorkoutStats = useMemo(
    () => getMonthlyWorkoutStats(sessions, allSets, new Date(nowMs)),
    [sessions, allSets, nowMs],
  );

  // Apply a quote immediately and keep it stable across tab switches.
  const applyQuote = (next: string) => {
    setQuote(next);
    const today = getTodayKey();
    quoteCache = {
      date: today,
      quote: next,
      customs: quoteCache?.customs ?? customQuotes,
      selected: quoteCache?.selected ?? selectedCustomQuote,
      appOpenGeneration,
    };
    void persistDailyQuote(next);
  };

  // Pick a fresh random quote (free base + customs + enabled premium packs).
  // Used for manual Shuffle and app-open rotation.
  const shuffleQuote = (currentCustoms: string[] = customQuotes) => {
    const pool = resolveQuotePool(
      MOTIVATIONAL_QUOTES,
      currentCustoms,
      isPremiumUser(localDb.getUser()),
      enabledPackIds
    );
    applyQuote(pickQuoteDifferentFrom(pool, quote));
  };

  // Resolve a new quote after each app launch/resume. A Home tab remount in
  // the same app-open generation reuses the module cache without reading disk.
  useEffect(() => {
    const todayKey = getTodayKey();
    if (
      quoteCache &&
      quoteCache.date === todayKey &&
      quoteCache.quote &&
      quoteCache.appOpenGeneration === appOpenGeneration
    ) {
      return;
    }
    setQuoteReady(false);
    let cancelled = false;
    const loadSettings = async () => {
      let loadedCustoms: string[] = [];
      let loadedSelected = '';
      let loadedEnabled: string[] = [...QUOTE_PACK_IDS];
      let previousQuote = quoteCache?.quote ?? '';

      try {
        const savedPacks = await safeStorage.getItem('quote_packs_enabled');
        if (savedPacks) {
          const parsed: unknown = JSON.parse(savedPacks);
          if (Array.isArray(parsed)) {
            const known = parsed.filter((id): id is string =>
              QUOTE_PACK_IDS.includes(id as (typeof QUOTE_PACK_IDS)[number])
            );
            loadedEnabled = known;
          }
        }
        if (cancelled) return;
        setEnabledPackIds(loadedEnabled);
      } catch {
        // ignore — defaults (all packs on) stand
      }

      try {
        const savedCustomQuotes = await safeStorage.getItem('custom_motivation_quotes');
        if (savedCustomQuotes) {
          loadedCustoms = JSON.parse(savedCustomQuotes);
        }
        if (cancelled) return;
        setCustomQuotes(loadedCustoms);

        const savedSelectedCustom = await safeStorage.getItem('selected_custom_quote');
        if (savedSelectedCustom) {
          loadedSelected = savedSelectedCustom;
          if (cancelled) return;
          setSelectedCustomQuote(savedSelectedCustom);
        } else if (loadedCustoms.length > 0) {
          loadedSelected = loadedCustoms[0];
          if (cancelled) return;
          setSelectedCustomQuote(loadedCustoms[0]);
        }
      } catch (e) {
        console.error('Home: Error loading settings', e);
      }

      if (!previousQuote) {
        try {
          const saved = await safeStorage.getItem('motivation_quote_of_day');
          if (saved) {
            const parsed: unknown = JSON.parse(saved);
            if (
              typeof parsed === 'object' &&
              parsed !== null &&
              'quote' in parsed &&
              typeof parsed.quote === 'string'
            ) {
              previousQuote = parsed.quote;
            }
          }
        } catch {
          // Continue with the in-memory quote as the previous pick.
        }
      }

      const pool = resolveQuotePool(
        MOTIVATIONAL_QUOTES,
        loadedCustoms,
        isPremiumUser(localDb.getUser()),
        loadedEnabled
      );
      const fresh = pickQuoteDifferentFrom(pool, previousQuote);
      if (cancelled) return;
      setQuote(fresh);
      quoteCache = {
        date: todayKey,
        quote: fresh,
        customs: loadedCustoms,
        selected: loadedSelected,
        appOpenGeneration,
      };
      await persistDailyQuote(fresh);
    };

    loadSettings().finally(() => {
      if (!cancelled) setQuoteReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [appOpenGeneration]);

  const handleAddCustomQuote = async (newQ: string) => {
    const updated = [newQ, ...customQuotes];
    setCustomQuotes(updated);
    setSelectedCustomQuote(newQ);
    if (quoteCache) quoteCache = { ...quoteCache, customs: updated, selected: newQ };
    applyQuote(newQ);
    await safeStorage.setItem('custom_motivation_quotes', JSON.stringify(updated));
    await safeStorage.setItem('selected_custom_quote', newQ);
  };

  const handleDeleteCustomQuote = async (index: number) => {
    const deletedQuote = customQuotes[index];
    const updated = customQuotes.filter((_, i) => i !== index);
    setCustomQuotes(updated);
    if (quoteCache) quoteCache = { ...quoteCache, customs: updated };
    await safeStorage.setItem('custom_motivation_quotes', JSON.stringify(updated));

    if (deletedQuote === quote) {
      if (updated.length > 0) {
        setSelectedCustomQuote(updated[0]);
        if (quoteCache) quoteCache = { ...quoteCache, selected: updated[0] };
        applyQuote(updated[0]);
        await safeStorage.setItem('selected_custom_quote', updated[0]);
      } else {
        setSelectedCustomQuote('');
        if (quoteCache) quoteCache = { ...quoteCache, selected: '' };
        const pool = [...MOTIVATIONAL_QUOTES];
        const fresh = pool[Math.floor(Math.random() * pool.length)];
        applyQuote(fresh);
      }
    } else if (deletedQuote === selectedCustomQuote && updated.length > 0) {
      setSelectedCustomQuote(updated[0]);
      if (quoteCache) quoteCache = { ...quoteCache, selected: updated[0] };
      await safeStorage.setItem('selected_custom_quote', updated[0]);
    }
  };

  const handleSelectCustomQuote = async (q: string) => {
    setSelectedCustomQuote(q);
    if (quoteCache) quoteCache = { ...quoteCache, selected: q };
    applyQuote(q);
    await safeStorage.setItem('selected_custom_quote', q);
  };

  // Library pack toggle (premium only): pack quotes join/leave the rotation.
  const handleTogglePack = async (packId: string) => {
    if (!isPremiumUser(localDb.getUser())) {
      setShowPremium(true);
      return;
    }
    const next = enabledPackIds.includes(packId)
      ? enabledPackIds.filter((id) => id !== packId)
      : [...enabledPackIds, packId];
    setEnabledPackIds(next);
    await safeStorage.setItem('quote_packs_enabled', JSON.stringify(next));
  };

  // Feature a pack quote as today's quote (premium only).
  const handleFeaturePackQuote = (text: string) => {
    if (!isPremiumUser(localDb.getUser())) {
      setShowPremium(true);
      return;
    }
    applyQuote(text);
  };

  // Compute Top 3 Lifts and Total workout count from localDb
  const refreshHomeData = () => {
    setTemplates(localDb.getTemplates());
    const allS = localDb.getSessions();
    setSessions(allS);
    const sets = localDb.getSets();
    setAllSets(sets);
    setMeasurements(localDb.getBodyMeasurements());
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

  // Pull-to-refresh: force a cloud sync, then repaint from the store.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    tap();
    setRefreshing(true);
    syncEngine
      .triggerSync('home_ptr')
      .catch(() => {})
      .finally(() => {
        refreshHomeData();
        setRefreshing(false);
      });
  };

  // ── Body weight (feeds the coach weight graph) ───────────────
  const toDisplayWeight = (kg: number) =>
    weightUnit === 'lb' ? Math.round(kgToLb(kg) * 10) / 10 : Math.round(kg * 10) / 10;
  const sortedMeasurements = useMemo(
    () => [...measurements].sort((a, b) => (a.date < b.date ? -1 : 1)),
    [measurements]
  );
  const currentWeightKg = sortedMeasurements.length > 0
    ? sortedMeasurements[sortedMeasurements.length - 1].weightKg
    : user?.weightKg || 0;
  const prevWeightKg = sortedMeasurements.length > 1
    ? sortedMeasurements[sortedMeasurements.length - 2].weightKg
    : null;
  const weightDeltaKg = prevWeightKg != null && currentWeightKg > 0
    ? Math.round((currentWeightKg - prevWeightKg) * 10) / 10
    : null;
  const weightSeries = useMemo(() => {
    // Only the Weight BottomSheet consumes this — plot actual logged days
    // only, and keep the last 7 so the graph stays readable (not every
    // historical point, not gap-filled days).
    if (!isWeightOpen) return [];
    return sortedMeasurements
      .slice(-7)
      .map((m) => ({ date: m.date, value: toDisplayWeight(m.weightKg) }));
  }, [sortedMeasurements, weightUnit, isWeightOpen]);

  // Seed the first history point from the profile once, so existing users
  // get a graph without a manual log. Stable daily id makes it a no-op after.
  useEffect(() => {
    if (localDb.getBodyMeasurements().length === 0 && (user?.weightKg || 0) > 0) {
      localDb.recordBodyWeight(user!.weightKg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Prefill the sheet input: selected day's point, else latest, else profile.
  useEffect(() => {
    if (!isWeightOpen) return;
    const dayPoint = sortedMeasurements.find((m) => m.date === weightDate);
    const kg = dayPoint?.weightKg ?? currentWeightKg;
    setWeightInput(kg > 0 ? toDisplayWeight(kg) : 0);
    setWeightSyncMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWeightOpen, weightDate]);

  const weightTodayKey = toLocalDateKey();
  const weightEarliestKey = shiftDateKey(weightTodayKey, -29);
  // One point per day: once the selected day has a value the action becomes
  // an edit (same stable row is overwritten, never duplicated).
  const weightDateHasPoint = sortedMeasurements.some((m) => m.date === weightDate);

  /** Local-first connectivity check: never attempt cloud writes offline. */
  const isOnline = async (): Promise<boolean> => {
    try {
      const state = await NetInfo.fetch();
      if (state.isConnected === false) return false;
    } catch {
      // Native module missing (e.g. Expo Go) — fall through to navigator.
    }
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) {
      return false;
    }
    return true;
  };

  const handleSaveWeight = async () => {
    if (!(weightInput > 0) || weightSaving) return;
    const kg = weightUnit === 'lb' ? Math.round(lbToKg(weightInput) * 10) / 10 : weightInput;
    if (!(kg > 0)) return;
    // Step 1 — always save to the local DB first (works fully offline).
    localDb.recordBodyWeight(kg, weightDate);
    setWeightSaving(true);
    setWeightSyncMsg(null);
    try {
      // Step 2 — only touch the online DB when there is internet. The
      // debounced background sync picks up the outbox later if we are offline.
      if (!(await isOnline())) {
        setWeightSyncMsg({ ok: false, text: 'Saved on device • will sync when online' });
        return;
      }
      // Keep the cloud profile mirror truthful too: the outbox sync covers
      // sync_records, but profiles.weight_kg is only written by explicit
      // mirrors — without this it would keep the stale signup default and a
      // later re-login could restore the wrong weight.
      const updatedUser = localDb.getUser();
      if (updatedUser) await syncProfileToCloud(updatedUser);
      // Push immediately so the online database reflects it without waiting
      // for the debounced background sync (and the coach graph follows).
      const res = await syncEngine.triggerSync('weight_log');
      if (res.success) {
        setWeightSyncMsg({ ok: true, text: 'Saved • synced to cloud' });
      } else {
        setWeightSyncMsg({ ok: false, text: res.message || 'Saved on device • will sync when online' });
      }
    } catch {
      setWeightSyncMsg({ ok: false, text: 'Saved on device • will sync when online' });
    } finally {
      setWeightSaving(false);
    }
  };

  const personalRecords = useMemo(() => {
    const bigThree = [
      { id: 'ex_bb_bench', label: 'BENCH', displayName: 'Bench Press' },
      { id: 'ex_bb_squat', label: 'SQUAT', displayName: 'Squat' },
      { id: 'ex_bb_deadlift', label: 'DEADLIFT', displayName: 'Deadlift' },
    ];
    const workingSets = allSets.filter((s) => s.type !== 'warmup');
    if (workingSets.length === 0) {
      return bigThree.map((item) => ({
        exerciseId: item.id,
        exerciseName: item.displayName,
        shortLabel: item.label,
        muscle: EXERCISE_BY_ID.get(item.id)?.primaryMuscle || 'Strength',
        maxWeightKg: 0,
        maxReps: 0,
        date: '—',
      }));
    }
    // Indexed lookup: avoids O(n*m) sessions.find() inside the set loop.
    const sessionDateById = new Map<string, string>();
    sessions.forEach((s) => sessionDateById.set(s.id, s.startedAt ? s.startedAt.slice(0, 10) : 'Recent'));
    const bigThreeIds = new Set(bigThree.map((b) => b.id));

    const prMap = new Map<string, { maxWeightKg: number; maxReps: number; date: string }>();

    workingSets.forEach((st) => {
      if (!bigThreeIds.has(st.exerciseId)) return;
      const current = prMap.get(st.exerciseId) || { maxWeightKg: 0, maxReps: 0, date: '' };
      const dateStr = sessionDateById.get(st.sessionId) ?? 'Recent';

      if (st.weightKg > current.maxWeightKg || (st.weightKg === current.maxWeightKg && st.reps > current.maxReps)) {
        prMap.set(st.exerciseId, {
          maxWeightKg: st.weightKg,
          maxReps: st.reps,
          date: dateStr,
        });
      }
    });

    return bigThree.map((item) => {
      const exercise = EXERCISE_BY_ID.get(item.id);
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

  const hasLoggedSets = allSets.some((s) => s.type !== 'warmup');

  // Construct lift data and progression history for any selected exercise
  const getLiftDataForExercise = (exerciseId: string): TopLiftData | null => {
    const exercise = EXERCISE_BY_ID.get(exerciseId);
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

  const completedWorkoutsList = useMemo(() => {
    // Only the Workout History modal consumes this — skip the filter/sort
    // on mount while it is closed.
    if (!isWorkoutHistoryOpen) return [];
    return sessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [sessions, isWorkoutHistoryOpen]);

  const allPrHistory = useMemo(() => {
    // Only the PR History modal consumes this — skip the full set scan +
    // per-set e1rm math on mount while it is closed.
    if (!isPrHistoryOpen) return [];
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
      const ex = EXERCISE_BY_ID.get(exerciseId);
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
  }, [allSets, sessions, isPrHistoryOpen]);

  const setsByDateData = useMemo(() => {
    // Only the Total Sets modal consumes this — skip the scan on mount
    // while it is closed.
    if (!isTotalSetsGraphOpen) return [];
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
  }, [allSets, sessions, isTotalSetsGraphOpen]);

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

  const handleStartWorkoutTemplate = (template: WorkoutTemplate) => {
    localDb.upsertTemplate(template);
    const now = new Date().toISOString();
    const session: WorkoutSession = {
      id: generateId(),
      userId: user?.id || 'default_user',
      templateId: template.id,
      name: template.name,
      startedAt: now,
      durationSeconds: 0,
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
    };
    localDb.upsertSession(session);
    setActiveSession(session);
    setIsQuickWorkoutOpen(false);
    setIsWorkoutPreviewOpen(false);
    onNavigateToWorkout();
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
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.textSecondary} />
        }
      >
        {/* 1. Header with greeting and avatar */}
        <View style={styles.header}>
          <View style={[styles.headerInfo, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 32, height: 32, borderRadius: 16 }}
              contentFit="contain"
              accessibilityLabel="REPLOOP logo"
            />
            <Text style={[styles.brandText, { color: tokens.textPrimary }]}>
              {premium ? 'REPLOOP PRO' : 'REPLOOP'}
            </Text>
          </View>

          <Pressable
            ref={avatarButtonRef}
            testID="home-profile-picture"
            onPress={() => setIsMenuOpen(!isMenuOpen)}
            accessibilityRole="button"
            accessibilityLabel="Open profile options"
            style={({ pressed }) => [
              styles.avatarButton,
              {
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.border,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            {user?.avatarUrl ? (
              <ExpoImage
                source={{ uri: user.avatarUrl }}
                style={{ width: 44, height: 44, borderRadius: 22 }}
                contentFit="cover"
                accessibilityLabel={`${user.name || 'Athlete'} profile picture`}
              />
            ) : (
              <Text style={[styles.avatarText, { color: tokens.textPrimary }]}>
                {getInitials(user?.name)}
              </Text>
            )}
          </Pressable>

          <AnchoredMenu
            isOpen={isMenuOpen}
            onClose={() => setIsMenuOpen(false)}
            anchorRef={avatarButtonRef}
            header={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ProfilePicturePreview
                  avatarUrl={user?.avatarUrl}
                  name={user?.name || 'Athlete'}
                  size={38}
                  testID="account-menu-profile-picture"
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: tokens.textPrimary }} numberOfLines={1}>
                    {user?.name?.trim() || 'Athlete'}
                  </Text>
                  {user?.email ? (
                    <Text style={{ fontSize: 11, marginTop: 1, color: tokens.textSecondary }} numberOfLines={1}>
                      {user.email}
                    </Text>
                  ) : null}
                </View>

              </View>
            }
            items={[
              { label: 'Profile', icon: <UserIcon size={15} color={tokens.textPrimary} />, onPress: onOpenProfile },
              { label: 'Settings', icon: <Settings size={15} color={tokens.textPrimary} />, onPress: onOpenSettings },
              { label: 'Logout', icon: <LogOut size={15} color={tokens.destructive} />, destructive: true, onPress: onLogout },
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
                  <ExpoImage
                    source={require('../../../assets/splash.png')}
                    style={{ width: 28, height: 28, borderRadius: 14 }}
                    contentFit="contain"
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
                style={[styles.heroButton, { backgroundColor: '#00B4D8', borderColor: '#00B4D8' }]}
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
                  onPress={() => setIsQuickWorkoutOpen(true)}
                  size="md"
                  icon={<Play size={15} color="#000000" fill="#000000" />}
                  style={{ flex: 1, backgroundColor: '#00B4D8', borderColor: '#00B4D8' }}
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
                {monthlyWorkoutStats.completedWorkouts}
              </Text>
              <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]}>
                This month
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
                {monthlyWorkoutStats.completedSets}
              </Text>
              <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]}>
                This month
              </Text>
            </Card>
          </Pressable>
        </View>

        {/* 4. Recovery — Steps + Sleep */}
        <View style={styles.sectionWrap}>
          <SectionHeader title="Recovery" />
          <View style={styles.recoveryList}>
            <View style={{ flex: 1 }}>
              <Card elevated style={styles.recoverySideCard}>
                <ProgressRing
                  size={88}
                  strokeWidth={9}
                  progress={recovery ?? 0}
                  label={recovery == null ? '—' : `${Math.floor(recovery * 100)}%`}
                  color={recovery == null ? tokens.textDisabled : recoveryColor(recovery)}
                />
                <Text style={[styles.recoverySideTitle, { color: tokens.textPrimary }]}>
                  Muscle
                </Text>
              </Card>
            </View>
            <Pressable
              onPress={() => setIsStepsModalOpen(true)}
              style={({ pressed }) => [{ flex: 1 }, { opacity: pressed ? 0.88 : 1 }]}
            >
              <Card elevated style={styles.recoverySideCard}>
                <ProgressRing
                  size={88}
                  strokeWidth={9}
                  progress={stepProgress}
                  label={`${Math.floor(stepProgress * 100)}%`}
                  color="#0EA5E9"
                />
                <Text style={[styles.recoverySideTitle, { color: tokens.textPrimary }]}>
                  Steps
                </Text>
                {!stepsLive && (
                  <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]}>
                    Pedometer unavailable
                  </Text>
                )}
              </Card>
            </Pressable>
          </View>
        </View>

        {/* Weight — tap for graph + logging (feeds the coach graph) */}
        <Pressable
          onPress={() => {
            setWeightDate(weightTodayKey);
            setIsWeightOpen(true);
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
          <Card elevated style={styles.weightCard}>
            <View style={styles.weightTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.snapshotLabel, { color: tokens.textSecondary }]}>
                  WEIGHT
                </Text>
                <Text style={[styles.weightValue, { color: tokens.textPrimary }]}>
                  {currentWeightKg > 0 ? toDisplayWeight(currentWeightKg) : '—'}{' '}
                  <Text style={styles.snapshotUnit}>{weightUnit}</Text>
                </Text>
                <Text style={[styles.snapshotSub, { color: tokens.textSecondary }]}>
                  Log today&apos;s weight
                </Text>
              </View>
              <View style={styles.weightRight}>
                {weightDeltaKg != null && weightDeltaKg !== 0 ? (
                  <View style={[styles.deltaChip, { borderColor: tokens.border }]}>
                    {weightDeltaKg > 0
                      ? <TrendingUp size={12} color={tokens.textSecondary} />
                      : <TrendingDown size={12} color={tokens.textSecondary} />}
                    <Text style={[styles.deltaText, { color: tokens.textSecondary }]}>
                      {weightDeltaKg > 0 ? '+' : '-'}{toDisplayWeight(Math.abs(weightDeltaKg))} {weightUnit}
                    </Text>
                  </View>
                ) : null}
                <ChevronRight size={16} color={tokens.textSecondary} />
              </View>
            </View>
          </Card>
        </Pressable>

        {/* 5. Personal Records (PRs) */}
        <View style={styles.sectionWrap}>
          <SectionHeader
            title="Personal Records"
          />

          <View style={styles.prCardsGrid}>
            {!hasLoggedSets ? (
              <Pressable
                onPress={onNavigateToWorkout}
                accessibilityRole="button"
                accessibilityLabel="Log your first workout"
                style={({ pressed }) => [
                  styles.prCtaCard,
                  {
                    backgroundColor: tokens.surfaceElevated,
                    borderColor: tokens.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Text style={[styles.prCtaTitle, { color: tokens.textPrimary }]}>
                  Log your first workout
                </Text>
                <Text style={[styles.prCtaSub, { color: tokens.textSecondary }]}>
                  Your bench, squat and deadlift PRs will show up here.
                </Text>
              </Pressable>
            ) : (
            belowFoldReady ? personalRecords.map((pr) => (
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
              )) : null)}
          </View>

          <View style={styles.homeShortcutRow}>
            <Pressable
              onPress={onOpenMuscleAnalysis}
              accessibilityRole="button"
              accessibilityLabel="Open analysis"
              style={({ pressed }) => [
                styles.homeShortcutCard,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <View style={styles.homeShortcutTop}>
                <View style={styles.homeShortcutIcon}>
                  <TrendingUp size={18} color="#00B4D8" strokeWidth={2.3} />
                </View>
                <ChevronRight size={17} color={tokens.textSecondary} />
              </View>
              <View>
                <Text style={[styles.homeShortcutTitle, { color: tokens.textPrimary }]}>
                  Analysis
                </Text>
                <Text style={[styles.homeShortcutSubtitle, { color: tokens.textSecondary }]}>
                  Muscle balance & progress
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={onOpenLeaderboard}
              accessibilityRole="button"
              accessibilityLabel="Open leaderboard"
              style={({ pressed }) => [
                styles.homeShortcutCard,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <View style={styles.homeShortcutTop}>
                <View style={styles.homeShortcutIcon}>
                  <Trophy size={18} color="#00B4D8" strokeWidth={2.3} />
                </View>
                <ChevronRight size={17} color={tokens.textSecondary} />
              </View>
              <View>
                <Text style={[styles.homeShortcutTitle, { color: tokens.textPrimary }]}>
                  Leaderboard
                </Text>
                <Text style={[styles.homeShortcutSubtitle, { color: tokens.textSecondary }]}>
                  Weekly standings & gyms
                </Text>
              </View>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <Button
              onPress={() => setIsPostWorkoutPreviewOpen(true)}
              icon={<Play size={14} color={tokens.onAccent} />}
              style={{ flex: 1 }}
            >
              Test post-workout
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                setDismissedPreviewDiagnostics([]);
                setIsAiDiagnosticsPreviewOpen(true);
              }}
              icon={<Sparkles size={14} color={tokens.accent} />}
              style={{ flex: 1 }}
            >
              Test AI diagnostics
            </Button>
          </View>
        </View>

        {/* Quote card moved above — see section 2 */}

        {/* Weight BottomSheet — graph + log (today or backfill ≤29d) */}
        <BottomSheet
          isOpen={isWeightOpen}
          onClose={() => setIsWeightOpen(false)}
          title="Weight"
          size="md"
        >
          <View style={styles.modalBody}>
            <View style={styles.weightDateNav}>
              <Pressable
                onPress={() => setWeightDate((d) => (d > weightEarliestKey ? shiftDateKey(d, -1) : d))}
                disabled={weightDate <= weightEarliestKey}
                style={{ opacity: weightDate <= weightEarliestKey ? 0.3 : 1, padding: 8 }}
                accessibilityLabel="Previous day"
              >
                <ChevronLeft size={20} color={tokens.textPrimary} />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Text style={[styles.weightDateText, { color: tokens.textPrimary }]}>
                  {weightDate === weightTodayKey
                    ? 'Today'
                    : new Date(weightDate + 'T00:00:00').toLocaleDateString(undefined, {
                      weekday: 'short', month: 'short', day: 'numeric',
                    })}
                </Text>
                {weightDate !== weightTodayKey ? (
                  <Pressable onPress={() => setWeightDate(weightTodayKey)}>
                    <Text style={[styles.weightTodayLink, { color: tokens.accent }]}>Back to today</Text>
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                onPress={() => setWeightDate((d) => (d < weightTodayKey ? shiftDateKey(d, 1) : d))}
                disabled={weightDate >= weightTodayKey}
                style={{ opacity: weightDate >= weightTodayKey ? 0.3 : 1, padding: 8 }}
                accessibilityLabel="Next day"
              >
                <ChevronRight size={20} color={tokens.textPrimary} />
              </Pressable>
            </View>

            <Card elevated style={styles.weightChartCard}>
              {weightSeries.length === 0 ? (
                <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                  No entries yet — log your first weight below.
                </Text>
              ) : (
                <PRLineChart unit={weightUnit} data={weightSeries} />
              )}
            </Card>

            <NumberInput
              label={`Weight (${weightUnit})`}
              value={weightInput}
              onChange={(v) => { setWeightInput(v); setWeightSyncMsg(null); }}
              step={0.1}
              min={weightUnit === 'lb' ? 66 : 30}
              max={weightUnit === 'lb' ? 660 : 300}
            />
            {weightDate !== weightTodayKey ? (
              <Text style={[styles.modalStatLabel, { color: tokens.textSecondary }]}>
                Past-day entries update history only — log today&apos;s weight to move your profile.
              </Text>
            ) : null}
            <Button fullWidth onPress={handleSaveWeight} disabled={!(weightInput > 0) || weightSaving}>
              {weightSaving ? 'Saving…' : weightDateHasPoint ? 'Edit Weight' : 'Save Weight'}
            </Button>
            {weightSyncMsg ? (
              <Text
                style={[
                  styles.modalStatLabel,
                  { color: weightSyncMsg.ok ? tokens.success : tokens.destructive, textAlign: 'center' },
                ]}
              >
                {weightSyncMsg.text}
              </Text>
            ) : null}
            <Button variant="secondary" fullWidth onPress={() => setIsWeightOpen(false)}>
              Close
            </Button>
          </View>
        </BottomSheet>

        {/* Steps Weekly Modal */}
        <BottomSheet
          isOpen={isStepsModalOpen}
          onClose={() => { setIsStepsModalOpen(false); setIsGoalEditing(false); }}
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
                <Pressable
                  onPress={() => { setGoalInput(stepGoal); setIsGoalEditing((v) => !v); }}
                  accessibilityLabel="Edit daily step goal"
                >
                  <Text style={[styles.stepsModalStatSub, { color: tokens.textSecondary }]}>
                    Goal: {stepGoal.toLocaleString()}
                  </Text>
                </Pressable>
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
              {/* Goal line label — tap the value to edit it inline */}
              {isGoalEditing ? (
                <View style={styles.stepsGoalEditRow}>
                  <View style={{ flex: 1 }}>
                    <NumberInput
                      label="Daily step goal"
                      value={goalInput}
                      onChange={setGoalInput}
                      step={500}
                      min={1000}
                      max={50000}
                    />
                  </View>
                  <Button
                    size="sm"
                    onPress={() => { setStepGoal(goalInput); setIsGoalEditing(false); }}
                    style={styles.stepsGoalSaveWrap}
                  >
                    Save
                  </Button>
                </View>
              ) : (
                <Pressable
                  onPress={() => { setGoalInput(stepGoal); setIsGoalEditing(true); }}
                  accessibilityLabel="Edit daily step goal"
                  style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
                >
                  <View style={styles.stepsGoalLegend}>
                    <View style={[styles.stepsGoalDot, { backgroundColor: tokens.success ?? '#10B981' }]} />
                    <Text style={[styles.stepsGoalLegendText, { color: tokens.textSecondary }]}>
                      Green = goal reached (
                      <Text style={{ color: tokens.textPrimary, fontWeight: '800' }}>
                        {stepGoal.toLocaleString()} steps · tap to edit
                      </Text>
                      )
                    </Text>
                  </View>
                </Pressable>
              )}
            </Card>
            {Platform.OS !== 'web' && !hasStepHistoryAccess && (
              <View style={{ paddingHorizontal: SPACING.md, gap: SPACING.xs }}>
                <Text style={[styles.stepsModalStatSub, { color: tokens.textSecondary }]}>
                  Allow health data access to include steps recorded while REPLOOP is closed.
                </Text>
                <Pressable
                  onPress={() => void requestStepHistoryAccess()}
                  disabled={isRequestingStepHistoryAccess}
                  accessibilityRole="button"
                  accessibilityLabel="Enable background step history"
                  style={({ pressed }) => ({ opacity: pressed || isRequestingStepHistoryAccess ? 0.65 : 1 })}
                >
                  <Text style={{ color: tokens.accent, fontWeight: '700' }}>
                    {isRequestingStepHistoryAccess ? 'Requesting access…' : 'Enable background step history'}
                  </Text>
                </Pressable>
              </View>
            )}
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

        <WorkoutPreviewModal
          isOpen={isWorkoutPreviewOpen}
          onClose={() => setIsWorkoutPreviewOpen(false)}
          templates={templates}
          sessions={sessions}
          sets={allSets}
          onStartWorkout={handleStartWorkoutTemplate}
        />
        <Modal
          visible={isPostWorkoutPreviewOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setIsPostWorkoutPreviewOpen(false)}
        >
          <WorkoutCompletionScreen
            session={POST_WORKOUT_PREVIEW_SESSION}
            allSessions={[POST_WORKOUT_PREVIEW_SESSION]}
            allSets={POST_WORKOUT_PREVIEW_SETS}
            weightUnit={weightUnit}
            onDone={() => setIsPostWorkoutPreviewOpen(false)}
          />
        </Modal>
        <Modal
          visible={isAiDiagnosticsPreviewOpen}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setIsAiDiagnosticsPreviewOpen(false)}
        >
          <View style={{ flex: 1, backgroundColor: tokens.bg }}>
            <View
              style={{
                paddingTop: insets.top + 12,
                paddingHorizontal: 20,
                paddingBottom: 14,
                borderBottomWidth: 1,
                borderBottomColor: tokens.border,
                backgroundColor: tokens.surface,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <Sparkles size={20} color="#00B4D8" />
                  <Text style={{ color: tokens.textPrimary, fontSize: 20, fontWeight: '900' }}>
                    AI diagnostics
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close AI diagnostics preview"
                  onPress={() => setIsAiDiagnosticsPreviewOpen(false)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: tokens.border,
                  }}
                >
                  <X size={19} color={tokens.textPrimary} />
                </Pressable>
              </View>
              <Text style={{ color: tokens.textSecondary, fontSize: 12, marginTop: 7 }}>
                Preview each diagnostic card as it appears during and after a workout.
              </Text>
            </View>
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingTop: 16,
                paddingBottom: Math.max(insets.bottom, 24),
                gap: 12,
              }}
              showsVerticalScrollIndicator={false}
            >
              <Text style={{ color: '#00B4D8', fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>
                ACTIVE WORKOUT
              </Text>
              {BENCH_DIAGNOSTIC_PREVIEWS.map((diagnostic) => {
                const previewKey = `${diagnostic.type}:${diagnostic.cooldownScopeId}`;
                if (dismissedPreviewDiagnostics.includes(previewKey)) return null;
                return (
                  <WorkoutDiagnosticCard
                    key={previewKey}
                    diagnostic={diagnostic}
                    accessibilityPrefix="Barbell Bench Press"
                    onDismiss={() =>
                      setDismissedPreviewDiagnostics((current) =>
                        current.includes(previewKey) ? current : [...current, previewKey],
                      )
                    }
                    onFix={() => {
                      setIsAiDiagnosticsPreviewOpen(false);
                      onAskAiAboutDiagnostic?.(diagnostic.prompt);
                    }}
                  />
                );
              })}

              <Text style={{ color: '#00B4D8', fontSize: 11, fontWeight: '900', letterSpacing: 1, marginTop: 8 }}>
                POST-WORKOUT SUMMARY
              </Text>
              {POST_WORKOUT_DIAGNOSTIC_PREVIEWS.map((diagnostic) => {
                const previewKey = `${diagnostic.type}:${diagnostic.cooldownScopeId}`;
                if (dismissedPreviewDiagnostics.includes(previewKey)) return null;
                return (
                  <WorkoutDiagnosticCard
                    key={previewKey}
                    diagnostic={diagnostic}
                    accessibilityPrefix="Full Body Preview"
                    onDismiss={() =>
                      setDismissedPreviewDiagnostics((current) =>
                        current.includes(previewKey) ? current : [...current, previewKey],
                      )
                    }
                    onFix={() => {
                      setIsAiDiagnosticsPreviewOpen(false);
                      onAskAiAboutDiagnostic?.(diagnostic.prompt);
                    }}
                  />
                );
              })}
            </ScrollView>
          </View>
        </Modal>
        <QuickWorkoutModal
          isOpen={isQuickWorkoutOpen}
          onClose={() => setIsQuickWorkoutOpen(false)}
          userId={user?.id || 'default_user'}
          onStartWorkout={handleStartWorkoutTemplate}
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
          isPremium={premium}
          enabledPackIds={enabledPackIds}
          onTogglePack={(id) => void handleTogglePack(id)}
          onFeaturePackQuote={handleFeaturePackQuote}
          onOpenPremium={() => setShowPremium(true)}
        />
        <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="home" />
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
    fontFamily: 'Inter',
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
  weightCard: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: BORDER_RADIUS.lg,
    gap: 12,
  },
  weightTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  weightRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
  },
  deltaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  deltaText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weightValue: {
    fontSize: 22,
    fontFamily: "Inter",
    fontWeight: '700',
    marginTop: 2,
    letterSpacing: -0.4,
  },
  weightDateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  weightDateText: {
    fontSize: 15,
    fontWeight: '800',
  },
  weightTodayLink: {
    fontSize: 12,
    marginTop: 2,
  },
  weightChartCard: {
    padding: SPACING.cardPadding,
    borderRadius: BORDER_RADIUS.lg,
  },
  prCardsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  homeShortcutRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  homeShortcutCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 116,
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
  },
  homeShortcutTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  homeShortcutIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(0,180,216,0.14)',
  },
  homeShortcutTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  homeShortcutSubtitle: {
    marginTop: 3,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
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
  prCtaCard: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderRadius: BORDER_RADIUS.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    gap: 4,
    alignItems: 'center',
  },
  prCtaTitle: { fontSize: 14, fontWeight: '800' },
  prCtaSub: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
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
  stepsGoalEditRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  stepsGoalSaveWrap: {
    height: 46,
    justifyContent: 'center',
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
