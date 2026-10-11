import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/tokens';
import { Card } from '../../components/ui/BasicComponents';
import { CardArtHeader } from '../../components/ui/CardArtHeader';
import { ExerciseThumbnail } from '../workout/ExerciseThumbnail';
import {
  programTemplates,
  workoutProgramTotals,
  programMeals,
  dietProgramTotals,
  type ExploreWorkoutProgram,
  type ExploreDietProgram,
} from '../../data/explorePrograms';
import { mealTotals } from '../../data/exploreMeals';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { Crown, Lock, Dumbbell, UtensilsCrossed } from 'lucide-react-native';

/** Premium gold used for every program surface. */
function programColor(tokens: ReturnType<typeof useTheme>['tokens']): string {
  return tokens.premium ?? tokens.accent;
}

export const WorkoutProgramCard: React.FC<{
  program: ExploreWorkoutProgram;
  locked: boolean;
  onPress: () => void;
  hero?: boolean;
}> = ({ program: p, locked, onPress, hero = false }) => {
  const { tokens } = useTheme();
  const color = programColor(tokens);
  const members = programTemplates(p);
  const totals = workoutProgramTotals(p);
  const firstEx = EXERCISE_LIBRARY.find((e) => e.id === members[0]?.exercises[0]?.exerciseId);
  const artHeight = hero ? 168 : 132;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Open program ${p.name}`}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      <Card elevated style={[styles.card, styles.artCard]}>
        <CardArtHeader
          color={color}
          height={artHeight}
          radius={0}
          pictogram={
            <View style={styles.artThumb}>
              {firstEx ? (
                <ExerciseThumbnail name={firstEx.name} size={hero ? 56 : 48} />
              ) : (
                <Dumbbell size={hero ? 40 : 32} color="#FFFFFF" />
              )}
            </View>
          }
          topLeft={
            <View style={styles.artPill}>
              <Text style={styles.artPillText}>PROGRAM</Text>
            </View>
          }
          topRight={
            locked ? (
              <View style={styles.artPill}>
                <Crown size={11} color="#FFFFFF" />
                <Text style={styles.artPillText}>PRO</Text>
              </View>
            ) : undefined
          }
          bottomLeft={
            <View style={styles.artTitleBlock}>
              <Text style={[styles.artTitle, hero && styles.artTitleHero]} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={styles.artMeta} numberOfLines={1}>
                {totals.templates} templates • {totals.exercises} exercises • {totals.sets} sets
              </Text>
            </View>
          }
        />
        <View style={styles.cardBody}>
          {!!p.notes && (
            <Text style={[styles.cardNotes, { color: tokens.textSecondary }]} numberOfLines={2}>
              {p.notes}
            </Text>
          )}
          {members.map((m) => (
            <View key={m.id} style={styles.memberRow}>
              <Dumbbell size={13} color={tokens.textSecondary} />
              <Text style={[styles.memberName, { color: tokens.textPrimary }]} numberOfLines={1}>
                {m.name}
              </Text>
              <Text style={[styles.memberMeta, { color: tokens.textSecondary }]}>
                {m.exercises.length} ex
              </Text>
            </View>
          ))}
          <View style={styles.ctaRow}>
            <View
              style={[
                styles.ctaAdd,
                {
                  backgroundColor: locked ? tokens.surfaceElevated : `${color}18`,
                  borderColor: locked ? tokens.border : `${color}66`,
                },
              ]}
            >
              {locked ? (
                <Lock size={14} color={tokens.textSecondary} />
              ) : (
                <Crown size={14} color={color} />
              )}
              <Text style={[styles.addText, { color: locked ? tokens.textSecondary : color }]}>
                {locked ? 'Locked' : 'View program'}
              </Text>
            </View>
          </View>
        </View>
      </Card>
    </Pressable>
  );
};

export const DietProgramCard: React.FC<{
  program: ExploreDietProgram;
  locked: boolean;
  onPress: () => void;
  hero?: boolean;
}> = ({ program: p, locked, onPress, hero = false }) => {
  const { tokens } = useTheme();
  const color = programColor(tokens);
  const members = programMeals(p);
  const totals = dietProgramTotals(p);
  const artHeight = hero ? 168 : 132;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Open program ${p.name}`}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      <Card elevated style={[styles.card, styles.artCard]}>
        <CardArtHeader
          color={color}
          height={artHeight}
          radius={0}
          pictogram={
            <View style={styles.artThumb}>
              <UtensilsCrossed size={hero ? 40 : 32} color="#FFFFFF" />
            </View>
          }
          topLeft={
            <View style={styles.artPill}>
              <Text style={styles.artPillText}>FULL-DAY PROGRAM</Text>
            </View>
          }
          topRight={
            locked ? (
              <View style={styles.artPill}>
                <Crown size={11} color="#FFFFFF" />
                <Text style={styles.artPillText}>PRO</Text>
              </View>
            ) : undefined
          }
          bottomLeft={
            <View style={styles.artTitleBlock}>
              <Text style={[styles.artTitle, hero && styles.artTitleHero]} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={styles.artMeta} numberOfLines={1}>
                3 meals • {Math.round(totals.totalKcal)} kcal • P {Math.round(totals.totalProteinG)}g
              </Text>
            </View>
          }
        />
        <View style={styles.cardBody}>
          {!!p.notes && (
            <Text style={[styles.cardNotes, { color: tokens.textSecondary }]} numberOfLines={2}>
              {p.notes}
            </Text>
          )}
          {/* Meal details: blurred for free users, full for premium. */}
          <View style={styles.blurWrap}>
            {members.map(({ slot, meal }) => (
              <View key={slot} style={styles.memberRow}>
                <Text style={[styles.slotLabel, { color }]}>{slot.toUpperCase()}</Text>
                <Text style={[styles.memberName, { color: tokens.textPrimary }]} numberOfLines={1}>
                  {meal.name}
                </Text>
                <Text style={[styles.memberMeta, { color: tokens.textSecondary }]}>
                  {Math.round(mealTotals(meal).totalKcal)} kcal
                </Text>
              </View>
            ))}
            {locked && (
              <BlurView intensity={70} tint="dark" style={StyleSheet.absoluteFill}>
                <View style={styles.blurLock}>
                  <Lock size={18} color="#FFFFFF" />
                  <Text style={styles.blurLockText}>Premium full-day plan</Text>
                </View>
              </BlurView>
            )}
          </View>
          <View style={styles.ctaRow}>
            <View
              style={[
                styles.ctaAdd,
                {
                  backgroundColor: locked ? tokens.surfaceElevated : `${color}18`,
                  borderColor: locked ? tokens.border : `${color}66`,
                },
              ]}
            >
              {locked ? (
                <Lock size={14} color={tokens.textSecondary} />
              ) : (
                <Crown size={14} color={color} />
              )}
              <Text style={[styles.addText, { color: locked ? tokens.textSecondary : color }]}>
                {locked ? 'Locked' : 'View program'}
              </Text>
            </View>
          </View>
        </View>
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  artCard: {
    padding: 0,
  },
  artThumb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  artPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  artPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#FFFFFF',
  },
  artTitleBlock: {
    gap: 2,
  },
  artTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  artTitleHero: {
    fontSize: 19,
  },
  artMeta: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
  },
  cardBody: {
    padding: 14,
    gap: 10,
  },
  cardNotes: {
    fontSize: 12,
    lineHeight: 17,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  memberMeta: {
    fontSize: 11,
  },
  slotLabel: {
    fontSize: 10,
    fontWeight: '800',
    minWidth: 72,
  },
  blurWrap: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 10,
    gap: 8,
    paddingVertical: 2,
  },
  blurLock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 18,
  },
  blurLockText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  ctaAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  addText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
