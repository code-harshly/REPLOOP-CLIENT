import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Check,
  Sprout,
  Flame,
  Trophy,
  Ruler,
  Weight,
  Target,
  Activity,
  UtensilsCrossed,
  Dumbbell,
  Pencil,
} from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card, Screen, SectionHeader } from '../../components/ui/BasicComponents';
import type { FitnessLevel } from './types';
import type { BodyMetricsResult } from './BodyMetricsScreen';

export interface ReviewSummary {
  fitnessLevel: FitnessLevel;
  metrics: BodyMetricsResult;
  /** Height/weight already formatted in the user's chosen units. */
  heightLabel: string;
  weightLabel: string;
  /** True when the value was never explicitly adjusted (signup placeholder). */
  heightEstimate: boolean;
  weightEstimate: boolean;
  goalLabel: string;
  activityLabel: string;
  starterPlan: string;
  targets: { kcal: number; protein: number; carbs: number; fat: number } | null;
}

interface Props {
  summary: ReviewSummary;
  /** Jump back to step 1 (level) or 2 (metrics). */
  onEdit: (step: 1 | 2) => void;
  onBack: () => void;
  onComplete: () => void;
  continueLabel?: string;
  submitting?: boolean;
  submitError?: string | null;
}

const LEVEL_META: Record<FitnessLevel, { label: string; Icon: typeof Sprout }> = {
  beginner: { label: 'Beginner', Icon: Sprout },
  intermediate: { label: 'Intermediate', Icon: Flame },
  advanced: { label: 'Advanced', Icon: Trophy },
};

export const ReviewScreen: React.FC<Props> = ({
  summary,
  onEdit,
  onBack,
  onComplete,
  continueLabel = 'Complete Profile',
  submitting = false,
  submitError = null,
}) => {
  const { tokens } = useTheme();
  const LevelIcon = LEVEL_META[summary.fitnessLevel].Icon;

  // Entrance: rows cascade in; success check pops. Core Animated only.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 350, useNativeDriver: true }).start();
  }, [enter]);
  const rowStyle = (i: number) => ({
    opacity: enter,
    transform: [
      {
        translateY: enter.interpolate({
          inputRange: [0, 1],
          outputRange: [12 * (i + 1), 0],
        }),
      },
    ],
  });

  const rows: {
    key: string;
    Icon: typeof Ruler;
    label: string;
    value: string;
    estimate: boolean;
    editStep: 1 | 2;
  }[] = [
    { key: 'level', Icon: LevelIcon, label: 'Fitness level', value: LEVEL_META[summary.fitnessLevel].label, estimate: false, editStep: 1 },
    { key: 'height', Icon: Ruler, label: 'Height', value: summary.heightLabel, estimate: summary.heightEstimate, editStep: 2 },
    { key: 'weight', Icon: Weight, label: 'Weight', value: summary.weightLabel, estimate: summary.weightEstimate, editStep: 2 },
    { key: 'goal', Icon: Target, label: 'Primary goal', value: summary.goalLabel, estimate: false, editStep: 2 },
    { key: 'activity', Icon: Activity, label: 'Activity', value: summary.activityLabel, estimate: false, editStep: 2 },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <Screen>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <SectionHeader title="Your plan is ready" subtitle="Review everything before we build your profile." />
          <Pressable onPress={onBack} style={styles.backLink}>
            <Text style={[styles.backText, { color: tokens.textSecondary }]}>‹ Back to metrics</Text>
          </Pressable>

          {rows.map((row, i) => {
            const Icon = row.Icon;
            return (
              <Animated.View key={row.key} style={rowStyle(i)}>
                <Card style={[styles.row, { borderColor: tokens.border }]}>
                  <View
                    style={[
                      styles.rowIcon,
                      { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                    ]}
                  >
                    <Icon size={16} color={tokens.accent} />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.rowLabel, { color: tokens.textSecondary }]}>{row.label}</Text>
                    <Text style={[styles.rowValue, { color: tokens.textPrimary }]}>
                      {row.value}
                      {row.estimate && (
                        <Text style={[styles.estimateTag, { color: tokens.textDisabled }]}> · estimate</Text>
                      )}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => onEdit(row.editStep)}
                    accessibilityLabel={`Edit ${row.label}`}
                    style={[styles.editBtn, { borderColor: tokens.border }]}
                  >
                    <Pencil size={13} color={tokens.textSecondary} />
                  </Pressable>
                </Card>
              </Animated.View>
            );
          })}

          {/* Targets + starter plan */}
          <Animated.View style={rowStyle(rows.length)}>
            <Card style={[styles.planCard, { borderColor: tokens.accent, borderWidth: 1.5 }]}>
              <View style={styles.planHeader}>
                <UtensilsCrossed size={14} color={tokens.accent} />
                <Text style={[styles.planTitle, { color: tokens.textPrimary }]}>Daily targets</Text>
              </View>
              {summary.targets ? (
                <View>
                  <Text style={[styles.planKcal, { color: tokens.textPrimary }]}>
                    {summary.targets.kcal.toLocaleString()}{' '}
                    <Text style={[styles.planUnit, { color: tokens.textSecondary }]}>kcal / day</Text>
                  </Text>
                  <Text style={[styles.planMacros, { color: tokens.textSecondary }]}>
                    {summary.targets.protein}g protein · {summary.targets.carbs}g carbs · {summary.targets.fat}g fat
                  </Text>
                </View>
              ) : (
                <Text style={[styles.planMacros, { color: tokens.textSecondary }]}>
                  Targets will be calculated when your profile is saved.
                </Text>
              )}
              <View style={styles.planDivider}>
                <Dumbbell size={14} color={tokens.accent} />
                <Text style={[styles.planTitle, { color: tokens.textPrimary }]}>Starter program</Text>
              </View>
              <Text style={[styles.planMacros, { color: tokens.textSecondary }]}>{summary.starterPlan}</Text>
            </Card>
          </Animated.View>

          <View style={styles.footer}>
            {submitError && (
              <Text accessibilityRole="alert" style={[styles.submitError, { color: tokens.destructive }]}>
                {submitError}
              </Text>
            )}
            <Button fullWidth size="lg" disabled={submitting} onPress={onComplete}>
              {submitting ? 'Saving…' : continueLabel}
            </Button>
            {!submitError && (
              <View style={styles.doneHint}>
                <Check size={12} color={tokens.textDisabled} />
                <Text style={[styles.doneHintText, { color: tokens.textSecondary }]}>
                  You can change all of this later in Settings.
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </Screen>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: SPACING.md, paddingVertical: SPACING.lg, paddingBottom: 32 },
  backLink: { marginTop: -SPACING.sm, paddingVertical: 4 },
  backText: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, borderRadius: BORDER_RADIUS.lg },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  rowValue: { fontSize: 15, fontWeight: '700' },
  estimateTag: { fontSize: 11, fontWeight: '500', fontStyle: 'italic' },
  editBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCard: { gap: SPACING.sm, borderRadius: BORDER_RADIUS.lg },
  planHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  planTitle: { fontSize: 13, fontWeight: '800' },
  planKcal: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  planUnit: { fontSize: 12, fontWeight: '600' },
  planMacros: { fontSize: 13, lineHeight: 19 },
  planDivider: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm },
  footer: { paddingTop: SPACING.md, gap: SPACING.sm },
  submitError: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  doneHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  doneHintText: { fontSize: 12 },
});
