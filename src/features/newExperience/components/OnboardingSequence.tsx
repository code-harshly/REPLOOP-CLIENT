import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AGE_PRESETS,
  DEFAULT_ANSWERS,
  DIET_OPTIONS,
  FREQUENCY_OPTIONS,
  GOAL_OPTIONS,
  ONBOARDING_STEPS,
  buildCoachSummary,
  canAdvanceOnboardingStep,
  clampNumber,
  cmToInches,
  formatHeight,
  formatWeight,
  getDietLabel,
  getFrequencyLabel,
  getGoalLabel,
  getNextStepIndex,
  getPrevStepIndex,
  inchesToCm,
  isFinalOnboardingStep,
  kgToLbs,
  lbsToKg,
  type DietId,
  type FrequencyId,
  type GoalId,
  type HeightUnit,
  type OnboardingAnswers,
  type WeightUnit,
} from '../utils/rhythm';
import { AtmosphericGlow } from './AtmosphericGlow';
import { AuthActionGroup } from './AuthActionGroup';
import { BrandLogo } from './BrandLogo';
import {
  ChatHistoryChip,
  ChatHistoryRow,
  OptionChip,
  SegmentedToggle,
  UserReplyBubble,
} from './ChatControls';
import { MinimalRangeSlider } from './MinimalRangeSlider';
import {
  BoltGlyph,
  CheckGlyph,
  ChevronLeftGlyph,
  DumbbellGlyph,
  LockGlyph,
  MacrosGlyph,
  SparkGlyph,
  WorkoutGlyph,
} from './InlineGlyphs';

interface OnboardingSequenceProps {
  stepIndex: number;
  initialView?: 'welcome' | 'login' | 'unlocked';
  initialAnswers?: OnboardingAnswers;
  onChangeStep: (nextIndex: number) => void;
  onLoginWithGoogle?: (
    answers: OnboardingAnswers,
    mode: 'signin' | 'signup',
  ) => void;
  onOpenEmailAuth?: (
    mode: 'signin' | 'signup',
    answers: OnboardingAnswers,
    returnView: 'login' | 'unlocked',
  ) => void;
  onComplete?: (answers: OnboardingAnswers) => void;
  isCompleting?: boolean;
  completionError?: string | null;
  appliedReferralCode?: string | null;
  appliedReferralBenefit?: string | null;
  onOpenReferral?: () => void;
}

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

const WEIGHT_MARKERS_KG = [
  { value: 40, label: '40' },
  { value: 65, label: '65' },
  { value: 90, label: '90' },
  { value: 115, label: '115' },
  { value: 140, label: '140 kg' },
] as const;

const WEIGHT_MARKERS_LBS = [
  { value: 90, label: '90' },
  { value: 145, label: '145' },
  { value: 200, label: '200' },
  { value: 255, label: '255' },
  { value: 310, label: '310 lbs' },
] as const;

const HEIGHT_MARKERS_CM = [
  { value: 140, label: '140' },
  { value: 158, label: '158' },
  { value: 175, label: '175' },
  { value: 193, label: '193' },
  { value: 210, label: '210 cm' },
] as const;

const HEIGHT_MARKERS_IN = [
  { value: 55, label: '4\'7"' },
  { value: 62, label: '5\'2"' },
  { value: 69, label: '5\'9"' },
  { value: 76, label: '6\'4"' },
  { value: 83, label: '6\'11"' },
] as const;

export function OnboardingSequence({
  stepIndex,
  initialView = 'welcome',
  initialAnswers,
  onChangeStep,
  onLoginWithGoogle,
  onOpenEmailAuth,
  onComplete,
  isCompleting = false,
  completionError,
  appliedReferralCode,
  appliedReferralBenefit,
  onOpenReferral,
}: OnboardingSequenceProps) {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 640;
  const isCompact = width < 365;
  const isShort = height < 700;
  const androidTopInset = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;
  const watermarkSize = isWide ? 260 : 225;
  const headerTopPadding =
    androidTopInset > 0
      ? androidTopInset + 10
      : isCompact
        ? 10
        : isWide
          ? 24
          : 14;
  const headerBottom = headerTopPadding + 44;
  const shortScreenContentTop = Math.max(
    12,
    Math.ceil(height * 0.17 + watermarkSize - headerBottom),
  );

  const [answers, setAnswers] = useState<OnboardingAnswers>(() => ({
    ...DEFAULT_ANSWERS,
    ...initialAnswers,
    sex: initialAnswers?.sex ?? DEFAULT_ANSWERS.sex,
  }));
  const [isWelcomeView, setIsWelcomeView] = useState<boolean>(() => {
    if (initialView !== 'welcome') {
      return false;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('autostart') !== '1';
    }
    return true;
  });
  const [isUnlocked, setIsUnlocked] = useState<boolean>(initialView === 'unlocked');
  const [isLoginView, setIsLoginView] = useState<boolean>(initialView === 'login');

  const currentStep = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const isFinal = isFinalOnboardingStep(stepIndex);
  const isGoalForm = !isWelcomeView && !isLoginView && currentStep.id === 'goal' && !isUnlocked;
  const isAdvanceDisabled =
    !isWelcomeView &&
    !isLoginView &&
    !isUnlocked &&
    !canAdvanceOnboardingStep(stepIndex, answers);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const prevStepRef = useRef<number>(stepIndex);

  useEffect(() => {
    if (prevStepRef.current !== stepIndex) {
      prevStepRef.current = stepIndex;
      fadeAnim.setValue(0);
      slideAnim.setValue(14);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }
  }, [stepIndex, fadeAnim, slideAnim]);

  const handleGetStarted = useCallback(() => {
    setIsLoginView(false);
    setIsWelcomeView(false);
    onChangeStep(0);
  }, [onChangeStep]);

  const handleStartOver = useCallback(() => {
    setIsLoginView(false);
    setIsUnlocked(false);
    setIsWelcomeView(false);
    setAnswers(DEFAULT_ANSWERS);
    onChangeStep(0);
  }, [onChangeStep]);

  const handleAdvance = useCallback(() => {
    if (isLoginView) {
      return;
    }
    if (!isWelcomeView && !isUnlocked && !canAdvanceOnboardingStep(stepIndex, answers)) {
      return;
    }
    if (isWelcomeView) {
      handleGetStarted();
      return;
    }
    if (isFinal) {
      if (!isUnlocked) {
        setIsUnlocked(true);
      }
    } else {
      setIsUnlocked(false);
      onChangeStep(getNextStepIndex(stepIndex));
    }
  }, [answers, handleGetStarted, isFinal, isLoginView, isUnlocked, isWelcomeView, onChangeStep, stepIndex]);

  const handleBack = useCallback(() => {
    if (isLoginView) {
      setIsLoginView(false);
      return;
    }
    if (isUnlocked) {
      setIsUnlocked(false);
      return;
    }
    if (stepIndex > 0) {
      onChangeStep(getPrevStepIndex(stepIndex));
      return;
    }
    if (!isWelcomeView) {
      setIsWelcomeView(true);
    }
  }, [isLoginView, isUnlocked, isWelcomeView, onChangeStep, stepIndex]);

  const handleJumpToStep = useCallback(
    (targetIndex: number) => {
      if (targetIndex > 0 && !answers.sex) return;
      setIsWelcomeView(false);
      setIsLoginView(false);
      setIsUnlocked(false);
      onChangeStep(targetIndex);
    },
    [answers.sex, onChangeStep],
  );

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isLoginView || isUnlocked || stepIndex > 0 || !isWelcomeView) {
        handleBack();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [handleBack, isLoginView, isUnlocked, isWelcomeView, stepIndex]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleAdvance();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAdvance, handleBack]);

  const summary = useMemo(() => buildCoachSummary(answers), [answers]);

  const displayWeight = formatWeight(answers.weightKg, answers.weightUnit);
  const displayHeight = formatHeight(answers.heightCm, answers.heightUnit);

  const adjustWeight = (delta: number) => {
    setAnswers((prev) => {
      if (prev.weightUnit === 'lbs') {
        const nextLbs = clampNumber(kgToLbs(prev.weightKg) + delta, 85, 360);
        return { ...prev, weightKg: lbsToKg(nextLbs) };
      }
      return {
        ...prev,
        weightKg: clampNumber(Math.round(prev.weightKg) + delta, 38, 165),
      };
    });
  };

  const adjustHeight = (delta: number) => {
    setAnswers((prev) => {
      if (prev.heightUnit === 'ft') {
        const nextIn = clampNumber(cmToInches(prev.heightCm) + delta, 54, 84);
        return { ...prev, heightCm: inchesToCm(nextIn) };
      }
      return {
        ...prev,
        heightCm: clampNumber(Math.round(prev.heightCm) + delta, 138, 215),
      };
    });
  };

  const adjustAge = (delta: number) => {
    setAnswers((prev) => ({
      ...prev,
      age: clampNumber(prev.age + delta, 16, 80),
    }));
  };

  const handleWeightUnitChange = (weightUnit: WeightUnit) => {
    setAnswers((prev) => ({ ...prev, weightUnit }));
  };

  const handleSexChange = (sex: NonNullable<OnboardingAnswers['sex']>) => {
    setAnswers((prev) => ({ ...prev, sex }));
  };

  const handleHeightUnitChange = (heightUnit: HeightUnit) => {
    setAnswers((prev) => ({ ...prev, heightUnit }));
  };

  const handleFrequencyChange = (frequency: FrequencyId) => {
    setAnswers((prev) => ({ ...prev, frequency }));
  };

  const handleGoalChange = (goal: GoalId) => {
    setAnswers((prev) => ({ ...prev, goal }));
  };

  const handleDietChange = (diet: DietId) => {
    setAnswers((prev) => ({ ...prev, diet }));
  };

  const promptFontSize = isWide ? 34 : isCompact ? 27 : 30;
  const promptLineHeight = isWide ? 40 : isCompact ? 32 : 35;

  const baseWordStyle = {
    fontFamily: FONT_FAMILY,
    fontSize: promptFontSize,
    lineHeight: promptLineHeight,
    fontWeight: '600' as const,
    letterSpacing: -0.85,
    includeFontPadding: false,
  };

  const historyItems = [
    {
      index: 0,
      question: 'Weight',
      answer: answers.sex
        ? `${answers.sex === 'male' ? 'Male' : 'Female'} · ${displayWeight}`
        : displayWeight,
    },
    {
      index: 1,
      question: 'Height',
      answer: displayHeight,
    },
    {
      index: 2,
      question: 'Age & pace',
      answer: `${answers.age} yrs · ${getFrequencyLabel(answers.frequency)}`,
    },
  ].filter((item) => item.index < stepIndex);

  return (
    <SafeAreaView style={styles.root} testID={isWelcomeView ? 'onboarding-welcome' : `onboarding-step-${currentStep.id}`}>
      <AtmosphericGlow theme={isWelcomeView ? 'warm' : currentStep.glow} />

      {/* Subtle brand logo watermark resting quietly in the upper OLED space */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.shell}
      >
        {/* Minimal top chrome keeping the upper half pure OLED black */}
        <View
          style={[
            styles.header,
            isCompact && styles.headerCompact,
            isWide && styles.headerWide,
            androidTopInset > 0 && { paddingTop: androidTopInset + 10 },
          ]}
        >
          <View style={styles.headerSideSlot}>
            {isLoginView || !isWelcomeView ? (
              <Pressable
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel="Previous step"
                hitSlop={8}
                android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false }}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && styles.backButtonPressed,
                ]}
              >
                <ChevronLeftGlyph size={16} color="rgba(255,255,255,0.62)" />
                <Text style={styles.backText} maxFontSizeMultiplier={1.2}>
                  Back
                </Text>
              </Pressable>
            ) : (
              <View style={styles.backPlaceholder} />
            )}
          </View>

          <View
            style={styles.progressNav}
            accessibilityLabel="Onboarding progress"
          >
            {!isLoginView &&
              !isWelcomeView &&
              ONBOARDING_STEPS.map((step) => {
                const active = step.index === stepIndex;
                const passed = step.index < stepIndex;
                return (
                  <Pressable
                    key={step.id}
                    onPress={() => handleJumpToStep(step.index)}
                    disabled={step.index > 0 && !answers.sex}
                    accessibilityRole="button"
                    accessibilityLabel={`Step ${step.index + 1} of ${ONBOARDING_STEPS.length}`}
                    accessibilityState={{
                      selected: active,
                      disabled: step.index > 0 && !answers.sex,
                    }}
                    aria-current={active ? 'step' : undefined}
                    hitSlop={6}
                    style={styles.progressSegmentTouch}
                  >
                    <View
                      style={[
                        styles.progressSegmentBar,
                        active
                          ? styles.progressBarActive
                          : passed
                            ? styles.progressBarPassed
                            : styles.progressBarUpcoming,
                      ]}
                    />
                  </Pressable>
                );
              })}
          </View>

          <View style={[styles.headerSideSlot, styles.headerRightSlot]}>
            {(isWelcomeView || stepIndex === 0) && !isUnlocked && !isLoginView ? (
              <Pressable
                onPress={() => setIsLoginView(true)}
                accessibilityRole="button"
                accessibilityLabel="Log in"
                hitSlop={8}
                android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false }}
                style={({ pressed, hovered }) => [
                  styles.loginHeaderButton,
                  hovered && styles.loginHeaderButtonHovered,
                  pressed && styles.backButtonPressed,
                ]}
              >
                <Text style={styles.loginHeaderText} maxFontSizeMultiplier={1.2}>
                  Log in
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Bottom-anchored scrollable chat thread & frosted glass CTA */}
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            isWide
              ? styles.mainContainerWide
              : isCompact
                ? styles.mainContainerCompact
                : styles.mainContainerMobile,
            isShort && styles.mainContainerShort,
            !isWelcomeView && !isLoginView && !isUnlocked && styles.scrollContentWithFooter,
            isGoalForm && styles.scrollContentGoal,
            isShort &&
              !isWelcomeView &&
              !isLoginView && { paddingTop: shortScreenContentTop },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
        >
          {/* Compact clickable chat recap of previous answers */}
          {!isLoginView && !isWelcomeView && historyItems.length > 0 && (
            isGoalForm ? (
              <View style={styles.historyStrip}>
                {historyItems.map((item) => (
                  <ChatHistoryChip
                    key={item.index}
                    question={item.question}
                    answer={item.answer}
                    onPressEdit={() => handleJumpToStep(item.index)}
                  />
                ))}
              </View>
            ) : (
              <View style={styles.historyStack}>
                {historyItems.map((item) => (
                  <ChatHistoryRow
                    key={item.index}
                    question={item.question}
                    answer={item.answer}
                    onPressEdit={() => handleJumpToStep(item.index)}
                  />
                ))}
              </View>
            )
          )}

          {isLoginView ? (
            <View style={styles.loginScreenBlock}>
              <View style={styles.senderRow}>
                <BrandLogo size={20} variant="inline" />
                <Text style={styles.senderLabel} maxFontSizeMultiplier={1.2}>
                  REPLOOP AI
                </Text>
              </View>

              <Text accessibilityRole="header" style={[baseWordStyle, styles.brightText]}>
                Welcome back
              </Text>
              <Text style={styles.unlockedBody}>
                Log in to pick up your workouts, PRs, and daily macros.
              </Text>

              <View style={styles.authSpacer}>
                <AuthActionGroup
                  context="returning"
                  onGooglePress={() => onLoginWithGoogle?.(answers, 'signin')}
                  onEmailPress={() => onOpenEmailAuth?.('signin', answers, 'login')}
                />
              </View>
            </View>
          ) : isWelcomeView ? (
            <View style={styles.welcomeWrap}>
              <View style={styles.welcomeHeroZone}>
                <BrandLogo size={isWide ? 136 : 112} variant="hero" />
              </View>

              <View style={styles.welcomeBottom}>
                <Text
                  style={styles.welcomeEyebrow}
                  maxFontSizeMultiplier={1.2}
                >
                  WELCOME TO
                </Text>

                <Text
                  accessibilityRole="header"
                  style={[
                    styles.welcomeTitle,
                    isWide && styles.welcomeTitleWide,
                    isCompact && styles.welcomeTitleCompact,
                  ]}
                  maxFontSizeMultiplier={1.2}
                >
                  REPLOOP
                </Text>

                <Text style={styles.welcomeBody}>
                  Your workouts, overload, and macros—dialed in by AI around your body.
                </Text>

                <Pressable
                  onPress={handleGetStarted}
                  accessibilityRole="button"
                  accessibilityLabel="Get Started"
                  android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: false }}
                  style={({ pressed, hovered }) => [
                    styles.welcomeCta,
                    hovered && styles.welcomeCtaHovered,
                    pressed && styles.welcomeCtaPressed,
                  ]}
                >
                  <Text style={styles.welcomeCtaText} maxFontSizeMultiplier={1.2}>
                    Get Started
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              {/* Active AI coach message & one-click options */}
              <Animated.View
                style={[
                  styles.activeBlock,
                  isGoalForm && styles.activeBlockGoal,
                  {
                    opacity: fadeAnim,
                    transform: [{ translateY: slideAnim }],
                  },
                ]}
              >
                {/* Subtle ChatGPT-style coach sender line */}
                <View style={[styles.senderRow, isGoalForm && styles.senderRowGoal]}>
                  <BrandLogo size={20} variant="inline" />
                  <Text style={styles.senderLabel} maxFontSizeMultiplier={1.2}>
                    REPLOOP AI
                  </Text>
                  <Text style={styles.senderStep} maxFontSizeMultiplier={1.2}>
                    · {stepIndex + 1}/{ONBOARDING_STEPS.length}
                  </Text>
                </View>

            {/* Step 1: Weight (minimal + effortless scrubber & tap-to-type) */}
            {currentStep.id === 'weight' && (
              <>
                <View accessibilityRole="header" style={styles.headlineRow}>
                  {['What’s', 'your'].map((w) => (
                    <Text key={w} style={[baseWordStyle, styles.mutedText58]}>
                      {w}
                    </Text>
                  ))}
                  <View style={styles.inlineTokenGroup}>
                    <DumbbellGlyph size={isWide ? 31 : 27} color="#FFFFFF" />
                    <Text style={[baseWordStyle, styles.brightText]}>weight?</Text>
                  </View>
                </View>

                <View style={styles.sexSelectionRow}>
                  <Text style={styles.controlHint}>Sex</Text>
                  <SegmentedToggle
                    accessibilityLabel="Sex"
                    value={answers.sex}
                    onChange={handleSexChange}
                    options={[
                      { value: 'male', label: 'Male' },
                      { value: 'female', label: 'Female' },
                    ]}
                  />
                </View>

                <View style={styles.minimalReplyRow}>
                  <SegmentedToggle
                    accessibilityLabel="Weight unit"
                    value={answers.weightUnit}
                    onChange={handleWeightUnitChange}
                    options={[
                      { value: 'kg', label: 'kg' },
                      { value: 'lbs', label: 'lbs' },
                    ]}
                  />
                  <UserReplyBubble
                    inline={true}
                    valueLabel={displayWeight}
                    onDecrement={() => adjustWeight(-1)}
                    onIncrement={() => adjustWeight(1)}
                    decrementLabel="Decrease weight"
                    incrementLabel="Increase weight"
                    editableValue={
                      answers.weightUnit === 'lbs'
                        ? kgToLbs(answers.weightKg)
                        : Math.round(answers.weightKg)
                    }
                    unitSuffix={answers.weightUnit}
                    onDirectSubmit={(val) => {
                      if (answers.weightUnit === 'lbs') {
                        const clamped = clampNumber(Math.round(val), 85, 360);
                        setAnswers((prev) => ({ ...prev, weightKg: lbsToKg(clamped) }));
                      } else {
                        setAnswers((prev) => ({
                          ...prev,
                          weightKg: clampNumber(Math.round(val), 38, 165),
                        }));
                      }
                    }}
                  />
                </View>

                <MinimalRangeSlider
                  accessibilityLabel="Weight slider"
                  value={
                    answers.weightUnit === 'lbs'
                      ? kgToLbs(answers.weightKg)
                      : Math.round(answers.weightKg)
                  }
                  min={answers.weightUnit === 'lbs' ? 90 : 40}
                  max={answers.weightUnit === 'lbs' ? 310 : 140}
                  markers={
                    answers.weightUnit === 'lbs'
                      ? WEIGHT_MARKERS_LBS
                      : WEIGHT_MARKERS_KG
                  }
                  onChange={(nextVal) => {
                    if (answers.weightUnit === 'lbs') {
                      setAnswers((prev) => ({ ...prev, weightKg: lbsToKg(nextVal) }));
                    } else {
                      setAnswers((prev) => ({ ...prev, weightKg: nextVal }));
                    }
                  }}
                />
              </>
            )}

            {/* Step 2: Height (minimal + effortless scrubber & tap-to-type) */}
            {currentStep.id === 'height' && (
              <>
                <View accessibilityRole="header" style={styles.headlineRow}>
                  {['How'].map((w) => (
                    <Text key={w} style={[baseWordStyle, styles.mutedText62]}>
                      {w}
                    </Text>
                  ))}
                  <View style={styles.inlineTokenGroup}>
                    <BoltGlyph size={isWide ? 24 : 21} color="#FFFFFF" />
                    <Text style={[baseWordStyle, styles.brightText]}>tall</Text>
                  </View>
                  {['are', 'you?'].map((w) => (
                    <Text key={w} style={[baseWordStyle, styles.mutedText62]}>
                      {w}
                    </Text>
                  ))}
                </View>

                <View style={styles.minimalReplyRow}>
                  <SegmentedToggle
                    accessibilityLabel="Height unit"
                    value={answers.heightUnit}
                    onChange={handleHeightUnitChange}
                    options={[
                      { value: 'cm', label: 'cm' },
                      { value: 'ft', label: 'ft / in' },
                    ]}
                  />
                  <UserReplyBubble
                    inline={true}
                    valueLabel={displayHeight}
                    onDecrement={() => adjustHeight(-1)}
                    onIncrement={() => adjustHeight(1)}
                    decrementLabel="Decrease height"
                    incrementLabel="Increase height"
                    editableValue={
                      answers.heightUnit === 'cm'
                        ? Math.round(answers.heightCm)
                        : undefined
                    }
                    unitSuffix={answers.heightUnit === 'cm' ? 'cm' : undefined}
                    onDirectSubmit={
                      answers.heightUnit === 'cm'
                        ? (val) =>
                            setAnswers((prev) => ({
                              ...prev,
                              heightCm: clampNumber(Math.round(val), 138, 215),
                            }))
                        : undefined
                    }
                  />
                </View>

                <MinimalRangeSlider
                  accessibilityLabel="Height slider"
                  value={
                    answers.heightUnit === 'ft'
                      ? cmToInches(answers.heightCm)
                      : Math.round(answers.heightCm)
                  }
                  min={answers.heightUnit === 'ft' ? 55 : 140}
                  max={answers.heightUnit === 'ft' ? 83 : 210}
                  markers={
                    answers.heightUnit === 'ft'
                      ? HEIGHT_MARKERS_IN
                      : HEIGHT_MARKERS_CM
                  }
                  onChange={(nextVal) => {
                    if (answers.heightUnit === 'ft') {
                      setAnswers((prev) => ({
                        ...prev,
                        heightCm: inchesToCm(nextVal),
                      }));
                    } else {
                      setAnswers((prev) => ({ ...prev, heightCm: nextVal }));
                    }
                  }}
                />
              </>
            )}

            {/* Step 3: Age & Weekly Frequency */}
            {currentStep.id === 'age' && (
              <>
                <View accessibilityRole="header" style={styles.headlineRow}>
                  {['Your'].map((w) => (
                    <Text key={w} style={[baseWordStyle, styles.mutedText60]}>
                      {w}
                    </Text>
                  ))}
                  <Text style={[baseWordStyle, styles.brightText]}>age</Text>
                  <Text style={[baseWordStyle, styles.mutedText60]}>&amp;</Text>
                  <Text style={[baseWordStyle, styles.brightText]}>weekly</Text>
                  <Text style={[baseWordStyle, styles.brightText]}>pace?</Text>
                </View>

                <UserReplyBubble
                  valueLabel={`${answers.age} yrs`}
                  trailingTag={getFrequencyLabel(answers.frequency)}
                  onDecrement={() => adjustAge(-1)}
                  onIncrement={() => adjustAge(1)}
                  decrementLabel="Decrease age"
                  incrementLabel="Increase age"
                />

                <View style={styles.controlsGroup}>
                  <Text style={styles.controlHint}>Age range</Text>
                  <View style={styles.ageRow}>
                    {AGE_PRESETS.map((preset) => (
                      <View key={preset.label} style={styles.ageCell}>
                        <OptionChip
                          label={preset.label}
                          compact={true}
                          tight={true}
                          selected={
                            (preset.value === 21 && answers.age <= 24) ||
                            (preset.value === 26 &&
                              answers.age >= 25 &&
                              answers.age <= 30) ||
                            (preset.value === 34 &&
                              answers.age >= 31 &&
                              answers.age <= 38) ||
                            (preset.value === 43 &&
                              answers.age >= 39 &&
                              answers.age <= 48) ||
                            (preset.value === 52 && answers.age >= 49)
                          }
                          onPress={() =>
                            setAnswers((prev) => ({ ...prev, age: preset.value }))
                          }
                        />
                      </View>
                    ))}
                  </View>

                  <Text style={[styles.controlHint, styles.sectionSpacer]}>
                    Training frequency
                  </Text>
                  <View style={styles.frequencyRow}>
                    {FREQUENCY_OPTIONS.map((opt) => (
                      <View key={opt.value} style={styles.frequencyCol}>
                        <OptionChip
                          label={opt.label}
                          sublabel={opt.sublabel}
                          compact={true}
                          selected={answers.frequency === opt.value}
                          onPress={() => handleFrequencyChange(opt.value)}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              </>
            )}

            {/* Step 4: Goal & Diet (with inline Unlock confirmation) */}
            {currentStep.id === 'goal' && !isUnlocked && (
              <>
                <View
                  accessibilityRole="header"
                  style={[styles.headlineRow, styles.headlineRowGoal]}
                >
                  {['Pick', 'your'].map((w) => (
                    <Text key={w} style={[baseWordStyle, styles.mutedText58]}>
                      {w}
                    </Text>
                  ))}
                  <View style={styles.inlineTokenGroup}>
                    <WorkoutGlyph size={isWide ? 27 : 24} color="#FFFFFF" />
                    <Text style={[baseWordStyle, styles.brightText]}>goal</Text>
                  </View>
                  <Text style={[baseWordStyle, styles.mutedText58]}>&amp;</Text>
                  <View style={styles.inlineTokenGroup}>
                    <MacrosGlyph size={isWide ? 26 : 23} color="#FFFFFF" />
                    <Text style={[baseWordStyle, styles.brightText]}>diet</Text>
                  </View>
                </View>

                <UserReplyBubble
                  compact={true}
                  valueLabel={`${getGoalLabel(answers.goal)} · ${getDietLabel(answers.diet)}`}
                />

                <View style={styles.controlsGroupGoal}>
                  <Text style={styles.controlHint}>Primary goal</Text>
                  <View style={styles.chipGridGoal}>
                    {GOAL_OPTIONS.map((opt) => (
                      <View key={opt.value} style={styles.gridCell2}>
                        <OptionChip
                          label={opt.label}
                          compact={true}
                          selected={answers.goal === opt.value}
                          onPress={() => handleGoalChange(opt.value)}
                        />
                      </View>
                    ))}
                  </View>

                  <Text style={[styles.controlHint, styles.sectionSpacerGoal]}>
                    Macro style
                  </Text>
                  <View style={styles.chipGridGoal}>
                    {DIET_OPTIONS.map((opt) => (
                      <View key={opt.value} style={styles.gridCell2}>
                        <OptionChip
                          label={opt.label}
                          compact={true}
                          selected={answers.diet === opt.value}
                          onPress={() => handleDietChange(opt.value)}
                        />
                      </View>
                    ))}
                  </View>

                  <View style={styles.previewReplyGoal}>
                    <SparkGlyph size={12} color="rgba(255,255,255,0.75)" />
                    <Text
                      style={[
                        styles.previewReplyText,
                        isCompact && styles.previewReplyTextCompact,
                      ]}
                      numberOfLines={2}
                      maxFontSizeMultiplier={1.15}
                    >
                      {summary.calories !== null && summary.proteinGrams !== null
                        ? `Ready: ~${summary.calories} kcal · ${summary.proteinGrams}g protein · ${summary.splitLabel}`
                        : 'Choose Male or Female on step 1 to calculate your targets.'}
                    </Text>
                  </View>
                </View>
              </>
            )}

            {/* Inline Step 4 confirmation (strictly 4 pages, no 5th route) */}
            {currentStep.id === 'goal' && isUnlocked && (
              <View style={styles.unlockedCard}>
                <View style={styles.unlockedBadge}>
                  <CheckGlyph size={14} color="#0A0A0A" />
                </View>
                <Text accessibilityRole="header" style={[baseWordStyle, styles.brightText]}>
                  Routine locked in
                </Text>
                <Text style={styles.unlockedBody}>
                  {summary.calories === null
                    ? `Tuned for ${displayWeight}, ${displayHeight}, ${answers.age} yrs. Choose Male or Female on step 1 to calculate your plan.`
                    : `Tuned for ${displayWeight}, ${displayHeight}, ${answers.age} yrs · ${answers.sex === 'male' ? 'Male' : 'Female'} — ${getGoalLabel(answers.goal).toLowerCase()} with a ${summary.splitLabel} split.`}
                </Text>

                {summary.calories !== null && summary.proteinGrams !== null ? (
                  <View style={styles.summaryGrid}>
                    <View style={styles.summaryTile}>
                      <Text style={styles.summaryValue}>{summary.calories}</Text>
                      <Text style={styles.summaryLabel}>kcal / day</Text>
                    </View>
                    <View style={styles.summaryTile}>
                      <Text style={styles.summaryValue}>{summary.proteinGrams}g</Text>
                      <Text style={styles.summaryLabel}>protein / day</Text>
                    </View>
                  </View>
                ) : null}

                {onOpenReferral ? (
                  <Pressable
                    onPress={onOpenReferral}
                    accessibilityRole="button"
                    accessibilityLabel={
                      appliedReferralCode
                        ? `Referral code ${appliedReferralCode} applied`
                        : 'Have a referral code? Get a 7-day free trial'
                    }
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.onboardingReferralTrigger,
                      pressed && styles.onboardingReferralPressed,
                    ]}
                  >
                    {appliedReferralCode ? (
                      <Text style={styles.onboardingReferralAppliedText} maxFontSizeMultiplier={1.15}>
                        {appliedReferralCode} applied · {appliedReferralBenefit ?? '7-day free trial'}
                      </Text>
                    ) : (
                      <Text style={styles.onboardingReferralLinkText} maxFontSizeMultiplier={1.15}>
                        Have a referral?{' '}
                        <Text style={styles.onboardingReferralHintText}>Get 7 days free</Text>
                      </Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            )}
          </Animated.View>

          {currentStep.id === 'goal' && isUnlocked && (
            onComplete ? (
              <View style={styles.completeActions}>
                {completionError ? (
                  <Text accessibilityRole="alert" style={styles.completionError}>
                    {completionError}
                  </Text>
                ) : null}
                <Pressable
                  onPress={() => {
                    if (answers.sex) onComplete(answers);
                  }}
                  disabled={isCompleting || !answers.sex}
                  accessibilityRole="button"
                  accessibilityLabel="Save my plan"
                  accessibilityState={{ disabled: isCompleting || !answers.sex }}
                  style={({ pressed }) => [
                    styles.ctaButton,
                    isCompleting && styles.ctaButtonDisabled,
                    pressed && !isCompleting && styles.ctaButtonPressed,
                  ]}
                >
                  <Text style={styles.ctaButtonText}>
                    {isCompleting ? 'Saving your plan…' : 'Save my plan'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleStartOver}
                  accessibilityRole="button"
                  accessibilityLabel="Start over"
                  style={styles.startOverButton}
                >
                  <Text style={styles.startOverText}>Start over</Text>
                </Pressable>
              </View>
            ) : (
              <AuthActionGroup
                context="save"
                onGooglePress={() => onLoginWithGoogle?.(answers, 'signup')}
                onEmailPress={() => onOpenEmailAuth?.('signup', answers, 'unlocked')}
                secondaryFooterLabel="Start over"
                onSecondaryFooterPress={handleStartOver}
              />
            )
          )}
            </>
          )}
        </ScrollView>

        {/* Pinned translucent frosted glass CTA so Lock In / Next is always reachable without scrolling */}
        {!isWelcomeView && !isLoginView && !isUnlocked && (
          <View
            style={[
              styles.pinnedFooter,
              isWide
                ? styles.mainContainerWide
                : isCompact
                  ? styles.mainContainerCompact
                  : styles.mainContainerMobile,
              isShort && styles.mainContainerShort,
            ]}
          >
            <Pressable
              onPress={handleAdvance}
              disabled={isAdvanceDisabled}
              accessibilityRole="button"
              accessibilityLabel={currentStep.buttonLabel}
              accessibilityState={{ disabled: isAdvanceDisabled }}
              style={({ pressed, hovered }) => [
                styles.ctaButton,
                isAdvanceDisabled && styles.ctaButtonUnavailable,
                hovered && styles.ctaButtonHovered,
                pressed && !isAdvanceDisabled && styles.ctaButtonPressed,
              ]}
            >
              {isFinal && <LockGlyph size={16} color="#FFFFFF" />}
              <Text
                style={[
                  styles.ctaButtonText,
                  isAdvanceDisabled && styles.ctaButtonTextDisabled,
                ]}
                maxFontSizeMultiplier={1.2}
              >
                {currentStep.buttonLabel}
              </Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      {isShort && !isWelcomeView && !isLoginView ? (
        <LinearGradient
          pointerEvents="none"
          colors={['#000000', 'rgba(0,0,0,0)']}
          style={[
            styles.watermarkFade,
            { top: headerBottom, height: shortScreenContentTop },
          ]}
        />
      ) : null}
      {!isWelcomeView ? (
        <BrandLogo
          size={watermarkSize}
          variant="watermark"
          style={[styles.watermarkLayer, { height: watermarkSize }]}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    width: '100%',
    minHeight: '100%',
    overflow: 'hidden',
  },
  shell: {
    flex: 1,
    justifyContent: 'space-between',
    width: '100%',
    zIndex: 10,
  },
  header: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerCompact: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  headerWide: {
    paddingTop: 24,
  },
  headerSideSlot: {
    width: 70,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRightSlot: {
    justifyContent: 'flex-end',
  },
  loginHeaderButton: {
    minHeight: 44,
    paddingHorizontal: 8,
    marginRight: -8,
    borderRadius: 10,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'flex-end',
    ...Platform.select({
      web: {
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  loginHeaderButtonHovered: {
    opacity: 0.9,
  },
  loginHeaderText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.52)',
    includeFontPadding: false,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 8,
    marginLeft: -8,
    borderRadius: 10,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  backButtonPressed: {
    opacity: 0.7,
  },
  backText: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.62)',
    includeFontPadding: false,
  },
  backPlaceholder: {
    minHeight: 44,
  },
  progressNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressSegmentTouch: {
    minHeight: 44,
    paddingHorizontal: 2,
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      web: {
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  progressSegmentBar: {
    height: 2.5,
    borderRadius: 999,
  },
  progressBarActive: {
    width: 28,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  progressBarPassed: {
    width: 16,
    backgroundColor: 'rgba(255,255,255,0.36)',
  },
  progressBarUpcoming: {
    width: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  scrollView: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 12,
  },
  mainContainerMobile: {
    maxWidth: 410,
    paddingBottom: Platform.OS === 'android' ? 24 : 20,
  },
  mainContainerCompact: {
    maxWidth: 410,
    paddingHorizontal: 18,
    paddingBottom: Platform.OS === 'android' ? 20 : 18,
  },
  mainContainerShort: {
    paddingBottom: 16,
  },
  mainContainerWide: {
    maxWidth: 465,
    paddingBottom: 44,
  },
  scrollContentWithFooter: {
    paddingBottom: 0,
  },
  scrollContentGoal: {
    paddingTop: 6,
  },
  pinnedFooter: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 12,
  },
  historyStack: {
    marginBottom: 14,
    gap: 4,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  historyStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  activeBlock: {
    marginBottom: 20,
  },
  activeBlockGoal: {
    marginBottom: 4,
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  senderRowGoal: {
    marginBottom: 6,
  },
  watermarkLayer: {
    top: '17%',
  },
  watermarkFade: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  welcomeWrap: {
    flex: 1,
    justifyContent: 'space-between',
    width: '100%',
  },
  welcomeHeroZone: {
    flex: 1,
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeBottom: {
    gap: 6,
  },
  welcomeEyebrow: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: 'rgba(255,255,255,0.52)',
    includeFontPadding: false,
  },
  welcomeTitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 44,
    lineHeight: 49,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: '#FFFFFF',
    marginBottom: 4,
    includeFontPadding: false,
  },
  welcomeTitleWide: {
    fontSize: 46,
    lineHeight: 51,
  },
  welcomeTitleCompact: {
    fontSize: 44,
    lineHeight: 49,
  },
  welcomeBody: {
    fontFamily: FONT_FAMILY,
    fontSize: 17,
    lineHeight: 25,
    color: 'rgba(255,255,255,0.68)',
    marginBottom: 36,
    includeFontPadding: false,
  },
  welcomeCta: {
    width: '100%',
    height: 54,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeCtaHovered: {
    opacity: 0.93,
  },
  welcomeCtaPressed: {
    transform: [{ scale: 0.985 }],
    opacity: 0.9,
  },
  welcomeCtaText: {
    fontFamily: FONT_FAMILY,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: '#0A0A0A',
    includeFontPadding: false,
  },
  senderLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.88)',
    letterSpacing: 0.75,
    includeFontPadding: false,
  },
  senderStep: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  headlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 7.5,
    rowGap: 2,
    marginBottom: 14,
  },
  headlineRowGoal: {
    marginBottom: 10,
  },
  inlineTokenGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brightText: {
    color: '#FFFFFF',
  },
  mutedText58: {
    color: 'rgba(255,255,255,0.58)',
  },
  mutedText60: {
    color: 'rgba(255,255,255,0.6)',
  },
  mutedText62: {
    color: 'rgba(255,255,255,0.62)',
  },
  minimalReplyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 6,
    marginBottom: 8,
  },
  sexSelectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 4,
  },
  controlsGroup: {
    gap: 10,
  },
  controlsGroupGoal: {
    gap: 7,
  },
  controlHint: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
  sectionSpacer: {
    marginTop: 4,
  },
  sectionSpacerGoal: {
    marginTop: 2,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipGridGoal: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  gridCell2: {
    width: '47.5%',
    flexGrow: 1,
  },
  ageRow: {
    flexDirection: 'row',
    gap: 6,
  },
  ageCell: {
    flex: 1,
  },
  frequencyRow: {
    flexDirection: 'row',
    gap: 8,
  },
  frequencyCol: {
    flex: 1,
  },
  previewReply: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  previewReplyGoal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  previewReplyText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.82)',
    flexShrink: 1,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  previewReplyTextCompact: {
    fontSize: 11.2,
  },
  loginScreenBlock: {
    gap: 12,
    paddingBottom: 8,
  },
  authSpacer: {
    marginTop: 10,
  },
  unlockedCard: {
    gap: 12,
    paddingVertical: 8,
  },
  unlockedBadge: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlockedBody: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.72)',
    includeFontPadding: false,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  summaryTile: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  summaryValue: {
    fontFamily: FONT_FAMILY,
    fontSize: 26,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.6,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  summaryLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.58)',
    marginTop: 2,
    includeFontPadding: false,
  },
  onboardingReferralTrigger: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    ...Platform.select({
      web: { cursor: 'pointer' },
      default: {},
    }),
  },
  onboardingReferralPressed: {
    opacity: 0.65,
  },
  onboardingReferralLinkText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.72)',
    includeFontPadding: false,
    ...Platform.select({
      web: {
        textDecorationLine: 'underline',
        textUnderlineOffset: 4,
        textDecorationColor: 'rgba(255,255,255,0.28)',
      },
      default: {},
    }),
  },
  onboardingReferralHintText: {
    color: 'rgba(255,255,255,0.46)',
    fontWeight: '400',
    ...Platform.select({
      web: { textDecorationLine: 'none' },
      default: {},
    }),
  },
  onboardingReferralAppliedText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: '#A7E86E',
    includeFontPadding: false,
  },
  ctaButton: {
    width: '100%',
    height: 54,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaButtonHovered: {
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  ctaButtonPressed: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    transform: [{ scale: 0.985 }],
  },
  ctaButtonText: {
    fontFamily: FONT_FAMILY,
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.16,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  completeActions: {
    width: '100%',
    gap: 10,
    paddingTop: 4,
  },
  ctaButtonDisabled: {
    opacity: 0.65,
  },
  ctaButtonUnavailable: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.16)',
  },
  ctaButtonTextDisabled: {
    color: 'rgba(255,255,255,0.42)',
  },
  completionError: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    lineHeight: 18,
    color: '#FF8E84',
  },
  startOverButton: {
    alignSelf: 'center',
    minHeight: 38,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  startOverText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.54)',
  },
});
