import React, { useEffect, useRef, useState } from 'react';
import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import {
  CalendarDays,
  Apple,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react-native';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type ScrollViewInstance,
  type TextInputInstance,
  type ViewStyle,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { GoogleLogo } from '../../components/ui/GoogleLogo';
import { MINIMUM_APP_AGE } from '../../lib/calc';

type AuthMode = 'login' | 'signup';
type SocialProvider = 'apple' | 'google';
type FieldKey = 'name' | 'email' | 'password' | 'confirm' | 'dob' | null;

function dateFromIso(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return new Date(2000, 0, 1);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? new Date(2000, 0, 1) : date;
}

function isoFromDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDob(value: string): string {
  const [year = '', month = '', day = ''] = value.split('-');
  return `${day} / ${month} / ${year}`;
}

export function DateOfBirthField({
  value,
  onChange,
  hasError = false,
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  hasError?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState(() => dateFromIso(value));

  useEffect(() => {
    setDraft(dateFromIso(value));
  }, [value]);

  const close = () => setVisible(false);
  const handleAndroidChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    close();
    if (event.type === 'set' && selectedDate) onChange(isoFromDate(selectedDate));
  };
  const confirm = () => {
    onChange(isoFromDate(draft));
    close();
  };

  return (
    <View style={[styles.fieldGroup, style]}>
      <Text style={styles.fieldLabel}>DATE OF BIRTH</Text>
      <Pressable
        onPress={() => {
          setDraft(dateFromIso(value));
          setVisible(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={value ? `Date of birth ${formatDob(value)}` : 'Select date of birth'}
        style={[
          styles.inputShell,
          styles.datePickerField,
          visible && styles.inputShellFocused,
          hasError && styles.inputShellError,
        ]}
      >
        <Text style={[styles.datePickerText, !value && styles.datePickerPlaceholder]}>
          {value ? formatDob(value) : 'DD / MM / YYYY'}
        </Text>
        <CalendarDays size={18} color="rgba(255,255,255,0.58)" />
      </Pressable>
      {visible && Platform.OS === 'android' ? (
        <DateTimePicker
          value={draft}
          mode="date"
          display="default"
          minimumDate={new Date(1900, 0, 1)}
          maximumDate={new Date()}
          onChange={handleAndroidChange}
        />
      ) : null}
      {Platform.OS === 'ios' ? (
        <Modal
          visible={visible}
          transparent
          animationType="fade"
          onRequestClose={close}
        >
          <View style={styles.datePickerBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Close date picker"
            />
            <View style={styles.datePickerCard}>
              <View style={styles.datePickerHeader}>
                <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Cancel date">
                  <Text style={styles.datePickerAction}>Cancel</Text>
                </Pressable>
                <Text style={styles.datePickerTitle}>Date of birth</Text>
                <Pressable onPress={confirm} accessibilityRole="button" accessibilityLabel="Confirm date">
                  <Text style={styles.datePickerAction}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={draft}
                mode="date"
                display="spinner"
                themeVariant="dark"
                minimumDate={new Date(1900, 0, 1)}
                maximumDate={new Date()}
                onChange={(_event, date) => {
                  if (date) setDraft(date);
                }}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

interface EmailAuthScreenProps {
  mode: AuthMode;
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  dob: string;
  consentsAccepted: boolean;
  error: string | null;
  appliedReferralCode?: string | null;
  appliedReferralBenefit?: string | null;
  submitting: boolean;
  socialBusy: SocialProvider | null;
  appleAvailable: boolean;
  appleChecked: boolean;
  onBack: () => void;
  onModeChange: (mode: AuthMode) => void;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onDobChange: (value: string) => void;
  onConsentToggle: () => void;
  onClearError: () => void;
  onSubmit: () => void;
  onSocialPress: (provider: SocialProvider) => void;
}

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export function EmailAuthScreen({
  mode,
  name,
  email,
  password,
  confirmPassword,
  dob,
  consentsAccepted,
  error,
  appliedReferralCode,
  appliedReferralBenefit,
  submitting,
  socialBusy,
  appleAvailable,
  appleChecked,
  onBack,
  onModeChange,
  onNameChange,
  onEmailChange,
  onPasswordChange,
  onConfirmPasswordChange,
  onDobChange,
  onConsentToggle,
  onClearError,
  onSubmit,
  onSocialPress,
}: EmailAuthScreenProps) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 640;
  const isCompact = width < 365;
  const isShort = height < 700;
  const isSignUp = mode === 'signup';
  const [focusedField, setFocusedField] = useState<FieldKey>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const nameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [mode]);

  const clearError = () => {
    if (error) onClearError();
  };

  const renderField = (
    field: Exclude<FieldKey, null>,
    label: string,
    value: string,
    onChange: (value: string) => void,
    placeholder: string,
    ref: React.RefObject<TextInputInstance | null>,
    secure = false,
    onSubmitEditing?: () => void,
    keyboardType: 'default' | 'email-address' = 'default',
    autoComplete?: 'name' | 'email' | 'new-password' | 'current-password',
  ) => (
    <View style={styles.fieldGroup}>
      <View style={styles.labelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {field === 'password' && isSignUp ? (
          <Text style={styles.fieldHint}>Minimum 8 characters</Text>
        ) : null}
      </View>
      <View
        style={[
          styles.inputShell,
          focusedField === field && styles.inputShellFocused,
          errorField === field && styles.inputShellError,
        ]}
      >
        <TextInput
          ref={ref}
          value={value}
          onChangeText={(next) => {
            onChange(next);
            clearError();
          }}
          onFocus={() => setFocusedField(field)}
          onBlur={() => setFocusedField((prev) => (prev === field ? null : prev))}
          onSubmitEditing={onSubmitEditing}
          placeholder={placeholder}
          placeholderTextColor="rgba(255,255,255,0.34)"
          keyboardType={keyboardType}
          keyboardAppearance="dark"
          secureTextEntry={secure}
          autoCapitalize={field === 'name' ? 'words' : 'none'}
          autoCorrect={false}
          autoComplete={autoComplete}
          textContentType={
            field === 'name'
              ? 'name'
              : field === 'email'
                ? 'emailAddress'
                : isSignUp
                  ? 'newPassword'
                  : 'password'
          }
          returnKeyType={onSubmitEditing ? 'next' : 'done'}
          underlineColorAndroid="transparent"
          selectionColor="#FFFFFF"
          style={styles.textInput}
          accessibilityLabel={
            field === 'name'
              ? 'Full name'
              : field === 'email'
                ? 'Email address'
                : field === 'password'
                  ? 'Password'
                  : 'Confirm password'
          }
        />
        {(field === 'password' || field === 'confirm') ? (
          <Pressable
            onPress={() => field === 'password' ? setShowPassword((value) => !value) : setShowConfirm((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={
              (field === 'password' ? showPassword : showConfirm) ? 'Hide password' : 'Show password'
            }
            hitSlop={8}
            style={({ pressed }) => [styles.eyeBtn, pressed && styles.pressedFade]}
          >
            {(field === 'password' ? showPassword : showConfirm)
              ? <EyeOff size={17} color="rgba(255,255,255,0.72)" />
              : <Eye size={17} color="rgba(255,255,255,0.52)" />}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
  const errorField: FieldKey = error
    ? error.toLowerCase().includes('email')
      ? 'email'
      : error.toLowerCase().includes('name')
        ? 'name'
        : error.toLowerCase().includes('date of birth') ||
            error.toLowerCase().includes('year in your date')
          ? 'dob'
        : error.toLowerCase().includes('password')
          ? error.toLowerCase().includes('match') ? 'confirm' : 'password'
          : null
    : null;

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.shell}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.header, isCompact && styles.headerCompact, isWide && styles.headerWide]}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={10}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressedFade]}
          >
            <Text style={styles.backChevron}>‹</Text>
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          <Text style={styles.brandWordmark}>REPLOOP</Text>
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[
            styles.contentArea,
            isWide ? styles.containerWide : isCompact ? styles.containerCompact : styles.containerMobile,
            isShort && styles.containerShort,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headingBlock}>
            <Text
              accessibilityRole="header"
              style={[styles.headline, isWide && styles.headlineWide, (isCompact || isShort) && styles.headlineCompact]}
            >
              {isSignUp ? 'Create your account' : 'Welcome back'}
            </Text>
            <Text style={styles.subtitle}>
              {isSignUp
                ? 'Save your workouts, PRs, and nutrition targets across devices.'
                : 'Sign in with your email and password to continue training.'}
            </Text>
            {isSignUp && appliedReferralCode ? (
              <Text style={styles.referralNote}>
                {appliedReferralCode} applied · {appliedReferralBenefit ?? '7-day free trial'}
              </Text>
            ) : null}
          </View>

          <View style={styles.modeTabs} accessibilityRole="tablist">
            {(['login', 'signup'] as const).map((nextMode) => {
              const selected = mode === nextMode;
              return (
                <Pressable
                  key={nextMode}
                  onPress={() => onModeChange(nextMode)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={nextMode === 'login' ? 'Sign in' : 'Create account'}
                  style={styles.modeTab}
                >
                  <Text style={[styles.modeTabText, selected && styles.modeTabTextActive]}>
                    {nextMode === 'login' ? 'Sign in' : 'Create account'}
                  </Text>
                  <View style={[styles.modeIndicator, selected && styles.modeIndicatorActive]} />
                </Pressable>
              );
            })}
          </View>

          <View style={styles.formStack}>
            {isSignUp ? renderField('name', 'FULL NAME', name, onNameChange, 'Name', nameRef, false, () => emailRef.current?.focus(), 'default', 'name') : null}
            {renderField('email', 'EMAIL', email, onEmailChange, 'you@example.com', emailRef, false, () => passwordRef.current?.focus(), 'email-address', 'email')}
            {renderField('password', 'PASSWORD', password, onPasswordChange, isSignUp ? 'Create a password' : 'Enter your password', passwordRef, !showPassword, () => {
              if (isSignUp) confirmRef.current?.focus();
              else onSubmit();
            }, 'default', isSignUp ? 'new-password' : 'current-password')}
            {isSignUp ? renderField('confirm', 'CONFIRM PASSWORD', confirmPassword, onConfirmPasswordChange, 'Re-enter your password', confirmRef, !showConfirm, onSubmit, 'default', 'new-password') : null}
            {isSignUp ? (
              <>
                <DateOfBirthField
                  value={dob}
                  hasError={errorField === 'dob'}
                  onChange={(value) => {
                    onDobChange(value);
                    clearError();
                  }}
                />
                <Text style={styles.ageHint}>
                  {`${MINIMUM_APP_AGE}+ only. Your date of birth helps keep your training and nutrition targets age-appropriate.`}
                </Text>
                <Pressable
                  onPress={onConsentToggle}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: consentsAccepted }}
                  accessibilityLabel="I accept the Terms and Privacy Policy, data processing, and medical disclaimer"
                  style={styles.consentRow}
                >
                  <View style={[styles.checkbox, consentsAccepted && styles.checkboxChecked]}>
                    {consentsAccepted ? <Check size={13} color="#0A0A0A" /> : null}
                  </View>
                  <Text style={styles.consentText}>
                    I accept the Terms and Privacy Policy, data processing, and medical disclaimer
                  </Text>
                </Pressable>
              </>
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          </View>

          <View style={styles.footerBlock}>
            <Pressable
              onPress={onSubmit}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityLabel={isSignUp ? 'Create account' : 'Sign in'}
              style={({ pressed, hovered }) => [
                styles.primaryBtn,
                hovered && styles.primaryBtnHovered,
                pressed && styles.primaryBtnPressed,
                submitting && styles.disabled,
              ]}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
              </Text>
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            {appleAvailable && Platform.OS === 'ios' ? (
              <AppleAuthenticationButton
                buttonType={AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={12}
                style={styles.appleButton}
                onPress={() => onSocialPress('apple')}
              />
            ) : null}
            {Platform.OS === 'ios' && appleChecked && !appleAvailable ? (
              <Pressable
                onPress={() => onSocialPress('apple')}
                disabled={socialBusy !== null || submitting}
                style={[styles.socialButton, styles.appleFallbackButton, socialBusy !== null && styles.disabled]}
              >
                <Apple size={18} color="#111113" />
                <Text style={styles.appleFallbackLabel}>
                  {socialBusy === 'apple' ? 'Please wait…' : isSignUp ? 'Sign up with Apple' : 'Continue with Apple'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => onSocialPress('google')}
              disabled={socialBusy !== null || submitting}
              style={[styles.socialButton, styles.googleButton, socialBusy !== null && styles.disabled]}
            >
              <GoogleLogo size={20} />
              <Text style={styles.googleLabel}>
                {socialBusy === 'google' ? 'Please wait…' : isSignUp ? 'Sign up with Google' : 'Continue with Google'}
              </Text>
            </Pressable>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
    width: '100%',
    overflow: 'hidden',
  },
  shell: {
    flex: 1,
    width: '100%',
    zIndex: 10,
  },
  header: {
    width: '100%',
    maxWidth: 410,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 2,
    backgroundColor: '#000000',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  headerCompact: {
    paddingHorizontal: 16,
  },
  headerWide: {
    maxWidth: 450,
    paddingTop: 20,
  },
  backBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingRight: 10,
    marginLeft: -4,
  },
  backChevron: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 26,
    lineHeight: 30,
    marginTop: -2,
  },
  backText: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.72)',
    includeFontPadding: false,
  },
  brandWordmark: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: 'rgba(255,255,255,0.88)',
    includeFontPadding: false,
  },
  scroll: {
    flex: 1,
    width: '100%',
  },
  contentArea: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 32,
  },
  containerMobile: {
    maxWidth: 410,
  },
  containerCompact: {
    maxWidth: 410,
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  containerShort: {
    paddingTop: 0,
    paddingBottom: 32,
  },
  containerWide: {
    maxWidth: 450,
    paddingBottom: 32,
  },
  headingBlock: {
    gap: 5,
    marginBottom: 14,
  },
  headline: {
    fontFamily: FONT_FAMILY,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.75,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  headlineWide: {
    fontSize: 32,
    lineHeight: 36,
  },
  headlineCompact: {
    fontSize: 24,
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    lineHeight: 19,
    minHeight: 38,
    color: 'rgba(255,255,255,0.58)',
    includeFontPadding: false,
  },
  referralNote: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#A7E86E',
    marginTop: 2,
    includeFontPadding: false,
  },
  modeTabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 14,
  },
  modeTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    position: 'relative',
  },
  modeTabText: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.46)',
    includeFontPadding: false,
  },
  modeTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  modeIndicator: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: -1,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'transparent',
  },
  modeIndicatorActive: {
    backgroundColor: '#FFFFFF',
  },
  formStack: {
    gap: 14,
  },
  fieldGroup: {
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  fieldLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.05,
    color: 'rgba(255,255,255,0.5)',
    paddingHorizontal: 2,
    includeFontPadding: false,
  },
  fieldHint: {
    fontFamily: FONT_FAMILY,
    fontSize: 10.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.38)',
    includeFontPadding: false,
  },
  inputShell: {
    width: '100%',
    height: 46,
    borderRadius: 14,
    paddingLeft: 14,
    paddingRight: 6,
    backgroundColor: 'rgba(255,255,255,0.075)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 3,
  },
  inputShellFocused: {
    borderColor: 'rgba(255,255,255,0.44)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  inputShellError: {
    borderColor: 'rgba(255,110,102,0.72)',
  },
  textInput: {
    flex: 1,
    height: '100%',
    color: '#FFFFFF',
    fontFamily: FONT_FAMILY,
    fontSize: 15.5,
    fontWeight: '500',
    paddingRight: 8,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  eyeBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePickerField: {
    justifyContent: 'space-between',
    paddingRight: 14,
  },
  datePickerText: {
    color: '#FFFFFF',
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '500',
    includeFontPadding: false,
  },
  datePickerPlaceholder: {
    color: 'rgba(255,255,255,0.34)',
    letterSpacing: 0.3,
  },
  ageHint: {
    fontFamily: FONT_FAMILY,
    fontSize: 11,
    lineHeight: 15,
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  consentText: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.68)',
    includeFontPadding: false,
  },
  errorText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgb(255,138,128)',
    paddingHorizontal: 4,
    includeFontPadding: false,
  },
  footerBlock: {
    marginTop: 14,
    gap: 6,
  },
  primaryBtn: {
    width: '100%',
    height: 50,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 6,
  },
  primaryBtnHovered: {
    opacity: 0.93,
  },
  primaryBtnPressed: {
    transform: [{ scale: 0.985 }],
    opacity: 0.9,
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: '#0A0A0A',
    includeFontPadding: false,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  dividerText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.56)',
  },
  appleButton: {
    width: '100%',
    height: 48,
  },
  socialButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 48,
    borderRadius: 12,
  },
  appleFallbackButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4D4D8',
  },
  appleFallbackLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    color: '#111113',
  },
  googleButton: {
    borderColor: '#747775',
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  googleLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    color: '#1F1F1F',
  },
  pressedFade: {
    opacity: 0.65,
  },
  datePickerBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.64)',
  },
  datePickerCard: {
    paddingBottom: 28,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: '#111113',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  datePickerHeader: {
    minHeight: 54,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  datePickerTitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  datePickerAction: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  disabled: {
    opacity: 0.55,
  },
});
