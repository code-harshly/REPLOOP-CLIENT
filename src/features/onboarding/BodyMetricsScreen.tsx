import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions, ScrollView, Animated, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  TrendingDown,
  Dumbbell,
  Scale,
  Footprints,
  Activity,
  Flame,
  Zap,
  Sparkles,
  Beef,
  Wheat,
  Droplets,
} from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Card, Screen, SectionHeader, SegmentedControl } from '../../components/ui/BasicComponents';
import { calculateDietTargets } from '../../lib/calc';
import type { ActivityLevel, FitnessLevel, Sex } from '../../types';
import type { OnboardingActivityLabel, PrimaryGoal } from './types';
import { ACTIVITY_LABEL_TO_LEVEL, PRIMARY_GOAL_TO_DIET_GOAL } from './types';

const GOALS: { value: PrimaryGoal; label: string; hint: string; Icon: typeof Dumbbell }[] = [
  { value: 'weight_loss', label: 'Weight Loss', hint: 'Gentle deficit · keep muscle', Icon: TrendingDown },
  { value: 'muscle_gain', label: 'Muscle Gain', hint: 'Slight surplus · fuel growth', Icon: Dumbbell },
  { value: 'maintenance', label: 'Maintenance', hint: 'Eat at balance · stay steady', Icon: Scale },
];

const ACTIVITIES: { label: OnboardingActivityLabel; hint: string; Icon: typeof Activity }[] = [
  { label: 'Sedentary', hint: 'Little to no exercise', Icon: Footprints },
  { label: 'Lightly Active', hint: '1-3 days / week', Icon: Activity },
  { label: 'Moderately Active', hint: '3-5 days / week', Icon: Flame },
  { label: 'Very Active', hint: '6-7 days / week', Icon: Zap },
];

/** Snap wheel (no native deps, Expo Go safe).
 * Plain ScrollView (NOT FlatList): a VirtualizedList may never sit inside a
 * same-orientation ScrollView, so the wheel renders its rows directly. Lists
 * are tiny (33–321 plain rows on a one-time screen), so windowing loss is
 * negligible.
 * - Top/bottom padding so the selected row truly centers under the highlight.
 * - Drag-end + momentum-end both commit (slow drags without momentum count).
 * - `nestedScrollEnabled` so the parent ScrollView doesn't steal swipes.
 * - External sync: steppers/parents changing `selectedIndex` scroll the list.
 * - Live styling: rows resize/fade to follow the finger while scrolling. */
function Wheel({
  values,
  selectedIndex,
  onSelect,
  renderLabel,
}: {
  values: number[];
  selectedIndex: number;
  onSelect: (idx: number) => void;
  renderLabel: (v: number) => string;
}) {
  const { tokens } = useTheme();
  const ITEM_H = 38;
  const ref = useRef<ScrollViewInstance>(null);
  const touching = useRef(false);
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const [liveIdx, setLiveIdx] = useState(selectedIndex);
  const liveRef = useRef(selectedIndex);

  const indexFromOffset = (offsetY: number) => {
    const idx = Math.round(offsetY / ITEM_H);
    return Math.max(0, Math.min(values.length - 1, idx));
  };

  const commit = (idx: number) => {
    if (idx !== selectedRef.current) onSelect(idx);
  };

  const scrollTo = (idx: number, animated = true) => {
    ref.current?.scrollTo({ y: idx * ITEM_H, animated });
  };

  // Initial position (replaces FlatList initialScrollIndex).
  useEffect(() => {
    const t = setTimeout(() => scrollTo(Math.max(0, selectedIndex), false), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep list position + highlight in sync when selection changes from
  // outside (stepper buttons, unit switch). Skipped mid-gesture so we never
  // fight the user's finger.
  useEffect(() => {
    setLiveIdx(selectedIndex);
    liveRef.current = selectedIndex;
    if (!touching.current) scrollTo(selectedIndex);
  }, [selectedIndex]);

  const trackLive = (offsetY: number) => {
    const idx = indexFromOffset(offsetY);
    if (idx !== liveRef.current) {
      liveRef.current = idx;
      setLiveIdx(idx);
    }
  };

  return (
    <View style={[wheelStyles.wrap, { borderColor: tokens.border, backgroundColor: tokens.surface }]}>
      {/* Faded top/bottom rows */}
      <View pointerEvents="none" style={[wheelStyles.fade, wheelStyles.fadeTop, { backgroundColor: tokens.bg, opacity: 0.35 }]} />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        snapToInterval={ITEM_H}
        snapToAlignment="center"
        decelerationRate="fast"
        disableIntervalMomentum
        scrollEventThrottle={16}
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={{ paddingVertical: ITEM_H }}
        onScrollBeginDrag={() => {
          touching.current = true;
        }}
        onScroll={(e) => {
          if (touching.current) trackLive(e.nativeEvent.contentOffset.y);
        }}
        onScrollEndDrag={(e) => {
          touching.current = false;
          const idx = indexFromOffset(e.nativeEvent.contentOffset.y);
          trackLive(e.nativeEvent.contentOffset.y);
          commit(idx);
        }}
        onMomentumScrollEnd={(e) => {
          touching.current = false;
          const idx = indexFromOffset(e.nativeEvent.contentOffset.y);
          trackLive(e.nativeEvent.contentOffset.y);
          commit(idx);
        }}
      >
        {values.map((item, index) => {
          const active = index === liveIdx;
          const distance = Math.abs(index - liveIdx);
          return (
            <Pressable
              key={String(item)}
              onPress={() => {
                onSelect(index);
                scrollTo(index);
              }}
              style={[wheelStyles.item, { height: ITEM_H }]}
            >
              <Text
                style={{
                  fontSize: active ? 18 : distance === 1 ? 14 : 12,
                  fontWeight: active ? '800' : '500',
                  color: active ? tokens.textPrimary : tokens.textDisabled,
                  opacity: active ? 1 : distance === 1 ? 0.75 : 0.45,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {renderLabel(item)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View
        pointerEvents="none"
        style={[
          wheelStyles.highlight,
          {
            top: ITEM_H,
            height: ITEM_H,
            borderTopColor: tokens.accent,
            borderBottomColor: tokens.accent,
            backgroundColor: tokens.textDisabled + '22',
          },
        ]}
      />
      <View pointerEvents="none" style={[wheelStyles.fade, wheelStyles.fadeBottom, { backgroundColor: tokens.bg, opacity: 0.35 }]} />
    </View>
  );
}

const wheelStyles = StyleSheet.create({
  wrap: { height: 38 * 3, borderWidth: 1, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  item: { alignItems: 'center', justifyContent: 'center' },
  highlight: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  fade: { position: 'absolute', left: 0, right: 0, height: 38, zIndex: 2 },
  fadeTop: { top: 0 },
  fadeBottom: { bottom: 0 },
});

function cmToFtInLabel(cm: number): string {
  const totalIn = Math.round(cm / 2.54);
  return inToFtInLabel(totalIn);
}

function inToFtInLabel(totalIn: number): string {
  const ft = Math.floor(totalIn / 12);
  const inch = totalIn % 12;
  return `${ft}'${inch}"`;
}

export interface BodyMetricsResult {
  heightCm: number;
  weightKg: number;
  heightUnit: 'cm' | 'ft-in';
  weightUnit: 'kg' | 'lbs';
  primaryGoal: PrimaryGoal;
  activityLevel: ActivityLevel;
}

interface Props {
  fitnessLevel: FitnessLevel;
  initialHeightCm?: number;
  initialWeightKg?: number;
  initialGoal?: PrimaryGoal | null;
  initialActivity?: ActivityLevel | null;
  /** Resolved from signup dob; same fallback (25) as the submit path. */
  age?: number;
  sex?: Sex;
  onBack: () => void;
  onComplete: (r: BodyMetricsResult) => void;
  /** Reports whether the wheels were explicitly touched (for estimate labels). */
  onTouchChange?: (t: { height: boolean; weight: boolean }) => void;
  initialHeightTouched?: boolean;
  initialWeightTouched?: boolean;
}

export const BodyMetricsScreen: React.FC<Props> = ({
  initialHeightCm = 178,
  initialWeightKg = 80,
  initialGoal = null,
  initialActivity = null,
  age = 25,
  sex = 'male',
  onBack,
  onComplete,
  onTouchChange,
  initialHeightTouched = false,
  initialWeightTouched = false,
}) => {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft-in'>('cm');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [goal, setGoal] = useState<PrimaryGoal | null>(initialGoal);
  const [activityLabel, setActivityLabel] = useState<OnboardingActivityLabel | null>(() => {
    if (!initialActivity) return null;
    const found = (Object.keys(ACTIVITY_LABEL_TO_LEVEL) as OnboardingActivityLabel[]).find(
      (k) => ACTIVITY_LABEL_TO_LEVEL[k] === initialActivity,
    );
    return found ?? null;
  });

  // Canonical metric state; imperial wheels use native unit arrays so every
  // row label is unique (cm→ft'in rounding used to duplicate labels).
  const CM_MIN = 140;
  const CM_MAX = 220;
  const IN_MIN = 55; // 4'7"
  const IN_MAX = 87; // 7'3"
  const KG_MIN = 35;
  const KG_MAX = 180;
  const LB_MIN = 77;
  const LB_MAX = 397;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const cmFromIn = (inch: number) => Math.round(inch * 2.54);
  const kgFromLb = (lb: number) => Math.round((lb / 2.20462) * 2) / 2;

  const cmValues = useMemo(() => Array.from({ length: CM_MAX - CM_MIN + 1 }, (_, i) => CM_MIN + i), []);
  const inValues = useMemo(() => Array.from({ length: IN_MAX - IN_MIN + 1 }, (_, i) => IN_MIN + i), []);
  const kgValues = useMemo(() => Array.from({ length: KG_MAX - KG_MIN + 1 }, (_, i) => KG_MIN + i), []);
  const lbValues = useMemo(() => Array.from({ length: LB_MAX - LB_MIN + 1 }, (_, i) => LB_MIN + i), []);
  const [heightCm, setHeightCm] = useState(() => clamp(Math.round(initialHeightCm), CM_MIN, CM_MAX));
  const [weightKg, setWeightKg] = useState(() => clamp(Math.round(initialWeightKg * 2) / 2, KG_MIN, KG_MAX));
  // Estimate honesty: initial values are signup placeholders (178cm/80kg),
  // never measured data. The caption clears on first explicit interaction.
  const [heightTouched, setHeightTouched] = useState(initialHeightTouched);
  const [weightTouched, setWeightTouched] = useState(initialWeightTouched);
  const touchHeight = (v: number) => {
    setHeightCm(v);
    if (!heightTouched) {
      setHeightTouched(true);
      onTouchChange?.({ height: true, weight: weightTouched });
    }
  };
  const touchWeight = (v: number) => {
    setWeightKg(v);
    if (!weightTouched) {
      setWeightTouched(true);
      onTouchChange?.({ height: heightTouched, weight: true });
    }
  };

  const heightWheelValues = heightUnit === 'cm' ? cmValues : inValues;
  const heightWheelIndex =
    heightUnit === 'cm'
      ? clamp(heightCm - CM_MIN, 0, cmValues.length - 1)
      : clamp(Math.round(heightCm / 2.54) - IN_MIN, 0, inValues.length - 1);
  const weightWheelValues = weightUnit === 'kg' ? kgValues : lbValues;
  const weightWheelIndex =
    weightUnit === 'kg'
      ? clamp(Math.round(weightKg) - KG_MIN, 0, kgValues.length - 1)
      : clamp(Math.round(weightKg * 2.20462) - LB_MIN, 0, lbValues.length - 1);

  const canSubmit = goal !== null && activityLabel !== null;
  const missingFields = [
    goal === null ? 'a goal' : null,
    activityLabel === null ? 'an activity level' : null,
  ].filter((x): x is string => x !== null);
  const narrow = width < 360;

  // Live macro preview: same calculator the submit path uses, so the numbers
  // shown here are exactly what the profile will be saved with.
  const preview = useMemo(() => {
    if (!goal || !activityLabel) return null;
    try {
      const t = calculateDietTargets({
        weightKg,
        heightCm,
        age,
        sex,
        activityLevel: ACTIVITY_LABEL_TO_LEVEL[activityLabel],
        goal: PRIMARY_GOAL_TO_DIET_GOAL[goal],
      });
      return { kcal: Math.round(t.targetKcal), protein: Math.round(t.proteinG), carbs: Math.round(t.carbsG), fat: Math.round(t.fatG) };
    } catch {
      return null;
    }
  }, [goal, activityLabel, weightKg, heightCm, age, sex]);

  // Gentle pulse whenever the preview numbers change.
  const pulse = useRef(new Animated.Value(1)).current;
  const previewKey = preview ? `${preview.kcal}-${preview.protein}-${preview.carbs}-${preview.fat}` : 'none';
  useEffect(() => {
    if (!preview) return;
    pulse.setValue(0.96);
    Animated.spring(pulse, { toValue: 1, useNativeDriver: true, speed: 14 }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <Screen>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <SectionHeader title="Your body metrics" subtitle="Used with your age to calculate macros." />
          <Pressable onPress={onBack} style={styles.backLink}>
            <Text style={[styles.backText, { color: tokens.textSecondary }]}>‹ Back to fitness level</Text>
          </Pressable>

          <View style={styles.unitRow}>
            <View style={styles.unitCol}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>Height units</Text>
              <SegmentedControl
                options={[
                  { value: 'cm', label: 'cm' },
                  { value: 'ft-in', label: 'ft-in' },
                ]}
                value={heightUnit}
                onChange={setHeightUnit}
              />
            </View>
            <View style={styles.unitCol}>
              <Text style={[styles.label, { color: tokens.textSecondary }]}>Weight units</Text>
              <SegmentedControl
                options={[
                  { value: 'kg', label: 'kg' },
                  { value: 'lbs', label: 'lbs' },
                ]}
                value={weightUnit}
                onChange={setWeightUnit}
              />
            </View>
          </View>

          <View style={[styles.pickerRow, narrow && styles.pickerRowNarrow]}>
            <View style={styles.pickerCol}>
              <Card style={styles.pickerCard}>
                <Text style={[styles.label, { color: tokens.textSecondary }]}>Height</Text>
                <Text style={[styles.bigValue, { color: tokens.textPrimary }]}>
                  {heightUnit === 'cm' ? `${heightCm}` : cmToFtInLabel(heightCm)}
                  <Text style={[styles.bigUnit, { color: tokens.textSecondary }]}>
                    {heightUnit === 'cm' ? ' cm' : ''}
                  </Text>
                </Text>
                {!heightTouched && (
                  <Text style={[styles.estimateTag, { color: tokens.textDisabled }]}>
                    Estimate — adjust to your actual
                  </Text>
                )}
                <Wheel
                  key={`h-${heightUnit}`}
                  values={heightWheelValues}
                  selectedIndex={heightWheelIndex}
                  onSelect={(i) =>
                    touchHeight(heightUnit === 'cm' ? CM_MIN + i : cmFromIn(IN_MIN + i))
                  }
                  renderLabel={(v) => (heightUnit === 'cm' ? `${v}` : inToFtInLabel(v))}
                />
                <View style={styles.stepRow}>
                  <Pressable
                    accessibilityLabel="Decrease height"
                    onPress={() => touchHeight(clamp(heightCm - 1, CM_MIN, CM_MAX))}
                    style={[styles.stepBtn, { borderColor: tokens.border }]}
                  >
                    <Text style={[styles.stepBtnText, { color: tokens.textPrimary }]}>−</Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Increase height"
                    onPress={() => touchHeight(clamp(heightCm + 1, CM_MIN, CM_MAX))}
                    style={[styles.stepBtn, { borderColor: tokens.border }]}
                  >
                    <Text style={[styles.stepBtnText, { color: tokens.textPrimary }]}>+</Text>
                  </Pressable>
                </View>
              </Card>
            </View>
            <View style={styles.pickerCol}>
              <Card style={styles.pickerCard}>
                <Text style={[styles.label, { color: tokens.textSecondary }]}>Weight</Text>
                <Text style={[styles.bigValue, { color: tokens.textPrimary }]}>
                  {weightUnit === 'kg' ? `${weightKg}` : `${Math.round(weightKg * 2.20462)}`}
                  <Text style={[styles.bigUnit, { color: tokens.textSecondary }]}>
                    {weightUnit === 'kg' ? ' kg' : ' lbs'}
                  </Text>
                </Text>
                {!weightTouched && (
                  <Text style={[styles.estimateTag, { color: tokens.textDisabled }]}>
                    Estimate — adjust to your actual
                  </Text>
                )}
                <Wheel
                  key={`w-${weightUnit}`}
                  values={weightWheelValues}
                  selectedIndex={weightWheelIndex}
                  onSelect={(i) =>
                    touchWeight(weightUnit === 'kg' ? KG_MIN + i : kgFromLb(LB_MIN + i))
                  }
                  renderLabel={(v) => `${v}`}
                />
                <View style={styles.stepRow}>
                  <Pressable
                    accessibilityLabel="Decrease weight"
                    onPress={() =>
                      touchWeight(
                        weightUnit === 'kg' ? clamp(weightKg - 1, KG_MIN, KG_MAX) : clamp(kgFromLb(Math.round(weightKg * 2.20462) - 1), KG_MIN, KG_MAX),
                      )
                    }
                    style={[styles.stepBtn, { borderColor: tokens.border }]}
                  >
                    <Text style={[styles.stepBtnText, { color: tokens.textPrimary }]}>−</Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Increase weight"
                    onPress={() =>
                      touchWeight(
                        weightUnit === 'kg' ? clamp(weightKg + 1, KG_MIN, KG_MAX) : clamp(kgFromLb(Math.round(weightKg * 2.20462) + 1), KG_MIN, KG_MAX),
                      )
                    }
                    style={[styles.stepBtn, { borderColor: tokens.border }]}
                  >
                    <Text style={[styles.stepBtnText, { color: tokens.textPrimary }]}>+</Text>
                  </Pressable>
                </View>
              </Card>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>Primary Goal</Text>
            <View style={styles.pills}>
              {GOALS.map((g) => {
                const active = goal === g.value;
                const Icon = g.Icon;
                return (
                  <Pressable
                    key={g.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setGoal(g.value)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? tokens.accent : tokens.surface,
                        borderColor: active ? tokens.accent : tokens.border,
                      },
                    ]}
                  >
                    <Icon size={15} color={active ? tokens.onAccent : tokens.accent} />
                    <View>
                      <Text style={[styles.pillText, { color: active ? tokens.onAccent : tokens.textPrimary }]}>
                        {g.label}
                      </Text>
                      <Text style={[styles.pillHint, { color: active ? tokens.onAccent : tokens.textSecondary }]}>
                        {g.hint}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>Current Activity Level</Text>
            <View style={styles.activityList}>
              {ACTIVITIES.map((a) => {
                const active = activityLabel === a.label;
                const Icon = a.Icon;
                return (
                  <Card
                    key={a.label}
                    onPress={() => setActivityLabel(a.label)}
                    style={[
                      styles.activityCard,
                      { borderColor: active ? tokens.accent : tokens.border, borderWidth: active ? 2 : 1 },
                    ]}
                  >
                    <View style={styles.activityLeft}>
                      <View
                        style={[
                          styles.activityIcon,
                          {
                            backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                            borderColor: active ? tokens.accent : tokens.border,
                          },
                        ]}
                      >
                        <Icon size={16} color={active ? tokens.onAccent : tokens.accent} />
                      </View>
                      <View>
                        <Text style={[styles.activityTitle, { color: tokens.textPrimary }]}>{a.label}</Text>
                        <Text style={[styles.activityHint, { color: tokens.textSecondary }]}>{a.hint}</Text>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.dot,
                        { borderColor: active ? tokens.accent : tokens.border, backgroundColor: active ? tokens.accent : 'transparent' },
                      ]}
                    />
                  </Card>
                );
              })}
            </View>
          </View>

          {/* Live macro preview — updates with every wheel/pill change */}
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Card
              style={[
                styles.previewCard,
                { borderColor: preview ? tokens.accent : tokens.border, borderWidth: preview ? 1.5 : 1 },
              ]}
            >
              <View style={styles.previewHeader}>
                <Sparkles size={14} color={preview ? tokens.accent : tokens.textDisabled} />
                <Text style={[styles.previewTitle, { color: tokens.textPrimary }]}>
                  Your estimated targets
                </Text>
              </View>
              {preview ? (
                <View>
                  <Text style={[styles.previewKcal, { color: tokens.textPrimary }]}>
                    {preview.kcal.toLocaleString()} <Text style={[styles.bigUnit, { color: tokens.textSecondary }]}>kcal / day</Text>
                  </Text>
                  <View style={styles.macroRow}>
                    <View style={styles.macro}>
                      <Beef size={13} color={tokens.accent} />
                      <Text style={[styles.macroValue, { color: tokens.textPrimary }]}>{preview.protein}g</Text>
                      <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Protein</Text>
                    </View>
                    <View style={styles.macro}>
                      <Wheat size={13} color={tokens.accent} />
                      <Text style={[styles.macroValue, { color: tokens.textPrimary }]}>{preview.carbs}g</Text>
                      <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Carbs</Text>
                    </View>
                    <View style={styles.macro}>
                      <Droplets size={13} color={tokens.accent} />
                      <Text style={[styles.macroValue, { color: tokens.textPrimary }]}>{preview.fat}g</Text>
                      <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Fat</Text>
                    </View>
                  </View>
                </View>
              ) : (
                <Text style={[styles.previewEmpty, { color: tokens.textSecondary }]}>
                  Pick a goal and activity level below to see your daily targets update live.
                </Text>
              )}
            </Card>
          </Animated.View>

          <View style={styles.footer}>
            {!canSubmit && missingFields.length > 0 && (
              <Text style={[styles.missingHint, { color: tokens.textSecondary }]}>
                Select {missingFields.join(' and ')} to continue.
              </Text>
            )}
            <Button fullWidth size="lg" disabled={!canSubmit} onPress={() => {
              if (!goal || !activityLabel) return;
              onComplete({
                heightCm,
                weightKg,
                heightUnit,
                weightUnit,
                primaryGoal: goal,
                activityLevel: ACTIVITY_LABEL_TO_LEVEL[activityLabel],
              });
            }}>
              Review my plan
            </Button>
          </View>
        </ScrollView>
      </Screen>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { gap: SPACING.lg, paddingVertical: SPACING.lg, paddingBottom: 32 },
  backLink: { marginTop: -SPACING.sm, paddingVertical: 4 },
  backText: { fontSize: 13, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '600', marginBottom: SPACING.sm },
  unitRow: { flexDirection: 'row', gap: SPACING.md },
  unitCol: { flex: 1 },
  pickerRow: { flexDirection: 'row', gap: SPACING.md },
  pickerRowNarrow: { gap: SPACING.sm },
  pickerCol: { flex: 1 },
  pickerCard: { alignItems: 'stretch', gap: SPACING.sm },
  bigValue: { fontSize: 20, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  bigUnit: { fontSize: 12, fontWeight: '600' },
  estimateTag: { fontSize: 10, fontWeight: '600', fontStyle: 'italic', textAlign: 'center', marginTop: 2 },
  stepRow: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm },
  stepBtn: {
    flex: 1,
    height: 34,
    borderWidth: 1,
    borderRadius: BORDER_RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 17, fontWeight: '700', lineHeight: 20 },
  section: { gap: SPACING.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingHorizontal: 14, paddingVertical: 10, borderRadius: BORDER_RADIUS.full, borderWidth: 1 },
  pillText: { fontSize: 13, fontWeight: '700' },
  pillHint: { fontSize: 10, fontWeight: '500', marginTop: 1 },
  activityList: { gap: SPACING.sm },
  activityCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: BORDER_RADIUS.lg },
  activityLeft: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityTitle: { fontSize: 14, fontWeight: '700' },
  activityHint: { fontSize: 11, marginTop: 2 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5 },
  previewCard: { gap: SPACING.sm, borderRadius: BORDER_RADIUS.lg },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  previewTitle: { fontSize: 13, fontWeight: '800' },
  previewKcal: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  previewEmpty: { fontSize: 12, lineHeight: 17 },
  macroRow: { flexDirection: 'row', gap: SPACING.md, marginTop: SPACING.md },
  macro: { flex: 1, alignItems: 'center', gap: 2 },
  macroValue: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  macroLabel: { fontSize: 10, fontWeight: '600' },
  footer: { paddingTop: SPACING.md, gap: SPACING.sm },
  submitError: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  missingHint: { fontSize: 12, fontWeight: '500', textAlign: 'center' },
});
