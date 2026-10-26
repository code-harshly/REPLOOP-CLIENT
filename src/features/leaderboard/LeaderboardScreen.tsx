import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Trophy } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { localDb } from '../../db/localDb';
import { Button } from '../../components/ui/BasicComponents';
import {
  fetchLeaderboardSettings,
  fetchWeeklyLeaderboard,
  saveLeaderboardSetup,
  setLeaderboardOptIn,
  type LeaderboardEntry,
} from './leaderboardService';
import { LeaderboardSetupScreen, type LeaderboardSetup } from './LeaderboardSetupScreen';

interface Props {
  onBack: () => void;
}

const weekRangeLabel = (date = new Date()) => {
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const offset = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - offset);
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone: 'UTC' };
  return `${monday.toLocaleDateString(undefined, options)} – ${sunday.toLocaleDateString(undefined, options)}`;
};

export const LeaderboardScreen: React.FC<Props> = ({ onBack }) => {
  const { tokens } = useTheme();
  const [cohort, setCohort] = useState<'gym' | 'home'>(
    localDb.getUser()?.leaderboardCohort ?? 'home'
  );
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOptIn, setUpdatingOptIn] = useState(false);
  const [editingSetup, setEditingSetup] = useState(!localDb.getUser()?.leaderboardCohort);
  const [savingSetup, setSavingSetup] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(!localDb.getUser()?.leaderboardCohort);
  const [error, setError] = useState<string | null>(null);
  const user = localDb.getUser();

  useEffect(() => {
    if (!loadingSettings) return;
    let cancelled = false;
    void fetchLeaderboardSettings()
      .then(({ setup, hasCohort }) => {
        if (cancelled) return;
        const currentUser = localDb.getUser();
        if (currentUser) {
          localDb.setUser({
            ...currentUser,
            leaderboardCohort: hasCohort ? setup.cohort : undefined,
            leaderboardGymId: setup.gymId ?? undefined,
            leaderboardGymName: setup.gymName,
            leaderboardGymCity: setup.gymCity,
            leaderboardOptIn: setup.optIn,
          });
        }
        setCohort(setup.cohort);
        setEditingSetup(!hasCohort);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Could not load leaderboard settings.');
          setEditingSetup(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSettings(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadingSettings]);

  const load = useCallback(async (refresh = false) => {
    if (loadingSettings) return;
    const currentUser = localDb.getUser();
    if (!currentUser?.leaderboardOptIn) {
      setEntries([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      if (cohort === 'gym' && !currentUser.leaderboardGymId) {
        setError('Choose a gym in your profile setup before viewing the Gym leaderboard.');
        setEntries([]);
        return;
      }
      setEntries(await fetchWeeklyLeaderboard(cohort, refresh));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the leaderboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [cohort, loadingSettings]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleOptIn = async () => {
    setUpdatingOptIn(true);
    setError(null);
    try {
      await setLeaderboardOptIn(!user?.leaderboardOptIn);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update leaderboard participation.');
    } finally {
      setUpdatingOptIn(false);
    }
  };

  const completeSetup = async (setup: LeaderboardSetup) => {
    if (savingSetup) return;
    setSavingSetup(true);
    setError(null);
    try {
      await saveLeaderboardSetup(setup);
      setCohort(setup.cohort);
      setEditingSetup(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update leaderboard settings.');
    } finally {
      setSavingSetup(false);
    }
  };

  if (loadingSettings) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg, alignItems: 'center', justifyContent: 'center' }} edges={['bottom', 'left', 'right']}>
        <ActivityIndicator color={tokens.accent} />
      </SafeAreaView>
    );
  }

  if (editingSetup) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg }} edges={['bottom', 'left', 'right']}>
        <LeaderboardSetupScreen
          initialSetup={{
            cohort,
            gymId: user?.leaderboardGymId ?? null,
            gymName: user?.leaderboardGymName ?? '',
            gymCity: user?.leaderboardGymCity ?? '',
            optIn: user?.leaderboardOptIn ?? false,
          }}
          submitError={error}
          isSaving={savingSetup}
          onBack={() => {
            if (!user?.leaderboardCohort) {
              onBack();
              return;
            }
            setEditingSetup(false);
          }}
          onComplete={(setup) => void completeSetup(setup)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg }} edges={['bottom', 'left', 'right']}>
      <View style={{ paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ padding: 8 }}>
          <ChevronLeft size={24} color={tokens.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: tokens.textPrimary, fontSize: 22, fontWeight: '800' }}>Leaderboard</Text>
          <Text style={{ color: tokens.textSecondary, marginTop: 2 }}>Weekly completed workouts</Text>
        </View>
        <Trophy size={23} color={tokens.accent} />
      </View>

      <View style={{ marginHorizontal: 20, marginTop: 8, padding: 4, borderRadius: 16, flexDirection: 'row', backgroundColor: tokens.surfaceElevated }}>
        {(['gym', 'home'] as const).map((item) => {
          const selected = cohort === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setCohort(item)}
              style={{
                flex: 1,
                paddingVertical: 11,
                borderRadius: 12,
                alignItems: 'center',
                backgroundColor: selected ? tokens.surface : 'transparent',
              }}
            >
              <Text style={{ color: selected ? tokens.textPrimary : tokens.textSecondary, fontWeight: '800' }}>
                {item === 'gym' ? 'Gym' : 'Home'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ color: tokens.textSecondary, textAlign: 'center', marginTop: 12 }}>
        This week (Mon–Sun) · {weekRangeLabel()}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={user?.leaderboardGymId ? 'Change gym' : 'Choose a gym'}
        onPress={() => {
          setError(null);
          setCohort('gym');
          setEditingSetup(true);
        }}
        style={{ alignSelf: 'center', padding: 8 }}
      >
        <Text style={{ color: tokens.accent, textDecorationLine: 'underline' }}>
          {user?.leaderboardGymId ? 'Change gym' : 'Choose a gym'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setError(null);
          setEditingSetup(true);
        }}
        style={{ alignSelf: 'center', padding: 8 }}
      >
        <Text style={{ color: tokens.accent, textDecorationLine: 'underline' }}>Change group settings</Text>
      </Pressable>
      {cohort === 'gym' && user?.leaderboardGymId && (
        <Text style={{ color: tokens.textSecondary, textAlign: 'center', marginTop: 4 }}>
          {user.leaderboardGymName ?? 'Your gym'}
        </Text>
      )}

      {!user?.leaderboardOptIn ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 28, gap: 14 }}>
          <Text style={{ color: tokens.textPrimary, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>
            Join the leaderboard?
          </Text>
          <Text style={{ color: tokens.textSecondary, textAlign: 'center', lineHeight: 21 }}>
            Your display name and number of completed workouts this week will be visible to other opted-in members. Workout details stay private.
          </Text>
          {cohort === 'gym' && !user?.leaderboardGymId && (
            <Text style={{ color: tokens.destructive, textAlign: 'center' }}>
              Choose a gym in your profile setup before joining the Gym leaderboard.
            </Text>
          )}
          {error && <Text accessibilityRole="alert" style={{ color: tokens.destructive, textAlign: 'center' }}>{error}</Text>}
          <Button
            disabled={updatingOptIn || (cohort === 'gym' && !user?.leaderboardGymId)}
            onPress={() => void toggleOptIn()}
          >
            {updatingOptIn ? 'Joining…' : 'Join leaderboard'}
          </Button>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={tokens.accent} />}
        >
          {loading && <ActivityIndicator color={tokens.accent} />}
          {error && <Text accessibilityRole="alert" style={{ color: tokens.destructive }}>{error}</Text>}
          {!loading && !error && entries.length === 0 && (
            <Text style={{ color: tokens.textSecondary, textAlign: 'center', paddingVertical: 30 }}>
              No opted-in members in this leaderboard yet.
            </Text>
          )}
          {entries.map((entry) => (
            <View
              key={`${entry.rank}-${entry.displayName}`}
              style={{
                padding: 16,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: entry.isCurrentUser ? tokens.accent : tokens.border,
                backgroundColor: tokens.surface,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <Text style={{ color: tokens.accent, fontSize: 18, fontWeight: '900', width: 38 }}>
                #{entry.rank}
              </Text>
              <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontWeight: '700', flex: 1 }}>
                {entry.displayName}{entry.isCurrentUser ? ' (You)' : ''}
              </Text>
              <Text style={{ color: tokens.textSecondary, fontWeight: '700' }}>
                {entry.workouts} {entry.workouts === 1 ? 'workout' : 'workouts'}
              </Text>
            </View>
          ))}
          <Pressable
            onPress={() => void toggleOptIn()}
            disabled={updatingOptIn}
            style={{ alignSelf: 'center', padding: 14 }}
          >
            <Text style={{ color: tokens.textSecondary, textDecorationLine: 'underline' }}>
              {updatingOptIn ? 'Updating…' : 'Opt out of leaderboard'}
            </Text>
          </Pressable>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};
