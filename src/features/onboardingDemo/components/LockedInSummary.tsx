import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../../theme/tokens';
import {
  FitnessPlan,
  OnboardingProfile,
  formatHeightDisplay,
  formatWeightDisplay,
  getActivityOption,
  getGoalOption,
  getLossPaceOption,
} from '../utils/fitness';
import { ArrowIcon, CheckIcon } from './RnIcons';

interface LockedInSummaryProps {
  profile: OnboardingProfile;
  plan: FitnessPlan;
  onEdit: () => void;
  onSave: () => void;
  isSaving: boolean;
  saveError?: string;
}

export function LockedInSummary({
  profile,
  plan,
  onEdit,
  onSave,
  isSaving,
  saveError,
}: LockedInSummaryProps) {
  const { width } = useWindowDimensions();
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const isWide = width >= 960;
  const summarySurface = isDark ? '#151A1E' : '#F8FAFC';
  const summaryBorder = isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB';
  const cyanTextColor = isDark ? '#00B4D8' : '#007A93';
  const editBorder = isDark ? 'rgba(255,255,255,0.15)' : '#E5E7EB';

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
          <Text style={[styles.statusText, { color: tokens.textSecondary }]}>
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
              {
                backgroundColor: isDark ? '#1A2024' : '#F8FAFC',
                borderColor: editBorder,
              },
              pressed && {
                backgroundColor: isDark ? '#21282E' : '#EEF2F5',
              },
            ]}
          >
            <ArrowIcon direction="left" color={tokens.textPrimary} size={13} />
            <Text style={[styles.editBtnText, { color: tokens.textPrimary }]}>
              Edit cards
            </Text>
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

      <Text
        accessibilityRole="header"
        style={[styles.headline, { color: tokens.textPrimary }]}
      >
        Your plan is locked in
      </Text>
      {saveError ? (
        <Text
          accessibilityRole="alert"
          style={[styles.saveError, { color: isDark ? '#FF7A7A' : '#B42318' }]}
        >
          {saveError}
        </Text>
      ) : null}

      <View style={[styles.grid, isWide && styles.gridWide]}>
        <LinearGradient
          colors={['#00B4D8', '#26C2D6', '#53CDDB']}
          start={{ x: 0.08, y: 0 }}
          end={{ x: 0.94, y: 1 }}
          style={[styles.cyanCard, isWide && styles.halfCol]}
        >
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
              <Text style={[styles.macroLabel, styles.proteinTint]}>Protein</Text>
              <Text style={[styles.macroValue, styles.proteinTint]}>{plan.proteinGrams}g</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={[styles.macroLabel, styles.carbsTint]}>Carbs</Text>
              <Text style={[styles.macroValue, styles.carbsTint]}>{plan.carbsGrams}g</Text>
            </View>
            <View style={styles.macroCell}>
              <Text style={[styles.macroLabel, styles.fatsTint]}>Fats</Text>
              <Text style={[styles.macroValue, styles.fatsTint]}>{plan.fatGrams}g</Text>
            </View>
          </View>
        </LinearGradient>

        <View
          style={[
            styles.darkCard,
            isWide && styles.halfCol,
            { backgroundColor: summarySurface, borderColor: summaryBorder },
          ]}
        >
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>
                Starting → Target
              </Text>
              <Text style={[styles.statValLg, { color: tokens.textPrimary }]}>
                {currentWeight.primary} → {targetWeight.primary}{' '}
                <Text style={[styles.statUnit, { color: tokens.textSecondary }]}>
                  {currentWeight.unitLabel}
                </Text>
              </Text>
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>
                Est. Timeline
              </Text>
              <Text style={[styles.statValLg, { color: cyanTextColor }]}>
                {timelineText}
              </Text>
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>
                Height · BMI
              </Text>
              <Text style={[styles.statValMd, { color: tokens.textPrimary }]}>
                {profile.heightUnit === 'cm'
                  ? `${heightDisplay.primary} cm`
                  : heightDisplay.primary}{' '}
                · {plan.bmi}
              </Text>
            </View>

            <View style={styles.statBox}>
              <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>
                Activity
              </Text>
              <Text style={[styles.statValMd, { color: tokens.textPrimary }]}>
                {activity.shortLabel}
              </Text>
            </View>
          </View>

          <View style={[styles.metaFooter, { borderTopColor: summaryBorder }]}>
            <View style={styles.metaLine}>
              <Text style={[styles.metaKey, { color: tokens.textSecondary }]}>
                Goal &amp; Pace
              </Text>
              <Text style={[styles.metaVal, { color: tokens.textPrimary }]}>
                {goal.label} · {paceSummary}
              </Text>
            </View>
            <View style={styles.metaLine}>
              <Text style={[styles.metaKey, { color: tokens.textSecondary }]}>
                Auto-pace adjustment
              </Text>
              <Text style={[styles.metaVal, { color: tokens.textPrimary }]}>
                {profile.autoAdjustCalories ? 'Enabled' : 'Manual'}
              </Text>
            </View>
          </View>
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
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    fontSize: 32,
    lineHeight: 36,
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
    shadowColor: '#00B4D8',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 28,
    elevation: 10,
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
  proteinTint: {
    color: '#091317',
  },
  carbsTint: {
    color: '#92400E',
  },
  fatsTint: {
    color: '#9F1239',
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
});
