import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { PaywallScreen } from './PaywallScreen';

describe('active paywall screen', () => {
  it('opens plan options from the active confirmation screen', () => {
    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <PaywallScreen
          theme="dark"
          billingCycle="annual"
          currency="INR"
          appliedPromoCode={null}
          isSubscribed
          canUpgradePlan
          onToggleBillingCycle={() => {}}
          onApplyPromoCode={() => {}}
          onRemovePromoCode={() => {}}
          onDismiss={() => {}}
          onActivateSubscription={() => {}}
        />
      );
    });

    expect(
      tree!.root.findAllByType(Text).some((text) => text.props.children === 'REPLOOP PRO is active')
    ).toBe(true);

    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Extend or upgrade plan' }).props.onPress();
    });

    expect(
      tree!.root.findAllByType(Text).some((text) => text.props.children === 'A coach that sees ahead.')
    ).toBe(true);
    act(() => tree!.unmount());
  });

  it('does not offer an upgrade when a plan is not active', () => {
    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <PaywallScreen
          theme="light"
          billingCycle="annual"
          currency="USD"
          appliedPromoCode={null}
          isSubscribed
          canUpgradePlan={false}
          onToggleBillingCycle={() => {}}
          onApplyPromoCode={() => {}}
          onRemovePromoCode={() => {}}
          onDismiss={() => {}}
          onActivateSubscription={() => {}}
        />
      );
    });

    expect(tree!.root.findAllByProps({ accessibilityLabel: 'Extend or upgrade plan' })).toHaveLength(0);
    act(() => tree!.unmount());
  });

  it('shows the reference paywall content with app pricing and selectable plans', () => {
    const onToggleBillingCycle = jest.fn();
    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <PaywallScreen
          theme="dark"
          billingCycle="monthly"
          currency="USD"
          appliedPromoCode={null}
          isSubscribed={false}
          canUpgradePlan={false}
          onToggleBillingCycle={onToggleBillingCycle}
          onApplyPromoCode={() => {}}
          onRemovePromoCode={() => {}}
          onDismiss={() => {}}
          onActivateSubscription={() => {}}
        />
      );
    });

    expect(
      tree!.root.findAllByType(Text).some((text) => text.props.children === 'A coach that sees ahead.')
    ).toBe(true);
    expect(
      tree!.root.findAllByType(Text).some((text) => text.props.children === 'AI Readiness Diagnostic')
    ).toBe(true);

    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Annual plan $29.99 /Year' }).props.onPress();
    });
    expect(onToggleBillingCycle).toHaveBeenCalledWith('annual');
    act(() => tree!.unmount());
  });
});
