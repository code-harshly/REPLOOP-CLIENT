import { useState } from 'react';
import { OnboardingSequence } from './components/OnboardingSequence';

interface AiOnboardingFlowProps {
  onUnlock: () => void;
}

export function AiOnboardingFlow({ onUnlock }: AiOnboardingFlowProps) {
  const [stepIndex, setStepIndex] = useState(0);

  return (
    <OnboardingSequence
      stepIndex={stepIndex}
      onChangeStep={setStepIndex}
      onFinish={onUnlock}
    />
  );
}
