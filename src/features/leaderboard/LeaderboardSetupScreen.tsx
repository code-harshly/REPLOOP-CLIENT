import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Button, Card, SectionHeader } from '../../components/ui/BasicComponents';
import type { GymOption } from './leaderboardService';
import { createGym, searchGyms } from './leaderboardService';

export interface LeaderboardSetup {
  cohort: 'gym' | 'home';
  gymId: string | null;
  gymName: string;
  gymCity: string;
  optIn: boolean;
}

interface Props {
  initialSetup?: Partial<LeaderboardSetup>;
  submitError?: string | null;
  isSaving?: boolean;
  onSetupChange?: (setup: LeaderboardSetup) => void;
  onBack: () => void;
  onComplete: (setup: LeaderboardSetup) => void;
}

export const LeaderboardSetupScreen: React.FC<Props> = ({
  initialSetup,
  submitError,
  isSaving = false,
  onSetupChange,
  onBack,
  onComplete,
}) => {
  const { tokens } = useTheme();
  const [cohort, setCohort] = useState<'gym' | 'home'>(initialSetup?.cohort ?? 'home');
  const [optIn, setOptIn] = useState(initialSetup?.optIn ?? false);
  const [gym, setGym] = useState<GymOption | null>(
    initialSetup?.gymId
      ? { id: initialSetup.gymId, name: initialSetup.gymName ?? '', city: initialSetup.gymCity ?? '' }
      : null
  );
  const [gymName, setGymName] = useState(initialSetup?.gymName ?? '');
  const [gymCity, setGymCity] = useState(initialSetup?.gymCity ?? '');
  const [results, setResults] = useState<GymOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingGym, setSavingGym] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const query = gymName.trim();
    if (cohort !== 'gym' || query.length < 2 || gym?.name === query) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void searchGyms(query)
        .then((items) => {
          if (!cancelled) setResults(items);
        })
        .catch((e) => {
          if (!cancelled) setError(e instanceof Error ? e.message : 'Could not search gyms.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cohort, gym?.name, gymName]);

  const chooseGym = (option: GymOption) => {
    setGym(option);
    setGymName(option.name);
    setGymCity(option.city);
    setResults([]);
    setError(null);
    onSetupChange?.({ cohort, gymId: option.id, gymName: option.name, gymCity: option.city, optIn });
  };

  const addGym = async () => {
    setSavingGym(true);
    setError(null);
    try {
      chooseGym(await createGym(gymName, gymCity));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add that gym.');
    } finally {
      setSavingGym(false);
    }
  };

  const gymFieldsValid = cohort !== 'gym' || !!gym?.id;
  const exactMatchExists = results.some(
    (result) =>
      result.name.trim().toLocaleLowerCase() === gymName.trim().toLocaleLowerCase() &&
      result.city.trim().toLocaleLowerCase() === gymCity.trim().toLocaleLowerCase()
  );

  return (
    <ScrollView
      contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <SectionHeader
        title="Choose your leaderboard"
        subtitle="Pick your training setting and decide whether to appear on the weekly leaderboard."
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {(['gym', 'home'] as const).map((option) => {
          const selected = cohort === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                setCohort(option);
                setError(null);
                onSetupChange?.({
                  cohort: option,
                  gymId: option === 'gym' ? gym?.id ?? null : null,
                  gymName: option === 'gym' ? gymName : '',
                  gymCity: option === 'gym' ? gymCity : '',
                  optIn,
                });
              }}
              style={{
                flex: 1,
                padding: 16,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: selected ? tokens.accent : tokens.border,
                backgroundColor: selected ? tokens.surfaceElevated : tokens.surface,
              }}
            >
              <Text style={{ color: tokens.textPrimary, fontWeight: '800', fontSize: 16 }}>
                {option === 'gym' ? 'Gym' : 'Home'}
              </Text>
              <Text style={{ color: tokens.textSecondary, fontSize: 12, marginTop: 4 }}>
                {option === 'gym' ? 'Rank with your gym' : 'Rank with home trainers'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {cohort === 'gym' && (
        <View style={{ gap: 10 }}>
          <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>Find your gym</Text>
          <TextInput
            value={gymName}
            onChangeText={(value) => {
              setGym(null);
              const nextName = value.slice(0, 100);
              setGymName(nextName);
              setError(null);
              onSetupChange?.({ cohort, gymId: null, gymName: nextName, gymCity, optIn });
            }}
            placeholder="Search gym name"
            placeholderTextColor={tokens.textDisabled}
            accessibilityLabel="Search gym name"
            style={{
              color: tokens.textPrimary,
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.border,
              borderWidth: 1,
              borderRadius: 14,
              padding: 14,
            }}
          />
          {loading && <ActivityIndicator color={tokens.accent} />}
          {results.map((item) => (
            <Pressable key={item.id} onPress={() => chooseGym(item)}>
              <Card style={{ borderColor: tokens.border }}>
                <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>{item.name}</Text>
                <Text style={{ color: tokens.textSecondary }}>{item.city}</Text>
              </Card>
            </Pressable>
          ))}
          {gym && (
            <Text style={{ color: tokens.accent, fontWeight: '700' }}>
              Selected: {gym.name}{gym.city ? ` · ${gym.city}` : ''}
            </Text>
          )}
          {!loading && gymName.trim().length >= 2 && !exactMatchExists && !gym && (
            <View style={{ gap: 10 }}>
              <Text style={{ color: tokens.textSecondary }}>
                No matching gym found. Add it to the shared directory.
              </Text>
              <TextInput
                value={gymCity}
                onChangeText={(value) => {
                  const nextCity = value.slice(0, 100);
                  setGymCity(nextCity);
                  onSetupChange?.({ cohort, gymId: null, gymName, gymCity: nextCity, optIn });
                }}
                placeholder="City"
                placeholderTextColor={tokens.textDisabled}
                accessibilityLabel="Gym city"
                style={{
                  color: tokens.textPrimary,
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 14,
                }}
              />
              <Button
                size="sm"
                disabled={savingGym || gymName.trim().length < 2 || gymCity.trim().length < 2}
                onPress={() => void addGym()}
              >
                {savingGym ? 'Adding gym…' : 'Add gym to directory'}
              </Button>
            </View>
          )}
        </View>
      )}

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: optIn }}
        onPress={() => {
          const next = !optIn;
          setOptIn(next);
          onSetupChange?.({
            cohort,
            gymId: cohort === 'gym' ? gym?.id ?? null : null,
            gymName: cohort === 'gym' ? gymName : '',
            gymCity: cohort === 'gym' ? gymCity : '',
            optIn: next,
          });
        }}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8 }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: optIn ? tokens.accent : tokens.border,
            backgroundColor: optIn ? tokens.accent : 'transparent',
          }}
        />
        <Text style={{ flex: 1, color: tokens.textPrimary, lineHeight: 20 }}>
          Show my display name, profile photo if I’ve added one, and weekly completed-workout count on the leaderboard. I can opt out later.
        </Text>
      </Pressable>
      <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
        Your profile photo is shown only if you’ve added one. Workout details remain private.
      </Text>
      {error && <Text accessibilityRole="alert" style={{ color: tokens.destructive }}>{error}</Text>}
      {submitError && <Text accessibilityRole="alert" style={{ color: tokens.destructive }}>{submitError}</Text>}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Button variant="secondary" onPress={onBack} style={{ flex: 1 }}>Back</Button>
        <Button
          onPress={() => onComplete({
            cohort,
            gymId: cohort === 'gym' ? gym?.id ?? null : null,
            gymName: cohort === 'gym' ? gym?.name ?? '' : '',
            gymCity: cohort === 'gym' ? gym?.city ?? '' : '',
            optIn,
          })}
          disabled={!gymFieldsValid || isSaving}
          style={{ flex: 1 }}
        >
          {isSaving ? 'Saving…' : 'Complete setup'}
        </Button>
      </View>
    </ScrollView>
  );
};
