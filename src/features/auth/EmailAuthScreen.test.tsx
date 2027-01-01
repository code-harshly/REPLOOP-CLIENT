import { act, create } from 'react-test-renderer';
import * as ReactNative from 'react-native';
import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { EmailAuthScreen } from './EmailAuthScreen';

jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: {
      onChange: (event: DateTimePickerEvent, date?: Date) => void;
    }) => React.createElement(View, {
      testID: 'native-date-picker',
      onDateChange: props.onChange,
    }),
  };
});

describe('EmailAuthScreen', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders the reference signup form with required profile fields and consent', () => {
    let tree: ReturnType<typeof create>;
    const onConsentToggle = jest.fn();
    const onDobChange = jest.fn();
    const onModeChange = jest.fn();
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      width: 320,
      height: 640,
      scale: 1,
      fontScale: 1,
    });

    act(() => {
      tree = create(
        <EmailAuthScreen
          mode="signup"
          name=""
          email=""
          password=""
          confirmPassword=""
          dob=""
          consentsAccepted={false}
          error={null}
          submitting={false}
          socialBusy={null}
          appleAvailable={false}
          appleChecked
          onBack={() => {}}
          onModeChange={onModeChange}
          onNameChange={() => {}}
          onEmailChange={() => {}}
          onPasswordChange={() => {}}
          onConfirmPasswordChange={() => {}}
          onDobChange={onDobChange}
          onConsentToggle={onConsentToggle}
          onClearError={() => {}}
          onSubmit={() => {}}
          onSocialPress={() => {}}
        />,
      );
    });

    expect(tree!.root.findByProps({ accessibilityLabel: 'Full name' })).toBeTruthy();
    expect(tree!.root.findByProps({ accessibilityLabel: 'Email address' })).toBeTruthy();
    expect(tree!.root.findByProps({ accessibilityLabel: 'Confirm password' })).toBeTruthy();
    expect(tree!.root.findByProps({ accessibilityLabel: 'Select date of birth' })).toBeTruthy();
    expect(tree!.root.findAll((node) => String(node.props.accessibilityLabel ?? '').startsWith('Date of birth')))
      .toHaveLength(0);
    expect(tree!.root.findAllByProps({ accessibilityRole: 'radio' })).toHaveLength(0);
    expect(tree!.root.findByProps({ accessibilityRole: 'checkbox' })).toBeTruthy();
    expect(tree!.root.findByType(ReactNative.ScrollView).props.keyboardShouldPersistTaps).toBe('handled');
    expect(tree!.root.findByType(ReactNative.KeyboardAvoidingView).props.behavior)
      .toBe(ReactNative.Platform.OS === 'ios' ? 'padding' : 'height');

    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Select date of birth' }).props.onPress();
    });
    const picker = tree!.root.findByProps({ testID: 'native-date-picker' });
    expect(picker).toBeTruthy();
    act(() => {
      picker.props.onDateChange({ type: 'set' }, new Date(1990, 3, 15));
    });
    act(() => {
      tree!.root.findByProps({ accessibilityLabel: 'Confirm date' }).props.onPress();
    });
    expect(onDobChange).toHaveBeenCalledWith('1990-04-15');

    act(() => {
      tree!.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress();
      tree!.root.findAllByProps({ accessibilityRole: 'tab' })[0].props.onPress();
    });
    expect(onConsentToggle).toHaveBeenCalledTimes(1);
    expect(onModeChange).toHaveBeenCalledWith('login');

    act(() => tree!.unmount());
  });

  it('renders the reference sign-in fields without signup-only fields', () => {
    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <EmailAuthScreen
          mode="login"
          name=""
          email=""
          password=""
          confirmPassword=""
          dob=""
          consentsAccepted={false}
          error={null}
          submitting={false}
          socialBusy={null}
          appleAvailable={false}
          appleChecked
          onBack={() => {}}
          onModeChange={() => {}}
          onNameChange={() => {}}
          onEmailChange={() => {}}
          onPasswordChange={() => {}}
          onConfirmPasswordChange={() => {}}
          onDobChange={() => {}}
          onConsentToggle={() => {}}
          onClearError={() => {}}
          onSubmit={() => {}}
          onSocialPress={() => {}}
        />,
      );
    });

    expect(tree!.root.findByProps({ accessibilityLabel: 'Email address' })).toBeTruthy();
    expect(tree!.root.findAll((node) => node.props.accessibilityLabel === 'Confirm password')).toHaveLength(0);
    expect(tree!.root.findAllByProps({ accessibilityRole: 'checkbox' })).toHaveLength(0);
    act(() => tree!.unmount());
  });
});
