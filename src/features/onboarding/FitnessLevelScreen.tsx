import React from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Button, Screen, SectionHeader } from '../../components/ui/BasicComponents';
import type { FitnessLevel } from './types';

const OPTIONS: { value: FitnessLevel; title: string; subtitle: string }[] = [
  { value: 'beginner', title: 'Beginner', subtitle: 'New to training · full-body basics' },
  { value: 'intermediate', title: 'Intermediate', subtitle: 'Training 1+ years · Push / Pull / Legs' },
  { value: 'advanced', title: 'Advanced', subtitle: 'Training 3+ years · high volume' },
];

interface Props {
  initialLevel?: FitnessLevel | null;
  onContinue: (level: FitnessLevel) => void;
}

export const FitnessLevelScreen: React.FC<Props> = ({ initialLevel, onContinue }) => {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = React.useState<FitnessLevel | null>(initialLevel ?? null);
  const compact = width < 360;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.bg }]} edges={['top', 'bottom', 'left', 'right']}>
      <Screen>
        <View style={styles.inner}>
          <SectionHeader title="What is your current fitness level?" subtitle="This picks your starter workout plan." />
          <View style={styles.list}>
            {OPTIONS.map((opt) => {
              const active = selected === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => setSelected(opt.value)}
                  style={[
                    styles.card,
                    {
                      backgroundColor: tokens.surface,
                      borderColor: active ? tokens.accent : tokens.border,
                      borderWidth: active ? 2 : 1,
                      padding: compact ? SPACING.md : SPACING.cardPadding,
                    },
                  ]}
                >
                  <View style={styles.cardText}>
                    <Text style={[styles.title, { color: tokens.textPrimary }]}>{opt.title}</Text>
                    <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{opt.subtitle}</Text>
                  </View>
                  <View
                    style={[
                      styles.radio,
                      {
                        borderColor: active ? tokens.accent : tokens.border,
                        backgroundColor: active ? tokens.accent : 'transparent',
                      },
                    ]}
                  >
                    {active ? <Check size={14} color={tokens.onAccent} /> : null}
                  </View>
                </Pressable>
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
