import React, { useEffect, useRef, useState } from 'react';
import { Alert, Text, View, StyleSheet, Modal, Animated } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { localDb } from '../../db/localDb';
import { calculateAge, calculateDietTargets } from '../../lib/calc';
import { FitnessLevelScreen } from './FitnessLevelScreen';
import { BodyMetricsScreen, type BodyMetricsResult } from './BodyMetricsScreen';
import { ReviewScreen, type ReviewSummary } from './ReviewScreen';
import { LeaderboardSetupScreen, type LeaderboardSetup } from '../leaderboard/LeaderboardSetupScreen';
import {
  loadOnboardingDraft,
  saveOnboardingDraft,
  submitOnboarding,
} from './onboardingService';
import {
  ACTIVITY_LABEL_TO_LEVEL,
  PRIMARY_GOAL_TO_DIET_GOAL,
  type FitnessLevel,
  type OnboardingActivityLabel,
} from './types';

interface Props {
  isOpen: boolean;
  onDone: () => void;
}

const STEP_COUNT = 4;

const cmToFtIn = (cm: number): string => {
  const totalIn = Math.round(cm / 2.54);
  return `${Math.floor(totalIn / 12)}'${totalIn % 12}"`;
};

const GOAL_LABELS: Record<BodyMetricsResult['primaryGoal'], string> = {
  weight_loss: 'Weight Loss',
  muscle_gain: 'Muscle Gain',
  maintenance: 'Maintenance',
};

const STARTER_PLAN: Record<FitnessLevel, string> = {
  beginner: 'Simple full-body basics, 3 days a week.',
  intermediate: 'Push / Pull / Legs split, 1+ years style.',
  advanced: 'High-volume program for experienced lifters.',
};

/**
 * One-time post-signup flow: fitness level → metrics → plan review →
 * leaderboard cohort and privacy preferences.
 * Bundles and submits via onboardingService — same payload as before.
 */
export const OnboardingFlow: React.FC<Props> = ({ isOpen, onDone }) => {
  const { tokens } = useTheme();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel | null>(null);
  const [metrics, setMetrics] = useState<BodyMetricsResult | null>(null);
  const [metricsTouched, setMetricsTouched] = useState({ height: false, weight: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const user = localDb.getUser();
  const age = user?.dob ? calculateAge(user.dob) : 25;
  const sex = user?.sex ?? 'male';

  // Progress bar + step transition (core Animated only).
  const progress = useRef(new Animated.Value(1 / STEP_COUNT)).current;
  const slide = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;

  const [leaderboardSetup, setLeaderboardSetup] = useState<LeaderboardSetup>({
    cohort: 'gym',
    gymId: null,
    gymName: '',
    gymCity: '',
    optIn: false,
  });

  const goToStep = (next: 1 | 2 | 3 | 4) => {
    setStep(next);
    Animated.timing(progress, { toValue: next / STEP_COUNT, duration: 300, useNativeDriver: false }).start();
    slide.setValue(24);
    fade.setValue(0);
    Animated.parallel([
      Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }),
    ]).start();
  };

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setMetrics(null);
      setMetricsTouched({ height: false, weight: false });
      setSubmitting(false);
      setSubmitError(null);
      setLeaderboardSetup({
        cohort: 'gym',
        gymId: null,
        gymName: '',
        gymCity: '',
        optIn: false,
      });
      progress.setValue(1 / STEP_COUNT);
      const uid = localDb.getUser()?.id ?? null;
      void loadOnboardingDraft(uid).then((d) => {
        if (d.fitnessLevel) {
          setFitnessLevel(d.fitnessLevel);
        } else if (user?.fitnessLevel) {
          setFitnessLevel(user.fitnessLevel);
        }
        setLeaderboardSetup({
          cohort: d.leaderboardCohort === 'gym' ? 'gym' : 'gym',
          gymId: d.leaderboardGymId ?? null,
          gymName: d.leaderboardGymName ?? '',
          gymCity: d.leaderboardGymCity ?? '',
          optIn: d.leaderboardOptIn ?? false,
        });
        if (
          d.heightCm != null &&
          d.weightKg != null &&
          d.primaryGoal &&
          d.activityLevel != null
        ) {
          setMetrics({
            heightCm: d.heightCm,
            weightKg: d.weightKg,
            heightUnit: d.heightUnit ?? 'cm',
            weightUnit: d.weightUnit ?? 'kg',
            primaryGoal: d.primaryGoal,
            activityLevel: d.activityLevel,
          });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleLevel = (level: FitnessLevel) => {
    setFitnessLevel(level);
    void saveOnboardingDraft({ fitnessLevel: level }, localDb.getUser()?.id ?? null);
    goToStep(2);
  };

  const handleMetrics = (r: BodyMetricsResult) => {
    setMetrics(r);
    void saveOnboardingDraft({
      fitnessLevel: fitnessLevel ?? undefined,
      heightCm: r.heightCm,
      weightKg: r.weightKg,
      heightUnit: r.heightUnit,
      weightUnit: r.weightUnit,
      primaryGoal: r.primaryGoal,
      activityLevel: r.activityLevel,
    }, localDb.getUser()?.id ?? null);
    goToStep(3);
  };

  const handleSubmit = () => {
    if (!fitnessLevel || !metrics) return;
    goToStep(4);
  };

  const handleCompleteSetup = async (setup: LeaderboardSetup) => {
    if (!fitnessLevel || !metrics || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setLeaderboardSetup(setup);
    void saveOnboardingDraft({
      fitnessLevel,
      heightCm: metrics.heightCm,
      weightKg: metrics.weightKg,
      heightUnit: metrics.heightUnit,
      weightUnit: metrics.weightUnit,
      primaryGoal: metrics.primaryGoal,
      activityLevel: metrics.activityLevel,
      age,
      leaderboardCohort: setup.cohort,
      leaderboardGymId: setup.gymId,
      leaderboardGymName: setup.gymName,
      leaderboardGymCity: setup.gymCity,
      leaderboardOptIn: setup.optIn,
    }, localDb.getUser()?.id ?? null);
    try {
      await submitOnboarding({
        fitnessLevel,
        heightCm: metrics.heightCm,
        weightKg: metrics.weightKg,
        heightUnit: metrics.heightUnit,
        weightUnit: metrics.weightUnit,
        primaryGoal: metrics.primaryGoal,
        activityLevel: metrics.activityLevel,
        age,
        leaderboardCohort: setup.cohort,
        leaderboardGymId: setup.gymId,
        leaderboardGymName: setup.gymName,
        leaderboardGymCity: setup.gymCity,
        leaderboardOptIn: setup.optIn,
      });
    } catch (e) {
      setSubmitError(e instanceof Error && e.message ? e.message : 'Could not save your profile. Check your connection and try again.');
      return;
    } finally {
      setSubmitting(false);
    }
    onDone();
  };

  const handleRequestClose = () => {
    if (submitting) return;
    Alert.alert('Exit setup?', 'Your progress is saved on this device. You can finish setup later.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Exit', style: 'destructive', onPress: onDone },
    ]);
  };

  const summary: ReviewSummary | null =
    fitnessLevel && metrics
      ? {
          fitnessLevel,
          metrics,
          heightLabel: metrics.heightUnit === 'cm' ? `${Math.round(metrics.heightCm)} cm` : cmToFtIn(metrics.heightCm),
          weightLabel:
            metrics.weightUnit === 'kg'
              ? `${metrics.weightKg} kg`
              : `${Math.round(metrics.weightKg * 2.20462)} lbs`,
          heightEstimate: !metricsTouched.height,
          weightEstimate: !metricsTouched.weight,
          goalLabel: GOAL_LABELS[metrics.primaryGoal],
          activityLabel:
            (Object.keys(ACTIVITY_LABEL_TO_LEVEL) as OnboardingActivityLabel[]).find(
              (k) => ACTIVITY_LABEL_TO_LEVEL[k] === metrics.activityLevel
            ) ?? 'Active',
          starterPlan: STARTER_PLAN[fitnessLevel],
          targets: (() => {
            try {
              const t = calculateDietTargets({
                weightKg: metrics.weightKg,
                heightCm: metrics.heightCm,
                age,
                sex,
                activityLevel: metrics.activityLevel,
                goal: PRIMARY_GOAL_TO_DIET_GOAL[metrics.primaryGoal],
              });
              return {
                kcal: Math.round(t.targetKcal),
                protein: Math.round(t.proteinG),
                carbs: Math.round(t.carbsG),
                fat: Math.round(t.fatG),
              };
            } catch {
              return null;
            }
          })(),
        }
      : null;

  return (
    <Modal visible={isOpen} animationType="slide" onRequestClose={handleRequestClose}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        <View style={styles.progressWrap}>
          <Text style={[styles.stepIndicator, { color: tokens.textSecondary }]}>
            Step {step} of {STEP_COUNT}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 1, max: STEP_COUNT, now: step }}
            style={[styles.track, { backgroundColor: tokens.border }]}
          >
            <Animated.View
              style={[
                styles.fill,
                {
                  backgroundColor: tokens.accent,
                  width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                },
              ]}
            />
          </View>
        </View>
        <Animated.View style={[styles.body, { opacity: fade, transform: [{ translateX: slide }] }]}>
          {step === 1 ? (
            <FitnessLevelScreen initialLevel={fitnessLevel} onContinue={handleLevel} />
          ) : step === 2 ? (
            fitnessLevel && (
              <BodyMetricsScreen
                fitnessLevel={fitnessLevel}
                initialHeightCm={metrics?.heightCm ?? user?.heightCm ?? 178}
                initialWeightKg={metrics?.weightKg ?? user?.weightKg ?? 80}
                initialGoal={metrics?.primaryGoal ?? null}
                initialActivity={metrics?.activityLevel ?? user?.activityLevel ?? null}
                initialHeightTouched={metricsTouched.height}
                initialWeightTouched={metricsTouched.weight}
                age={age}
                sex={sex}
                onBack={() => goToStep(1)}
                onComplete={handleMetrics}
                onTouchChange={setMetricsTouched}
              />
            )
          ) : step === 3 ? (
            summary && (
              <ReviewScreen
                summary={summary}
                onEdit={goToStep}
                onBack={() => goToStep(2)}
                onComplete={handleSubmit}
                continueLabel="Continue"
                submitting={submitting}
                submitError={submitError}
              />
            )
          ) : (
            <LeaderboardSetupScreen
              initialSetup={leaderboardSetup}
              submitError={submitError}
              isSaving={submitting}
              onSetupChange={(setup) => {
                setLeaderboardSetup(setup);
                if (fitnessLevel && metrics) {
                  void saveOnboardingDraft({
                    fitnessLevel,
                    heightCm: metrics.heightCm,
                    weightKg: metrics.weightKg,
                    heightUnit: metrics.heightUnit,
                    weightUnit: metrics.weightUnit,
                    primaryGoal: metrics.primaryGoal,
                    activityLevel: metrics.activityLevel,
                    age,
                    leaderboardCohort: setup.cohort,
                    leaderboardGymId: setup.gymId,
                    leaderboardGymName: setup.gymName,
                    leaderboardGymCity: setup.gymCity,
                    leaderboardOptIn: setup.optIn,
                  }, localDb.getUser()?.id ?? null);
                }
              }}
              onBack={() => goToStep(3)}
              onComplete={(setup) => void handleCompleteSetup(setup)}
            />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  progressWrap: { gap: 8, paddingTop: 12, paddingHorizontal: 20 },
  stepIndicator: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  body: { flex: 1 },
});
