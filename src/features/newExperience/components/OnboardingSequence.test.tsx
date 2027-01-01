import { useState } from 'react';
import { act, create } from 'react-test-renderer';
import { OnboardingSequence } from './OnboardingSequence';

jest.mock('./AtmosphericGlow', () => ({ AtmosphericGlow: () => null }));
jest.mock('./BrandLogo', () => ({ BrandLogo: () => null }));
jest.mock('./MinimalRangeSlider', () => ({ MinimalRangeSlider: () => null }));
jest.mock('./AuthActionGroup', () => ({ AuthActionGroup: () => null }));
jest.mock('./InlineGlyphs', () => ({
  BoltGlyph: () => null,
  CheckGlyph: () => null,
  ChevronLeftGlyph: () => null,
  DumbbellGlyph: () => null,
  LockGlyph: () => null,
  MacrosGlyph: () => null,
  MinusGlyph: () => null,
  PlusGlyph: () => null,
  SparkGlyph: () => null,
  WorkoutGlyph: () => null,
}));

function renderOnboarding() {
  function Harness() {
    const [stepIndex, setStepIndex] = useState(0);
    return (
      <OnboardingSequence
        stepIndex={stepIndex}
        initialView="welcome"
        onChangeStep={setStepIndex}
      />
    );
  }

  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<Harness />);
  });
  return tree!;
}

describe('OnboardingSequence sex selection', () => {
  it.each(['male', 'female'] as const)('preselects Male and retains %s when navigating back', (sex) => {
    const tree = renderOnboarding();

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Get Started' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Male' }).props.accessibilityState.selected,
    ).toBe(true);
    expect(tree.root.findByProps({ accessibilityLabel: 'Next' }).props.disabled).toBe(false);

    act(() => {
      tree.root.findByProps({ accessibilityLabel: sex === 'male' ? 'Male' : 'Female' }).props.onPress();
    });
    expect(tree.root.findByProps({ accessibilityLabel: 'Next' }).props.disabled).toBe(false);

    act(() => tree.root.findByProps({ accessibilityLabel: 'Next' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'onboarding-step-height' })).toBeTruthy();

    act(() => tree.root.findByProps({ accessibilityLabel: 'Previous step' }).props.onPress());
    expect(tree.root.findByProps({ testID: 'onboarding-step-weight' })).toBeTruthy();
    expect(
      tree.root.findByProps({ accessibilityLabel: sex === 'male' ? 'Male' : 'Female' })
        .props.accessibilityState.selected,
    ).toBe(true);

    act(() => tree.unmount());
  });
});
