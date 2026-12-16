import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { Alert, AppState, View, Text, ScrollView, Pressable, TextInput, Dimensions, RefreshControl, Animated, StatusBar, type ScrollViewInstance } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { localDb, generateId } from '../../db/localDb';
import { toLocalDateKey } from '../../lib/dates';
import { syncEngine } from '../../sync/syncEngine';
import {
  fetchMyLinks,
  fetchCoachDirectory,
  fetchCoachStats,
  fetchMyFollows,
  followCoach,
  unfollowCoach,
  checkFollowBackend,
  requestPairing,
  validatePairingFields,
  fetchCoachUnreadCount,
  subscribeMyMessages,
  fetchReviewsForCoach,
  fetchMyReview,
  upsertReview,
  assertSessionValid,
  describeCloudError,
  readDirectorySnapshot,
  writeDirectorySnapshot,
} from '../mycoach/myCoachService';
import {
  isLinkLive,
  programDaysLeft,
  type CoachCard as DirectoryCoach,
  type CoachClientLink,
  type CoachStats,
  type CoachReview,
} from '../../types';
import { GlassToggle } from '../../components/ui/GlassToggle';
import { safeStorage } from '../../storage/storageAdapter';
import { isPremiumUser } from '../../lib/premium';
import { PremiumSheet } from '../explore/PremiumSheet';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { apiUrl, authHeaders, isApiConfigured } from '../../lib/apiConfig';
import { getRecentChatMessages } from '../../lib/chatHistory';
import { ensureSupabaseSession } from '../auth/authService';
import { useKeyboardHeight } from '../../lib/useKeyboardHeight';
import { tap } from '../../lib/feedback';
import { SkeletonBlock } from '../../components/ui/BasicComponents';
import {
  asksAboutLastWorkout,
  asksAboutPersonalData,
  buildCoachContext,
  formatLatestWorkoutReply,
  type CoachContextInput,
} from './coachContext';
import { ChatStreamError, postChatStream } from '../../lib/chatStream';
import { activeAiCoachConsent, AI_COACH_CONSENT_VERSION } from '../../lib/consents';

/** One directory row: public card + aggregates + my relationship to them. */
export interface DirectoryEntry {
  coach: DirectoryCoach;
  stats: CoachStats | null;
  linkStatus: 'none' | 'pending' | 'active' | 'expired' | 'revoked';
  followed: boolean;
  daysLeft: number;
}

export function filterDirectory(coaches: DirectoryCoach[], query: string): DirectoryCoach[] {
  const q = query.trim().toLowerCase();
  if (!q) return coaches;
  return coaches.filter(
    (coach) =>
      coach.name.toLowerCase().includes(q) ||
      coach.gym.toLowerCase().includes(q) ||
      coach.bio.toLowerCase().includes(q) ||
      (coach.description ?? '').toLowerCase().includes(q) ||
      coach.specialties.some((s) => s.toLowerCase().includes(q))
  );
}

/** "New" when nobody has reviewed yet; otherwise e.g. "4.8". */
export function ratingLabel(avg: number | null, count: number): string {
  if (!count || avg == null) return 'New';
  return avg.toFixed(1);
}

/** Success share as "82%" or em-dash when there is nothing to measure yet. */
export function formatSuccessRate(rate: number | null): string {
  if (rate == null) return '—';
  return `${Math.round(rate * 100)}%`;
}

/** Unread marker for chat buttons — same green as the nav dot. */
const CHAT_DOT = {
  position: 'absolute' as const,
  top: 3,
  right: 3,
  width: 10,
  height: 10,
  borderRadius: 5,
  backgroundColor: '#22C55E',
};
import {
  Star,
  CheckCircle2,
  MessageCircle,
  UserPlus,
  MapPin,
  X,
  ShieldCheck,
  Search,
  ChevronLeft,
  Settings,
  Plus,
  Clock3,
} from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '../../components/ui/Modals';
import { ProfilePicturePreview } from '../../components/ui/ProfilePicturePreview';

export const CoachScreen: React.FC<{
  onManageCoach: () => void;
  onOpenChat: (coachId: string, coachName: string) => void;
}> = ({ onManageCoach, onOpenChat }) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'mine' | 'trainers'>('mine');
  // Seeded from the snapshot cache when revisiting the tab, so the list
  // renders instantly instead of flashing the loader on every visit.
  const [directory, setDirectory] = useState<DirectoryCoach[]>(() => readDirectorySnapshot()?.directory ?? []);
  const [links, setLinks] = useState<CoachClientLink[]>(() => readDirectorySnapshot()?.links ?? []);
  const [followedIds, setFollowedIds] = useState<string[]>(() => readDirectorySnapshot()?.follows ?? []);
  const [statsMap, setStatsMap] = useState<Record<string, CoachStats | null>>(() => readDirectorySnapshot()?.statsMap ?? {});
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connectId, setConnectId] = useState<string | null>(null);
  const [rateId, setRateId] = useState<string | null>(null);
  // Cold start with no cache shows the loader; revisits render instantly.
  const [loading, setLoading] = useState(() => !readDirectorySnapshot());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Unread per coach — drives the green dots on the chat buttons below.
  const [unreadByCoach, setUnreadByCoach] = useState<Record<string, number>>({});

  const refresh = async () => {
    setError(null);
    try {
      // Session first: a dead token makes EVERYTHING (directory, links,
      // follows) come back as valid-looking empty lists via RLS. Fail loud.
      await assertSessionValid();
      // Follow table must exist before any follow/fetch-my-follows call.
      const followCheck = await checkFollowBackend();
      if (followCheck) {
        setError(followCheck);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      const [coaches, rows, follows] = await Promise.all([
        fetchCoachDirectory(),
        fetchMyLinks(),
        fetchMyFollows().catch(() => [] as string[]),
      ]);
      // Links without directory rows is contradictory (deleted listings?) —
      // don't declare "no coaches on the platform" for it.
      if (coaches.length === 0 && rows.length > 0) {
        throw new Error('DIRECTORY_INCONSISTENT');
      }
      setDirectory(coaches);
      setLinks(rows);
      setFollowedIds(follows);
      const settled = await Promise.all(
        coaches.map(async (c) => {
          try {
            return [c.id, await fetchCoachStats(c.id)] as const;
          } catch {
            return [c.id, null] as const;
          }
        })
      );
      const map: Record<string, CoachStats | null> = {};
      for (const [id, stats] of settled) map[id] = stats;
      setStatsMap(map);
      writeDirectorySnapshot({ directory: coaches, links: rows, follows, statsMap: map });
    } catch (e) {
      setError(describeCloudError(e, 'Loading coaches'));
    }
  };

  useEffect(() => {
    // Cached revisit: render instantly, refresh quietly in the background.
    if (readDirectorySnapshot()) {
      setLoading(false);
      void refresh();
      return;
    }
    setLoading(true);
    void refresh().finally(() => {
      setLoading(false);
      setRefreshing(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    void refresh().finally(() => setRefreshing(false));
  };

  // Per-coach unread counts for the My Coach chat buttons. Re-runs when the
  // link list changes (accept/revoke), and on any inbound message insert so
  // the dot lights while the user sits on the Trainers sub-tab.
  const refreshUnread = useCallback(async (coachIds: string[]) => {
    if (coachIds.length === 0) {
      setUnreadByCoach({});
      return;
    }
    const settled = await Promise.all(
      coachIds.map(async (id) => [id, await fetchCoachUnreadCount(id)] as const)
    );
    const map: Record<string, number> = {};
    for (const [id, count] of settled) {
      if (count > 0) map[id] = count;
    }
    setUnreadByCoach(map);
  }, []);

  useEffect(() => {
    void refreshUnread([...new Set(links.map((l) => l.coachId))]);
  }, [links, refreshUnread]);

  useEffect(() => {
    // Mount-only subscription: an insert refreshes just that coach's count
    // (merged, so the other coaches' dots survive) without rebuilding the
    // channel on every link change.
    const unsub = subscribeMyMessages((msg) => {
      void fetchCoachUnreadCount(msg.coachId).then((count) => {
        setUnreadByCoach((prev) => {
          const next = { ...prev };
          if (count > 0) next[msg.coachId] = count;
          else delete next[msg.coachId];
          return next;
        });
      });
    });
    return unsub;
  }, []);

  const linkByCoach = useMemo(() => {
    const map = new Map<string, CoachClientLink>();
    for (const l of links) map.set(l.coachId, l);
    return map;
  }, [links]);

  const followedSet = useMemo(() => new Set(followedIds), [followedIds]);

  const entries: DirectoryEntry[] = useMemo(
    () =>
      directory.map((coach) => {
        const link = linkByCoach.get(coach.id);
        const live = link ? isLinkLive(link) : false;
        const linkStatus = !link || link.status === 'revoked'
          ? 'none'
          : live ? 'active' : link.status === 'pending' ? 'pending' : 'expired';
        return {
          coach,
          stats: statsMap[coach.id] ?? null,
          linkStatus,
          followed: followedSet.has(coach.id),
          daysLeft: link ? programDaysLeft(link) : 0,
        };
      }),
    [directory, linkByCoach, statsMap, followedSet]
  );

  const mineEntries = useMemo(
    () => entries.filter((e) => e.linkStatus === 'active' || e.linkStatus === 'pending' || e.linkStatus === 'expired'),
    [entries]
  );

  const trainerEntries = useMemo(() => {
    const filtered = filterDirectory(
      entries.map((e) => e.coach),
      searchQuery
    );
    const byId = new Map(entries.map((e) => [e.coach.id, e]));
    const matched = filtered
      .map((c) => byId.get(c.id))
      .filter((e): e is DirectoryEntry => !!e);
    // Followed coaches pin to the top, then alphabetical.
    return [...matched].sort((a, b) => {
      if (a.followed !== b.followed) return a.followed ? -1 : 1;
      return a.coach.name.localeCompare(b.coach.name);
    });
  }, [entries, searchQuery]);

  const selected = selectedId ? entries.find((e) => e.coach.id === selectedId) ?? null : null;
  const connectCoach = connectId ? directory.find((c) => c.id === connectId) ?? null : null;
  const rateEntry = rateId ? entries.find((e) => e.coach.id === rateId) ?? null : null;

  const handleConnect = async (coachId: string, details: { contact: string; goals: string; message: string }) => {
    setBusyId(coachId);
    setConnectError(null);
    try {
      // Same identity in both apps (Uber model): connecting to yourself is a
      // no-op the database would reject — catch it here with a clear message.
      if (localDb.getUser()?.id === coachId) {
        setConnectError("That's your own coach listing — you can't connect to yourself.");
        return;
      }
      await requestPairing(coachId, { name: localDb.getUser()?.name || '', ...details });
      const user = localDb.getUser();
      if (user) {
        localDb.addConsent({
          id: generateId(),
          userId: user.id,
          type: 'coach_sharing',
          documentVersion: '1.0',
          acceptedAt: new Date().toISOString(),
        });
        syncEngine.triggerSync('coach_pair').catch(() => {});
      }
      setConnectId(null);
      setSelectedId(null);
      await refresh();
    } catch (e) {
      setConnectError(describeCloudError(e, 'Connect request'));
    } finally {
      setBusyId(null);
    }
  };

  const handleFollowToggle = async (entry: DirectoryEntry) => {
    if (localDb.getUser()?.id === entry.coach.id) {
      setError("You can't follow your own coach account.");
      return;
    }
    // Optimistic flip: the button and sort order update instantly, then the
    // server call reconciles. Roll back on failure.
    const wasFollowed = entry.followed;
    const previousFollows = followedIds;
    const optimisticFollows = wasFollowed
      ? previousFollows.filter((id) => id !== entry.coach.id)
      : [...previousFollows, entry.coach.id];
    tap();
    setBusyId(entry.coach.id);
    setFollowedIds(optimisticFollows);
    try {
      if (wasFollowed) await unfollowCoach(entry.coach.id);
      else await followCoach(entry.coach.id);
      let resolvedFollows = optimisticFollows;
      try {
        resolvedFollows = await fetchMyFollows();
      } catch (e) {
        setError(`${describeCloudError(e, 'Refreshing follow status')} Your follow may have been saved; pull to refresh.`);
      }
      setFollowedIds(resolvedFollows);
      writeDirectorySnapshot({
        directory,
        links,
        follows: resolvedFollows,
        statsMap,
      });
    } catch (e: any) {
      setFollowedIds(previousFollows);
      writeDirectorySnapshot({
        directory,
        links,
        follows: previousFollows,
        statsMap,
      });
      setError(describeCloudError(e, 'Follow'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.textSecondary} />
        }
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 96,
        }}
      >
        {/* Header */}
        <View className="mb-4">
          <Text className="text-2xl font-black" style={{ color: tokens.textPrimary }}>
            Coaches
          </Text>
          <Text className="text-sm mt-1" style={{ color: tokens.textSecondary }}>
            Your coaches and trainers on the platform.
          </Text>
        </View>

        <View className="mb-6">
          <GlassToggle<'mine' | 'trainers'>
            options={[
              { value: 'mine', label: `My Coach${mineEntries.length > 0 ? ` (${mineEntries.length})` : ''}` },
              { value: 'trainers', label: 'Trainers' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
        {error && (
          <Text
            accessibilityRole="alert"
            className="text-xs mb-4"
            style={{ color: tokens.destructive }}
          >
            {error}
          </Text>
        )}

        {loading ? (
          <View style={{ gap: 12 }} accessibilityLabel="Loading coaches">
            {[0, 1, 2].map((i) => (
              <View
                key={`coach-skeleton-${i}`}
                className="p-4 rounded-3xl border"
                style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, gap: 10 }}
              >
                <View className="flex-row items-center" style={{ gap: 12 }}>
                  <SkeletonBlock width={48} height={48} radius={24} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <SkeletonBlock width="60%" height={14} />
                    <SkeletonBlock width="40%" height={12} />
                  </View>
                </View>
                <SkeletonBlock width="100%" height={36} radius={12} />
              </View>
            ))}
          </View>
        ) : error && entries.length === 0 ? (
          <View className="items-center py-12 rounded-3xl border border-dashed" style={{ borderColor: tokens.border }}>
            <Text className="font-bold mb-1" style={{ color: tokens.textPrimary }}>Couldn't load coaches</Text>
            <Text className="text-xs mb-3" style={{ color: tokens.textSecondary }}>{error}</Text>
            <Text className="text-xs font-bold" style={{ color: tokens.accent }} onPress={onRefresh}>
              Tap to retry
            </Text>
          </View>
        ) : tab === 'mine' ? (
          <MyCoachSection
            entries={mineEntries}
            unreadByCoach={unreadByCoach}
            onOpenChat={onOpenChat}
            onManageCoach={onManageCoach}
          />
        ) : (
          <>
            {/* Search */}
            <View className="relative mb-6">
              <View className="absolute left-4 top-3.5 z-10">
                <Search size={18} color={tokens.textDisabled} />
              </View>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search by name or specialty..."
                placeholderTextColor={tokens.textDisabled}
                className="w-full pl-11 pr-4 py-3 rounded-2xl border"
                style={{
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: tokens.border,
                  color: tokens.textPrimary,
                }}
              />
            </View>

            {/* Grid */}
            {trainerEntries.length === 0 ? (
              <View className="items-center py-12 rounded-3xl border border-dashed" style={{ borderColor: tokens.border }}>
                <Text className="font-bold mb-1" style={{ color: tokens.textPrimary }}>
                  {directory.length === 0 ? 'No coaches on the platform yet' : 'No coaches found'}
                </Text>
                <Text className="text-xs" style={{ color: tokens.textSecondary }}>
                  {directory.length === 0 ? 'Check back soon.' : 'Try a different keyword.'}
                </Text>
              </View>
            ) : (
              <View className="flex-row flex-wrap justify-between">
                {trainerEntries.map((entry) => (
                  <CoachCard
                    key={entry.coach.id}
                    entry={entry}
                    busy={busyId === entry.coach.id}
                    onPress={() => setSelectedId(entry.coach.id)}
                    onConnect={() => {
                      setConnectError(null);
                      setConnectId(entry.coach.id);
                    }}
                    onFollow={() => void handleFollowToggle(entry)}
                  />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Modal Detail */}
      {selected && (
        <CoachDetailModal
          entry={selected}
          busy={busyId === selected.coach.id}
          onClose={() => setSelectedId(null)}
          onConnect={() => {
            setSelectedId(null);
            setConnectError(null);
            setConnectId(selected.coach.id);
          }}
          onFollow={() => void handleFollowToggle(selected)}
          onMessage={() => {
            setSelectedId(null);
            onOpenChat(selected.coach.id, selected.coach.name);
          }}
          onRate={() => {
            setSelectedId(null);
            setRateId(selected.coach.id);
          }}
        />
      )}

      {/* Connect sheet */}
      {connectCoach && (
        <ConnectSheet
          coach={connectCoach}
          busy={busyId === connectCoach.id}
          error={connectError}
          onClose={() => {
            setConnectId(null);
            setConnectError(null);
          }}
          onSend={(details) => void handleConnect(connectCoach.id, details)}
        />
      )}

      {/* Rate sheet */}
      {rateEntry && (
        <RateSheet
          entry={rateEntry}
          onClose={() => setRateId(null)}
          onSaved={() => {
            setRateId(null);
            void refresh();
          }}
        />
      )}
    </View>
  );
};

const CoachCard: React.FC<{
  entry: DirectoryEntry;
  busy: boolean;
  onPress: () => void;
  onConnect: () => void;
  onFollow: () => void;
}> = React.memo(({ entry, busy, onPress, onConnect, onFollow }) => {
  const { tokens } = useTheme();
  const screenWidth = Dimensions.get('window').width;
  const cardWidth = (screenWidth - 48) / 2;
  const { coach, stats } = entry;
  const reviewCount = stats?.reviewCount ?? 0;

  return (
    <Pressable
      onPress={onPress}
      className="mb-4 rounded-3xl overflow-hidden border shadow-sm"
      style={{
        width: cardWidth,
        backgroundColor: tokens.surfaceElevated,
        borderColor: tokens.border,
      }}
    >
      <View className="w-full relative items-center pt-5 pb-3" style={{ backgroundColor: tokens.surface }}>
        <ProfilePicturePreview
          avatarUrl={coach.avatarUrl}
          name={coach.name}
          size={64}
        />
        <View className="absolute top-3 right-3 bg-black/60 px-2 py-1 rounded-full flex-row items-center">
          {reviewCount > 0 ? (
            <>
              <Star size={10} color="#FBBF24" fill="#FBBF24" />
              <Text className="text-white text-[10px] font-bold ml-1">
                {ratingLabel(stats?.avgRating ?? null, reviewCount)}
              </Text>
            </>
          ) : (
            <Text className="text-white text-[10px] font-bold">New</Text>
          )}
        </View>
        {entry.followed && (
          <View className="absolute top-3 left-3 px-2 py-1 rounded-full" style={{ backgroundColor: tokens.surfaceElevated }}>
            <Text className="text-[10px] font-bold" style={{ color: tokens.textSecondary }}>
              Following
            </Text>
          </View>
        )}
      </View>

      <View className="p-3">
        <Text className="text-sm font-bold" style={{ color: tokens.textPrimary }} numberOfLines={1}>
          {coach.name}
        </Text>
        <Text className="text-[10px] font-bold mb-1" style={{ color: tokens.textSecondary }} numberOfLines={1}>
          {coach.gym || coach.specialties.slice(0, 2).join(' · ') || 'Coach'}
        </Text>
        <Text className="text-[10px] mb-2" style={{ color: tokens.textSecondary }} numberOfLines={1}>
          {reviewCount > 0
            ? `${reviewCount} review${reviewCount === 1 ? '' : 's'} · ${stats?.followerCount ?? 0} followers`
            : `${stats?.followerCount ?? 0} followers · No reviews yet`}
        </Text>
        {entry.linkStatus === 'none' || entry.linkStatus === 'revoked' ? (
          <View className="flex-row" style={{ gap: 6 }}>
            <Pressable
              onPress={onConnect}
              disabled={busy}
              className="flex-1 py-2 rounded-xl flex-row items-center justify-center"
              style={{ backgroundColor: '#22C55E', opacity: busy ? 0.6 : 1 }}
            >
              <UserPlus size={12} color="#000000" />
              <Text className="text-[10px] font-bold ml-1" style={{ color: '#000000' }}>
                Connect
              </Text>
            </Pressable>
            <Pressable
              onPress={onFollow}
              disabled={busy}
              className="flex-1 py-2 rounded-xl flex-row items-center justify-center border"
              style={{
                backgroundColor: entry.followed ? tokens.surfaceElevated : '#3B82F6',
                borderColor: entry.followed ? tokens.border : '#3B82F6',
                opacity: busy ? 0.6 : 1,
              }}
            >
              <Text className="text-[10px] font-bold" style={{ color: entry.followed ? tokens.textPrimary : '#FFFFFF' }}>
                {entry.followed ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
          </View>
        ) : entry.linkStatus === 'pending' ? (
          <View className="py-2 rounded-xl flex-row items-center justify-center border" style={{ borderColor: tokens.border }}>
            <Text className="text-[10px] font-bold" style={{ color: tokens.textSecondary }}>
              Requested
            </Text>
          </View>
        ) : (
          <View className="py-2 rounded-xl flex-row items-center justify-center" style={{ backgroundColor: tokens.surface }}>
            <CheckCircle2 size={12} color="#10B981" />
            <Text className="text-[10px] font-bold ml-1" style={{ color: '#10B981' }}>
              {entry.linkStatus === 'active' ? 'Connected' : 'Program ended'}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const MyCoachSection: React.FC<{
  entries: DirectoryEntry[];
  /** coachId -> unread count; a positive value shows a green dot. */
  unreadByCoach: Record<string, number>;
  onOpenChat: (coachId: string, coachName: string) => void;
  onManageCoach: () => void;
}> = ({ entries, unreadByCoach, onOpenChat, onManageCoach }) => {
  const { tokens } = useTheme();
  if (entries.length === 0) {
    return (
      <View className="items-center py-12 rounded-3xl border border-dashed" style={{ borderColor: tokens.border }}>
        <Text className="font-bold mb-1" style={{ color: tokens.textPrimary }}>No coach yet</Text>
        <Text className="text-xs mb-3" style={{ color: tokens.textSecondary }}>
          Browse Trainers to connect or follow a coach.
        </Text>
        <Text className="text-xs font-bold" style={{ color: tokens.accent }} onPress={onManageCoach}>
          Pair with a code instead
        </Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {/* Section header: title left, single Settings action top-right that
          opens management for every coach (sharing, revoke, pairing). */}
      <View className="flex-row items-center justify-between">
        <Text className="font-bold" style={{ color: tokens.textPrimary }}>
          My Coach{entries.length > 1 ? ` (${entries.length})` : ''}
        </Text>
        <Pressable
          onPress={onManageCoach}
          accessibilityLabel="Manage coaches"
          accessibilityHint="Open settings to manage every coach"
          hitSlop={8}
          className="p-2 rounded-full border"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <Settings size={18} color={tokens.textPrimary} />
        </Pressable>
      </View>
      {entries.map((entry) => {
        const live = entry.linkStatus === 'active';
        const hasUnread = (unreadByCoach[entry.coach.id] ?? 0) > 0;
        return (
          <View
            key={entry.coach.id}
            className="p-4 rounded-3xl border"
            style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}
          >
            <View className="flex-row items-center">
              <ProfilePicturePreview
                avatarUrl={entry.coach.avatarUrl}
                name={entry.coach.name}
                size={48}
              />
              <View className="flex-1 ml-3">
                <Text className="font-bold" style={{ color: tokens.textPrimary }} numberOfLines={1}>
                  {entry.coach.name}
                </Text>
                <Text className="text-xs" style={{ color: tokens.textSecondary }}>
                  {entry.linkStatus === 'pending'
                    ? 'Request pending'
                    : entry.linkStatus === 'expired'
                      ? 'Program ended'
                      : `${entry.daysLeft} day${entry.daysLeft === 1 ? '' : 's'} left in program`}
                </Text>
              </View>
              {live && (
                <Pressable
                  onPress={() => onOpenChat(entry.coach.id, entry.coach.name)}
                  className="p-2 rounded-full"
                  style={{ backgroundColor: tokens.surface }}
                  accessibilityLabel={`Chat with ${entry.coach.name}`}
                >
                  <MessageCircle size={16} color={tokens.textPrimary} />
                  {hasUnread ? (
                    <View
                      accessibilityRole="text"
                      accessibilityLabel={`New message from ${entry.coach.name}`}
                      style={CHAT_DOT}
                    />
                  ) : null}
                </Pressable>
              )}
            </View>
            {live && (
              <View className="flex-row mt-3" style={{ gap: 8 }}>
                <Pressable
                  onPress={() => onOpenChat(entry.coach.id, entry.coach.name)}
                  className="flex-1 py-2 rounded-xl flex-row items-center justify-center"
                  style={{ backgroundColor: tokens.success }}
                >
                  <MessageCircle size={14} color="#091317" />
                  <Text className="text-xs font-bold ml-1" style={{ color: '#091317' }}>
                    Chat
                  </Text>
                  {hasUnread ? (
                    <View
                      accessibilityRole="text"
                      accessibilityLabel={`New message from ${entry.coach.name}`}
                      style={[CHAT_DOT, { top: 5, right: 8 }]}
                    />
                  ) : null}
                </Pressable>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
};

const CoachDetailModal: React.FC<{
  entry: DirectoryEntry;
  busy: boolean;
  onClose: () => void;
  onConnect: () => void;
  onFollow: () => void;
  onMessage: () => void;
  onRate: () => void;
}> = ({ entry, busy, onClose, onConnect, onFollow, onMessage, onRate }) => {
  const { tokens } = useTheme();
  const { coach, stats } = entry;
  const reviewCount = stats?.reviewCount ?? 0;
  const live = entry.linkStatus === 'active';

  return (
    <BottomSheet
      isOpen
      onClose={onClose}
      maxHeight={Math.round(Dimensions.get('window').height * 0.85)}
      scroll={false}
      header={
          <View className="px-5 py-4 flex-row items-center justify-between border-b" style={{ borderColor: tokens.border }}>
            <View className="flex-row items-center">
              <ShieldCheck size={18} color={tokens.accent} />
              <Text className="ml-2 font-bold" style={{ color: tokens.textPrimary }}>Verified Profile</Text>
            </View>
            <Pressable onPress={onClose} className="p-2 rounded-full" style={{ backgroundColor: tokens.surfaceElevated }}>
              <X size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>
      }
    >

          <ScrollView className="p-5 flex-1" showsVerticalScrollIndicator={false}>
            <View className="flex-row mb-6">
              <ProfilePicturePreview
                avatarUrl={coach.avatarUrl}
                name={coach.name}
                size={96}
                displayWidth={96}
                displayHeight={128}
                displayBorderRadius={16}
              />
              <View className="flex-1 ml-4">
                <View className="flex-row items-center mb-1">
                  <Text className="text-xl font-bold mr-2" style={{ color: tokens.textPrimary }}>{coach.name}</Text>
                  <CheckCircle2 size={16} color={tokens.accent} />
                </View>
                <Text className="text-xs font-bold mb-2" style={{ color: tokens.textSecondary }}>
                  {coach.gym || coach.specialties.slice(0, 2).join(' · ') || 'Coach'}
                </Text>
                <View className="flex-row items-center mb-4">
                  <MapPin size={12} color={tokens.textSecondary} />
                  <Text className="text-[10px] ml-1 mr-2" style={{ color: tokens.textSecondary }}>
                    {coach.gym || 'Independent'}
                  </Text>
                </View>

                <View className="flex-row gap-2">
                  <View className="flex-1 items-center p-2 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
                      {stats?.followerCount ?? 0}
                    </Text>
                    <Text className="text-[8px]" style={{ color: tokens.textSecondary }}>Followers</Text>
                  </View>
                  <View className="flex-1 items-center p-2 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
                      {reviewCount > 0 ? `${ratingLabel(stats?.avgRating ?? null, reviewCount)}★` : 'New'}
                    </Text>
                    <Text className="text-[8px]" style={{ color: tokens.textSecondary }}>Rating</Text>
                  </View>
                  <View className="flex-1 items-center p-2 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
                      {formatSuccessRate(stats?.successRate ?? null)}
                    </Text>
                    <Text className="text-[8px]" style={{ color: tokens.textSecondary }}>Success</Text>
                  </View>
                </View>
              </View>
            </View>

            {coach.bio ? (
              <View className="mb-6 p-4 rounded-2xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                <Text className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: tokens.textSecondary }}>About</Text>
                <Text className="text-xs leading-relaxed" style={{ color: tokens.textSecondary }}>{coach.bio}</Text>
              </View>
            ) : null}

            {coach.description ? (
              <View className="mb-6 p-4 rounded-2xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                <Text className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: tokens.textSecondary }}>Description</Text>
                <Text className="text-xs leading-relaxed" style={{ color: tokens.textSecondary }}>{coach.description}</Text>
              </View>
            ) : null}

            {coach.specialties.length > 0 && (
              <View className="mb-6">
                <Text className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: tokens.textSecondary }}>Specialties</Text>
                <View className="flex-row flex-wrap">
                  {coach.specialties.map(s => (
                    <View key={s} className="mr-2 mb-2 px-3 py-1 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                      <Text className="text-xs" style={{ color: tokens.textPrimary }}>✓ {s}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <Pressable
              onPress={onRate}
              className="mb-6 p-4 rounded-2xl border flex-row items-center justify-between"
              style={{ borderColor: tokens.border }}
            >
              <View>
                <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
                  {reviewCount > 0 ? `${reviewCount} review${reviewCount === 1 ? '' : 's'}` : 'No reviews yet'}
                </Text>
                <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>
                  Trained with {coach.name.split(' ')[0] || 'this coach'}? Leave a rating
                </Text>
              </View>
              <Star size={16} color="#FBBF24" fill="#FBBF24" />
            </Pressable>
          </ScrollView>

          <View className="p-5 border-t" style={{ borderColor: tokens.border, backgroundColor: tokens.surfaceElevated }}>
            {live && (
              <Pressable
                onPress={onMessage}
                className="py-3 rounded-xl border flex-row items-center justify-center mb-3"
                style={{ backgroundColor: '#22C55E', borderColor: '#22C55E' }}
              >
                <MessageCircle size={16} color="#000000" />
                <Text className="ml-2 font-bold text-xs" style={{ color: '#000000' }}>Message</Text>
              </Pressable>
            )}
            <View className="flex-row gap-3">
              {entry.linkStatus === 'none' || entry.linkStatus === 'revoked' ? (
                <Pressable
                  onPress={onConnect}
                  disabled={busy}
                  className="flex-1 py-3 rounded-xl flex-row items-center justify-center"
                  style={{ backgroundColor: '#22C55E', opacity: busy ? 0.6 : 1 }}
                >
                  <UserPlus size={16} color="#000000" />
                  <Text className="ml-2 font-bold text-xs" style={{ color: '#000000' }}>Connect</Text>
                </Pressable>
              ) : (
                <View
                  className="flex-1 py-3 rounded-xl flex-row items-center justify-center"
                  style={{ backgroundColor: tokens.surface }}
                >
                  <CheckCircle2 size={16} color="#10B981" />
                  <Text className="ml-2 font-bold text-xs" style={{ color: '#10B981' }}>
                    {entry.linkStatus === 'pending' ? 'Requested' : entry.linkStatus === 'active' ? 'Connected' : 'Program ended'}
                  </Text>
                </View>
              )}
              <Pressable
                onPress={onFollow}
                disabled={busy}
                className="flex-1 py-3 rounded-xl border flex-row items-center justify-center"
                style={{ backgroundColor: entry.followed ? tokens.surfaceElevated : '#3B82F6', borderColor: entry.followed ? tokens.border : '#3B82F6', opacity: busy ? 0.6 : 1 }}
              >
                <Text className="font-bold text-xs" style={{ color: entry.followed ? tokens.textPrimary : '#FFFFFF' }}>
                  {entry.followed ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
            </View>
          </View>
    </BottomSheet>
  );
};

const ConnectSheet: React.FC<{
  coach: DirectoryCoach;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSend: (details: { contact: string; goals: string; message: string }) => void;
}> = ({ coach, busy, error, onClose, onSend }) => {
  const { tokens } = useTheme();
  const [contact, setContact] = useState('');
  const [goals, setGoals] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const remaining = 500 - message.trim().length;

  const handleSend = () => {
    const fieldError = validatePairingFields(contact, goals);
    if (fieldError) {
      setFormError(fieldError);
      return;
    }
    setFormError(null);
    onSend({ contact: contact.trim(), goals: goals.trim(), message: message.trim().slice(0, 500) });
  };

  const inputStyle = {
    backgroundColor: tokens.surfaceElevated,
    borderColor: tokens.border,
    color: tokens.textPrimary,
  };

  return (
    <BottomSheet
      isOpen
      onClose={onClose}
      maxHeight={Math.round(Dimensions.get('window').height * 0.85)}
      header={
        <View className="px-5 py-4 flex-row items-center justify-between border-b" style={{ borderColor: tokens.border }}>
          <Text className="font-bold" style={{ color: tokens.textPrimary }}>
            Connect with {coach.name.split(' ')[0] || 'coach'}
          </Text>
          <Pressable onPress={onClose} className="p-2 rounded-full" style={{ backgroundColor: tokens.surfaceElevated }}>
            <X size={16} color={tokens.textSecondary} />
          </Pressable>
        </View>
      }
    >
      <View className="p-5" style={{ gap: 12 }}>
        <Text className="text-xs" style={{ color: tokens.textSecondary }}>
          The coach sees this with your request and decides whether to accept.
        </Text>
        <View style={{ gap: 4 }}>
          <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
            WhatsApp number
          </Text>
          <TextInput
            value={contact}
            onChangeText={(t) => setContact(t.slice(0, 200))}
            placeholder="+91 98765 43210"
            placeholderTextColor={tokens.textDisabled}
            className="w-full p-4 rounded-2xl border"
            style={inputStyle}
          />
        </View>
        <View style={{ gap: 4 }}>
          <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
            Your goals
          </Text>
          <TextInput
            value={goals}
            onChangeText={(t) => setGoals(t.slice(0, 500))}
            placeholder="e.g. Lose 8 kg in 4 months and build upper-body strength"
            placeholderTextColor={tokens.textDisabled}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            className="w-full p-4 rounded-2xl border"
            style={{ ...inputStyle, minHeight: 84 }}
          />
        </View>
        <View style={{ gap: 4 }}>
          <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
            Message for coach (optional)
          </Text>
          <TextInput
            value={message}
            onChangeText={(t) => setMessage(t.slice(0, 500))}
            placeholder="Anything they should know first — injuries, schedule…"
            placeholderTextColor={tokens.textDisabled}
            multiline
            numberOfLines={2}
            textAlignVertical="top"
            className="w-full p-4 rounded-2xl border"
            style={{ ...inputStyle, minHeight: 72 }}
          />
        </View>
        <Text className="text-[10px] text-right" style={{ color: tokens.textSecondary }}>
          {remaining} characters left
        </Text>
        {(formError || error) && (
          <View
            className="p-3 rounded-2xl border"
            style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive }}
          >
            <Text className="text-xs font-bold" style={{ color: tokens.destructive }}>
              {formError || error}
            </Text>
          </View>
        )}
        <Pressable
          onPress={handleSend}
          disabled={busy}
          className="py-3 rounded-xl flex-row items-center justify-center"
          style={{ backgroundColor: '#22C55E', opacity: busy ? 0.6 : 1 }}
        >
          <Text className="font-bold text-xs" style={{ color: '#000000' }}>
            {busy ? 'Sending…' : 'Send Request'}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
};

const RateSheet: React.FC<{
  entry: DirectoryEntry;
  onClose: () => void;
  onSaved: () => void;
}> = ({ entry, onClose, onSaved }) => {
  const { tokens } = useTheme();
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [reviews, setReviews] = useState<CoachReview[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [all, mine] = await Promise.all([
          fetchReviewsForCoach(entry.coach.id).catch(() => [] as CoachReview[]),
          fetchMyReview(entry.coach.id).catch(() => null),
        ]);
        if (cancelled) return;
        setReviews(all);
        if (mine) {
          setRating(mine.rating);
          setBody(mine.body);
        }
      } catch {
        // leave empty — form still works
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entry.coach.id]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await upsertReview(entry.coach.id, rating, body);
      onSaved();
    } catch (e: any) {
      setError(
        e?.message === 'INVALID_RATING'
          ? 'Pick 1 to 5 stars.'
          : 'Only clients this coach has accepted can review. Connect first.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      isOpen
      onClose={onClose}
      maxHeight={Math.round(Dimensions.get('window').height * 0.75)}
      scroll={false}
      header={
        <View className="px-5 py-4 flex-row items-center justify-between border-b" style={{ borderColor: tokens.border }}>
          <Text className="font-bold" style={{ color: tokens.textPrimary }}>
            Rate {entry.coach.name.split(' ')[0] || 'coach'}
          </Text>
          <Pressable onPress={onClose} className="p-2 rounded-full" style={{ backgroundColor: tokens.surfaceElevated }}>
            <X size={16} color={tokens.textSecondary} />
          </Pressable>
        </View>
      }
    >
      <ScrollView className="p-5 flex-1" showsVerticalScrollIndicator={false}>
        <View className="flex-row mb-3" style={{ gap: 8 }}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Pressable
              key={star}
              onPress={() => setRating(star)}
              accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
              className="p-1"
            >
              <Star
                size={28}
                color="#FBBF24"
                fill={star <= rating ? '#FBBF24' : 'transparent'}
              />
            </Pressable>
          ))}
        </View>
        <TextInput
          value={body}
          onChangeText={(t) => setBody(t.slice(0, 1000))}
          placeholder="What was training like? (optional)"
          placeholderTextColor={tokens.textDisabled}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          className="w-full p-4 rounded-2xl border mb-3"
          style={{
            minHeight: 90,
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.border,
            color: tokens.textPrimary,
          }}
        />
        {error && (
          <Text className="text-xs mb-3" style={{ color: tokens.destructive }}>
            {error}
          </Text>
        )}
        <Pressable
          onPress={() => void handleSave()}
          disabled={saving}
          className="py-3 rounded-xl flex-row items-center justify-center mb-6"
          style={{ backgroundColor: tokens.accent, opacity: saving ? 0.6 : 1 }}
        >
          <Text className="font-bold text-xs" style={{ color: tokens.onAccent }}>
            {saving ? 'Saving…' : 'Save Rating'}
          </Text>
        </Pressable>

        <Text className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: tokens.textSecondary }}>
          Reviews ({reviews.length})
        </Text>
        {reviews.length === 0 ? (
          <Text className="text-xs mb-6" style={{ color: tokens.textSecondary }}>
            No reviews yet — yours could be the first.
          </Text>
        ) : (
          <View className="mb-6" style={{ gap: 8 }}>
            {reviews.map((r) => (
              <View
                key={r.id}
                className="p-3 rounded-2xl border"
                style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}
              >
                <View className="flex-row items-center mb-1" style={{ gap: 4 }}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} size={10} color="#FBBF24" fill={s <= r.rating ? '#FBBF24' : 'transparent'} />
                  ))}
                </View>
                {r.body ? (
                  <Text className="text-xs" style={{ color: tokens.textPrimary }}>{r.body}</Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </BottomSheet>
  );
};

type ChatMessage = { role: 'user' | 'assistant'; content: string; paywall?: boolean };

/** Shown instead of an AI answer when the athlete holds no membership. */
export const AI_MEMBERSHIP_PROMPT =
  'REPLOOP AI is a member-only feature. Get a membership to keep chatting with your AI coach.';

/** Gemini can take longer under load; keep the client timeout above normal cold-start latency. */
const CHAT_TIMEOUT_MS = 90000;
/**
 * A compact snapshot of the athlete's own data, sent alongside the chat so the
 * Coach can answer from their logs instead of generic advice. The server
 * injects this into the system prompt. Keep it small — it is token spend on
 * every turn — and prefer derived totals over raw rows.
 */
function getCoachContextInput(): CoachContextInput {
  return {
    today: toLocalDateKey(new Date()),
    user: localDb.getUser(),
    diet: localDb.getDietProfile(),
    foodLogs: localDb.getFoodLogs(),
    measurements: localDb.getBodyMeasurements(),
    sessions: localDb.getSessions(),
    sets: localDb.getSets(),
    templates: localDb.getTemplates(),
  };
}

function getCoachContext(question: string) {
  return buildCoachContext(question, getCoachContextInput());
}

function isCasualGreeting(message: string): boolean {
  const normalized = message.trim().replace(/[.!?]/g, '');
  return /^(?:(?:hi|hello|hey|hiya|howdy)(?:\s+there)?[,]?\s+)?how are you(?: doing)?(?: today)?$/i
    .test(normalized);
}

const AI_CHAT_GREETING: ChatMessage = {
  role: 'assistant',
  content: 'Hello! I am your REPLOOP AI Coach. How can I help you today?',
};
/** Bound so reinstall-scale histories can't bloat the persisted blob. */
const AI_CHAT_MAX_MESSAGES = 50;
const AI_CHAT_MAX_CONVERSATIONS = 50;
const chatKeyFor = (userId: string | null | undefined) => `reploop_ai_chat_v1:${userId || 'guest'}`;

type AiConversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
};

type AiChatStore = {
  conversations: AiConversation[];
  activeChatId: string;
  activeChatDay: string;
};

function aiChatDay(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function aiChatDayFromTimestamp(value: string): string | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : aiChatDay(date);
}

function createAiConversation(): AiConversation {
  return {
    id: generateId(),
    title: 'New chat',
    updatedAt: new Date().toISOString(),
    messages: [AI_CHAT_GREETING],
  };
}

function cleanAiMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((m): m is { role: 'user' | 'assistant'; content: string; paywall?: boolean } =>
      Boolean(m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    )
    .map((m) => m.paywall === true
      ? { role: m.role, content: m.content, paywall: true }
      : { role: m.role, content: m.content })
    .slice(-AI_CHAT_MAX_MESSAGES);
}

function titleForMessages(messages: ChatMessage[]): string {
  const firstUserMessage = messages.find((message) => message.role === 'user')?.content.trim();
  if (!firstUserMessage) return 'New chat';
  return firstUserMessage.length > 42 ? `${firstUserMessage.slice(0, 39)}…` : firstUserMessage;
}

async function loadAiChatStore(userId: string | null | undefined): Promise<AiChatStore | null> {
  try {
    const raw = await safeStorage.getItem(chatKeyFor(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const messages = cleanAiMessages(parsed);
      if (messages.length === 0) return null;
      const conversation = createAiConversation();
      conversation.messages = messages;
      conversation.title = titleForMessages(messages);
      return {
        conversations: [conversation],
        activeChatId: conversation.id,
        activeChatDay: aiChatDayFromTimestamp(conversation.updatedAt) ?? aiChatDay(),
      };
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const stored = parsed as Partial<AiChatStore>;
    if (!Array.isArray(stored.conversations)) return null;
    const conversations = stored.conversations
      .filter((conversation): conversation is AiConversation =>
        Boolean(conversation && typeof conversation === 'object' && Array.isArray(conversation.messages))
      )
      .map((conversation) => {
        const messages = cleanAiMessages(conversation.messages);
        return {
          id: typeof conversation.id === 'string' ? conversation.id : generateId(),
          title: typeof conversation.title === 'string' ? conversation.title : titleForMessages(messages),
          updatedAt: typeof conversation.updatedAt === 'string' ? conversation.updatedAt : new Date().toISOString(),
          messages,
        };
      })
      .filter((conversation) => conversation.messages.length > 0)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, AI_CHAT_MAX_CONVERSATIONS);
    if (conversations.length === 0) return null;
    const activeChatId = conversations.some((conversation) => conversation.id === stored.activeChatId)
      ? stored.activeChatId!
      : conversations[0].id;
    const activeConversation = conversations.find((conversation) => conversation.id === activeChatId)!;
    return {
      conversations,
      activeChatId,
      activeChatDay: typeof stored.activeChatDay === 'string'
        ? stored.activeChatDay
        : aiChatDayFromTimestamp(activeConversation.updatedAt) ?? '',
    };
  } catch {
    return null;
  }
}

/** Three bouncing dots for the AI "thinking" bubble. Core Animated loop. */
const TypingDots: React.FC<{ color: string }> = ({ color }) => {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 900, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  const dot = (i: number) => {
    const start = i * 0.22;
    return {
      opacity: t.interpolate({
        inputRange: [0, start + 0.01, start + 0.22, start + 0.44, 1].map((v) => Math.min(v, 1)),
        outputRange: [0.3, 1, 1, 0.3, 0.3],
      }),
    };
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }} accessibilityLabel="AI is thinking">
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: color }, dot(i)]}
        />
      ))}
    </View>
  );
};

const useAiChat = (initialPrompt?: string) => {
  const [chatStore, setChatStore] = useState<AiChatStore>(() => {
    const conversation = createAiConversation();
    return {
      conversations: [conversation],
      activeChatId: conversation.id,
      activeChatDay: aiChatDay(),
    };
  });
  const [input, setInput] = useState(initialPrompt ?? '');
  const [isLoading, setIsLoading] = useState(false);
  const [isStreamingReply, setIsStreamingReply] = useState(false);
  const [liveAssistantReply, setLiveAssistantReply] = useState<{
    conversationId: string;
    content: string;
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Hydration gate: the persist effect below must not run until the stored
  // history has loaded, or the greeting would overwrite it.
  const [hydrated, setHydrated] = useState(false);
  const chatKey = useRef(chatKeyFor(localDb.getUser()?.id));
  const activeConversation = chatStore.conversations.find(
    (conversation) => conversation.id === chatStore.activeChatId
  ) ?? chatStore.conversations[0];
  const storedMessages = activeConversation?.messages ?? [AI_CHAT_GREETING];
  const messages = liveAssistantReply?.conversationId === chatStore.activeChatId &&
      storedMessages[storedMessages.length - 1]?.role === 'assistant'
    ? [
        ...storedMessages.slice(0, -1),
        { ...storedMessages[storedMessages.length - 1], content: liveAssistantReply.content },
      ]
    : storedMessages;

  const updateMessages = (update: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[])) => {
    const targetId = chatStore.activeChatId;
    setChatStore((current) => ({
      ...current,
      conversations: current.conversations.map((conversation) => {
        if (conversation.id !== targetId) return conversation;
        const nextMessages = typeof update === 'function' ? update(conversation.messages) : update;
        return {
          ...conversation,
          messages: nextMessages.slice(-AI_CHAT_MAX_MESSAGES),
          title: titleForMessages(nextMessages),
          updatedAt: new Date().toISOString(),
        };
      }).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    }));
  };

  // Keep the current day's thread across close/reopen, but start a fresh one
  // on the first open of a new local calendar day.
  useEffect(() => {
    let cancelled = false;
    void loadAiChatStore(localDb.getUser()?.id).then((saved) => {
      if (cancelled) return;
      const today = aiChatDay();
      if (saved && saved.activeChatDay === today) {
        setChatStore(saved);
      } else if (saved) {
        const conversation = createAiConversation();
        setChatStore({
          conversations: [conversation, ...saved.conversations].slice(0, AI_CHAT_MAX_CONVERSATIONS),
          activeChatId: conversation.id,
          activeChatDay: today,
        });
      }
      setHydrated(true);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const today = aiChatDay();
      setChatStore((current) => {
        if (current.activeChatDay === today) return current;
        const conversation = createAiConversation();
        return {
          conversations: [conversation, ...current.conversations].slice(0, AI_CHAT_MAX_CONVERSATIONS),
          activeChatId: conversation.id,
          activeChatDay: today,
        };
      });
    });
    return () => subscription.remove();
  }, [hydrated]);

  // Persist every change (capped) so nothing is lost on refresh.
  useEffect(() => {
    if (!hydrated) return;
    const boundedStore = {
      ...chatStore,
      conversations: chatStore.conversations.slice(0, AI_CHAT_MAX_CONVERSATIONS)
        .map((conversation) => ({
          ...conversation,
          messages: conversation.messages.slice(-AI_CHAT_MAX_MESSAGES),
        })),
    };
    void safeStorage.setItem(chatKey.current, JSON.stringify(boundedStore)).catch(() => {});
  }, [chatStore, hydrated]);

  const startNewChat = () => {
    if (isLoading) return;
    const conversation = createAiConversation();
    setChatStore((current) => ({
      conversations: [conversation, ...current.conversations].slice(0, AI_CHAT_MAX_CONVERSATIONS),
      activeChatId: conversation.id,
      activeChatDay: aiChatDay(),
    }));
    setInput('');
    setHistoryOpen(false);
  };

  const openConversation = (id: string) => {
    if (isLoading) return;
    setChatStore((current) => ({ ...current, activeChatId: id }));
    setInput('');
    setHistoryOpen(false);
  };

  const sendText = async (raw: string) => {
    const userMsg = raw.trim();
    if (!userMsg || isLoading) return;
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: userMsg }];
    setInput('');
    updateMessages(nextMessages);
    // Membership gate: non-members get the paywall reply (with a button to
    // open the membership modal) instead of a network call — checked live on
    // every send so expiry mid-chat gates too.
    if (!isPremiumUser(localDb.getUser())) {
      updateMessages((prev) => [...prev, { role: 'assistant', content: AI_MEMBERSHIP_PROMPT, paywall: true }]);
      return;
    }
    if (asksAboutLastWorkout(userMsg)) {
      updateMessages((prev) => [
        ...prev,
        { role: 'assistant', content: formatLatestWorkoutReply(getCoachContextInput()) },
      ]);
      return;
    }
    if (isCasualGreeting(userMsg)) {
      updateMessages((prev) => [
        ...prev,
        { role: 'assistant', content: "I'm doing well, thanks for asking! How are you feeling today?" },
      ]);
      return;
    }
    captureAnalyticsEvent('ai_diagnostic_clicked', { source: 'direct_chat' });
    setIsLoading(true);

    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let responseRemainder = '';
    let visibleResponse = '';
    let wordQueue = Promise.resolve();
    let assistantMessageStarted = false;

    const updateAssistantReply = (content: string) => {
      updateMessages((previous) => {
        const last = previous[previous.length - 1];
        if (!assistantMessageStarted || last?.role !== 'assistant') {
          assistantMessageStarted = true;
          return [...previous, { role: 'assistant', content }];
        }
        const updated = previous.slice();
        updated[updated.length - 1] = { ...last, content };
        return updated;
      });
      setLiveAssistantReply(null);
    };

    const queueWord = (word: string) => {
      wordQueue = wordQueue
        .then(() => new Promise<void>((resolve) => {
          setTimeout(resolve, 32);
        }))
        .then(() => {
          visibleResponse += word;
          setLiveAssistantReply({
            conversationId: chatStore.activeChatId,
            content: visibleResponse,
          });
        });
    };

    const queueResponseText = (text: string) => {
      const combined = responseRemainder + text;
      const completeWords = combined.match(/\S+\s+/g) ?? [];
      const consumed = completeWords.join('').length;
      responseRemainder = combined.slice(consumed);
      completeWords.forEach(queueWord);
    };

    const flushResponseRemainder = () => {
      if (!responseRemainder) return;
      queueWord(responseRemainder);
      responseRemainder = '';
    };

    try {
      if (!isApiConfigured()) {
        updateMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content:
              'AI Coach needs a configured API URL (EXPO_PUBLIC_API_URL) and a running Coach server. Your message is not lost — try again once configured.',
          },
        ]);
        return;
      }
      const session = await ensureSupabaseSession();
      if (!session) {
        updateMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: 'Please sign in again to use the AI Coach. Your message is still in this chat.',
          },
        ]);
        return;
      }
      const hasAiConsent = Boolean(activeAiCoachConsent(localDb.getConsents(), session.userId));
      if (!hasAiConsent) {
        await new Promise<void>((resolve) => {
          Alert.alert(
            'AI Coach data sharing',
            'Your messages are sent to Google Gemini to generate replies. REPLOOP includes your profile, workout, nutrition, and weight data only when you explicitly ask the AI Coach about your own records. REPLOOP does not store prompts or context on its API server; Google handles submitted data under its applicable privacy policies.',
            [
              {
                text: 'Not now',
                style: 'cancel',
                onPress: () => {
                  updateMessages((prev) => [
                    ...prev,
                    { role: 'assistant', content: 'No data was sent. Agree to data sharing to use the AI Coach.' },
                  ]);
                  resolve();
                },
              },
              {
                text: 'Agree and continue',
                onPress: async () => {
                  localDb.addConsent({
                    id: generateId(),
                    userId: session.userId,
                    type: 'data_processing',
                    documentVersion: AI_COACH_CONSENT_VERSION,
                    acceptedAt: new Date().toISOString(),
                  });
                  await sendText(userMsg);
                  resolve();
                },
              },
            ]
          );
        });
        return;
      }
      controller = new AbortController();
      timer = setTimeout(() => controller?.abort(), CHAT_TIMEOUT_MS);
      const personalDataRequested = asksAboutPersonalData(userMsg);
      await postChatStream(
        apiUrl('/v1/chat'),
        authHeaders(),
        JSON.stringify({
          messages: getRecentChatMessages(nextMessages),
          ...(personalDataRequested ? { context: getCoachContext(userMsg) } : {}),
        }),
        (text) => {
          if (!assistantMessageStarted) {
            assistantMessageStarted = true;
            updateMessages((previous) => [...previous, { role: 'assistant', content: '' }]);
          }
          setIsStreamingReply(true);
          queueResponseText(text);
        },
        controller.signal,
        (warning) => {
          const warningMessages: string[] = [];
          if (warning.dailyPercent) {
            warningMessages.push(`You've used ${warning.dailyPercent}% of today's AI chat token allowance.`);
          }
          if (warning.monthlyPercent) {
            warningMessages.push(`You've used ${warning.monthlyPercent}% of this month's AI chat token allowance.`);
          }
          Alert.alert('AI chat usage', warningMessages.join('\n'));
        }
      );
      flushResponseRemainder();
      await wordQueue;
      if (!visibleResponse.trim()) throw new Error('The AI Coach returned an empty response. Try rephrasing.');
      updateAssistantReply(visibleResponse);
    } catch (err: any) {
      flushResponseRemainder();
      await wordQueue;
      const timedOut = controller?.signal.aborted === true || err?.name === 'AbortError';
      const cancelled = /fetch request has been canceled|fetch.*cancelled|fetch.*canceled/i.test(
        err?.message || ''
      );
      console.warn(
        '[ai-coach] request failed:',
        err?.name || 'Error',
        err?.message || String(err),
        `clientTimeout=${controller?.signal.aborted === true}`
      );
      const errorMessage = timedOut
        ? 'The AI Coach request timed out after 90 seconds. Check your connection and try again.'
        : cancelled || /request was cancelled/i.test(err?.message || '')
          ? 'The AI Coach request was cancelled before a reply arrived. Check your network and try again.'
          : err instanceof ChatStreamError
            ? err.message
            : err?.message === 'The AI Coach returned an empty response. Try rephrasing.'
              ? err.message
              : 'Could not connect to the AI Coach server. Check your connection and make sure the server URL is reachable from this device.';
      updateAssistantReply(
        visibleResponse
          ? `${visibleResponse.trimEnd()}\n\n${errorMessage}`
          : errorMessage
      );
    } finally {
      if (timer) clearTimeout(timer);
      setIsStreamingReply(false);
      setIsLoading(false);
    }
  };

  const handleSend = () => {
    return sendText(input);
  };

  return {
    messages,
    input,
    setInput,
    isLoading,
    isStreamingReply,
    handleSend,
    sendPreset: sendText,
    conversations: chatStore.conversations,
    activeChatId: chatStore.activeChatId,
    historyOpen,
    setHistoryOpen,
    startNewChat,
    openConversation,
    hydrated,
  };
};

type AiReplyLine = { kind: 'heading' | 'bullet' | 'ordered' | 'paragraph'; text: string };

export function parseAiReply(content: string): AiReplyLine[] {
  const lines: AiReplyLine[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const heading = line.match(/^#{1,3}\s+(.+?)\s*#*$/) ??
      line.match(/^\*\*(.+?)\*\*$/);
    if (heading) {
      lines.push({ kind: 'heading', text: heading[1].trim() });
      continue;
    }
    const ordered = line.match(/^(\d+[.)])\s+(.+)$/);
    if (ordered) {
      lines.push({ kind: 'ordered', text: `${ordered[1]} ${ordered[2].trim()}` });
      continue;
    }
    const bullet = line.match(/^(?:[-*•])\s+(.+)$/);
    if (bullet) {
      lines.push({ kind: 'bullet', text: bullet[1].trim() });
      continue;
    }
    lines.push({ kind: 'paragraph', text: line });
  }
  return lines;
}

const AiReplyBody: React.FC<{ content: string; color: string }> = ({ content, color }) => (
  <View style={{ gap: 5 }}>
    {parseAiReply(content).map((line, index) => (
      <Text
        key={`${index}-${line.text}`}
        selectable
        style={{
          color,
          fontSize: line.kind === 'heading' ? 17 : 15,
          lineHeight: 22,
          fontWeight: line.kind === 'heading' ? '800' : '400',
          marginTop: line.kind === 'heading' && index > 0 ? 5 : 0,
          paddingLeft: line.kind === 'bullet' ? 2 : line.kind === 'ordered' ? 4 : 0,
        }}
      >
        {line.kind === 'bullet' ? '• ' : null}
        {line.text.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) => (
          part.startsWith('**') && part.endsWith('**')
            ? <Text key={`${partIndex}-${part}`} style={{ fontWeight: '800' }}>{part.slice(2, -2)}</Text>
            : part
        ))}
      </Text>
    ))}
  </View>
);

const AiChatThread: React.FC<ReturnType<typeof useAiChat> & {
  onGetMembership: () => void;
  showChatActions?: boolean;
  chatVisible?: boolean;
}> = ({
  messages,
  input,
  setInput,
  isLoading,
  isStreamingReply,
  handleSend,
  onGetMembership,
  conversations,
  activeChatId,
  historyOpen,
  setHistoryOpen,
  startNewChat,
  openConversation,
  hydrated,
  showChatActions = true,
  chatVisible = true,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const aiSurface = resolvedMode === 'dark' ? 'rgba(6, 20, 25, 0.94)' : '#F8FAFC';
  const composerSurface = resolvedMode === 'dark' ? aiSurface : '#F4F6F8';
  const aiBorder = 'rgba(0, 180, 216, 0.22)';
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToEnd = (animated = true) => scrollRef.current?.scrollToEnd({ animated });

  useEffect(() => {
    if (!hydrated || !chatVisible || historyOpen) return;
    const frame = requestAnimationFrame(() => scrollToEnd(false));
    return () => cancelAnimationFrame(frame);
  }, [chatVisible, hydrated, historyOpen, messages]);

  return (
    <View style={{ flex: 1 }}>
      {showChatActions ? <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 10 }}>
        {historyOpen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to chat"
            onPress={() => setHistoryOpen(false)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surfaceElevated, paddingHorizontal: 12, paddingVertical: 8 }}
          >
            <ChevronLeft size={15} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: '700' }}>Back to chat</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chat history"
            onPress={() => setHistoryOpen(true)}
            disabled={isLoading}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surfaceElevated, paddingHorizontal: 12, paddingVertical: 8, opacity: isLoading ? 0.5 : 1 }}
          >
            <Clock3 size={14} color={tokens.textPrimary} />
            <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: '700' }}>History</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New chat"
          onPress={startNewChat}
          disabled={isLoading}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surfaceElevated, paddingHorizontal: 12, paddingVertical: 8, opacity: isLoading ? 0.5 : 1 }}
        >
          <Plus size={14} color={tokens.textPrimary} />
          <Text style={{ color: tokens.textPrimary, fontSize: 12, fontWeight: '700' }}>New chat</Text>
        </Pressable>
      </View> : null}
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={() => scrollToEnd(false)}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingVertical: 4, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {historyOpen ? (
          conversations.length > 0 ? conversations.map((conversation) => (
            <Pressable
              key={conversation.id}
              accessibilityRole="button"
              accessibilityLabel={`Open chat: ${conversation.title}`}
              onPress={() => openConversation(conversation.id)}
              style={{ borderWidth: 1, borderColor: conversation.id === activeChatId ? tokens.accent : tokens.border, borderRadius: 14, backgroundColor: tokens.surfaceElevated, padding: 14, marginBottom: 10 }}
            >
              <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '700' }}>
                {conversation.title}
              </Text>
              <Text numberOfLines={1} style={{ color: tokens.textSecondary, fontSize: 12, marginTop: 5 }}>
                {conversation.messages.filter((message) => message.role === 'user').length} messages · {new Date(conversation.updatedAt).toLocaleDateString()}
              </Text>
            </Pressable>
          )) : (
            <Text style={{ color: tokens.textSecondary, padding: 16 }}>No chat history yet.</Text>
          )
        ) : messages.map((m, i) => {
          if (m.role === 'user') {
            return (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 12 }}>
                <View
                  style={{
                    maxWidth: '80%',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 18,
                    borderTopRightRadius: 6,
                    backgroundColor: tokens.accent,
                  }}
                >
                  <Text selectable style={{ color: tokens.onAccent, fontSize: 15, lineHeight: 22 }}>
                    {m.content}
                  </Text>
                </View>
              </View>
            );
          }
          return (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'flex-end', marginBottom: 12, gap: 8 }}>
              <ExpoImage
                source={require('../../../assets/splash.png')}
                style={{ width: 28, height: 28, borderRadius: 8 }}
                contentFit="contain"
                accessibilityLabel="REPLOOP AI avatar"
              />
              <View
                style={{
                  maxWidth: '78%',
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 18,
                  borderTopLeftRadius: 6,
                  backgroundColor: aiSurface,
                  borderWidth: 1,
                  borderColor: aiBorder,
                }}
              >
                <AiReplyBody content={m.content} color={tokens.textPrimary} />
                {m.paywall ? (
                  <Pressable
                    onPress={onGetMembership}
                    accessibilityLabel="Get Membership"
                    style={{ marginTop: 12, backgroundColor: '#00B4D8', borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' }}
                  >
                    <Text style={{ color: '#000000', fontSize: 14, fontWeight: '800' }}>Get Membership</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
        {isLoading && !isStreamingReply && (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'center', marginBottom: 12, gap: 8 }}>
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 28, height: 28, borderRadius: 8 }}
              contentFit="contain"
              accessibilityLabel="REPLOOP AI avatar"
            />
            <View style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18, borderTopLeftRadius: 6, backgroundColor: aiSurface, borderWidth: 1, borderColor: aiBorder }}>
              <TypingDots color={tokens.textSecondary} />
            </View>
          </View>
        )}
      </ScrollView>

      {!historyOpen ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 10 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'flex-end',
            borderRadius: 22,
            borderWidth: 1,
            borderColor: aiBorder,
            backgroundColor: composerSurface,
            paddingLeft: 14,
            paddingRight: 6,
            paddingVertical: 6,
          }}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            onFocus={() => scrollToEnd()}
            onSubmitEditing={handleSend}
            placeholder="Ask anything..."
            placeholderTextColor={tokens.textDisabled}
            multiline
            style={{ flex: 1, minHeight: 36, maxHeight: 120, fontSize: 16, lineHeight: 22, color: tokens.textPrimary, paddingVertical: 6 }}
          />
          <Pressable
            onPress={handleSend}
            disabled={!input.trim() || isLoading}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: resolvedMode === 'dark' ? '#000000' : '#E5F8FC', opacity: !input.trim() || isLoading ? 0.45 : 1 }}
          >
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 24, height: 24, borderRadius: 7 }}
              contentFit="contain"
              accessibilityLabel="Send message"
            />
          </Pressable>
        </View>
      </View> : null}
    </View>
  );
};

export const AiChatModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const chat = useAiChat();
  const [showPremium, setShowPremium] = useState(false);

  return (
    <>
      <BottomSheet isOpen={isOpen} onClose={onClose} title="AI Coach Assistant" scroll={false}>
        <View style={{ flex: 1 }}>
          <AiChatThread {...chat} chatVisible={isOpen} onGetMembership={() => setShowPremium(true)} />
        </View>
      </BottomSheet>
      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="coach" />
    </>
  );
};

const ChatBody: React.FC<{
  insetsBottom: number;
  chat: ReturnType<typeof useAiChat>;
  onGetMembership: () => void;
  showChatActions?: boolean;
}> = ({ insetsBottom, chat, onGetMembership, showChatActions = true }) => {
  const keyboardHeight = useKeyboardHeight();
  return (
    <View
      testID="ai-chat-body"
      style={{
        flex: 1,
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: keyboardHeight > 0 ? keyboardHeight + 30 : insetsBottom,
      }}
    >
      <AiChatThread {...chat} onGetMembership={onGetMembership} showChatActions={showChatActions} />
    </View>
  );
};

export const AiChatScreen: React.FC<{
  onBack: () => void;
  initialPrompt?: string;
}> = ({ onBack, initialPrompt }) => {
  const { tokens, resolvedMode } = useTheme();
  const headerControlSurface = resolvedMode === 'light' ? '#F8FAFC' : tokens.surfaceElevated;
  const headerControlBorder = resolvedMode === 'light' ? '#E7EDF2' : tokens.border;
  const insets = useSafeAreaInsets();
  const chat = useAiChat(initialPrompt);
  const [showPremium, setShowPremium] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <StatusBar
        barStyle={resolvedMode === 'dark' ? 'light-content' : 'dark-content'}
      />
      <LinearGradient
        pointerEvents="none"
        colors={resolvedMode === 'dark'
          ? [
              'rgba(0, 180, 216, 0.2)',
              'rgba(0, 180, 216, 0.14)',
              'rgba(0, 180, 216, 0.07)',
              'rgba(0, 180, 216, 0.025)',
              'rgba(0, 0, 0, 0)',
            ]
          : [
              'rgba(0, 180, 216, 0.15)',
              'rgba(0, 180, 216, 0.1)',
              'rgba(0, 180, 216, 0.05)',
              'rgba(0, 180, 216, 0.02)',
              'rgba(255, 255, 255, 0)',
            ]}
        locations={[0, 0.2, 0.48, 0.76, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '68%',
        }}
      />
      {/* Header */}
      <View
        testID="ai-chat-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingTop: insets.top + 4,
          paddingBottom: 10,
          borderBottomWidth: resolvedMode === 'light' ? 0.5 : 1,
          borderBottomColor: resolvedMode === 'light' ? 'rgba(10,10,10,0.05)' : tokens.border,
          gap: 8,
        }}
      >
        <Pressable
          onPress={onBack}
          accessibilityLabel="Back"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: headerControlSurface,
            borderWidth: 1,
            borderColor: headerControlBorder,
          }}
        >
          <ChevronLeft size={20} color={tokens.textPrimary} />
        </Pressable>
        <ExpoImage
          source={require('../../../assets/splash.png')}
          style={{ width: 36, height: 36, borderRadius: 10 }}
          contentFit="contain"
          accessibilityLabel="REPLOOP logo"
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: tokens.textPrimary }}>
            REPLOOP AI
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: chat.isLoading ? '#F59E0B' : '#22C55E',
              }}
            />
            <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
              {chat.isStreamingReply ? 'Writing…' : chat.isLoading ? 'Thinking…' : 'Online'}
            </Text>
          </View>
        </View>
        <Pressable
          testID="ai-chat-header-history"
          onPress={() => chat.setHistoryOpen(!chat.historyOpen)}
          disabled={chat.isLoading}
          accessibilityRole="button"
          accessibilityLabel={chat.historyOpen ? 'Back to chat' : 'Chat history'}
          style={{
            height: 38,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            borderRadius: 19,
            paddingHorizontal: 9,
            borderWidth: 1,
            borderColor: headerControlBorder,
            backgroundColor: headerControlSurface,
            opacity: chat.isLoading ? 0.5 : 1,
          }}
        >
          {chat.historyOpen
            ? <ChevronLeft size={15} color={tokens.textPrimary} />
            : <Clock3 size={14} color={tokens.textPrimary} />}
          <Text style={{ color: tokens.textPrimary, fontSize: 11, fontWeight: '700' }}>
            {chat.historyOpen ? 'Back' : 'History'}
          </Text>
        </Pressable>
        <Pressable
          testID="ai-chat-header-new"
          onPress={chat.startNewChat}
          disabled={chat.isLoading}
          accessibilityRole="button"
          accessibilityLabel="New chat"
          style={{
            height: 38,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            borderRadius: 19,
            paddingHorizontal: 9,
            borderWidth: 1,
            borderColor: headerControlBorder,
            backgroundColor: headerControlSurface,
            opacity: chat.isLoading ? 0.5 : 1,
          }}
        >
          <Plus size={14} color={tokens.textPrimary} />
          <Text style={{ color: tokens.textPrimary, fontSize: 11, fontWeight: '700' }}>New</Text>
        </Pressable>
      </View>

      {/* Chat — the container pads itself by the measured keyboard height so
          the composer always sits fully above it. The bottom-sheet modal
          intentionally shares no wrapper: BottomSheet already shrinks for
          the keyboard and a second offset would double-shift. */}
      <ChatBody
        insetsBottom={Math.max(insets.bottom, 12) + 8}
        chat={chat}
        onGetMembership={() => setShowPremium(true)}
        showChatActions={false}
      />
      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="direct_chat" />
    </View>
  );
};
