import type { Exercise, LoggedSet, WorkoutSession } from '../../types';
import { kgToLb } from '../../lib/calc';
import {
  getConsecutiveSameWeightWorkoutCount,
  getExerciseWeightDrop,
  PLATEAU_WORKOUT_THRESHOLD,
} from './plateau';
import type { WorkoutCompletionSummary } from './workoutCompletion';

export type WorkoutDiagnosticType =
  | 'weight_plateau'
  | 'weight_drop'
  | 'rep_falloff'
  | 'over_exertion'
  | 'volume_intensity_dip'
  | 'muscle_group_skipped'
  | 'return_after_break';

export interface WorkoutDiagnostic {
  type: WorkoutDiagnosticType;
  title: string;
  message: string;
  prompt: string;
  exerciseId?: string;
  cooldownScopeId: string;
}

export const DIAGNOSTIC_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const REP_FALLOFF_MIN_SETS = 3;
export const AGGRESSIVE_WEIGHT_JUMP_RATIO = 1.2;
export const RETURN_AFTER_BREAK_DAYS = 7;

export type DiagnosticCooldownMap = Record<string, number>;

const isValidSet = (set: LoggedSet): boolean =>
  !set.deletedAt && set.completed !== false && set.weightKg > 0 && set.reps > 0;

const isCurrentCompletedSet = (set: LoggedSet): boolean =>
  !set.deletedAt && set.completed === true && set.weightKg > 0 && set.reps > 0;

function sortedCompletedExerciseSets(
  sets: LoggedSet[],
  sessionId: string,
  exerciseId: string,
): LoggedSet[] {
  return sets
    .filter((set) =>
      set.sessionId === sessionId &&
      set.exerciseId === exerciseId &&
      isCurrentCompletedSet(set),
    )
    .sort((a, b) => a.setIndex - b.setIndex);
}

function workingSets(sets: LoggedSet[]): LoggedSet[] {
  return sets.filter((set) => set.type === 'working');
}

function formatWeight(weightKg: number, weightUnit: 'kg' | 'lb'): string {
  return weightUnit === 'lb'
    ? `${Math.round(kgToLb(weightKg) * 10) / 10} lb`
    : `${Math.round(weightKg * 10) / 10} kg`;
}

function formatVolume(volumeKg: number, weightUnit: 'kg' | 'lb'): string {
  const volume = weightUnit === 'lb' ? kgToLb(volumeKg) : volumeKg;
  return `${Math.round(volume).toLocaleString()} ${weightUnit}`;
}

function formatSetContext(sets: LoggedSet[], weightUnit: 'kg' | 'lb'): string {
  if (sets.length === 0) return 'No completed working sets logged.';
  return sets
    .slice(-8)
    .map((set) => `Set ${set.setIndex}: ${formatWeight(set.weightKg, weightUnit)} × ${set.reps} reps`)
    .join('; ');
}

function buildExercisePrompt(
  reason: string,
  exerciseName: string,
  currentSets: LoggedSet[],
  previousSets: LoggedSet[],
  weightUnit: 'kg' | 'lb',
): string {
  return [
    `Workout diagnostic: ${reason}`,
    `Exercise: ${exerciseName}`,
    `Current session completed sets: ${formatSetContext(currentSets, weightUnit)}`,
    `Most recent previous session sets: ${formatSetContext(previousSets, weightUnit)}`,
    'Please identify likely causes and recommend a specific, safe adjustment to my training.',
  ].join('\n');
}

function getMostRecentPreviousExerciseSets(
  exerciseId: string,
  activeSessionId: string,
  sessions: WorkoutSession[],
  sets: LoggedSet[],
): LoggedSet[] {
  const previousSessions = sessions
    .filter((session) =>
      session.id !== activeSessionId &&
      session.status === 'completed' &&
      !session.deletedAt,
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  for (const previous of previousSessions) {
    const previousSets = sortedCompletedExerciseSets(sets, previous.id, exerciseId);
    if (previousSets.some((set) => set.type === 'working')) return previousSets;
  }
  return [];
}

function findRepFalloff(sets: LoggedSet[]): LoggedSet[] | null {
  const sameWeightSets = new Map<number, LoggedSet[]>();
  for (const set of workingSets(sets)) {
    const sameWeight = sameWeightSets.get(set.weightKg) ?? [];
    sameWeight.push(set);
    sameWeightSets.set(set.weightKg, sameWeight);
  }

  let strongestFalloff: LoggedSet[] | null = null;
  let strongestDrop = 0;
  for (const group of sameWeightSets.values()) {
    for (let index = 0; index <= group.length - REP_FALLOFF_MIN_SETS; index += 1) {
      const window = group.slice(index, index + REP_FALLOFF_MIN_SETS);
      if (window.some((set, offset) => offset > 0 && set.setIndex !== window[offset - 1].setIndex + 1)) {
        continue;
      }
      const firstReps = window[0].reps;
      const lastReps = window[window.length - 1].reps;
      const monotonic = window.every((set, offset) => offset === 0 || set.reps <= window[offset - 1].reps);
      const drop = firstReps - lastReps;
      if (
        monotonic &&
        drop >= 3 &&
        lastReps <= firstReps * 0.75 &&
        drop > strongestDrop
      ) {
        strongestFalloff = window;
        strongestDrop = drop;
      }
    }
  }
  return strongestFalloff;
}

function getAggressiveEffort(sets: LoggedSet[]): {
  reason: 'weight_jump' | 'back_to_back_failure';
  evidence: LoggedSet[];
} | null {
  const consecutiveWorkingSets = workingSets(sets);
  for (let index = 1; index < consecutiveWorkingSets.length; index += 1) {
    const previous = consecutiveWorkingSets[index - 1];
    const current = consecutiveWorkingSets[index];
    if (
      current.setIndex === previous.setIndex + 1 &&
      previous.weightKg > 0 &&
      current.weightKg >= previous.weightKg * AGGRESSIVE_WEIGHT_JUMP_RATIO
    ) {
      return {
        reason: 'weight_jump',
        evidence: [previous, current],
      };
    }
  }

  const failureSets = sets.filter((set) => set.type === 'failure');
  for (let index = 1; index < failureSets.length; index += 1) {
    const previous = failureSets[index - 1];
    const current = failureSets[index];
    if (current.setIndex === previous.setIndex + 1) {
      return {
        reason: 'back_to_back_failure',
        evidence: [previous, current],
      };
    }
  }
  return null;
}

export function getActiveWorkoutDiagnostics(
  exerciseId: string,
  exerciseName: string,
  activeSessionId: string,
  sessions: WorkoutSession[],
  allSets: LoggedSet[],
  weightUnit: 'kg' | 'lb',
): WorkoutDiagnostic[] {
  const currentSets = sortedCompletedExerciseSets(allSets, activeSessionId, exerciseId);
  const currentWorkingSets = workingSets(currentSets);
  if (currentSets.length === 0) return [];

  const previousSets = getMostRecentPreviousExerciseSets(
    exerciseId,
    activeSessionId,
    sessions,
    allSets,
  );
  const cooldownScopeId = exerciseId;
  const diagnostics: WorkoutDiagnostic[] = [];
  const overExertion = getAggressiveEffort(currentSets);
  if (overExertion) {
    const reason = overExertion.reason === 'weight_jump'
      ? `a steep load jump from ${formatWeight(overExertion.evidence[0].weightKg, weightUnit)} to ${formatWeight(overExertion.evidence[1].weightKg, weightUnit)}`
      : 'back-to-back max-effort sets';
    diagnostics.push({
      type: 'over_exertion',
      title: 'INTENSITY CHECK',
      message: `That was ${reason} on ${exerciseName}. Let AI help protect your form and recovery.`,
      prompt: buildExercisePrompt(
        `over-exertion risk: ${reason}`,
        exerciseName,
        currentSets,
        previousSets,
        weightUnit,
      ),
      exerciseId,
      cooldownScopeId,
    });
  }

  if (currentWorkingSets.length > 0) {
    const repFalloff = findRepFalloff(currentWorkingSets);
    if (repFalloff) {
      const reps = repFalloff.map((set) => set.reps).join(' → ');
      const reason = `reps fell from ${reps} at ${formatWeight(repFalloff[0].weightKg, weightUnit)}`;
      diagnostics.push({
        type: 'rep_falloff',
        title: 'SET FATIGUE',
        message: `Sharp rep drop across sets on ${exerciseName} (${reps}). Let AI optimize your rest times and set structure.`,
        prompt: buildExercisePrompt(
          `rep falloff: ${reason}`,
          exerciseName,
          currentSets,
          previousSets,
          weightUnit,
        ),
        exerciseId,
        cooldownScopeId,
      });
    }

    const weightDrop = getExerciseWeightDrop(exerciseId, activeSessionId, sessions, allSets);
    if (weightDrop) {
      const previousLabel = formatWeight(weightDrop.previousWeightKg, weightUnit);
      const currentLabel = formatWeight(weightDrop.currentWeightKg, weightUnit);
      const reason = `top working weight dropped from ${previousLabel} to ${currentLabel}`;
      diagnostics.push({
        type: 'weight_drop',
        title: 'LOAD DROP',
        message: `Weight dropped on ${exerciseName} today (${previousLabel} → ${currentLabel}). Want AI to check if it's fatigue, recovery, or pacing?`,
        prompt: buildExercisePrompt(reason, exerciseName, currentSets, previousSets, weightUnit),
        exerciseId,
        cooldownScopeId,
      });
    }

    const plateauCount = getConsecutiveSameWeightWorkoutCount(
      exerciseId,
      activeSessionId,
      sessions,
      allSets,
    );
    if (plateauCount >= PLATEAU_WORKOUT_THRESHOLD) {
      const currentWeight = Math.max(...currentWorkingSets.map((set) => set.weightKg));
      const reason = `same top working weight of ${formatWeight(currentWeight, weightUnit)} for ${plateauCount} consecutive sessions`;
      diagnostics.push({
        type: 'weight_plateau',
        title: 'WEIGHT PLATEAU',
        message: `Stuck at ${formatWeight(currentWeight, weightUnit)} for ${plateauCount} sessions? Let AI spot the bottleneck and fix your progression.`,
        prompt: buildExercisePrompt(reason, exerciseName, currentSets, previousSets, weightUnit),
        exerciseId,
        cooldownScopeId,
      });
    }
  }

  return diagnostics;
}

export function getActiveWorkoutDiagnostic(
  exerciseId: string,
  exerciseName: string,
  activeSessionId: string,
  sessions: WorkoutSession[],
  allSets: LoggedSet[],
  weightUnit: 'kg' | 'lb',
): WorkoutDiagnostic | null {
  return getActiveWorkoutDiagnostics(
    exerciseId,
    exerciseName,
    activeSessionId,
    sessions,
    allSets,
    weightUnit,
  )[0] ?? null;
}

function completedSessionSets(sessionId: string, allSets: LoggedSet[]): LoggedSet[] {
  return allSets.filter((set) => set.sessionId === sessionId && isValidSet(set));
}

function sessionIntensity(session: WorkoutSession, sets: LoggedSet[]): number | null {
  const exerciseCount = new Set(
    sets.filter((set) => set.type !== 'warmup').map((set) => set.exerciseId),
  ).size;
  return session.durationSeconds > 0
    ? exerciseCount / (session.durationSeconds / 3600)
    : null;
}

function formatSessionSets(sets: LoggedSet[], weightUnit: 'kg' | 'lb'): string {
  return sets.length === 0
    ? 'No completed sets.'
    : formatSetContext(sets, weightUnit);
}

export function getPostWorkoutDiagnostics(
  session: WorkoutSession,
  summary: WorkoutCompletionSummary,
  allSessions: WorkoutSession[],
  allSets: LoggedSet[],
  exerciseLibrary: Exercise[],
  weightUnit: 'kg' | 'lb',
): WorkoutDiagnostic[] {
  const diagnostics: WorkoutDiagnostic[] = [];
  const completedHistory = allSessions
    .filter((candidate) =>
      candidate.id !== session.id &&
      candidate.status === 'completed' &&
      !candidate.deletedAt &&
      (session.templateId
        ? candidate.templateId === session.templateId
        : !candidate.templateId && candidate.name === session.name),
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
    .filter((candidate) => completedSessionSets(candidate.id, allSets).length > 0);
  const recentHistory = completedHistory.slice(0, 3);

  if (recentHistory.length >= 2) {
    const historyVolumes = recentHistory.map((previous) =>
      completedSessionSets(previous.id, allSets)
        .reduce((total, set) => total + set.weightKg * set.reps, 0),
    );
    const averageVolume = historyVolumes.reduce((sum, volume) => sum + volume, 0) / historyVolumes.length;
    const historyIntensities = recentHistory
      .map((previous) => sessionIntensity(previous, completedSessionSets(previous.id, allSets)))
      .filter((value): value is number => value != null);
    const averageIntensity = historyIntensities.length > 0
      ? historyIntensities.reduce((sum, value) => sum + value, 0) / historyIntensities.length
      : null;
    const volumeDip = averageVolume > 0 && summary.totalVolumeKg < averageVolume * 0.85;
    const intensityDip = averageIntensity != null &&
      summary.intensityPerHour != null &&
      summary.intensityPerHour < averageIntensity * 0.85;

    if (volumeDip || intensityDip) {
      const reasons = [
        volumeDip ? 'volume is below your recent average' : null,
        intensityDip ? 'intensity is below your recent average' : null,
      ].filter((reason): reason is string => reason != null);
      const recentData = recentHistory.map((previous, index) => {
        const sets = completedSessionSets(previous.id, allSets);
        const intensity = sessionIntensity(previous, sets);
        return `${previous.name}: ${formatVolume(historyVolumes[index], weightUnit)} volume, ${intensity?.toFixed(1) ?? '—'} exercises/hour`;
      });
      diagnostics.push({
        type: 'volume_intensity_dip',
        title: 'SESSION TREND',
        message: `Your ${reasons.join(' and ')}. Let AI adjust your next session's targets.`,
        prompt: [
          'Workout diagnostic: volume / intensity dip',
          `Workout: ${session.name}`,
          `Current session: ${formatVolume(summary.totalVolumeKg, weightUnit)} volume, ${summary.intensityPerHour?.toFixed(1) ?? '—'} exercises/hour.`,
          `Recent sessions: ${recentData.join('; ')}.`,
          `Current completed sets: ${formatSessionSets(summary.completedSets, weightUnit)}`,
          'Please explain the likely cause and suggest safe, specific targets for my next session.',
        ].join('\n'),
        cooldownScopeId: session.id,
      });
    }

    const primaryMuscleByExercise = new Map(
      exerciseLibrary.map((exercise) => [exercise.id, exercise.primaryMuscle]),
    );
    const muscleFrequency = new Map<string, number>();
    for (const previous of recentHistory) {
      const musclesInSession = new Set(
        completedSessionSets(previous.id, allSets)
          .filter((set) => set.type !== 'warmup')
          .map((set) => primaryMuscleByExercise.get(set.exerciseId))
          .filter((muscle): muscle is string => muscle != null),
      );
      musclesInSession.forEach((muscle) => {
        muscleFrequency.set(muscle, (muscleFrequency.get(muscle) ?? 0) + 1);
      });
    }
    const skippedMuscles = [...muscleFrequency]
      .filter(([muscle, count]) => count >= 2 && !summary.musclesTrained.includes(muscle))
      .map(([muscle]) => muscle);
    if (skippedMuscles.length > 0) {
      diagnostics.push({
        type: 'muscle_group_skipped',
        title: 'MUSCLE GROUP SKIPPED',
        message: `You skipped ${skippedMuscles.join(', ')} compared with recent sessions. Let AI rebalance your next targets.`,
        prompt: [
          'Workout diagnostic: key muscle groups were skipped',
          `Workout: ${session.name}`,
          `Skipped muscle groups: ${skippedMuscles.join(', ')}.`,
          `Muscles trained today: ${summary.musclesTrained.join(', ') || 'none recorded'}.`,
          `Current completed sets: ${formatSessionSets(summary.completedSets, weightUnit)}`,
          'Please suggest how to rebalance my next session safely without adding unnecessary volume.',
        ].join('\n'),
        cooldownScopeId: session.id,
      });
    }
  }

  const latestCompletedSession = allSessions
    .filter((candidate) =>
      candidate.id !== session.id &&
      candidate.status === 'completed' &&
      !candidate.deletedAt,
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())[0];
  if (latestCompletedSession) {
    const previousEndedAt = latestCompletedSession.endedAt ?? latestCompletedSession.startedAt;
    const gapDays = Math.floor(
      (new Date(session.startedAt).getTime() - new Date(previousEndedAt).getTime()) /
      (24 * 60 * 60 * 1000),
    );
    if (gapDays >= RETURN_AFTER_BREAK_DAYS) {
      diagnostics.push({
        type: 'return_after_break',
        title: 'WELCOME BACK',
        message: `Back after ${gapDays} days away? Let AI recalibrate your targets for a safe return.`,
        prompt: [
          'Workout diagnostic: returning after a training break',
          `Workout: ${session.name}`,
          `Days since last completed workout: ${gapDays}.`,
          `Current completed sets: ${formatSessionSets(summary.completedSets, weightUnit)}`,
          'Please help me ease back into progression with safe targets for my next session.',
        ].join('\n'),
        cooldownScopeId: session.id,
      });
    }
  }

  return diagnostics;
}

export function diagnosticCooldownKey(
  type: WorkoutDiagnosticType,
  scopeId: string,
): string {
  return JSON.stringify([type, scopeId]);
}

export function isDiagnosticCoolingDown(
  cooldowns: DiagnosticCooldownMap,
  type: WorkoutDiagnosticType,
  scopeId: string,
  now = Date.now(),
): boolean {
  return (cooldowns[diagnosticCooldownKey(type, scopeId)] ?? 0) > now;
}

export function addDiagnosticCooldown(
  cooldowns: DiagnosticCooldownMap,
  type: WorkoutDiagnosticType,
  scopeId: string,
  now = Date.now(),
): DiagnosticCooldownMap {
  return {
    ...cooldowns,
    [diagnosticCooldownKey(type, scopeId)]: now + DIAGNOSTIC_COOLDOWN_MS,
  };
}

export function normalizeDiagnosticCooldowns(
  value: unknown,
  now = Date.now(),
): DiagnosticCooldownMap {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, expiry]) => typeof expiry === 'number' && Number.isFinite(expiry) && expiry > now,
    ),
  );
}
