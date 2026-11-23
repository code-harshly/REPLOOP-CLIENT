import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronLeft, Settings, Sparkles, Trophy } from 'lucide-react-native';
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
import { LeaderboardRankings } from './LeaderboardRankings';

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
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const [activeFilter, setActiveFilter] = useState<'Weekly' | 'Monthly' | 'World' | 'Gym'>('Weekly');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingOptIn, setUpdatingOptIn] = useState(false);
  const [editingSetup, setEditingSetup] = useState(false);
  const [savingSetup, setSavingSetup] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSheetExpanded, setIsSheetExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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
            leaderboardCohort: hasCohort ? 'gym' : undefined,
            leaderboardGymId: setup.gymId ?? undefined,
            leaderboardGymName: setup.gymName,
            leaderboardGymCity: setup.gymCity,
            leaderboardOptIn: setup.optIn,
          });
        }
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
    if (!currentUser) {
      setEntries([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const period = activeFilter === 'Monthly'
        ? 'monthly'
        : activeFilter === 'World'
          ? 'world'
          : 'weekly';
      const scope = activeFilter !== 'Gym'
        ? 'global'
        : currentUser.leaderboardGymId
          ? 'gym'
          : 'home';
      setEntries(await fetchWeeklyLeaderboard(scope, period, refresh));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the leaderboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeFilter, loadingSettings]);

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
      await saveLeaderboardSetup({ ...setup, cohort: 'gym' });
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
            cohort: 'gym',
            gymId: user?.leaderboardGymId ?? null,
            gymName: user?.leaderboardGymName ?? '',
            gymCity: user?.leaderboardGymCity ?? '',
            optIn: user?.leaderboardOptIn ?? false,
          }}
          submitError={error}
          isSaving={savingSetup}
          onBack={() => {
            setEditingSetup(false);
          }}
          onComplete={(setup) => void completeSetup(setup)}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LinearGradient
        colors={isDark
          ? ['#00b4d8', '#008ead', '#005b73', '#04161e', '#000000']
          : ['#00b4d8', '#43c7da', '#dff8fb', '#ffffff', '#ffffff']}
        locations={isDark ? [0, 0.22, 0.48, 0.74, 1] : [0, 0.16, 0.42, 0.76, 1]}
        style={styles.topGradient}
      />
      <SafeAreaView style={styles.safeArea} edges={['bottom', 'left', 'right']}>
        <View style={styles.header}>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [
              styles.backButton,
              !isDark && styles.backButtonLight,
              pressed && (isDark ? styles.backButtonPressed : styles.backButtonPressedLight),
            ]}
          >
            <ChevronLeft size={20} color={isDark ? '#FFFFFF' : '#07343D'} />
          </Pressable>
          <Text style={[styles.headerTitle, !isDark && styles.headerTitleLight]}>Leaderboard</Text>
          <Pressable
            onPress={() => setEditingSetup(true)}
            accessibilityRole="button"
            accessibilityLabel="Leaderboard settings"
            style={({ pressed }) => [
              styles.backButton,
              !isDark && styles.backButtonLight,
              pressed && (isDark ? styles.backButtonPressed : styles.backButtonPressedLight),
            ]}
          >
            <Settings size={19} color={isDark ? '#FFFFFF' : '#07343D'} />
          </Pressable>
        </View>

        <View style={styles.tabsWrapper}>
          {(['Weekly', 'Monthly', 'World', 'Gym'] as const).map((period) => {
            const selected = activeFilter === period;
            return (
              <Pressable
                key={period}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setActiveFilter(period)}
                style={[
                  styles.tabPill,
                  selected ? styles.tabPillActive : isDark ? styles.tabPillInactive : styles.tabPillInactiveLight,
                ]}
              >
                <Text style={[
                  styles.tabLabel,
                  selected ? styles.tabLabelActive : isDark ? styles.tabLabelInactive : styles.tabLabelInactiveLight,
                ]}>
                  {period}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.weekLabel}>
          <Sparkles size={14} color={isDark ? '#7DE8FF' : '#007C99'} />
          <Text style={[styles.weekLabelText, !isDark && styles.weekLabelTextLight]}>
            {activeFilter === 'Weekly'
              ? `THIS WEEK · ${weekRangeLabel().toUpperCase()}`
              : activeFilter === 'Monthly'
                ? 'THIS MONTH'
                : activeFilter === 'World'
                  ? 'WORLD RANKINGS'
                  : user?.leaderboardGymId
                    ? `GYM RANKINGS · ${user.leaderboardGymName ?? ''}`.trim()
                    : 'HOME RANKINGS'}
          </Text>
        </View>

          <>
            {!isSheetExpanded && entries.length > 0 && (
              <View style={styles.mainPodium}>
                <LeaderboardRankings
                  entries={entries}
                  currentUserAvatarUrl={user?.avatarUrl}
                  tokens={tokens}
                  hideStandings
                />
              </View>
            )}
            <View style={[
              styles.bottomSheet,
              {
                backgroundColor: tokens.surface,
                borderTopColor: isDark ? 'rgba(255,255,255,0.15)' : tokens.border,
              },
              isSheetExpanded ? styles.bottomSheetExpanded : styles.bottomSheetDefault,
            ]}>
            <View style={styles.sheetHeader}>
              <Pressable
                onPress={() => setIsSheetExpanded((value) => !value)}
                accessibilityRole="button"
                accessibilityLabel={isSheetExpanded ? 'Collapse rankings sheet' : 'Expand rankings sheet'}
                style={styles.handleHitArea}
              >
                <View style={[styles.handleBar, !isDark && styles.handleBarLight]} />
              </Pressable>
              <View style={styles.legendRow}>
                <Text style={[
                  styles.legendTitle,
                  { color: isDark ? 'rgba(255,255,255,0.55)' : tokens.textSecondary },
                ]}>Rankings</Text>
                <View style={styles.legendRight}>
                  <Text style={[
                    styles.legendCaption,
                    { color: isDark ? 'rgba(255,255,255,0.75)' : tokens.textPrimary },
                  ]}>
                    {activeFilter === 'Gym' && !user?.leaderboardGymId
                      ? 'Home workouts'
                      : 'Workouts performed'}
                  </Text>
                </View>
              </View>
            </View>

            {isSheetExpanded && (
              <View style={styles.searchBoxWrapper}>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Filter rank 4+ by athlete or region..."
                  placeholderTextColor={tokens.textDisabled}
                  style={[
                    styles.searchInput,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: isDark ? 'rgba(255,255,255,0.2)' : tokens.border,
                      color: tokens.textPrimary,
                    },
                  ]}
                />
              </View>
            )}

            <ScrollView
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => void load(true)}
                  tintColor={isDark ? '#00b4d8' : '#007C99'}
                />
              }
            >
              {loading && <ActivityIndicator color="#00b4d8" style={{ marginVertical: 12 }} />}
              {error && <Text accessibilityRole="alert" style={[styles.errorText, { color: tokens.destructive }]}>{error}</Text>}
              {!user?.leaderboardOptIn && (
                <View style={[
                  styles.joinBanner,
                  {
                    borderColor: isDark ? 'rgba(255,255,255,0.15)' : tokens.border,
                    backgroundColor: isDark ? 'transparent' : 'rgba(255,255,255,0.82)',
                  },
                ]}>
                  <Text style={[styles.joinTitle, { color: tokens.textPrimary }]}>Join the leaderboard?</Text>
                  <Text style={[styles.joinDescription, { color: tokens.textSecondary }]}>
                    Your name, profile photo, and workout count will be visible to other participants. Workout details stay private.
                  </Text>
                  <Button disabled={updatingOptIn} onPress={() => void toggleOptIn()}>
                    {updatingOptIn ? 'Joining…' : 'Join leaderboard'}
                  </Button>
                </View>
              )}
              {!loading && !error && entries.length === 0 && (
                <View style={[
                  styles.emptyBox,
                  { borderColor: isDark ? 'rgba(255,255,255,0.15)' : tokens.border },
                ]}>
                  <Trophy size={34} color={isDark ? 'rgba(255,255,255,0.35)' : '#707070'} />
                  <Text style={[styles.emptyTitle, { color: tokens.textPrimary }]}>Your podium is waiting</Text>
                  <Text style={[styles.emptyDescription, { color: tokens.textSecondary }]}>
                    As more athletes opt in, you’ll see the weekly race take shape here.
                  </Text>
                </View>
              )}
              {entries.length > 0 && (
                <LeaderboardRankings
                  entries={entries}
                  currentUserAvatarUrl={user?.avatarUrl}
                  tokens={tokens}
                  query={isSheetExpanded ? searchQuery : ''}
                  hidePodium
                />
              )}
            </ScrollView>
          </View>
          </>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  topGradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 600 },
  safeArea: { flex: 1 },
  header: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonLight: {
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderColor: 'rgba(7,52,61,0.2)',
  },
  backButtonPressed: { backgroundColor: 'rgba(255,255,255,0.28)' },
  backButtonPressedLight: { backgroundColor: 'rgba(7,52,61,0.12)' },
  headerTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800' },
  headerTitleLight: { color: '#07343D' },
  tabsWrapper: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  tabPill: {
    minHeight: 44,
    flex: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: { backgroundColor: '#FFFFFF' },
  tabPillInactive: {
    backgroundColor: 'rgba(0,79,102,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  tabPillInactiveLight: {
    backgroundColor: 'rgba(255,255,255,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(7,52,61,0.2)',
  },
  tabLabel: { fontSize: 15, fontWeight: '800' },
  tabLabelActive: { color: '#007C99' },
  tabLabelInactive: { color: '#FFFFFF' },
  tabLabelInactiveLight: { color: '#16434B' },
  weekLabel: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  weekLabelText: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '800' },
  weekLabelTextLight: { color: 'rgba(7,52,61,0.78)' },
  bottomSheet: {
    flex: 1,
    backgroundColor: '#000000',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.15)',
  },
  bottomSheetDefault: { marginTop: 0 },
  bottomSheetExpanded: { marginTop: 4 },
  sheetHeader: {
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  handleHitArea: { width: 96, height: 24, alignItems: 'center', justifyContent: 'center' },
  handleBar: { width: 56, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.45)' },
  handleBarLight: { backgroundColor: 'rgba(10,10,10,0.2)' },
  legendRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  legendTitle: { color: 'rgba(255,255,255,0.55)', fontSize: 12 },
  legendRight: { flexDirection: 'row', alignItems: 'center' },
  legendCaption: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '700' },
  searchBoxWrapper: { paddingHorizontal: 16, paddingBottom: 12 },
  mainPodium: {
    height: 252,
    paddingHorizontal: 16,
  },
  searchInput: {
    height: 44,
    borderRadius: 12,
    backgroundColor: '#000000',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    color: '#FFFFFF',
  },
  scrollContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 28 },
  joinBanner: {
    gap: 10,
    padding: 14,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  joinTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  joinDescription: { color: '#A0A0A0', textAlign: 'center', lineHeight: 21 },
  joinWarning: { color: '#F87171', textAlign: 'center' },
  errorText: { color: '#F87171', textAlign: 'center', marginBottom: 12 },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: 16,
  },
  emptyTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', marginTop: 10 },
  emptyDescription: { color: '#A0A0A0', textAlign: 'center', lineHeight: 20, marginTop: 6, maxWidth: 260 },
  actionsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 16 },
  actionButton: { paddingHorizontal: 14, paddingVertical: 10 },
  actionText: { color: 'rgba(255,255,255,0.55)', textDecorationLine: 'underline', fontSize: 12 },
});
