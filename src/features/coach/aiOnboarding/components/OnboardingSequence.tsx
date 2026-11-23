import { useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  StatusBar,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '../../../../theme/tokens';
import {
  ONBOARDING_STEPS,
  getNextStepIndex,
  getPrevStepIndex,
  isFinalOnboardingStep,
} from '../utils/rhythm';
import { AtmosphericGlow } from './AtmosphericGlow';
import {
  BoltGlyph,
  ChevronLeftGlyph,
  DumbbellGlyph,
  MacrosGlyph,
  UnlockGlyph,
  WorkoutGlyph,
} from './InlineGlyphs';

interface OnboardingSequenceProps {
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onFinish: () => void;
}

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export function OnboardingSequence({
  stepIndex,
  onChangeStep,
  onFinish,
}: OnboardingSequenceProps) {
  const { width } = useWindowDimensions();
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const isWide = width >= 640;

  const currentStep = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const isFinal = isFinalOnboardingStep(stepIndex);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const prevStepRef = useRef<number>(stepIndex);

  useEffect(() => {
    if (prevStepRef.current !== stepIndex) {
      prevStepRef.current = stepIndex;
      fadeAnim.setValue(0);
      slideAnim.setValue(16);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }
  }, [stepIndex, fadeAnim, slideAnim]);

  const handleAdvance = useCallback(() => {
    if (isFinal) {
      onFinish();
    } else {
      onChangeStep(getNextStepIndex(stepIndex));
    }
  }, [isFinal, onChangeStep, onFinish, stepIndex]);

  const handleBack = useCallback(() => {
    if (stepIndex > 0) {
      onChangeStep(getPrevStepIndex(stepIndex));
    }
  }, [onChangeStep, stepIndex]);

  const handleSkip = useCallback(() => {
    onChangeStep(ONBOARDING_STEPS.length - 1);
  }, [onChangeStep]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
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

  const headlineFontSize = isWide ? 44 : 38;
  const headlineLineHeight = isWide ? 50 : 44;
  const overloadFontSize = isWide ? 42 : 36;
  const overloadLineHeight = isWide ? 48 : 42;
  const unlockFontSize = isWide ? 42 : 36;
  const unlockLineHeight = isWide ? 48 : 42;
  const accentColor =
    currentStep.id === 'sets'
      ? isDark ? '#D9A066' : '#8C501B'
      : tokens.textPrimary;
  const mutedHeadlineColor = isDark
    ? 'rgba(255,255,255,0.68)'
    : 'rgba(10,10,10,0.68)';
  const ctaBackgroundColor = isDark
    ? 'rgba(255,255,255,0.11)'
    : 'rgba(0,180,216,0.12)';
  const ctaHoverColor = isDark
    ? 'rgba(255,255,255,0.17)'
    : 'rgba(0,180,216,0.18)';
  const ctaPressedColor = isDark
    ? 'rgba(255,255,255,0.18)'
    : 'rgba(0,180,216,0.22)';

  const baseWordStyle = {
    fontFamily: FONT_FAMILY,
    fontSize: headlineFontSize,
    lineHeight: headlineLineHeight,
    fontWeight: '700' as const,
    letterSpacing: -0.95,
  };

  const overloadWordStyle = {
    fontFamily: FONT_FAMILY,
    fontSize: overloadFontSize,
    lineHeight: overloadLineHeight,
    fontWeight: '700' as const,
    letterSpacing: -0.9,
  };

  const unlockWordStyle = {
    fontFamily: FONT_FAMILY,
    fontSize: unlockFontSize,
    lineHeight: unlockLineHeight,
    fontWeight: '700' as const,
    letterSpacing: -0.9,
  };

  return (
    <View
      style={[styles.root, { backgroundColor: tokens.bg }]}
      testID={`onboarding-step-${currentStep.id}`}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
      />
      <AtmosphericGlow theme={currentStep.glow} />

      <View style={styles.shell}>
        {/* Minimal top chrome keeps the canvas clear in both themes. */}
        <View style={[styles.header, isWide && styles.headerWide]}>
          <View style={styles.headerSideSlot}>
            {stepIndex > 0 ? (
              <Pressable
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel="Previous step"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && styles.backButtonPressed,
                ]}
              >
                <ChevronLeftGlyph size={16} color={tokens.textSecondary} />
                <Text style={[styles.backText, { color: tokens.textSecondary }]}>Back</Text>
              </Pressable>
            ) : (
              <View style={styles.backPlaceholder} />
            )}
          </View>

          <View
            style={styles.progressNav}
            accessibilityLabel="Onboarding progress"
          >
            {ONBOARDING_STEPS.map((step) => {
              const active = step.index === stepIndex;
              const passed = step.index < stepIndex;
              return (
                <Pressable
                  key={step.id}
                  onPress={() => onChangeStep(step.index)}
                  accessibilityRole="button"
                  accessibilityLabel={`Step ${step.index + 1} of ${ONBOARDING_STEPS.length}`}
                  accessibilityState={{ selected: active }}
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
                          {
                            backgroundColor: active
                              ? tokens.textPrimary
                              : isDark
                                ? passed
                                  ? 'rgba(255,255,255,0.36)'
                                  : 'rgba(255,255,255,0.16)'
                                : passed
                                  ? 'rgba(10,10,10,0.34)'
                                  : 'rgba(10,10,10,0.14)',
                          },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.headerSideSlot, styles.headerRightSlot]}>
            {!isFinal && (
              <Pressable
                onPress={handleSkip}
                accessibilityRole="button"
                accessibilityLabel="Skip to Unlock step"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.skipButton,
                  pressed && styles.backButtonPressed,
                ]}
              >
                <Text style={[styles.skipText, { color: tokens.textSecondary }]}>Skip</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Bottom-anchored narrative & action zone */}
        <View
          style={[
            styles.mainContainer,
            isWide ? styles.mainContainerWide : styles.mainContainerMobile,
          ]}
        >
          <Animated.View
            accessibilityRole="header"
            style={[
              styles.headlineWrap,
              isWide && styles.headlineWrapWide,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {currentStep.id === 'sets' && (
              <View style={styles.headlineRow}>
                {['Guesswork', 'made', 'lifters', 'chase', 'random'].map((word) => (
                  <Text key={word} style={[baseWordStyle, { color: mutedHeadlineColor }]}>
                    {word}
                  </Text>
                ))}
                <View style={styles.inlineTokenGroup}>
                  <DumbbellGlyph size={isWide ? 35 : 31} color={accentColor} />
                  <Text
                    style={[
                      baseWordStyle,
                      styles.strongHeadline,
                      { color: accentColor },
                    ]}
                  >
                    sets
                  </Text>
                </View>
              </View>
            )}

            {currentStep.id === 'rhythm' && (
              <View style={styles.headlineRow}>
                {['Your', 'AI', 'coach', 'reads', 'every'].map((word) => (
                  <Text key={word} style={[baseWordStyle, { color: mutedHeadlineColor }]}>
                    {word}
                  </Text>
                ))}
                <View style={styles.inlineTokenGroup}>
                  <BoltGlyph size={isWide ? 27 : 24} color={tokens.textPrimary} />
                  <Text style={[baseWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                    training
                  </Text>
                </View>
                <Text style={[baseWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                  rhythm
                </Text>
              </View>
            )}

            {currentStep.id === 'overload' && (
              <View style={[styles.headlineRow, styles.headlineRowCompact]}>
                {['Spot', 'plateaus', 'early,', 'auto-tune'].map((word) => (
                  <Text key={word} style={[overloadWordStyle, { color: mutedHeadlineColor }]}>
                    {word}
                  </Text>
                ))}
                <Text style={[overloadWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                  progressive
                </Text>
                <View style={styles.inlineTightPair}>
                  <Text style={[overloadWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                    overload
                  </Text>
                  <Text style={[overloadWordStyle, { color: mutedHeadlineColor }]}>,</Text>
                </View>
                {['and', 'get', 'instant'].map((word) => (
                  <Text key={word} style={[overloadWordStyle, { color: mutedHeadlineColor }]}>
                    {word}
                  </Text>
                ))}
                {['AI', 'form', '&', 'set', 'guidance'].map((word) => (
                  <Text key={word} style={[overloadWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                    {word}
                  </Text>
                ))}
              </View>
            )}

            {currentStep.id === 'unlock' && (
              <View style={[styles.headlineRow, styles.headlineRowUnlock]}>
                {['Ask', 'AI', 'anything—pair', 'your'].map((word) => (
                  <Text key={word} style={[unlockWordStyle, { color: mutedHeadlineColor }]}>
                    {word}
                  </Text>
                ))}
                <View style={styles.inlineTokenGroup}>
                  <WorkoutGlyph size={isWide ? 31 : 27} color={tokens.textPrimary} />
                  <Text style={[unlockWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                    workout
                  </Text>
                </View>
                <Text style={[unlockWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                  logs
                </Text>
                <Text style={[unlockWordStyle, { color: mutedHeadlineColor }]}>and</Text>
                <View style={styles.inlineTokenGroup}>
                  <MacrosGlyph size={isWide ? 30 : 27} color={tokens.textPrimary} />
                  <Text style={[unlockWordStyle, styles.strongHeadline, { color: tokens.textPrimary }]}>
                    macros
                  </Text>
                </View>
                {['in', 'seconds'].map((word) => (
                  <Text key={word} style={[unlockWordStyle, { color: mutedHeadlineColor }]}>
                    {word}
                  </Text>
                ))}
              </View>
            )}
          </Animated.View>

          <Pressable
            onPress={handleAdvance}
            accessibilityRole="button"
            accessibilityLabel={currentStep.buttonLabel}
            style={({ pressed, hovered }) => [
              styles.ctaButton,
              { backgroundColor: ctaBackgroundColor },
              hovered && { backgroundColor: ctaHoverColor },
              pressed && [styles.ctaButtonPressed, { backgroundColor: ctaPressedColor }],
            ]}
          >
            {isFinal && <UnlockGlyph size={17} color={tokens.textPrimary} />}
            <Text style={[styles.ctaButtonText, { color: tokens.textPrimary }]}>
              {currentStep.buttonLabel}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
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
    paddingTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerWide: {
    paddingTop: 24,
  },
  headerSideSlot: {
    width: 80,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRightSlot: {
    justifyContent: 'flex-end',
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
  },
  skipButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
    ...Platform.select({
      web: {
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  skipText: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '600',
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
  },
  progressBarPassed: {
    width: 16,
  },
  progressBarUpcoming: {
    width: 16,
  },
  mainContainer: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 24,
    backgroundColor: 'transparent',
    elevation: 0,
    shadowOpacity: 0,
    ...Platform.select({
      web: { boxShadow: 'none' },
      default: {},
    }),
  },
  mainContainerMobile: {
    maxWidth: 395,
    paddingBottom: 36,
  },
  mainContainerWide: {
    maxWidth: 455,
    paddingBottom: 48,
  },
  headlineWrap: {
    marginBottom: 28,
  },
  headlineWrapWide: {
    marginBottom: 32,
  },
  headlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 9,
    rowGap: 3,
  },
  headlineRowCompact: {
    columnGap: 8,
    rowGap: 3,
  },
  headlineRowUnlock: {
    columnGap: 8.5,
    rowGap: 3,
  },
  inlineTokenGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineTightPair: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  strongHeadline: {
    fontWeight: '800',
  },
  ctaButton: {
    width: '100%',
    height: 54,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Platform.select({
      web: {
        cursor: 'pointer',
        transitionProperty: 'background-color, transform',
        transitionDuration: '150ms',
      },
      ios: { shadowOpacity: 0 },
      android: { elevation: 0 },
      default: {},
    }),
  },
  ctaButtonPressed: {
    transform: [{ scale: 0.985 }],
  },
  ctaButtonText: {
    fontFamily: FONT_FAMILY,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.16,
  },
});
