import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ACTIVITY_OPTIONS,
  GOAL_OPTIONS,
  GoalType,
  HEIGHT_BOUNDS_CM,
  LOSS_PACE_OPTIONS,
  LeaderboardMode,
  MIN_TARGET_WEIGHT_KG,
  OnboardingProfile,
  ValidationErrors,
  WEIGHT_BOUNDS_KG,
  clamp,
  formatHeightDisplay,
  formatWeightDisplay,
  getActivityOption,
  getGoalOption,
  getSuggestedTargetWeight,
  kgToLbs,
  lbsToKg,
} from '../utils/fitness';
import { CheckIcon, MinusIcon, PlusIcon, SearchIcon } from './RnIcons';
import { SquircleToggle } from './SquircleToggle';
import {
  createGym as createLeaderboardGym,
  searchGyms as searchLeaderboardGyms,
  type GymOption as LeaderboardGymOption,
} from '../../leaderboard/leaderboardService';

interface CardProps {
  profile: OnboardingProfile;
  errors: ValidationErrors;
  isActive: boolean;
  showValidationAlert?: boolean;
  onChange: (patch: Partial<OnboardingProfile>) => void;
}

const FONT_DISPLAY = Platform.select({
  web: '"Outfit", sans-serif',
  default: undefined,
});

const FONT_SANS = Platform.select({
  web: '"Plus Jakarta Sans", sans-serif',
  default: undefined,
});

export function HeightCard({ profile, errors, isActive, onChange }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const { primary, unitLabel } = formatHeightDisplay(
    profile.heightCm,
    profile.heightUnit
  );

  const stepHeight = (deltaCm: number) => {
    onChange({
      heightCm: clamp(
        profile.heightCm + deltaCm,
        HEIGHT_BOUNDS_CM.min,
        HEIGHT_BOUNDS_CM.max
      ),
    });
  };

  const commitDraft = () => {
    const parsed = Number.parseFloat(draft);
    if (!Number.isNaN(parsed)) {
      const nextCm =
        profile.heightUnit === 'cm'
          ? Math.round(parsed)
          : Math.round(parsed * 30.48);
      onChange({ heightCm: nextCm });
    }
    setEditing(false);
  };

  const inkColor = isActive ? '#091317' : '#FFFFFF';
  const mutedColor = isActive ? 'rgba(9,19,23,0.72)' : 'rgba(255,255,255,0.58)';

  return (
    <View style={styles.cardRoot}>
      <View style={styles.headerBlock}>
        <Text style={[styles.kicker, { color: mutedColor }]}>
          01 · Body Metrics
        </Text>
        <Text style={[styles.cardTitle, { color: inkColor }]}>
          What&apos;s your current height?
        </Text>
      </View>

      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => stepHeight(profile.heightUnit === 'cm' ? -1 : -2.54)}
          disabled={!isActive || profile.heightCm <= HEIGHT_BOUNDS_CM.min}
          accessibilityRole="button"
          accessibilityLabel="Decrease height"
          accessibilityState={{
            disabled: !isActive || profile.heightCm <= HEIGHT_BOUNDS_CM.min,
          }}
          style={({ pressed }) => [
            styles.stepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive || profile.heightCm <= HEIGHT_BOUNDS_CM.min) &&
              styles.disabledOpacity,
            pressed && isActive && styles.pressedScale,
          ]}
        >
          <MinusIcon color={inkColor} size={18} />
        </Pressable>

        <View style={styles.valueCenter}>
          {editing && isActive && profile.heightUnit === 'cm' ? (
            <TextInput
              accessibilityLabel="Height in centimeters"
              autoFocus
              keyboardType="numeric"
              returnKeyType="done"
              value={draft}
              onChangeText={setDraft}
              onBlur={commitDraft}
              onSubmitEditing={commitDraft}
              style={styles.numericInput}
            />
          ) : (
            <Pressable
              disabled={!isActive || profile.heightUnit !== 'cm'}
              onPress={() => {
                setDraft(`${Math.round(profile.heightCm)}`);
                setEditing(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Height ${primary} ${unitLabel}`}
            >
              <Text style={[styles.bigValue, { color: inkColor }]}>
                {primary}
              </Text>
            </Pressable>
          )}
          <Text style={[styles.unitCaption, { color: mutedColor }]}>
            {unitLabel}
          </Text>
        </View>

        <Pressable
          onPress={() => stepHeight(profile.heightUnit === 'cm' ? 1 : 2.54)}
          disabled={!isActive || profile.heightCm >= HEIGHT_BOUNDS_CM.max}
          accessibilityRole="button"
          accessibilityLabel="Increase height"
          accessibilityState={{
            disabled: !isActive || profile.heightCm >= HEIGHT_BOUNDS_CM.max,
          }}
          style={({ pressed }) => [
            styles.stepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive || profile.heightCm >= HEIGHT_BOUNDS_CM.max) &&
              styles.disabledOpacity,
            pressed && isActive && styles.pressedScale,
          ]}
        >
          <PlusIcon color={inkColor} size={18} />
        </Pressable>
      </View>

      {errors.heightCm ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {errors.heightCm}
        </Text>
      ) : (
        <View style={styles.footerRow}>
          {isActive ? (
            <SquircleToggle
              mode="segmented"
              checked={profile.heightUnit === 'ft'}
              onToggle={() =>
                onChange({
                  heightUnit: profile.heightUnit === 'cm' ? 'ft' : 'cm',
                })
              }
              offLabel="cm"
              onLabel="ft"
              ariaLabel="Toggle height unit between centimeters and feet"
            />
          ) : (
            <View style={styles.togglePlaceholder} />
          )}
          <Text style={[styles.footerHint, { color: mutedColor }]}>
            {profile.heightUnit === 'cm'
              ? 'Tap value to type'
              : `${Math.round(profile.heightCm)} cm`}
          </Text>
        </View>
      )}

      <Pressable
        disabled={!isActive}
        onPress={() =>
          onChange({ leaderboardOptIn: !profile.leaderboardOptIn })
        }
        accessibilityRole="checkbox"
        accessibilityState={{
          checked: profile.leaderboardOptIn,
          disabled: !isActive,
        }}
        accessibilityLabel="Show my name and weekly workout count on the leaderboard"
        style={[styles.leaderboardOptInRow, !isActive && styles.disabledOpacity]}
      >
        <View
          style={[
            styles.optInCheckbox,
            profile.leaderboardOptIn && styles.optInCheckboxChecked,
          ]}
        >
          {profile.leaderboardOptIn ? (
            <CheckIcon color="#091317" size={12} />
          ) : null}
        </View>
        <Text style={[styles.optInText, { color: mutedColor }]}>
          Show my display name, profile photo if added, and weekly workout
          count. Workout details stay private.
        </Text>
      </Pressable>
    </View>
  );
}

export function WeightCard({ profile, errors, isActive, onChange }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const { primary, unitLabel } = formatWeightDisplay(
    profile.weightKg,
    profile.weightUnit
  );

  const stepWeight = (direction: -1 | 1) => {
    if (profile.weightUnit === 'kg') {
      const nextKg = clamp(
        Math.round((profile.weightKg + direction) * 10) / 10,
        WEIGHT_BOUNDS_KG.min,
        WEIGHT_BOUNDS_KG.max
      );
      onChange({ weightKg: nextKg });
    } else {
      const currentLbs = kgToLbs(profile.weightKg);
      const nextKg = clamp(
        lbsToKg(currentLbs + direction),
        WEIGHT_BOUNDS_KG.min,
        WEIGHT_BOUNDS_KG.max
      );
      onChange({ weightKg: nextKg });
    }
  };

  const commitDraft = () => {
    const parsed = Number.parseFloat(draft);
    if (!Number.isNaN(parsed)) {
      const nextKg =
        profile.weightUnit === 'kg'
          ? Math.round(parsed * 10) / 10
          : lbsToKg(parsed);
      onChange({ weightKg: nextKg });
    }
    setEditing(false);
  };

  const inkColor = isActive ? '#091317' : '#FFFFFF';
  const mutedColor = isActive ? 'rgba(9,19,23,0.72)' : 'rgba(255,255,255,0.58)';

  return (
    <View style={styles.cardRoot}>
      <View style={styles.headerBlock}>
        <Text style={[styles.kicker, { color: mutedColor }]}>
          02 · Body Metrics
        </Text>
        <Text style={[styles.cardTitle, { color: inkColor }]}>
          What&apos;s your current weight?
        </Text>
      </View>

      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => stepWeight(-1)}
          disabled={!isActive || profile.weightKg <= WEIGHT_BOUNDS_KG.min}
          accessibilityRole="button"
          accessibilityLabel="Decrease current weight"
          accessibilityState={{
            disabled: !isActive || profile.weightKg <= WEIGHT_BOUNDS_KG.min,
          }}
          style={({ pressed }) => [
            styles.stepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive || profile.weightKg <= WEIGHT_BOUNDS_KG.min) &&
              styles.disabledOpacity,
            pressed && isActive && styles.pressedScale,
          ]}
        >
          <MinusIcon color={inkColor} size={18} />
        </Pressable>

        <View style={styles.valueCenter}>
          {editing && isActive ? (
            <TextInput
              accessibilityLabel={`Weight in ${profile.weightUnit}`}
              autoFocus
              keyboardType="numeric"
              returnKeyType="done"
              value={draft}
              onChangeText={setDraft}
              onBlur={commitDraft}
              onSubmitEditing={commitDraft}
              style={styles.numericInput}
            />
          ) : (
            <Pressable
              disabled={!isActive}
              onPress={() => {
                setDraft(primary);
                setEditing(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Current weight ${primary} ${unitLabel}`}
            >
              <Text style={[styles.bigValue, { color: inkColor }]}>
                {primary}
              </Text>
            </Pressable>
          )}
          <Text style={[styles.unitCaption, { color: mutedColor }]}>
            {unitLabel}
          </Text>
        </View>

        <Pressable
          onPress={() => stepWeight(1)}
          disabled={!isActive || profile.weightKg >= WEIGHT_BOUNDS_KG.max}
          accessibilityRole="button"
          accessibilityLabel="Increase current weight"
          accessibilityState={{
            disabled: !isActive || profile.weightKg >= WEIGHT_BOUNDS_KG.max,
          }}
          style={({ pressed }) => [
            styles.stepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive || profile.weightKg >= WEIGHT_BOUNDS_KG.max) &&
              styles.disabledOpacity,
            pressed && isActive && styles.pressedScale,
          ]}
        >
          <PlusIcon color={inkColor} size={18} />
        </Pressable>
      </View>

      {errors.weightKg ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {errors.weightKg}
        </Text>
      ) : (
        <View style={styles.footerRow}>
          {isActive ? (
            <SquircleToggle
              mode="segmented"
              checked={profile.weightUnit === 'lbs'}
              onToggle={() =>
                onChange({
                  weightUnit: profile.weightUnit === 'kg' ? 'lbs' : 'kg',
                })
              }
              offLabel="kg"
              onLabel="lbs"
              ariaLabel="Toggle weight unit between kilograms and pounds"
            />
          ) : (
            <View style={styles.togglePlaceholder} />
          )}
          <Text style={[styles.footerHint, { color: mutedColor }]}>
            {profile.weightUnit === 'kg'
              ? `${kgToLbs(profile.weightKg)} lbs`
              : `${profile.weightKg} kg`}
          </Text>
        </View>
      )}
    </View>
  );
}

export function ActivityCard({ profile, isActive, onChange }: CardProps) {
  const currentIndex = ACTIVITY_OPTIONS.findIndex(
    (item) => item.id === profile.activityLevel
  );
  const current = getActivityOption(profile.activityLevel);

  const stepActivity = (delta: -1 | 1) => {
    const nextIndex = clamp(
      currentIndex + delta,
      0,
      ACTIVITY_OPTIONS.length - 1
    );
    onChange({ activityLevel: ACTIVITY_OPTIONS[nextIndex].id });
  };

  const inkColor = isActive ? '#091317' : '#FFFFFF';
  const mutedColor = isActive ? 'rgba(9,19,23,0.72)' : 'rgba(255,255,255,0.58)';

  return (
    <View style={styles.cardRoot}>
      <View style={styles.headerBlock}>
        <Text style={[styles.kicker, { color: mutedColor }]}>
          03 · Activity Level
        </Text>
        <Text style={[styles.cardTitle, { color: inkColor }]}>
          How active is your typical week?
        </Text>
      </View>

      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => stepActivity(-1)}
          disabled={!isActive || currentIndex <= 0}
          accessibilityRole="button"
          accessibilityLabel="Decrease activity level"
          accessibilityState={{ disabled: !isActive || currentIndex <= 0 }}
          style={({ pressed }) => [
            styles.compactStepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive || currentIndex <= 0) && styles.disabledOpacity,
            pressed && isActive && styles.pressedScale,
          ]}
        >
          <MinusIcon color={inkColor} size={16} />
        </Pressable>

        <View style={styles.valueCenter}>
          <Text style={[styles.activityTitle, { color: inkColor }]}>
            {current.shortLabel}
          </Text>
          <Text style={[styles.unitCaption, { color: mutedColor }]}>
            {current.sessionsText}
          </Text>
        </View>

        <Pressable
          onPress={() => stepActivity(1)}
          disabled={!isActive || currentIndex >= ACTIVITY_OPTIONS.length - 1}
          accessibilityRole="button"
          accessibilityLabel="Increase activity level"
          accessibilityState={{
            disabled: !isActive || currentIndex >= ACTIVITY_OPTIONS.length - 1,
          }}
          style={({ pressed }) => [
            styles.compactStepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive || currentIndex >= ACTIVITY_OPTIONS.length - 1) &&
              styles.disabledOpacity,
            pressed && isActive && styles.pressedScale,
          ]}
        >
          <PlusIcon color={inkColor} size={16} />
        </Pressable>
      </View>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Select activity level"
        style={styles.activityWrapRow}
      >
        {ACTIVITY_OPTIONS.map((option) => {
          const selected = option.id === profile.activityLevel;
          return (
            <Pressable
              key={option.id}
              disabled={!isActive}
              onPress={() => onChange({ activityLevel: option.id })}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: !isActive }}
              accessibilityLabel={option.shortLabel}
              style={[
                styles.activityChipBtn,
                selected
                  ? styles.chipSelected
                  : isActive
                    ? styles.chipUnselected
                    : styles.chipInactiveCard,
              ]}
            >
              <Text
                style={[
                  styles.chipLabel,
                  selected
                    ? styles.chipLabelSelected
                    : isActive
                      ? styles.chipLabelUnselected
                      : styles.chipLabelInactiveCard,
                ]}
              >
                {option.shortLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function TargetGoalCard({
  profile,
  errors,
  isActive,
  onChange,
}: CardProps) {
  const effectiveTargetKg =
    profile.goalType === 'maintain' ? profile.weightKg : profile.targetWeightKg;

  const { primary, unitLabel } = formatWeightDisplay(
    effectiveTargetKg,
    profile.weightUnit
  );

  const selectGoal = (goalType: GoalType) => {
    const suggestedTarget = getSuggestedTargetWeight(
      goalType,
      profile.weightKg,
      profile.targetWeightKg
    );
    onChange({ goalType, targetWeightKg: suggestedTarget });
  };

  const stepTarget = (direction: -1 | 1) => {
    if (profile.goalType === 'maintain') return;
    if (profile.weightUnit === 'kg') {
      const nextKg = clamp(
        Math.round((profile.targetWeightKg + direction) * 10) / 10,
        MIN_TARGET_WEIGHT_KG,
        WEIGHT_BOUNDS_KG.max
      );
      onChange({ targetWeightKg: nextKg });
    } else {
      const currentLbs = kgToLbs(profile.targetWeightKg);
      const nextKg = clamp(
        lbsToKg(currentLbs + direction),
        MIN_TARGET_WEIGHT_KG,
        WEIGHT_BOUNDS_KG.max
      );
      onChange({ targetWeightKg: nextKg });
    }
  };

  const inkColor = isActive ? '#091317' : '#FFFFFF';
  const mutedColor = isActive ? 'rgba(9,19,23,0.72)' : 'rgba(255,255,255,0.58)';

  const deltaKg = Math.round((effectiveTargetKg - profile.weightKg) * 10) / 10;
  const deltaDisplay =
    profile.weightUnit === 'kg'
      ? `${Math.abs(deltaKg)} kg`
      : `${kgToLbs(Math.abs(deltaKg))} lbs`;

  let deltaSubtext = `${unitLabel} · Holding current`;
  if (profile.goalType === 'cut') {
    deltaSubtext =
      deltaKg < 0
        ? `${unitLabel} · -${deltaDisplay} to lose`
        : `${unitLabel} · Must be below current`;
  } else if (profile.goalType === 'bulk') {
    deltaSubtext =
      deltaKg > 0
        ? `${unitLabel} · +${deltaDisplay} to gain`
        : `${unitLabel} · Must be above current`;
  } else if (profile.goalType === 'recomp') {
    deltaSubtext =
      deltaKg === 0
        ? `${unitLabel} · Lean recomp`
        : `${unitLabel} · ${deltaKg > 0 ? '+' : '-'}${deltaDisplay} recomp`;
  }

  const goalMeta = getGoalOption(profile.goalType);
  const isMaintain = profile.goalType === 'maintain';
  const showPaceSelector =
    profile.goalType === 'cut' || profile.goalType === 'bulk';

  return (
    <View style={styles.cardRoot}>
      <View style={styles.goalHeaderBlock}>
        <Text style={[styles.kicker, { color: mutedColor }]}>
          04 · Goal · {goalMeta.label}
        </Text>

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Fitness goal"
          style={styles.fourColRow}
        >
          {GOAL_OPTIONS.map((goal) => {
            const selected = goal.id === profile.goalType;
            return (
              <Pressable
                key={goal.id}
                disabled={!isActive}
                onPress={() => selectGoal(goal.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: !isActive }}
                accessibilityLabel={goal.label}
                style={[
                  styles.goalOptionBtn,
                  selected
                    ? styles.chipSelected
                    : isActive
                      ? styles.chipUnselected
                      : styles.chipInactiveCard,
                ]}
              >
                <Text
                  style={[
                    styles.chipLabel,
                    selected
                      ? styles.chipLabelSelected
                      : isActive
                        ? styles.chipLabelUnselected
                        : styles.chipLabelInactiveCard,
                  ]}
                >
                  {goal.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.stepperRow}>
        <Pressable
          onPress={() => stepTarget(-1)}
          disabled={
            !isActive ||
            isMaintain ||
            profile.targetWeightKg <= MIN_TARGET_WEIGHT_KG
          }
          accessibilityRole="button"
          accessibilityLabel="Decrease target weight"
          accessibilityState={{
            disabled:
              !isActive ||
              isMaintain ||
              profile.targetWeightKg <= MIN_TARGET_WEIGHT_KG,
          }}
          style={({ pressed }) => [
            styles.compactStepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive ||
              isMaintain ||
              profile.targetWeightKg <= MIN_TARGET_WEIGHT_KG) &&
              styles.disabledOpacity,
            pressed && isActive && !isMaintain && styles.pressedScale,
          ]}
        >
          <MinusIcon color={inkColor} size={16} />
        </Pressable>

        <View style={styles.valueCenter}>
          <Text style={[styles.goalBigValue, { color: inkColor }]}>
            {primary}
          </Text>
          <Text style={[styles.unitCaption, { color: mutedColor }]}>
            {deltaSubtext}
          </Text>
        </View>

        <Pressable
          onPress={() => stepTarget(1)}
          disabled={
            !isActive ||
            isMaintain ||
            profile.targetWeightKg >= WEIGHT_BOUNDS_KG.max
          }
          accessibilityRole="button"
          accessibilityLabel="Increase target weight"
          accessibilityState={{
            disabled:
              !isActive ||
              isMaintain ||
              profile.targetWeightKg >= WEIGHT_BOUNDS_KG.max,
          }}
          style={({ pressed }) => [
            styles.compactStepperBtn,
            isActive ? styles.stepperBtnActive : styles.stepperBtnInactive,
            (!isActive ||
              isMaintain ||
              profile.targetWeightKg >= WEIGHT_BOUNDS_KG.max) &&
              styles.disabledOpacity,
            pressed && isActive && !isMaintain && styles.pressedScale,
          ]}
        >
          <PlusIcon color={inkColor} size={16} />
        </Pressable>
      </View>

      {errors.targetWeightKg ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {errors.targetWeightKg}
        </Text>
      ) : (
        <View style={styles.goalFooterGroup}>
          {showPaceSelector ? (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={
                profile.goalType === 'bulk'
                  ? 'Weekly weight gain pace'
                  : 'Weekly weight loss pace'
              }
              style={styles.threeColRow}
            >
              {LOSS_PACE_OPTIONS.map((pace) => {
                const selected = pace.id === profile.lossPace;
                const paceLabel =
                  profile.goalType === 'bulk' ? pace.bulkLabel : pace.label;
                return (
                  <Pressable
                    key={pace.id}
                    disabled={!isActive}
                    onPress={() => onChange({ lossPace: pace.id })}
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: selected,
                      disabled: !isActive,
                    }}
                    accessibilityLabel={paceLabel}
                    style={[
                      styles.paceOptionBtn,
                      selected
                        ? styles.chipSelected
                        : isActive
                          ? styles.chipUnselected
                          : styles.chipInactiveCard,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipLabel,
                        selected
                          ? styles.chipLabelSelected
                          : isActive
                            ? styles.chipLabelUnselected
                            : styles.chipLabelInactiveCard,
                      ]}
                    >
                      {paceLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View
              style={[
                styles.goalNoteBox,
                isActive ? styles.chipUnselected : styles.chipInactiveCard,
              ]}
            >
              <Text
                style={[
                  styles.goalNoteText,
                  isActive
                    ? styles.chipLabelUnselected
                    : styles.chipLabelInactiveCard,
                ]}
              >
                {goalMeta.summary}
              </Text>
            </View>
          )}

          <View style={styles.footerRow}>
            {isActive ? (
              <SquircleToggle
                mode="binary"
                checked={profile.autoAdjustCalories}
                onToggle={() =>
                  onChange({
                    autoAdjustCalories: !profile.autoAdjustCalories,
                  })
                }
                onLabel="On"
                offLabel="Off"
                ariaLabel="Auto-adjust daily calorie target"
              />
            ) : (
              <View style={styles.togglePlaceholder} />
            )}
            <Text style={[styles.footerHint, { color: mutedColor }]}>
              Auto-pace calories
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function LeaderboardCard({
  profile,
  errors,
  isActive,
  showValidationAlert = false,
  onChange,
}: CardProps) {
  const [searchQuery, setSearchQuery] = useState(profile.gymName);
  const [cityQuery, setCityQuery] = useState(profile.gymLocation);
  const [searchFocused, setSearchFocused] = useState(false);
  const [matches, setMatches] = useState<LeaderboardGymOption[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [gymError, setGymError] = useState<string | undefined>();

  const inkColor = isActive ? '#091317' : '#FFFFFF';
  const mutedColor = isActive ? 'rgba(9,19,23,0.72)' : 'rgba(255,255,255,0.58)';
  const isGym = profile.leaderboardMode === 'gym';

  const trimmedQuery = searchQuery.trim();
  const hasExactMatch = matches.some(
    (g) => g.name.toLowerCase() === trimmedQuery.toLowerCase()
  );
  const isSelectedGymQuery =
    Boolean(profile.gymId) &&
    trimmedQuery.toLowerCase() === profile.gymName.toLowerCase();

  useEffect(() => {
    if (profile.gymId) {
      setSearchQuery(profile.gymName);
      setCityQuery(profile.gymLocation);
    }
  }, [profile.gymId, profile.gymName, profile.gymLocation]);

  useEffect(() => {
    if (
      !isActive ||
      !isGym ||
      trimmedQuery.length < 2 ||
      (profile.gymId &&
        trimmedQuery.toLowerCase() === profile.gymName.toLowerCase())
    ) {
      setMatches([]);
      setIsSearching(false);
      setGymError(undefined);
      return;
    }

    let cancelled = false;
    setMatches([]);
    setIsSearching(true);
    setGymError(undefined);
    const timer = setTimeout(() => {
      void searchLeaderboardGyms(trimmedQuery)
        .then((gyms) => {
          if (!cancelled) setMatches(gyms);
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setGymError(
              error instanceof Error
                ? error.message
                : 'Gym search is unavailable. Please try again.'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    isActive,
    isGym,
    profile.gymId,
    profile.gymName,
    trimmedQuery,
  ]);

  const selectGym = (gym: LeaderboardGymOption) => {
    setSearchQuery(gym.name);
    setCityQuery(gym.city);
    setGymError(undefined);
    onChange({
      leaderboardMode: 'gym',
      gymId: gym.id,
      gymName: gym.name,
      gymLocation: gym.city,
    });
  };

  const handleCreateGym = async () => {
    setGymError(undefined);
    setIsCreating(true);
    try {
      const gym = await createLeaderboardGym(trimmedQuery, cityQuery);
      selectGym(gym);
    } catch (error) {
      setGymError(
        error instanceof Error
          ? error.message
          : 'We could not add that gym. Please try again.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const selectMode = (mode: LeaderboardMode) => {
    onChange({ leaderboardMode: mode });
  };

  return (
    <View style={styles.cardRoot}>
      <View style={styles.goalHeaderBlock}>
        <Text style={[styles.kicker, { color: mutedColor }]}>
          05 · Leaderboard
        </Text>
        <Text style={[styles.leaderboardTitle, { color: inkColor }]}>
          Choose your leaderboard
        </Text>

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Leaderboard arena"
          style={styles.twoColRow}
        >
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'gym', label: 'Gym' },
            ] as const
          ).map((mode) => {
            const selected = profile.leaderboardMode === mode.id;
            return (
              <Pressable
                key={mode.id}
                disabled={!isActive}
                onPress={() => selectMode(mode.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: !isActive }}
                accessibilityLabel={`${mode.label} leaderboard`}
                style={[
                  styles.modeOptionBtn,
                  selected
                    ? styles.chipSelected
                    : isActive
                      ? styles.chipUnselected
                      : styles.chipInactiveCard,
                ]}
              >
                <Text
                  style={[
                    styles.modeOptionLabel,
                    selected
                      ? styles.chipLabelSelected
                      : isActive
                        ? styles.chipLabelUnselected
                        : styles.chipLabelInactiveCard,
                  ]}
                >
                  {mode.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isGym ? (
        <View style={styles.gymSearchGroup}>
          <View
            style={[
              styles.searchBarRow,
              isActive ? styles.searchBarActive : styles.searchBarInactive,
              isActive && searchFocused && styles.searchBarFocused,
            ]}
          >
            <SearchIcon
              color={isActive ? 'rgba(9,19,23,0.72)' : 'rgba(255,255,255,0.55)'}
              size={14}
            />
            <TextInput
              accessibilityLabel="Search gym"
              placeholder="Search your gym..."
              placeholderTextColor={
                isActive ? 'rgba(9,19,23,0.55)' : 'rgba(255,255,255,0.45)'
              }
              value={searchQuery}
              onChangeText={(value) => {
                setSearchQuery(value);
                setGymError(undefined);
                if (profile.gymId) {
                  onChange({ gymId: null, gymName: '', gymLocation: '' });
                }
              }}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.searchInput, { color: inkColor }]}
            />
            {trimmedQuery.length > 0 && isActive ? (
              <Pressable
                onPress={() => {
                  setSearchQuery('');
                  setMatches([]);
                  if (profile.gymId) {
                    onChange({ gymId: null, gymName: '', gymLocation: '' });
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel="Clear gym search"
                style={styles.clearSearchBtn}
              >
                <Text style={styles.clearSearchText}>Clear</Text>
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.gymResultsScroll}
            contentContainerStyle={styles.gymResultsList}
          >
            {matches.map((gym) => {
              const selected = profile.gymId === gym.id;
              return (
                <Pressable
                  key={gym.id}
                  disabled={!isActive}
                  onPress={() => selectGym(gym)}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: !isActive }}
                  accessibilityLabel={`Select ${gym.name}, ${gym.city}`}
                  style={[
                    styles.gymRowBtn,
                    selected
                      ? styles.chipSelected
                      : isActive
                        ? styles.chipUnselected
                        : styles.chipInactiveCard,
                  ]}
                >
                  <View style={styles.gymRowText}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.gymRowName,
                        selected
                          ? styles.chipLabelSelected
                          : isActive
                            ? styles.chipLabelUnselected
                            : styles.chipLabelInactiveCard,
                      ]}
                    >
                      {gym.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.gymRowMeta,
                        selected
                          ? styles.gymRowMetaSelected
                          : isActive
                            ? styles.gymRowMetaActive
                            : styles.gymRowMetaInactive,
                      ]}
                    >
                      {gym.city}
                    </Text>
                  </View>
                  {selected ? <CheckIcon color="#00B4D8" size={12} /> : null}
                </Pressable>
              );
            })}
            {isSearching ? (
              <ActivityIndicator color={isActive ? '#00B4D8' : '#FFFFFF'} />
            ) : null}
          </ScrollView>

          {isActive &&
          trimmedQuery.length >= 2 &&
          !hasExactMatch &&
          !isSelectedGymQuery &&
          !isSearching ? (
            <View style={styles.createGymGroup}>
              <TextInput
                accessibilityLabel="Gym city"
                placeholder="City"
                placeholderTextColor={
                  isActive ? 'rgba(9,19,23,0.55)' : 'rgba(255,255,255,0.45)'
                }
                value={cityQuery}
                onChangeText={setCityQuery}
                autoCorrect={false}
                returnKeyType="done"
                style={[styles.searchInput, styles.cityInput, { color: inkColor }]}
              />
              <Pressable
                disabled={isCreating || cityQuery.trim().length < 2}
                onPress={() => void handleCreateGym()}
                accessibilityRole="button"
                accessibilityLabel={`Add ${trimmedQuery} in ${cityQuery}`}
                style={[
                  styles.createGymButton,
                  (isCreating || cityQuery.trim().length < 2) &&
                    styles.disabledCreateGymButton,
                ]}
              >
                {isCreating ? (
                  <ActivityIndicator color="#091317" size="small" />
                ) : (
                  <Text style={styles.createGymButtonText}>Add gym</Text>
                )}
              </Pressable>
            </View>
          ) : null}

          {gymError ? (
            <Text accessibilityRole="alert" style={styles.gymErrorText}>
              {gymError}
            </Text>
          ) : null}
          {showValidationAlert && errors.gymName ? (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {errors.gymName}
            </Text>
          ) : (
            <Text
              numberOfLines={1}
              style={[styles.leaderboardFootHint, { color: mutedColor }]}
            >
              {profile.gymName
                ? `Selected: ${profile.gymName}`
                : 'Tap a gym above to join'}
            </Text>
          )}
        </View>
      ) : (
        <View style={styles.homeLeagueWrap}>
          <View
            style={[
              styles.homeLeagueBox,
              isActive ? styles.homeBoxActive : styles.chipInactiveCard,
            ]}
          >
            <Text
              style={[
                styles.homeLeagueTitle,
                isActive ? styles.chipLabelUnselected : styles.chipLabelInactiveCard,
              ]}
            >
              Home Training League
            </Text>
            <Text
              style={[
                styles.homeLeagueBody,
                isActive ? styles.homeBodyActive : styles.chipLabelInactiveCard,
              ]}
            >
              Compete on daily streaks, bodyweight targets, and consistency from
              home.
            </Text>
          </View>

          <Text style={[styles.leaderboardFootHint, { color: mutedColor }]}>
            Switch to Gym to search local gym boards
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cardRoot: {
    flex: 1,
    justifyContent: 'space-between',
  },
  headerBlock: {
    gap: 6,
  },
  goalHeaderBlock: {
    gap: 8,
  },
  kicker: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  cardTitle: {
    fontFamily: FONT_DISPLAY,
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 8,
  },
  stepperBtn: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactStepperBtn: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnActive: {
    backgroundColor: '#90E0EF',
  },
  stepperBtnInactive: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  disabledOpacity: {
    opacity: 0.36,
  },
  pressedScale: {
    transform: [{ scale: 0.95 }],
  },
  valueCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigValue: {
    fontFamily: FONT_DISPLAY,
    fontSize: 44,
    lineHeight: 48,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  goalBigValue: {
    fontFamily: FONT_DISPLAY,
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  activityTitle: {
    fontFamily: FONT_DISPLAY,
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '700',
    textAlign: 'center',
  },
  numericInput: {
    width: 96,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: 'center',
    fontFamily: FONT_DISPLAY,
    fontSize: 36,
    fontWeight: '700',
    color: '#091317',
    fontVariant: ['tabular-nums'],
  },
  unitCaption: {
    marginTop: 4,
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  footerHint: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'right',
  },
  togglePlaceholder: {
    width: 112,
    height: 48,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  errorText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
    color: '#7F1D1D',
  },
  activityWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
  activityChipBtn: {
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fourColRow: {
    flexDirection: 'row',
    gap: 4,
  },
  goalOptionBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threeColRow: {
    flexDirection: 'row',
    gap: 6,
  },
  paceOptionBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalFooterGroup: {
    gap: 8,
  },
  goalNoteBox: {
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalNoteText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  chipSelected: {
    backgroundColor: '#091317',
  },
  chipUnselected: {
    backgroundColor: 'rgba(144,224,239,0.85)',
  },
  chipInactiveCard: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  chipLabel: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  chipLabelSelected: {
    color: '#00B4D8',
  },
  chipLabelUnselected: {
    color: 'rgba(9,19,23,0.88)',
  },
  chipLabelInactiveCard: {
    color: 'rgba(255,255,255,0.65)',
  },
  leaderboardTitle: {
    fontFamily: FONT_DISPLAY,
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '700',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeOptionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  modeOptionLabel: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '700',
  },
  gymSearchGroup: {
    flex: 1,
    marginTop: 8,
    gap: 6,
    justifyContent: 'space-between',
  },
  searchBarRow: {
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBarFocused: {
    borderColor: '#091317',
  },
  searchBarActive: {
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  searchBarInactive: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  searchInput: {
    flex: 1,
    height: 36,
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: 0,
  },
  clearSearchBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  clearSearchText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '700',
    color: '#091317',
  },
  gymResultsScroll: {
    maxHeight: 124,
  },
  gymResultsList: {
    gap: 5,
  },
  createGymGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cityInput: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.45)',
    paddingHorizontal: 10,
  },
  createGymButton: {
    minHeight: 38,
    minWidth: 80,
    borderRadius: 12,
    backgroundColor: '#00B4D8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  disabledCreateGymButton: {
    opacity: 0.5,
  },
  createGymButtonText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
    color: '#091317',
  },
  gymErrorText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    color: '#A61B1B',
  },
  gymRowBtn: {
    minHeight: 38,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gymRowText: {
    flex: 1,
  },
  gymRowName: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
  },
  gymRowMeta: {
    fontFamily: FONT_SANS,
    fontSize: 10,
    fontWeight: '500',
  },
  gymRowMetaSelected: {
    color: 'rgba(0,180,216,0.78)',
  },
  gymRowMetaActive: {
    color: 'rgba(9,19,23,0.68)',
  },
  gymRowMetaInactive: {
    color: 'rgba(255,255,255,0.48)',
  },
  leaderboardFootHint: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  homeLeagueWrap: {
    flex: 1,
    marginTop: 10,
    justifyContent: 'space-between',
    gap: 8,
  },
  homeLeagueBox: {
    flex: 1,
    borderRadius: 18,
    padding: 14,
    justifyContent: 'center',
    gap: 6,
  },
  homeBoxActive: {
    backgroundColor: 'rgba(144,224,239,0.72)',
  },
  homeLeagueTitle: {
    fontFamily: FONT_DISPLAY,
    fontSize: 16,
    fontWeight: '700',
  },
  homeLeagueBody: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  homeBodyActive: {
    color: 'rgba(9,19,23,0.78)',
  },
  leaderboardOptInRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginTop: 6,
  },
  optInCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(9,19,23,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optInCheckboxChecked: {
    backgroundColor: '#00B4D8',
    borderColor: '#00B4D8',
  },
  optInText: {
    flex: 1,
    fontFamily: FONT_SANS,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
  },
});
