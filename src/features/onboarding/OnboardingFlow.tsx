import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Modal } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { localDb } from '../../db/localDb';
import { calculateAge } from '../../lib/calc';
import { FitnessLevelScreen } from './FitnessLevelScreen';
import { BodyMetricsScreen, type BodyMetricsResult } from './BodyMetricsScreen';
import {
  loadOnboardingDraft,
  saveOnboardingDraft,
  submitOnboarding,
} from './onboardingService';
import type { FitnessLevel } from './types';

interface Props {
  isOpen: boolean;
  onDone: () => void;
}

/**
 * One-time post-signup flow: Screen 1 (fitness level) → Screen 2
 * (metrics + goal + activity). Bundles and submits via onboardingService.
 */
export const OnboardingFlow: React.FC<Props> = ({ isOpen, onDone }) => {
  const { tokens } = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const user = localDb.getUser();

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSubmitting(false);
      void loadOnboardingDraft().then((d) => {
        if (d.fitnessLevel) {
          setFitnessLevel(d.fitnessLevel);
        } else if (user?.fitnessLevel) {
          setFitnessLevel(user.fitnessLevel);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleLevel = (level: FitnessLevel) => {
    setFitnessLevel(level);
    void saveOnboardingDraft({ fitnessLevel: level });
    setStep(2);
  };

  const handleComplete = async (r: BodyMetricsResult) => {
    if (!fitnessLevel || submitting) return;
    setSubmitting(true);
    try {
      const age = user?.dob ? calculateAge(user.dob) : 25;
      await submitOnboarding({
        fitnessLevel,
        heightCm: r.heightCm,
        weightKg: r.weightKg,
        heightUnit: r.heightUnit,
        weightUnit: r.weightUnit,
        primaryGoal: r.primaryGoal,
        activityLevel: r.activityLevel,
        age,
      });
    } finally {
      setSubmitting(false);
    }
    onDone();
  };

  return (
    <Modal visible={isOpen} animationType="slide" onRequestClose={onDone}>
      <View style={[styles.root, { backgroundColor: tokens.bg }]}>
        {step === 1 ? (
          <FitnessLevelScreen initialLevel={fitnessLevel} onContinue={handleLevel} />
        ) : (
          fitnessLevel && (
            <BodyMetricsScreen
              fitnessLevel={fitnessLevel}
              initialHeightCm={user?.heightCm ?? 178}
              initialWeightKg={user?.weightKg ?? 80}
              initialGoal={null}
              initialActivity={user?.activityLevel ?? null}
              onBack={() => setStep(1)}
              onComplete={handleComplete}
              submitting={submitting}
            />
          )
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
});
