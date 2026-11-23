import { act, create } from 'react-test-renderer';
import { AiOnboardingFlow } from './AiOnboardingFlow';

describe('AiOnboardingFlow', () => {
  it('lets users skip to the final Unlock step', () => {
    const onUnlock = jest.fn();
    let tree: ReturnType<typeof create> | undefined;

    act(() => {
      tree = create(<AiOnboardingFlow onUnlock={onUnlock} />);
    });

    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Skip to Unlock step' }).props.onPress();
    });
    expect(tree!.root.findByProps({ testID: 'onboarding-step-unlock' })).toBeTruthy();
    expect(onUnlock).not.toHaveBeenCalled();

    act(() => tree!.root.findByProps({ accessibilityLabel: 'Unlock' }).props.onPress());
    expect(onUnlock).toHaveBeenCalledTimes(1);

    act(() => tree!.unmount());
  });

  it('shows all four steps and calls unlock only from the final step', () => {
    const onUnlock = jest.fn();
    let tree: ReturnType<typeof create> | undefined;

    act(() => {
      tree = create(<AiOnboardingFlow onUnlock={onUnlock} />);
    });

    expect(tree!.root.findByProps({ testID: 'onboarding-step-sets' })).toBeTruthy();
    for (const step of ['rhythm', 'overload']) {
      act(() => tree!.root.findByProps({ accessibilityLabel: 'Next' }).props.onPress());
      expect(tree!.root.findByProps({ testID: `onboarding-step-${step}` })).toBeTruthy();
      expect(onUnlock).not.toHaveBeenCalled();
    }

    act(() => tree!.root.findByProps({ accessibilityLabel: 'Next' }).props.onPress());
    expect(tree!.root.findByProps({ testID: 'onboarding-step-unlock' })).toBeTruthy();
    expect(onUnlock).not.toHaveBeenCalled();

    act(() => tree!.root.findByProps({ accessibilityLabel: 'Unlock' }).props.onPress());
    expect(onUnlock).toHaveBeenCalledTimes(1);

    act(() => tree!.unmount());
  });
});
