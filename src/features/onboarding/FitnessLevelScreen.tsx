import React from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions, Animated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Sprout, Flame, Trophy } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Screen, SectionHeader } from '../../components/ui/BasicComponents';
import type { FitnessLevel } from './types';

const OPTIONS: {
  value: FitnessLevel;
  title: string;
  subtitle: string;
  plan: string;
  Icon: typeof Sprout;
}[] = [
  { value: 'beginner', title: 'Beginner', subtitle: 'New to training · full-body basics', plan: 'Starts you on a simple full-body plan', Icon: Sprout },
  { value: 'intermediate', title: 'Intermediate', subtitle: 'Training 1+ years · Push / Pull / Legs', plan: 'Starts you on a Push / Pull / Legs split', Icon: Flame },
  { value: 'advanced', title: 'Advanced', subtitle: 'Training 3+ years · high volume', plan: 'Starts you on a high-volume program', Icon: Trophy },
];

interface Props {
  initialLevel?: FitnessLevel | null;
  onContinue: (level: FitnessLevel) => void;
}

export const FitnessLevelScreen: React.FC<Props> = ({ initialLevel, onContinue }) => {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = React.useState<FitnessLevel | null>(initialLevel ?? null);
  // Per-card press scale + selection pop. Plain Animated values (no native
  // deps) matching the FloatingNav/GlassToggle pattern.
  const scales = React.useRef(
    new Map<FitnessLevel, Animated.Value>(OPTIONS.map((o) => [o.value, new Animated.Value(1)]))
  ).current;
  const checkPop = React.useRef(new Animated.Value(0)).current;
  const compact = width < 360;

  const pressIn = (value: FitnessLevel) => {
    Animated.spring(scales.get(value)!, { toValue: 0.97, useNativeDriver: true, speed: 40 }).start();
  };
  const pressOut = (value: FitnessLevel) => {
    Animated.spring(scales.get(value)!, { toValue: 1, useNativeDriver: true, speed: 20 }).start();
  };
  const choose = (value: FitnessLevel) => {
    setSelected(value);
    checkPop.setValue(0);
    Animated.spring(checkPop, { toValue: 1, useNativeDriver: true, speed: 18 }).start();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <Screen>
        <View style={styles.inner}>
          <SectionHeader title="What is your current fitness level?" subtitle="This picks your starter workout plan." />
          <View style={styles.list}>
            {OPTIONS.map((opt) => {
              const active = selected === opt.value;
              const Icon = opt.Icon;
              return (
                <Animated.View key={opt.value} style={{ transform: [{ scale: scales.get(opt.value)! }] }}>
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => choose(opt.value)}
                    onPressIn={() => pressIn(opt.value)}
                    onPressOut={() => pressOut(opt.value)}
                    style={[
                      styles.card,
                      {
                        backgroundColor: active ? tokens.surfaceElevated : tokens.surface,
                        borderColor: active ? tokens.accent : tokens.border,
                        borderWidth: active ? 2 : 1,
                        padding: compact ? SPACING.md : SPACING.cardPadding,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.iconBox,
                        {
                          backgroundColor: active ? tokens.accent : tokens.surfaceElevated,
                          borderColor: active ? tokens.accent : tokens.border,
                        },
                      ]}
                    >
                      <Icon size={20} color={active ? tokens.onAccent : tokens.accent} />
                    </View>
                    <View style={styles.cardText}>
                      <Text style={[styles.title, { color: tokens.textPrimary }]}>{opt.title}</Text>
                      <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{opt.subtitle}</Text>
                      <Text style={[styles.plan, { color: active ? tokens.accent : tokens.textSecondary }]}>
                        {opt.plan}
                      </Text>
                    </View>
                    <Animated.View
                      style={[
                        styles.radio,
                        {
                          borderColor: active ? tokens.accent : tokens.border,
                          backgroundColor: active ? tokens.accent : 'transparent',
                          transform: [{ scale: active ? checkPop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) : 1 }],
                        },
                      ]}
                    >
                      {active ? <Check size={14} color={tokens.onAccent} /> : null}
                    </Animated.View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          <View style={styles.footer}>
            <Button fullWidth size="lg" disabled={!selected} onPress={() => selected && onContinue(selected)}>
              Continue
            </Button>
          </View>
        </View>
      </Screen>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  inner: { flex: 1, gap: SPACING.lg, paddingVertical: SPACING.lg },
  list: { gap: SPACING.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BORDER_RADIUS.lg,
    minHeight: 76,
  },
  cardText: { flex: 1, gap: 4 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12, lineHeight: 16 },
  plan: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: SPACING.md,
  },
  footer: { marginTop: 'auto', paddingTop: SPACING.lg },
});
