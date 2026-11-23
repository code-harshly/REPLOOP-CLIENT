import { useMemo, useState } from 'react';
import {
  Modal,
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
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useTheme } from '../../theme/tokens';
import { LockedInSummary } from './components/LockedInSummary';
import { LockInSlider } from './components/LockInSlider';
import { ONBOARDING_CARD_PALETTES } from './components/cardPalette';
import {
  ActivityCard,
  HeightCard,
  LeaderboardCard,
  TargetGoalCard,
  WeightCard,
} from './components/OnboardingCards';
import { ArrowIcon } from './components/RnIcons';
import { DeckCardItem, SwipeCardDeck } from './components/SwipeCardDeck';
import {
  DEFAULT_ONBOARDING_PROFILE,
  OnboardingProfile,
  calculateFitnessPlan,
  formatHeightDisplay,
  formatWeightDisplay,
  getActivityOption,
  getGoalOption,
  getLossPaceOption,
  hasValidationErrors,
  validateOnboardingProfile,
} from './utils/fitness';

interface OnboardingDemoProps {
  isOpen: boolean;
  initialProfile?: OnboardingProfile;
  onClose: () => void;
  onSave: (profile: OnboardingProfile) => Promise<void>;
}

export function OnboardingDemo({
  isOpen,
  initialProfile,
  onClose,
  onSave,
}: OnboardingDemoProps) {
  const { width } = useWindowDimensions();
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const isDesktop = width >= 1024;
  const blueprintSurface = isDark ? '#151A1E' : '#F8FAFC';
  const blueprintBorder = isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB';
  const blueprintRowDivider = isDark ? 'rgba(255,255,255,0.08)' : '#E5E7EB';
  const cyanTextColor = isDark ? '#00B4D8' : '#007A93';

  const [profile, setProfile] = useState<OnboardingProfile>(() => ({
    ...DEFAULT_ONBOARDING_PROFILE,
    ...initialProfile,
  }));
  const [activeIndex, setActiveIndex] = useState(0);
  const [lockedIn, setLockedIn] = useState(false);
  const [lockError, setLockError] = useState<string | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);

  const errors = useMemo(() => validateOnboardingProfile(profile), [profile]);
  const plan = useMemo(() => calculateFitnessPlan(profile), [profile]);

  const handlePatchProfile = (patch: Partial<OnboardingProfile>) => {
    setLockError(undefined);
    setProfile((prev) => ({ ...prev, ...patch }));
  };

  const handleLockIn = () => {
    const currentErrors = validateOnboardingProfile(profile);
    if (hasValidationErrors(currentErrors)) {
      if (currentErrors.heightCm) {
        setActiveIndex(0);
        setLockError(currentErrors.heightCm);
      } else if (currentErrors.weightKg) {
        setActiveIndex(1);
        setLockError(currentErrors.weightKg);
      } else if (currentErrors.targetWeightKg) {
        setActiveIndex(3);
        setLockError(currentErrors.targetWeightKg);
      } else if (currentErrors.gymName) {
        setActiveIndex(4);
        setLockError(currentErrors.gymName);
      }
      return;
    }
    setLockError(undefined);
    setLockedIn(true);
  };

  const handleSave = async () => {
    const currentErrors = validateOnboardingProfile(profile);
    if (hasValidationErrors(currentErrors)) {
      setLockedIn(false);
      setLockError(
        currentErrors.heightCm ??
          currentErrors.weightKg ??
          currentErrors.targetWeightKg ??
          currentErrors.gymName
      );
      if (currentErrors.heightCm) setActiveIndex(0);
      else if (currentErrors.weightKg) setActiveIndex(1);
      else if (currentErrors.targetWeightKg) setActiveIndex(3);
      else if (currentErrors.gymName) setActiveIndex(4);
      return;
    }

    setSaveError(undefined);
    setIsSaving(true);
    try {
      await onSave(profile);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'We could not save your onboarding details. Please try again.'
      );
      setIsSaving(false);
    }
  };

  const isScreenTwo = activeIndex === 2 || activeIndex === 3;
  const isScreenThree = activeIndex === 4;

  const cards: DeckCardItem[] = [
    {
      id: 'height',
      label: 'Height',
      render: (isActive) => (
        <HeightCard
          profile={profile}
          errors={errors}
          isActive={isActive}
          accentColor={ONBOARDING_CARD_PALETTES.height.accent}
          controlColor={ONBOARDING_CARD_PALETTES.height.control}
          onChange={handlePatchProfile}
        />
      ),
    },
    {
      id: 'weight',
      label: 'Current Weight',
      render: (isActive) => (
        <WeightCard
          profile={profile}
          errors={errors}
          isActive={isActive}
          accentColor={ONBOARDING_CARD_PALETTES.weight.accent}
          controlColor={ONBOARDING_CARD_PALETTES.weight.control}
          onChange={handlePatchProfile}
        />
      ),
    },
    {
      id: 'activity',
      label: 'Activity Level',
      render: (isActive) => (
        <ActivityCard
          profile={profile}
          errors={errors}
          isActive={isActive}
          accentColor={ONBOARDING_CARD_PALETTES.activity.accent}
          controlColor={ONBOARDING_CARD_PALETTES.activity.control}
          onChange={handlePatchProfile}
        />
      ),
    },
    {
      id: 'goal',
      label: 'Goal & Target Weight',
      render: (isActive) => (
        <TargetGoalCard
          profile={profile}
          errors={errors}
          isActive={isActive}
          accentColor={ONBOARDING_CARD_PALETTES.goal.accent}
          controlColor={ONBOARDING_CARD_PALETTES.goal.control}
          onChange={handlePatchProfile}
        />
      ),
    },
    {
      id: 'leaderboard',
      label: 'Leaderboard',
      render: (isActive) => (
        <LeaderboardCard
          profile={profile}
          errors={errors}
          isActive={isActive}
          showValidationAlert={Boolean(lockError)}
          accentColor={ONBOARDING_CARD_PALETTES.leaderboard.accent}
          controlColor={ONBOARDING_CARD_PALETTES.leaderboard.control}
          onChange={handlePatchProfile}
        />
      ),
    },
  ];

  const heightDisplay = formatHeightDisplay(
    profile.heightCm,
    profile.heightUnit
  );
  const weightDisplay = formatWeightDisplay(
    profile.weightKg,
    profile.weightUnit
  );
  const effectiveTargetKg =
    profile.goalType === 'maintain' ? profile.weightKg : profile.targetWeightKg;
  const targetDisplay = formatWeightDisplay(
    effectiveTargetKg,
    profile.weightUnit
  );
  const activityOption = getActivityOption(profile.activityLevel);
  const goalOption = getGoalOption(profile.goalType);
  const paceOption = getLossPaceOption(profile.lossPace);

  const goalStepValue =
    profile.goalType === 'maintain'
      ? `${targetDisplay.primary} ${targetDisplay.unitLabel} · Hold`
      : profile.goalType === 'recomp'
        ? `${targetDisplay.primary} ${targetDisplay.unitLabel} · Recomp`
        : profile.goalType === 'bulk'
          ? `${targetDisplay.primary} ${targetDisplay.unitLabel} · ${paceOption.bulkLabel}`
          : `${targetDisplay.primary} ${targetDisplay.unitLabel} · ${paceOption.label}`;

  const stepSummaries = [
    {
      index: 0,
      number: '01',
      title: 'Height',
      value:
        profile.heightUnit === 'cm'
          ? `${heightDisplay.primary} cm`
          : heightDisplay.primary,
      error: errors.heightCm,
    },
    {
      index: 1,
      number: '02',
      title: 'Current weight',
      value: `${weightDisplay.primary} ${weightDisplay.unitLabel}`,
      error: errors.weightKg,
    },
    {
      index: 2,
      number: '03',
      title: 'Activity level',
      value: activityOption.label,
      error: undefined,
    },
    {
      index: 3,
      number: '04',
      title: `Goal · ${goalOption.label}`,
      value: goalStepValue,
      error: errors.targetWeightKg,
    },
    {
      index: 4,
      number: '05',
      title: 'Leaderboard',
      value: profile.gymName ? profile.gymName : 'Select gym',
      error: lockError ? errors.gymName : undefined,
    },
  ];

  return (
    <Modal
      visible={isOpen}
      animationType="slide"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView
        style={[styles.rootView, { backgroundColor: tokens.bg }]}
      >
        <SafeAreaView style={[styles.safeArea, { backgroundColor: tokens.bg }]}>
          <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
          <ScrollView
            scrollEnabled={lockedIn}
            bounces={lockedIn}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {lockedIn ? (
              <LockedInSummary
                profile={profile}
                plan={plan}
                onEdit={() => setLockedIn(false)}
                onSave={handleSave}
                isSaving={isSaving}
                saveError={saveError}
              />
            ) : (
              <View
                style={[
                  styles.shell,
                  isDesktop ? styles.shellDesktop : styles.shellMobile,
                ]}
              >
            {/* Primary Onboarding Stage */}
            <View
              style={[
                styles.stageCol,
                isDesktop ? styles.stageColDesktop : styles.stageColMobile,
              ]}
            >
              <View
                style={[
                  styles.headerBox,
                  isDesktop ? styles.headerDesktop : styles.headerMobile,
                ]}
              >
                <View style={styles.stepTopRow}>
                  <View style={styles.stageLinks}>
                    <Pressable
                      onPress={() => setActiveIndex(0)}
                      accessibilityRole="button"
                      accessibilityLabel="1. Body Metrics"
                      style={styles.stageLinkBtn}
                    >
                      <Text
                        style={[
                          styles.stageLinkText,
                          { color: tokens.textSecondary },
                          !isScreenTwo && !isScreenThree && styles.stageLinkActive,
                          !isScreenTwo && !isScreenThree && { color: cyanTextColor },
                        ]}
                      >
                        1. Body
                      </Text>
                    </Pressable>
                    <Text style={[styles.dotSep, { color: tokens.textSecondary }]}>·</Text>
                    <Pressable
                      onPress={() => setActiveIndex(2)}
                      accessibilityRole="button"
                      accessibilityLabel="2. Activity & Goal"
                      style={styles.stageLinkBtn}
                    >
                      <Text
                        style={[
                          styles.stageLinkText,
                          { color: tokens.textSecondary },
                          isScreenTwo && styles.stageLinkActive,
                          isScreenTwo && { color: cyanTextColor },
                        ]}
                      >
                        2. Goal
                      </Text>
                    </Pressable>
                    <Text style={[styles.dotSep, { color: tokens.textSecondary }]}>·</Text>
                    <Pressable
                      onPress={() => setActiveIndex(4)}
                      accessibilityRole="button"
                      accessibilityLabel="3. Leaderboard"
                      style={styles.stageLinkBtn}
                    >
                      <Text
                        style={[
                          styles.stageLinkText,
                          { color: tokens.textSecondary },
                          isScreenThree && styles.stageLinkActive,
                          isScreenThree && { color: cyanTextColor },
                        ]}
                      >
                        3. Leaderboard
                      </Text>
                    </Pressable>
                  </View>
                  <Text style={[styles.counterText, { color: tokens.textSecondary }]}>
                    {activeIndex + 1} / {cards.length}
                  </Text>
                </View>

                <Text
                  accessibilityRole="header"
                  style={[styles.heroHeadline, { color: tokens.textPrimary }]}
                >
                  {isScreenThree
                    ? 'Pick your training leaderboard'
                    : isScreenTwo
                      ? 'Dial in activity and weight goal'
                      : 'Complete your body profile'}
                </Text>
              </View>

              <View style={styles.deckSpacing}>
                <SwipeCardDeck
                  cards={cards}
                  activeIndex={activeIndex}
                  onSelectIndex={setActiveIndex}
                  clipOverflow={isDesktop}
                />
              </View>

              <View
                style={[
                  styles.bottomActions,
                  isDesktop ? styles.bottomLeft : styles.bottomCenter,
                ]}
              >
                {activeIndex < cards.length - 1 ? (
                  <Pressable
                    onPress={() =>
                      setActiveIndex((prev) =>
                        Math.min(cards.length - 1, prev + 1)
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel={
                      activeIndex === 1
                        ? 'Next screen: Activity & Goal'
                        : activeIndex === 3
                          ? 'Next screen: Leaderboard'
                          : `Next card: ${cards[activeIndex + 1].label}`
                    }
                    style={styles.nextLinkBtn}
                  >
                    <Text style={[styles.nextLinkText, { color: tokens.textSecondary }]}>
                      {activeIndex === 1
                        ? 'Next screen: Activity & Goal'
                        : activeIndex === 3
                          ? 'Next screen: Leaderboard'
                          : `Next card: ${cards[activeIndex + 1].label}`}
                    </Text>
                    <ArrowIcon
                      direction="right"
                      color={tokens.textSecondary}
                      size={13}
                    />
                  </Pressable>
                ) : null}

                <LockInSlider
                  onLockIn={handleLockIn}
                  errorMessage={lockError}
                />
              </View>
            </View>

            {/* Desktop Live Fitness Blueprint Panel */}
            {isDesktop ? (
              <View
                accessibilityLabel="Live fitness profile preview"
                style={styles.blueprintCol}
              >
                <View
                  style={[
                    styles.blueprintCard,
                    { backgroundColor: blueprintSurface, borderColor: blueprintBorder },
                  ]}
                >
                  <View
                    style={[
                      styles.blueprintHeader,
                      { borderBottomColor: blueprintBorder },
                    ]}
                  >
                    <View>
                      <Text style={[styles.mutedMeta, { color: tokens.textSecondary }]}>
                        Live Fitness Blueprint
                      </Text>
                      <Text style={[styles.blueprintTitle, { color: tokens.textPrimary }]}>
                        Goal: {goalOption.blueprintTitle}
                      </Text>
                    </View>
                    <View style={styles.alignRight}>
                      <Text style={[styles.mutedMeta, { color: tokens.textSecondary }]}>
                        Daily target
                      </Text>
                      <Text style={[styles.blueprintCalories, { color: cyanTextColor }]}>
                        {plan.dailyCalories.toLocaleString()} kcal
                      </Text>
                    </View>
                  </View>

                  <View>
                    {stepSummaries.map((step, idx) => {
                      const isCurrent = step.index === activeIndex;
                      return (
                        <Pressable
                          key={step.number}
                          onPress={() => setActiveIndex(step.index)}
                          accessibilityRole="button"
                          accessibilityLabel={`${step.number}. ${step.title} ${step.value}`}
                          style={[
                            styles.stepRow,
                            idx > 0 && [
                              styles.stepRowDivider,
                              { borderTopColor: blueprintRowDivider },
                            ],
                          ]}
                        >
                          <View style={styles.stepRowLeft}>
                            <Text
                              style={[
                                styles.stepNum,
                                { color: tokens.textSecondary },
                                isCurrent && { color: cyanTextColor },
                              ]}
                            >
                              {step.number}.
                            </Text>
                            <Text
                              style={[
                                styles.stepTitle,
                                { color: isCurrent ? tokens.textPrimary : tokens.textSecondary },
                              ]}
                            >
                              {step.title}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.stepValue,
                              step.error
                                ? { color: isDark ? '#FCA5A5' : '#B42318' }
                                : isCurrent
                                  ? { color: cyanTextColor }
                                  : { color: tokens.textPrimary },
                            ]}
                          >
                            {step.value}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View
                    style={[
                      styles.blueprintFooter,
                      { borderTopColor: blueprintBorder },
                    ]}
                  >
                    <View style={styles.footerStat}>
                      <Text style={[styles.mutedMeta, { color: tokens.textSecondary }]}>
                        Maintenance
                      </Text>
                      <Text style={[styles.footerStatVal, { color: tokens.textPrimary }]}>
                        {plan.tdee.toLocaleString()} kcal
                      </Text>
                    </View>
                    <View style={styles.footerStat}>
                      <Text style={[styles.mutedMeta, { color: tokens.textSecondary }]}>
                        Est. timeline
                      </Text>
                      <Text style={[styles.footerStatVal, { color: tokens.textPrimary }]}>
                        {errors.targetWeightKg
                          ? 'Invalid target'
                          : profile.goalType === 'maintain'
                            ? 'Ongoing'
                            : profile.goalType === 'recomp'
                              ? '~12 wks'
                              : `~${plan.estimatedWeeks} wks`}
                      </Text>
                    </View>
                    <View style={styles.footerStat}>
                      <Text style={[styles.mutedMeta, { color: tokens.textSecondary }]}>
                        Current BMI
                      </Text>
                      <View style={styles.bmiInline}>
                        <Text style={[styles.footerStatVal, { color: tokens.textPrimary }]}>
                          {plan.bmi}
                        </Text>
                        <Text style={[styles.bmiCategoryText, { color: tokens.textSecondary }]}>
                          {plan.bmiCategory}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            ) : null}
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const FONT_DISPLAY = Platform.select({
  web: '"Outfit", sans-serif',
  default: undefined,
});

const FONT_SANS = Platform.select({
  web: '"Plus Jakarta Sans", sans-serif',
  default: undefined,
});

const styles = StyleSheet.create({
  rootView: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    minHeight: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  shell: {
    width: '100%',
    maxWidth: 1152,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  shellMobile: {
    flex: 1,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  shellDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 48,
    paddingHorizontal: 36,
    paddingVertical: 40,
  },
  stageCol: {
    justifyContent: 'space-between',
  },
  stageColMobile: {
    flex: 1,
  },
  stageColDesktop: {
    flex: 1,
    justifyContent: 'center',
  },
  headerBox: {
    width: '100%',
    maxWidth: 360,
  },
  headerMobile: {
    alignSelf: 'center',
  },
  headerDesktop: {
    maxWidth: 440,
  },
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stageLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stageLinkBtn: {
    minHeight: 44,
    justifyContent: 'center',
  },
  stageLinkText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
  },
  stageLinkActive: {
    fontWeight: '700',
    color: '#00B4D8',
  },
  dotSep: {
    fontSize: 12,
  },
  counterText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  heroHeadline: {
    marginTop: 4,
    fontFamily: FONT_DISPLAY,
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '700',
  },
  deckSpacing: {
    marginVertical: 22,
  },
  bottomActions: {
    width: '100%',
    maxWidth: 360,
    gap: 10,
    paddingBottom: 8,
  },
  bottomCenter: {
    alignSelf: 'center',
    alignItems: 'center',
  },
  bottomLeft: {
    alignItems: 'flex-start',
  },
  nextLinkBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nextLinkText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  blueprintCol: {
    flex: 1,
    justifyContent: 'center',
  },
  blueprintCard: {
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#151A1E',
    padding: 32,
  },
  blueprintHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    paddingBottom: 20,
    gap: 12,
  },
  mutedMeta: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
  },
  blueprintTitle: {
    marginTop: 4,
    fontFamily: FONT_DISPLAY,
    fontSize: 24,
    fontWeight: '700',
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  blueprintCalories: {
    marginTop: 2,
    fontFamily: FONT_DISPLAY,
    fontSize: 24,
    fontWeight: '700',
    color: '#00B4D8',
    fontVariant: ['tabular-nums'],
  },
  stepRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 12,
  },
  stepRowDivider: {
    borderTopWidth: 1,
  },
  stepRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepNum: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stepTitle: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '500',
  },
  stepValue: {
    fontFamily: FONT_DISPLAY,
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  cyanText: {
    color: '#00B4D8',
  },
  blueprintFooter: {
    marginTop: 16,
    paddingTop: 20,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 16,
  },
  footerStat: {
    flex: 1,
  },
  footerStatVal: {
    marginTop: 4,
    fontFamily: FONT_DISPLAY,
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bmiInline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  bmiCategoryText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
  },
});
