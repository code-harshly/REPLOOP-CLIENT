import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  FitnessPlan,
  LeaderboardMode,
  OnboardingProfile,
  formatHeightDisplay,
  formatWeightDisplay,
  getActivityOption,
  getGoalOption,
  getLeaderboardPreview,
  getLossPaceOption,
} from '../utils/fitness';
import { ArrowIcon, CheckIcon } from './RnIcons';

interface LockedInSummaryProps {
  profile: OnboardingProfile;
  plan: FitnessPlan;
  onUpdateProfile: (patch: Partial<OnboardingProfile>) => void;
  onEdit: () => void;
  onSave: () => void;
  isSaving: boolean;
  saveError?: string;
}

export function LockedInSummary({
  profile,
  plan,
  onUpdateProfile,
  onEdit,
  onSave,
  isSaving,
  saveError,
}: LockedInSummaryProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const standings = getLeaderboardPreview(profile);

  const heightDisplay = formatHeightDisplay(
    profile.heightCm,
    profile.heightUnit
  );
  const currentWeight = formatWeightDisplay(
    profile.weightKg,
    profile.weightUnit
  );
  const effectiveTargetKg =
    profile.goalType === 'maintain' ? profile.weightKg : profile.targetWeightKg;
  const targetWeight = formatWeightDisplay(
    effectiveTargetKg,
    profile.weightUnit
  );
  const activity = getActivityOption(profile.activityLevel);
  const goal = getGoalOption(profile.goalType);
  const pace = getLossPaceOption(profile.lossPace);

  const deltaDescription =
    plan.dailyDelta === 0
      ? `Maintenance calories (${plan.tdee.toLocaleString()} kcal TDEE)`
      : plan.dailyDelta < 0
        ? `${Math.abs(plan.dailyDelta)} kcal daily deficit from ${plan.tdee.toLocaleString()} kcal maintenance`
        : `+${plan.dailyDelta} kcal daily surplus above ${plan.tdee.toLocaleString()} kcal maintenance`;

  const paceSummary =
    profile.goalType === 'cut'
      ? pace.summary
      : profile.goalType === 'bulk'
        ? pace.bulkSummary
        : goal.summary;

  const timelineText =
    profile.goalType === 'maintain'
      ? 'Ongoing'
      : profile.goalType === 'recomp'
        ? '~12 week block'
        : `~${plan.estimatedWeeks} weeks`;

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel="Locked in fitness plan"
      style={styles.root}
    >
      <View style={styles.topRow}>
        <View style={styles.statusRow}>
          <View style={styles.checkBadge}>
            <CheckIcon color="#091317" size={14} />
          </View>
          <Text style={styles.statusText}>
            Plan locked in · {goal.blueprintTitle}
          </Text>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel="Edit cards"
            style={({ pressed }) => [
              styles.editBtn,
              pressed && styles.editBtnPressed,
            ]}
          >
            <ArrowIcon direction="left" color="#FFFFFF" size={13} />
            <Text style={styles.editBtnText}>Edit cards</Text>
          </Pressable>

          <Pressable
            onPress={onSave}
            disabled={isSaving}
            accessibilityRole="button"
            accessibilityLabel="Save and return to Home"
            accessibilityState={{ disabled: isSaving }}
            style={({ pressed }) => [
              styles.saveBtn,
              isSaving && styles.saveBtnDisabled,
              pressed && styles.saveBtnPressed,
            ]}
          >
            <CheckIcon color="#091317" size={13} />
            <Text style={styles.saveBtnText}>
              {isSaving ? 'Saving…' : 'Save'}
            </Text>
          </Pressable>
        </View>
      </View>

      <Text accessibilityRole="header" style={styles.headline}>
        Your daily {goal.label.toLowerCase()} blueprint is locked in
      </Text>
      {saveError ? (
        <Text accessibilityRole="alert" style={styles.saveError}>
          {saveError}
        </Text>
      ) : null}

      <View style={[styles.grid, isWide && styles.gridWide]}>
        <View style={[styles.cyanCard, isWide && styles.halfCol]}>
          <View>
            <Text style={styles.cyanLabel}>Daily Calorie Target</Text>
            <View style={styles.calorieRow}>
              <Text style={styles.calorieNumber}>
                {plan.dailyCalories.toLocaleString()}
              </Text>
              <Text style={styles.calorieUnit}>kcal / day</Text>
            </View>
            <Text style={styles.deltaText}>{deltaDescription}</Text>
          </View>

          <View style={styles.macroGrid}>
            <View style={styles.macroCell}>
              <Text style={styles.macroLabel}>Protein</Text>
              <Text style={styles.macroValue}>{plan.proteinGrams}g</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={styles.macroLabel}>Carbs</Text>
              <Text style={styles.macroValue}>{plan.carbsGrams}g</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={styles.macroLabel}>Fats</Text>
              <Text style={styles.macroValue}>{plan.fatGrams}g</Text>
            </View>
          </View>
        </View>

        <View style={[styles.darkCard, isWide && styles.halfCol]}>
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Starting → Target</Text>
              <Text style={styles.statValLg}>
                {currentWeight.primary} → {targetWeight.primary}{' '}
                <Text style={styles.statUnit}>{currentWeight.unitLabel}</Text>
              </Text>
            </View>

            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Est. Timeline</Text>
              <Text style={[styles.statValLg, styles.cyanAccent]}>
                {timelineText}
              </Text>
            </View>

            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Height · BMI</Text>
              <Text style={styles.statValMd}>
                {profile.heightUnit === 'cm'
                  ? `${heightDisplay.primary} cm`
                  : heightDisplay.primary}{' '}
                · {plan.bmi}
              </Text>
            </View>

            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Activity</Text>
              <Text style={styles.statValMd}>{activity.shortLabel}</Text>
            </View>
          </View>

          <View style={styles.metaFooter}>
            <View style={styles.metaLine}>
              <Text style={styles.metaKey}>Goal &amp; Pace</Text>
              <Text style={styles.metaVal}>
                {goal.label} · {paceSummary}
              </Text>
            </View>
            <View style={styles.metaLine}>
              <Text style={styles.metaKey}>Auto-pace adjustment</Text>
              <Text style={styles.metaVal}>
                {profile.autoAdjustCalories ? 'Enabled' : 'Manual'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View
        accessibilityLabel="Leaderboard selection"
        style={styles.leaderboardCard}
      >
        <View style={styles.leaderboardHeader}>
          <View style={styles.leaderboardTitleGroup}>
            <Text style={styles.leaderboardKicker}>Leaderboard Arena</Text>
            <Text style={styles.leaderboardTitle}>
              {profile.leaderboardMode === 'gym'
                ? profile.gymName
                  ? `${profile.gymName}${profile.gymLocation ? ` · ${profile.gymLocation}` : ''}`
                  : 'Search and pick your gym'
                : 'Home Training League'}
            </Text>
          </View>

          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Summary leaderboard mode"
            style={styles.modeSwitchRow}
          >
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'gym', label: 'Gym' },
              ] as const
            ).map((mode: { id: LeaderboardMode; label: string }) => {
              const selected = profile.leaderboardMode === mode.id;
              const disabled = mode.id === 'gym' && !profile.gymId;
              return (
                <Pressable
                  key={mode.id}
                  onPress={() => onUpdateProfile({ leaderboardMode: mode.id })}
                  disabled={disabled}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled }}
                  accessibilityLabel={`Switch to ${mode.label} leaderboard`}
                  style={[
                    styles.modePillBtn,
                    selected
                      ? styles.modePillBtnSelected
                      : styles.modePillBtnIdle,
                    disabled && styles.disabledModePill,
                  ]}
                >
                  <Text
                    style={[
                      styles.modePillText,
                      selected
                        ? styles.modePillTextSelected
                        : styles.modePillTextIdle,
                    ]}
                  >
                    {mode.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {profile.leaderboardMode === 'gym' ? (
          <Text style={styles.selectedGymText}>
            {profile.gymName}
            {profile.gymLocation ? ` · ${profile.gymLocation}` : ''}
            {' · Edit cards to change'}
          </Text>
        ) : null}
        <Text style={styles.selectedGymText}>
          Leaderboard sharing: {profile.leaderboardOptIn ? 'On' : 'Off'}
        </Text>

        <View style={styles.standingsList}>
          {standings.map((entry) => (
            <View
              key={`${entry.rank}-${entry.name}`}
              style={[
                styles.standingRow,
                entry.isUser && styles.standingRowUser,
              ]}
            >
              <View style={styles.standingLeft}>
                <Text
                  style={[
                    styles.standingRank,
                    entry.isUser && styles.cyanAccent,
                  ]}
                >
                  #{entry.rank}
                </Text>
                <Text style={styles.standingName}>{entry.name}</Text>
              </View>
              <Text style={styles.standingStats}>
                {entry.streakDays}d streak · {entry.points.toLocaleString()} pts
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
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
  root: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  topRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  checkBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#00B4D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.75)',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: '#1A2024',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  editBtnPressed: {
    backgroundColor: '#21282E',
  },
  editBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  saveBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 16,
    backgroundColor: '#00B4D8',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  saveBtnPressed: {
    opacity: 0.78,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '700',
    color: '#091317',
  },
  saveError: {
    marginTop: 10,
    fontFamily: FONT_SANS,
    fontSize: 14,
    color: '#FF7A7A',
  },
  headline: {
    marginTop: 24,
    maxWidth: 560,
    fontFamily: FONT_DISPLAY,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  grid: {
    marginTop: 28,
    gap: 20,
    flexDirection: 'column',
  },
  gridWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  halfCol: {
    flex: 1,
  },
  cyanCard: {
    justifyContent: 'space-between',
    borderRadius: 32,
    backgroundColor: '#00B4D8',
    padding: 28,
  },
  cyanLabel: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(9,19,23,0.72)',
  },
  calorieRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flexWrap: 'wrap',
  },
  calorieNumber: {
    fontFamily: FONT_DISPLAY,
    fontSize: 54,
    lineHeight: 58,
    fontWeight: '700',
    color: '#091317',
    fontVariant: ['tabular-nums'],
  },
  calorieUnit: {
    fontFamily: FONT_SANS,
    fontSize: 18,
    fontWeight: '600',
    color: 'rgba(9,19,23,0.75)',
  },
  deltaText: {
    marginTop: 12,
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(9,19,23,0.82)',
  },
  macroGrid: {
    marginTop: 28,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(9,19,23,0.16)',
    flexDirection: 'row',
    gap: 12,
  },
  macroCell: {
    flex: 1,
  },
  macroLabel: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(9,19,23,0.68)',
  },
  macroValue: {
    marginTop: 2,
    fontFamily: FONT_DISPLAY,
    fontSize: 20,
    fontWeight: '700',
    color: '#091317',
    fontVariant: ['tabular-nums'],
  },
  darkCard: {
    justifyContent: 'space-between',
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#151A1E',
    padding: 28,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 22,
    columnGap: 16,
  },
  statBox: {
    width: '46%',
  },
  statLabel: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.55)',
  },
  statValLg: {
    marginTop: 6,
    fontFamily: FONT_DISPLAY,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  statValMd: {
    marginTop: 6,
    fontFamily: FONT_DISPLAY,
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  statUnit: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.6)',
  },
  cyanAccent: {
    color: '#00B4D8',
  },
  metaFooter: {
    marginTop: 28,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    gap: 8,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  metaKey: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    color: 'rgba(255,255,255,0.68)',
  },
  metaVal: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'right',
    flexShrink: 1,
  },
  leaderboardCard: {
    marginTop: 20,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#151A1E',
    padding: 28,
    gap: 18,
  },
  leaderboardHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  leaderboardTitleGroup: {
    flex: 1,
    minWidth: 200,
    gap: 4,
  },
  leaderboardKicker: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.55)',
  },
  leaderboardTitle: {
    fontFamily: FONT_DISPLAY,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#0D1114',
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modePillBtn: {
    minHeight: 40,
    minWidth: 82,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  modePillBtnSelected: {
    backgroundColor: '#00B4D8',
  },
  modePillBtnIdle: {
    backgroundColor: 'transparent',
  },
  modePillText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '700',
  },
  modePillTextSelected: {
    color: '#091317',
  },
  modePillTextIdle: {
    color: 'rgba(255,255,255,0.72)',
  },
  disabledModePill: {
    opacity: 0.45,
  },
  selectedGymText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.7)',
  },
  standingsList: {
    gap: 8,
  },
  standingRow: {
    minHeight: 44,
    borderRadius: 14,
    backgroundColor: '#1A2024',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  standingRowUser: {
    borderWidth: 1,
    borderColor: 'rgba(0,180,216,0.45)',
    backgroundColor: 'rgba(0,180,216,0.1)',
  },
  standingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  standingRank: {
    fontFamily: FONT_DISPLAY,
    fontSize: 14,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.62)',
    fontVariant: ['tabular-nums'],
  },
  standingName: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  standingStats: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.68)',
    fontVariant: ['tabular-nums'],
  },
});
