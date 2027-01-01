import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { Check, X } from 'lucide-react-native';
import { validatePromoCode } from './pricing';

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

const SAMPLE_CODES = ['HARSH'] as const;

interface ReferralCodeModalProps {
  visible: boolean;
  initialCode?: string | null;
  onClose: () => void;
  onApply: (code: string) => void;
  onRemove?: () => void;
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function getBenefit(code: string): string {
  const result = validatePromoCode(code);
  return result.valid
    ? `${result.trialDays}-day free trial unlocked`
    : 'Free trial unlocked';
}

export function ReferralCodeModal({
  visible,
  initialCode,
  onClose,
  onApply,
  onRemove,
}: ReferralCodeModalProps) {
  const [draft, setDraft] = useState('');
  const [errorText, setErrorText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const inputRef = useRef<TextInputInstance | null>(null);
  const wasVisibleRef = useRef(false);
  const animProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!visible) {
      animProgress.setValue(0);
      return;
    }
    if (!justOpened) return;

    setErrorText('');
    setIsFocused(false);
    if (initialCode && validatePromoCode(initialCode).valid) {
      setDraft(initialCode);
      setAppliedCode(initialCode);
    } else {
      setDraft('');
      setAppliedCode(null);
    }

    animProgress.setValue(0);
    Animated.timing(animProgress, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();

    if (!initialCode) {
      const focusTimer = setTimeout(() => inputRef.current?.focus(), 90);
      return () => clearTimeout(focusTimer);
    }
    return undefined;
  }, [visible, initialCode, animProgress]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  if (!visible) return null;

  const handleSubmit = (overrideCode?: string) => {
    const result = validatePromoCode(normalizeCode(overrideCode ?? draft));
    if (!result.valid) {
      setErrorText(result.error ?? 'Invalid referral code.');
      return;
    }

    setErrorText('');
    setDraft(result.normalizedCode);
    setAppliedCode(result.normalizedCode);
    onApply(result.normalizedCode);
  };

  const handleRemove = () => {
    setAppliedCode(null);
    setDraft('');
    setErrorText('');
    onRemove?.();
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const canApply = draft.trim().length > 0;

  return (
    <View style={styles.overlay} testID="referral-modal">
        <Animated.View style={[styles.backdropWrap, { opacity: animProgress }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Dismiss referral code popup"
            style={styles.backdrop}
          />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          pointerEvents="box-none"
          style={styles.centeringWrap}
        >
          <Animated.View
            style={[
              styles.card,
              appliedCode && styles.cardApplied,
              {
                opacity: animProgress,
                transform: [
                  {
                    translateY: animProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [18, 0],
                    }),
                  },
                  {
                    scale: animProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.header}>
              <Text style={[styles.eyebrow, appliedCode && styles.eyebrowApplied]}>
                {appliedCode ? 'Bonus active' : '7-day free trial'}
              </Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close referral popup"
                hitSlop={10}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.pressedFade]}
              >
                <X size={16} color="rgba(255,255,255,0.58)" />
              </Pressable>
    </View>

            {appliedCode ? (
              <View style={styles.appliedBody}>
                <View style={styles.appliedTop}>
                  <View style={styles.appliedCheckRing}>
                    <Check size={16} color="#0A1206" />
                  </View>
                  <View style={styles.appliedTextCol}>
                    <Text accessibilityRole="header" style={styles.appliedCode}>
                      {appliedCode}
                    </Text>
                    <Text style={styles.subtitle}>{getBenefit(appliedCode)}</Text>
                  </View>
                </View>

                <Text style={styles.appliedNote}>
                  Your trial bonus is saved and ready when you start REPLOOP AI.
                </Text>

                <View style={styles.appliedActions}>
                  <Pressable
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="Done"
                    style={({ pressed, hovered }) => [
                      styles.doneBtn,
                      hovered && styles.doneBtnHovered,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.doneBtnText}>Done</Text>
                  </Pressable>

                  {onRemove ? (
                    <Pressable
                      onPress={handleRemove}
                      accessibilityRole="button"
                      accessibilityLabel="Remove or change referral code"
                      hitSlop={8}
                      style={({ pressed }) => [styles.removeBtn, pressed && styles.pressedFade]}
                    >
                      <Text style={styles.removeBtnText}>Change code</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : (
              <View style={styles.formBody}>
                <View style={styles.titleBlock}>
                  <Text accessibilityRole="header" style={styles.title}>
                    Have a referral code?
                  </Text>
                  <Text style={styles.subtitle}>
                    Apply a friend or creator code to unlock your 7-day free trial.
                  </Text>
                </View>

                <View
                  style={[
                    styles.inputRow,
                    isFocused && styles.inputRowFocused,
                    errorText ? styles.inputRowError : null,
                  ]}
                >
                  <TextInput
                    ref={inputRef}
                    value={draft}
                    onChangeText={(next) => {
                      setDraft(normalizeCode(next));
                      if (errorText) setErrorText('');
                    }}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    onSubmitEditing={() => handleSubmit()}
                    placeholder="Enter code"
                    placeholderTextColor="rgba(255,255,255,0.28)"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="done"
                    keyboardAppearance="dark"
                    underlineColorAndroid="transparent"
                    selectionColor="#FFFFFF"
                    maxLength={18}
                    accessibilityLabel="Referral code"
                    style={styles.input}
                  />

                  {canApply ? (
                    <Pressable
                      onPress={() => {
                        setDraft('');
                        setErrorText('');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Clear code"
                      hitSlop={8}
                      style={({ pressed }) => [styles.clearInputBtn, pressed && styles.pressedFade]}
                    >
                      <X size={13} color="rgba(255,255,255,0.48)" />
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => handleSubmit()}
                    disabled={!canApply}
                    accessibilityRole="button"
                    accessibilityLabel="Apply referral code"
                    accessibilityState={{ disabled: !canApply }}
                    style={({ pressed, hovered }) => [
                      styles.applyBtn,
                      !canApply && styles.applyBtnDisabled,
                      hovered && canApply && styles.applyBtnHovered,
                      pressed && canApply && styles.btnPressed,
                    ]}
                  >
                    <Text style={[styles.applyBtnText, !canApply && styles.applyBtnTextDisabled]}>
                      Apply
                    </Text>
                  </Pressable>
                </View>

                {errorText ? (
                  <Text accessibilityRole="alert" style={styles.errorText}>
                    {errorText}
                  </Text>
                ) : (
                  <View style={styles.sampleRow}>
                    <Text style={styles.samplePrefix}>Try:</Text>
                    {SAMPLE_CODES.map((code) => (
                      <Pressable
                        key={code}
                        onPress={() => {
                          setDraft(code);
                          inputRef.current?.focus();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Use sample code ${code}`}
                        hitSlop={6}
                        style={({ pressed, hovered }) => [
                          styles.sampleCodeBtn,
                          (hovered || pressed) && styles.sampleCodePressed,
                        ]}
                      >
                        <Text style={[styles.sampleCodeText, draft === code && styles.sampleCodeTextActive]}>
                          {code}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdropWrap: {
    ...StyleSheet.absoluteFill,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
  },
  centeringWrap: {
    width: '100%',
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  card: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 24,
    paddingHorizontal: 26,
    paddingTop: 22,
    paddingBottom: 24,
    backgroundColor: 'rgba(15,15,18,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.72,
    shadowRadius: 32,
    elevation: 18,
  },
  cardApplied: {
    borderColor: 'rgba(167,232,110,0.28)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.35,
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
  eyebrowApplied: {
    color: '#A7E86E',
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
    marginTop: -4,
    borderRadius: 999,
  },
  pressedFade: {
    opacity: 0.62,
  },
  formBody: {
    gap: 18,
  },
  titleBlock: {
    gap: 7,
  },
  title: {
    fontFamily: FONT_FAMILY,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.56)',
    includeFontPadding: false,
  },
  inputRow: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    paddingLeft: 16,
    paddingRight: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inputRowFocused: {
    borderColor: 'rgba(255,255,255,0.44)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  inputRowError: {
    borderColor: 'rgba(255,118,108,0.72)',
  },
  input: {
    flex: 1,
    height: '100%',
    color: '#FFFFFF',
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 1.2,
    includeFontPadding: false,
  },
  clearInputBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtn: {
    height: 38,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  applyBtnHovered: {
    opacity: 0.92,
  },
  btnPressed: {
    transform: [{ scale: 0.97 }],
  },
  applyBtnText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0A0A0A',
    includeFontPadding: false,
  },
  applyBtnTextDisabled: {
    color: 'rgba(255,255,255,0.38)',
  },
  errorText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgb(255,142,132)',
    marginTop: -6,
    includeFontPadding: false,
  },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: -4,
  },
  samplePrefix: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.36)',
    includeFontPadding: false,
  },
  sampleCodeBtn: {
    paddingVertical: 2,
  },
  sampleCodePressed: {
    opacity: 0.65,
  },
  sampleCodeText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: 'rgba(255,255,255,0.58)',
    includeFontPadding: false,
    ...Platform.select({
      web: {
        textDecorationLine: 'underline',
        textUnderlineOffset: 3,
        textDecorationColor: 'rgba(255,255,255,0.2)',
      },
      default: {},
    }),
  },
  sampleCodeTextActive: {
    color: '#FFFFFF',
  },
  appliedBody: {
    gap: 16,
  },
  appliedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  appliedCheckRing: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#A7E86E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appliedTextCol: {
    flex: 1,
    gap: 3,
  },
  appliedCode: {
    fontFamily: FONT_FAMILY,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  appliedNote: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
  appliedActions: {
    gap: 8,
    marginTop: 2,
  },
  doneBtn: {
    width: '100%',
    height: 48,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnHovered: {
    opacity: 0.92,
  },
  doneBtnText: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    color: '#0A0A0A',
    includeFontPadding: false,
  },
  removeBtn: {
    alignSelf: 'center',
    minHeight: 34,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtnText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.46)',
    includeFontPadding: false,
  },
});
