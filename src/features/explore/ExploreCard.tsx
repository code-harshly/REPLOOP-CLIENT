import React from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Card } from '../../components/ui/BasicComponents';
import { ExerciseThumbnail } from '../workout/ExerciseThumbnail';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import type { ExploreTemplate } from '../../data/exploreTemplates';
import { mealTotals, type ExploreMeal } from '../../data/exploreMeals';
import { musclesOf, packColor, workoutMetaLine, mealMetaLine } from './exploreHelpers';
import { CardArtHeader } from '../../components/ui/CardArtHeader';
import { Lock, Plus, Check, Search, Crown, Clock, Play, UtensilsCrossed } from 'lucide-react-native';

/** White-translucent pill used over gradient art. */
const ArtPill: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={styles.artPill}>{children}</View>
);

const ArtPillText: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text style={styles.artPillText}>{children}</Text>
);

/** Search input used by both tabs. */
export const ExploreSearchBar: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}> = ({ value, onChange, placeholder }) => {
  const { tokens } = useTheme();
  return (
    <View
      style={[
        styles.searchWrap,
        { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
      ]}
    >
      <Search size={16} color={tokens.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={tokens.textDisabled}
        accessibilityLabel="Explore search"
        style={[styles.searchInput, { color: tokens.textPrimary }]}
        returnKeyType="search"
      />
    </View>
  );
};

/** Horizontal pack filter chips with counts. */
export const ExploreFilterChips: React.FC<{
  packs: { id: string; label: string; locked?: boolean; count: number }[];
  active: string;
  onChange: (id: string) => void;
  premiumActive: boolean;
}> = ({ packs, active, onChange, premiumActive }) => {
  const { tokens } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipScroll}
      contentContainerStyle={styles.chipRow}
    >
      {packs.map((p) => {
        const isActive = active === p.id;
        const color = packColor(p.id, tokens);
        return (
          <Pressable
            key={p.id}
            onPress={() => onChange(p.id)}
            accessibilityLabel={`Filter ${p.label}`}
            style={[
              styles.chip,
              {
                backgroundColor: isActive ? color : tokens.surfaceElevated,
                borderColor: isActive ? color : tokens.border,
              },
            ]}
          >
            {p.locked && !premiumActive ? (
              <Lock
                size={11}
                color={isActive ? '#000000' : tokens.textSecondary}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.chipText,
                {
                  color: isActive
                    ? p.id === 'premium' || p.id === 'all'
                      ? p.id === 'premium'
                        ? '#000000'
                        : tokens.onAccent
                      : '#FFFFFF'
                    : tokens.textSecondary,
                },
              ]}
            >
              {p.label} · {p.count}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

/** Compact sort selector row. */
export const ExploreSortRow: React.FC<{
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}> = ({ options, value, onChange }) => {
  const { tokens } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.sortScroll}
      contentContainerStyle={styles.sortRow}
    >
      {options.map((o) => {
        const selected = value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            style={[
              styles.sortChip,
              {
                backgroundColor: selected ? tokens.textPrimary : 'transparent',
                borderColor: tokens.border,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.sortText,
                { color: selected ? tokens.bg : tokens.textSecondary },
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

interface WorkoutCardProps {
  template: ExploreTemplate;
  packLabel: string;
  locked: boolean;
  added: boolean;
  saved: boolean;
  onPress: () => void;
  /** Shown only on free workouts while the user is under the free template cap. */
  showStart?: boolean;
  onStart?: () => void;
  /** Taller art + bigger title for the featured carousel. */
  hero?: boolean;
}

export const WorkoutExploreCard: React.FC<WorkoutCardProps> = ({
  template: t,
  packLabel,
  locked,
  added,
  saved,
  onPress,
  showStart = false,
  onStart,
  hero = false,
}) => {
  const { tokens } = useTheme();
  const color = packColor(t.pack, tokens);
  const muscles = musclesOf(t);
  const firstEx = EXERCISE_LIBRARY.find((e) => e.id === t.exercises[0]?.exerciseId);
  const isSaved = added || saved;
  const artHeight = hero ? 168 : 132;
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Open ${t.name}`}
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
              ) : null}
            </View>
          }
          topLeft={
            <>
              <ArtPill>
                <ArtPillText>{packLabel.toUpperCase()}</ArtPillText>
              </ArtPill>
              {t.level ? (
                <ArtPill>
                  <ArtPillText>{t.level.toUpperCase()}</ArtPillText>
                </ArtPill>
              ) : null}
            </>
          }
          topRight={
            locked ? (
              <ArtPill>
                <Crown size={11} color="#FFFFFF" />
                <ArtPillText>PRO</ArtPillText>
              </ArtPill>
            ) : isSaved ? (
              <View style={styles.artSavedPill}>
                <Check size={12} color={tokens.success} />
                <Text style={[styles.artSavedText, { color: tokens.success }]}>ADDED</Text>
              </View>
            ) : undefined
          }
          bottomLeft={
            <View style={styles.artTitleBlock}>
              <Text
                style={[styles.artTitle, hero && styles.artTitleHero]}
                numberOfLines={1}
              >
                {t.name}
              </Text>
              <Text style={styles.artMeta} numberOfLines={1}>
                {workoutMetaLine(t)}
                {muscles.length > 0 ? ` • ${muscles.join(' • ')}` : ''}
              </Text>
            </View>
          }
          bottomRight={
            t.minutes ? (
              <View style={styles.artMinutes}>
                <Clock size={11} color="#FFFFFF" />
                <Text style={styles.artMinutesText}>{t.minutes}m</Text>
              </View>
            ) : undefined
          }
        />
        <View style={styles.cardBody}>
          {!!t.notes && (
            <Text style={[styles.cardNotes, { color: tokens.textSecondary }]} numberOfLines={2}>
              {t.notes}
            </Text>
          )}
          {t.goal ? (
            <View style={styles.pillRow}>
              <View style={[styles.ghostPill, { borderColor: tokens.border }]}>
                <Text style={[styles.ghostPillText, { color: tokens.textSecondary }]}>{t.goal}</Text>
              </View>
            </View>
          ) : null}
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
                <Plus size={14} color={color} />
              )}
              <Text style={[styles.addText, { color: locked ? tokens.textSecondary : color }]}>
                {locked ? 'Locked' : isSaved ? 'Added' : 'Add'}
              </Text>
            </View>
            {showStart && !locked && onStart ? (
              <Pressable
                onPress={onStart}
                accessibilityLabel={`Start ${t.name}`}
                style={({ pressed }) => [
                  styles.ctaStart,
                  { backgroundColor: color, borderColor: color, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Play size={13} color="#FFFFFF" fill="#FFFFFF" />
                <Text style={styles.startText}>Start</Text>
              </Pressable>
            ) : null}
          </View>
          {locked ? (
            <Text style={[styles.teaser, { color: tokens.textSecondary }]} numberOfLines={1}>
              Preview: {t.exercises.slice(0, 2).map((it) => EXERCISE_LIBRARY.find((e) => e.id === it.exerciseId)?.name ?? 'Exercise').join(' · ')}
              {t.exercises.length > 2 ? ` +${t.exercises.length - 2} more` : ''}
            </Text>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
};

interface MealCardProps {
  meal: ExploreMeal;
  packLabel: string;
  locked: boolean;
  done: boolean;
  onPress: () => void;
  /** Taller art + bigger title for the featured carousel. */
  hero?: boolean;
}

export const MealExploreCard: React.FC<MealCardProps> = ({
  meal: m,
  packLabel,
  locked,
  done,
  onPress,
  hero = false,
}) => {
  const { tokens } = useTheme();
  const color = packColor(m.pack, tokens);
  const totals = mealTotals(m);
  const artHeight = hero ? 168 : 132;
  const macros = [
    { label: 'P', value: totals.totalProteinG, dot: '#22C55E' },
    { label: 'C', value: totals.totalCarbsG, dot: '#0EA5E9' },
    { label: 'F', value: totals.totalFatG, dot: '#F59E0B' },
  ];
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Open ${m.name}`}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      <Card elevated style={[styles.card, styles.artCard]}>
        <CardArtHeader
          color={color}
          height={artHeight}
          radius={0}
          pictogram={
            <View style={styles.artThumb}>
              <UtensilsCrossed size={hero ? 28 : 24} color="#FFFFFF" />
            </View>
          }
          topLeft={
            <>
              <ArtPill>
                <ArtPillText>{packLabel.toUpperCase()}</ArtPillText>
              </ArtPill>
              {m.tag ? (
                <ArtPill>
                  <ArtPillText>{m.tag.toUpperCase()}</ArtPillText>
                </ArtPill>
              ) : null}
            </>
          }
          topRight={
            locked ? (
              <ArtPill>
                <Crown size={11} color="#FFFFFF" />
                <ArtPillText>PRO</ArtPillText>
              </ArtPill>
            ) : done ? (
              <View style={styles.artSavedPill}>
                <Check size={12} color={tokens.success} />
                <Text style={[styles.artSavedText, { color: tokens.success }]}>LOGGED</Text>
              </View>
            ) : undefined
          }
          bottomLeft={
            <View style={styles.artTitleBlock}>
              <Text
                style={[styles.artTitle, hero && styles.artTitleHero]}
                numberOfLines={1}
              >
                {m.name}
              </Text>
              <View style={styles.artMacroRow}>
                {macros.map((mc) => (
                  <View key={mc.label} style={styles.artMacro}>
                    <View style={[styles.artDot, { backgroundColor: mc.dot }]} />
                    <Text style={styles.artMacroText}>
                      {mc.label} {mc.value}g
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          }
          bottomRight={
            <View style={styles.artKcal}>
              <Text style={[styles.artKcalValue, hero && styles.artKcalValueHero]}>
                {totals.totalKcal}
              </Text>
              <Text style={styles.artKcalUnit}>kcal</Text>
            </View>
          }
        />
        <View style={styles.cardBody}>
          <Text style={[styles.cardNotes, { color: tokens.textSecondary }]} numberOfLines={2}>
            {m.notes}
          </Text>
          <Text style={[styles.cardMeta, { color: tokens.textSecondary }]} numberOfLines={1}>
            {mealMetaLine(m)}
          </Text>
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
                <Plus size={14} color={color} />
              )}
              <Text style={[styles.addText, { color: locked ? tokens.textSecondary : color }]}>
                {locked ? 'Locked' : done ? 'Logged' : 'Log'}
              </Text>
            </View>
          </View>
          {locked ? (
            <Text style={[styles.teaser, { color: tokens.textSecondary }]} numberOfLines={1}>
              Preview: {m.items.slice(0, 2).map((it) => it.foodName).join(' · ')}
              {m.items.length > 2 ? ` +${m.items.length - 2} more` : ''}
            </Text>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 16,
    marginTop: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  chipScroll: {
    flexGrow: 0,
  },
  chipRow: {
    flexGrow: 0,
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 4,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 32,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    lineHeight: 16,
  },
  sortScroll: {
    flexGrow: 0,
  },
  sortRow: {
    flexGrow: 0,
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 2,
    alignItems: 'center',
  },
  sortChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  sortText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
  },
  card: {
    gap: 8,
  },
  artCard: {
    padding: 0,
    overflow: 'hidden',
  },
  cardBody: {
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 2,
  },
  artThumb: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 16,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  artPillText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: '#FFFFFF',
  },
  artSavedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  artSavedText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  artTitleBlock: {
    flex: 1,
    gap: 2,
  },
  artTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  artTitleHero: {
    fontSize: 20,
  },
  artMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.85)',
  },
  artMinutes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
  },
  artMinutesText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  artMacroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  artMacro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  artDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  artMacroText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  artKcal: {
    alignItems: 'flex-end',
  },
  artKcalValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  artKcalValueHero: {
    fontSize: 30,
  },
  artKcalUnit: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ghostPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  ghostPillText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  cardNotes: {
    fontSize: 12,
    marginTop: 1,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctaAdd: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  ctaStart: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  cardMeta: {
    fontSize: 11,
    flex: 1,
  },
  teaser: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  addText: {
    fontSize: 12,
    fontWeight: '700',
  },
  startText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export const __exploreCardStyles = styles;
