import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { ReferralCodeModal } from './ReferralCodeModal';

describe('ReferralCodeModal', () => {
  it('applies a valid referral code and shows the active benefit', () => {
    const onApply = jest.fn();
    let tree: ReturnType<typeof create>;

    act(() => {
      tree = create(
        <ReferralCodeModal
          visible
          onClose={() => {}}
          onApply={onApply}
        />,
      );
    });

    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Referral code' }).props.onChangeText(' harsh ');
    });
    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Apply referral code' }).props.onPress();
    });

    expect(onApply).toHaveBeenCalledWith('HARSH');
    expect(tree!.root.findByProps({ accessibilityLabel: 'Done' })).toBeTruthy();
    expect(
      tree!.root.findAllByType(Text)
        .some((node) => node.props.children === '7-day free trial unlocked'),
    ).toBe(true);

    act(() => tree!.unmount());
  });

  it('shows validation errors and does not apply unknown codes', () => {
    const onApply = jest.fn();
    let tree: ReturnType<typeof create>;

    act(() => {
      tree = create(
        <ReferralCodeModal
          visible
          onClose={() => {}}
          onApply={onApply}
        />,
      );
    });

    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Referral code' }).props.onChangeText('unknown');
    });
    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Apply referral code' }).props.onPress();
    });

    expect(onApply).not.toHaveBeenCalled();
    expect(tree!.root.findByProps({ accessibilityRole: 'alert' }).props.children).toBe(
      'Invalid promo code.',
    );

    act(() => tree!.unmount());
  });
});
