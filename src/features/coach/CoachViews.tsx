import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { Alert, AppState, View, Text, ScrollView, Pressable, TextInput, Dimensions, RefreshControl, StatusBar, Platform, useWindowDimensions, type ScrollViewInstance } from 'react-native';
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
  Send,
  Trash2,
} from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '../../components/ui/Modals';
import { ProfilePicturePreview } from '../../components/ui/ProfilePicturePreview';
import { AtmosphericGlow } from '../newExperience/components/AtmosphericGlow';
import { BrandLogo } from '../newExperience/components/BrandLogo';
import type { GlowTheme } from '../newExperience/utils/rhythm';

const AI_CHAT_FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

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
  theme: GlowTheme;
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

function createAiConversation(theme = getRandomAiChatTheme()): AiConversation {
  return {
    id: generateId(),
    title: 'New chat',
    updatedAt: new Date().toISOString(),
    messages: [AI_CHAT_GREETING],
    theme,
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
      const latestUserMessage = [...messages].reverse().find((message) => message.role === 'user');
      const conversation = createAiConversation(
        getAiChatThemeForInput(latestUserMessage?.content ?? '', getAiChatGoalTheme()),
      );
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
        const latestUserMessage = [...messages].reverse().find((message) => message.role === 'user');
        return {
          id: typeof conversation.id === 'string' ? conversation.id : generateId(),
          title: typeof conversation.title === 'string' ? conversation.title : titleForMessages(messages),
          updatedAt: typeof conversation.updatedAt === 'string' ? conversation.updatedAt : new Date().toISOString(),
          messages,
          theme: isGlowTheme(conversation.theme)
            ? conversation.theme
            : getAiChatThemeForInput(latestUserMessage?.content ?? '', getAiChatGoalTheme()),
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

const useAiChat = (initialPrompt?: string, startNewOnOpen = false) => {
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
        const latestUserMessage = nextMessages.slice().reverse().find((message) => message.role === 'user');
        return {
          ...conversation,
          messages: nextMessages.slice(-AI_CHAT_MAX_MESSAGES),
          title: titleForMessages(nextMessages),
          updatedAt: new Date().toISOString(),
          theme: latestUserMessage
            ? getAiChatThemeForInput(latestUserMessage.content, conversation.theme)
            : conversation.theme,
        };
      }).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    }));
  };

  // Hydrate history before persisting, and create a fresh direct-screen thread on each open.
  useEffect(() => {
    let cancelled = false;
    void loadAiChatStore(localDb.getUser()?.id).then((saved) => {
      if (cancelled) return;
      const today = aiChatDay();
      if (saved && saved.activeChatDay === today) {
        if (startNewOnOpen) {
          const previousConversation = saved.conversations.find(
            (item) => item.id === saved.activeChatId,
          ) ?? saved.conversations[0];
          const conversation = createAiConversation(getRandomAiChatTheme(previousConversation?.theme));
          setChatStore({
            ...saved,
            conversations: [conversation, ...saved.conversations].slice(0, AI_CHAT_MAX_CONVERSATIONS),
            activeChatId: conversation.id,
          });
        } else {
          setChatStore(saved);
        }
      } else if (saved) {
        const previousConversation = saved.conversations.find(
          (item) => item.id === saved.activeChatId,
        ) ?? saved.conversations[0];
        const conversation = createAiConversation(getRandomAiChatTheme(previousConversation?.theme));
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
        const previousConversation = current.conversations.find(
          (item) => item.id === current.activeChatId,
        ) ?? current.conversations[0];
        const conversation = createAiConversation(getRandomAiChatTheme(previousConversation?.theme));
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
    const conversation = createAiConversation(getRandomAiChatTheme(activeConversation?.theme));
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

  const deleteConversation = (id: string) => {
    if (isLoading) return;
    setChatStore((current) => {
      const conversations = current.conversations.filter((conversation) => conversation.id !== id);
      if (conversations.length === 0) {
        const freshConversation = createAiConversation(getRandomAiChatTheme(activeConversation?.theme));
        return {
          ...current,
          conversations: [freshConversation],
          activeChatId: freshConversation.id,
        };
      }
      return {
        ...current,
        conversations,
        activeChatId: current.activeChatId === id ? conversations[0].id : current.activeChatId,
      };
    });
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
    deleteConversation,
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
          fontFamily: AI_CHAT_FONT_FAMILY,
          fontSize: line.kind === 'heading' ? 17 : 15,
          lineHeight: 22,
          fontWeight: line.kind === 'heading' ? '800' : '400',
          marginTop: line.kind === 'heading' && index > 0 ? 5 : 0,
          paddingLeft: line.kind === 'bullet' ? 2 : line.kind === 'ordered' ? 4 : 0,
          includeFontPadding: false,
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

const AI_CHAT_QUICK_PROMPTS = [
  'Build my first session',
  'Adjust my calories',
  'Why this split?',
] as const;

const AI_CHAT_ACCENTS: Record<GlowTheme, {
  accent: string;
  onAccent: string;
  bubbleBg: string;
  bubbleBorder: string;
  composerBorder: string;
  chipBorder: string;
}> = {
  warm: {
    accent: '#F5E8D8',
    onAccent: '#11100E',
    bubbleBg: 'rgba(245, 232, 216, 0.14)',
    bubbleBorder: 'rgba(245, 232, 216, 0.28)',
    composerBorder: 'rgba(245, 232, 216, 0.24)',
    chipBorder: 'rgba(245, 232, 216, 0.18)',
  },
  emerald: {
    accent: '#A7E86E',
    onAccent: '#0B1206',
    bubbleBg: 'rgba(134, 214, 72, 0.15)',
    bubbleBorder: 'rgba(167, 232, 110, 0.32)',
    composerBorder: 'rgba(167, 232, 110, 0.28)',
    chipBorder: 'rgba(167, 232, 110, 0.2)',
  },
  'emerald-deep': {
    accent: '#C6DE64',
    onAccent: '#0D1206',
    bubbleBg: 'rgba(156, 198, 62, 0.15)',
    bubbleBorder: 'rgba(198, 222, 100, 0.32)',
    composerBorder: 'rgba(198, 222, 100, 0.26)',
    chipBorder: 'rgba(198, 222, 100, 0.2)',
  },
  crimson: {
    accent: '#FF8D5E',
    onAccent: '#180A06',
    bubbleBg: 'rgba(235, 86, 56, 0.18)',
    bubbleBorder: 'rgba(255, 141, 94, 0.34)',
    composerBorder: 'rgba(255, 141, 94, 0.28)',
    chipBorder: 'rgba(255, 141, 94, 0.2)',
  },
  cobalt: {
    accent: '#8EC5FF',
    onAccent: '#07111E',
    bubbleBg: 'rgba(78, 152, 240, 0.17)',
    bubbleBorder: 'rgba(142, 197, 255, 0.34)',
    composerBorder: 'rgba(142, 197, 255, 0.28)',
    chipBorder: 'rgba(142, 197, 255, 0.2)',
  },
  amber: {
    accent: '#FFD479',
    onAccent: '#161005',
    bubbleBg: 'rgba(232, 174, 62, 0.16)',
    bubbleBorder: 'rgba(255, 212, 121, 0.34)',
    composerBorder: 'rgba(255, 212, 121, 0.26)',
    chipBorder: 'rgba(255, 212, 121, 0.2)',
  },
};

const AI_CHAT_THEME_OPTIONS: readonly GlowTheme[] = [
  'warm',
  'emerald',
  'emerald-deep',
  'crimson',
  'cobalt',
  'amber',
];

function isGlowTheme(value: unknown): value is GlowTheme {
  return typeof value === 'string' && AI_CHAT_THEME_OPTIONS.some((theme) => theme === value);
}

function getRandomAiChatTheme(previousTheme?: GlowTheme): GlowTheme {
  const options = AI_CHAT_THEME_OPTIONS.filter((theme) => theme !== previousTheme);
  return options[Math.floor(Math.random() * options.length)] ?? 'emerald';
}

function getAiChatGoalTheme(): GlowTheme {
  switch (localDb.getUser()?.fitnessGoal) {
    case 'fat_loss':
      return 'crimson';
    case 'strength':
      return 'cobalt';
    case 'maintenance':
      return 'amber';
    case 'muscle_gain':
    default:
      return 'emerald';
  }
}

function getAiChatThemeForInput(input: string, fallbackTheme = getAiChatGoalTheme()): GlowTheme {
  const text = input.toLowerCase();
  if (['session', 'workout', 'push', 'pull', 'leg', 'lift', 'bench', 'squat'].some((term) => text.includes(term)) || /\bpr\b/.test(text)) return 'crimson';
  if (['calorie', 'macro', 'protein', 'diet', 'eat', 'meal', 'cut'].some((term) => text.includes(term))) return 'emerald';
  if (['sleep', 'recover', 'sore', 'rest', 'deload', 'tired'].some((term) => text.includes(term))) return 'cobalt';
  if (['split', 'frequency', 'why', 'plan', 'week', 'schedule'].some((term) => text.includes(term))) return 'amber';
  return fallbackTheme;
}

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
  sendPreset,
  onGetMembership,
  conversations,
  activeChatId,
  historyOpen,
  setHistoryOpen,
  startNewChat,
  openConversation,
  deleteConversation,
  hydrated,
  showChatActions = true,
  chatVisible = true,
}) => {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 640;
  const isCompact = width < 365;
  const activeConversation = conversations.find((conversation) => conversation.id === activeChatId);
  const latestUserMessage = [...messages].reverse().find((message) => message.role === 'user');
  const activeTheme = latestUserMessage
    ? getAiChatThemeForInput(latestUserMessage.content, activeConversation?.theme)
    : activeConversation?.theme ?? getAiChatGoalTheme();
  const themeAccent = AI_CHAT_ACCENTS[activeTheme];
  const hasUserMessages = messages.some((message) => message.role === 'user');
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollToEnd = (animated = true) => scrollRef.current?.scrollToEnd({ animated });
  const threadMaxWidth = isWide ? 520 : 440;
  const threadPadding = isCompact ? 14 : isWide ? 22 : 18;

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
        contentContainerStyle={{
          flexGrow: 1,
          width: '100%',
          maxWidth: threadMaxWidth,
          alignSelf: 'center',
          paddingHorizontal: threadPadding,
          paddingTop: 20,
          paddingBottom: 18,
          gap: 20,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {historyOpen && showChatActions ? (
          conversations.length > 0 ? conversations.map((conversation) => (
            <Pressable
              key={conversation.id}
              accessibilityRole="button"
              accessibilityLabel={`Open chat: ${conversation.title}`}
              onPress={() => openConversation(conversation.id)}
              style={{ borderWidth: 1, borderColor: conversation.id === activeChatId ? themeAccent.accent : 'rgba(255,255,255,0.06)', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.03)', padding: 14, marginBottom: 10 }}
            >
              <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                {conversation.title}
              </Text>
              <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.48)', fontSize: 12, marginTop: 5 }}>
                {conversation.messages.filter((message) => message.role === 'user').length} messages · {new Date(conversation.updatedAt).toLocaleDateString()}
              </Text>
            </Pressable>
          )) : (
            <Text style={{ color: 'rgba(255,255,255,0.48)', padding: 16 }}>No chat history yet.</Text>
          )
        ) : messages.map((m, i) => {
          if (m.role === 'user') {
            return (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'flex-end', width: '100%', paddingLeft: 44 }}>
                <View
                  style={{
                    maxWidth: '80%',
                    paddingHorizontal: 15,
                    paddingVertical: 11,
                    borderRadius: 18,
                    borderBottomRightRadius: 5,
                    borderWidth: 1,
                    borderColor: themeAccent.bubbleBorder,
                    backgroundColor: themeAccent.bubbleBg,
                  }}
                >
                  <Text selectable style={{ color: '#FFFFFF', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 15, lineHeight: 21, fontWeight: '500', includeFontPadding: false }}>
                    {m.content}
                  </Text>
                </View>
              </View>
            );
          }
          return (
            <View key={i} style={{ alignItems: 'flex-start', paddingRight: 16, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <BrandLogo size={17} variant="inline" />
                <Text style={{ color: themeAccent.accent, fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.7, includeFontPadding: false }}>
                  REPLOOP AI
                </Text>
              </View>
              <View
                style={{
                  maxWidth: '100%',
                }}
              >
                <AiReplyBody content={m.content} color="#FFFFFF" />
                {m.paywall ? (
                  <Pressable
                    onPress={onGetMembership}
                    accessibilityLabel="Get Membership"
                    style={{ marginTop: 12, backgroundColor: themeAccent.accent, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' }}
                  >
                    <Text style={{ color: themeAccent.onAccent, fontSize: 14, fontWeight: '800' }}>Get Membership</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
        {isLoading && !isStreamingReply && (
          <View style={{ alignItems: 'flex-start', paddingRight: 16, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <BrandLogo size={17} variant="inline" />
              <Text style={{ color: themeAccent.accent, fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.7, includeFontPadding: false }}>
                REPLOOP AI
              </Text>
            </View>
            <Text style={{ color: 'rgba(255,255,255,0.48)', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 14, lineHeight: 22, fontWeight: '500', includeFontPadding: false }}>Thinking…</Text>
          </View>
        )}
      </ScrollView>

      {(!historyOpen || !showChatActions) && !hasUserMessages ? (
        <View
          style={{
            width: '100%',
            maxWidth: threadMaxWidth,
            alignSelf: 'center',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
            paddingHorizontal: threadPadding,
            paddingTop: 8,
            paddingBottom: 2,
          }}
          accessibilityLabel="Suggested questions"
        >
          {AI_CHAT_QUICK_PROMPTS.map((prompt) => (
            <Pressable
              key={prompt}
              onPress={() => void sendPreset(prompt)}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel={prompt}
              style={({ pressed, hovered }) => ({
                minHeight: 36,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 999,
                overflow: 'hidden',
                backgroundColor: hovered ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
                borderWidth: 1,
                borderColor: hovered ? themeAccent.bubbleBorder : themeAccent.chipBorder,
                justifyContent: 'center',
                alignItems: 'center',
                opacity: isLoading ? 0.55 : pressed ? 0.8 : 1,
              })}
            >
              <Text
                style={{ color: 'rgba(255,255,255,0.84)', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 12.5, fontWeight: '500', includeFontPadding: false }}
                numberOfLines={1}
              >
                {prompt}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {(!historyOpen || !showChatActions) ? <View style={{
        width: '100%',
        maxWidth: threadMaxWidth,
        alignSelf: 'center',
        paddingHorizontal: threadPadding,
        paddingTop: 8,
        paddingBottom: Platform.OS === 'android' ? 18 : 16,
      }}>
        <View
          style={{
            width: '100%',
            minHeight: 54,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: input.trim().length > 0 ? themeAccent.composerBorder : 'rgba(255,255,255,0.18)',
            backgroundColor: 'rgba(14,16,18,0.82)',
            paddingLeft: 18,
            paddingRight: 7,
            paddingVertical: 6,
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 12 },
            shadowOpacity: 0.52,
            shadowRadius: 18,
            elevation: 8,
          }}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            onFocus={() => scrollToEnd()}
            onSubmitEditing={handleSend}
            placeholder="Ask REPLOOP AI…"
            placeholderTextColor="rgba(255,255,255,0.38)"
            returnKeyType="send"
            keyboardAppearance="dark"
            underlineColorAndroid="transparent"
            selectionColor={themeAccent.accent}
            maxLength={400}
            accessibilityLabel="Message REPLOOP AI"
            style={{ flex: 1, minHeight: 38, color: '#FFFFFF', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 15, fontWeight: '500', textAlignVertical: 'center', includeFontPadding: false }}
          />
          <Pressable
            onPress={handleSend}
            disabled={!input.trim() || isLoading}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !input.trim() || isLoading }}
            style={{ width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: input.trim() && !isLoading ? themeAccent.accent : 'rgba(255,255,255,0.12)' }}
          >
            <Send size={16} color={input.trim() && !isLoading ? themeAccent.onAccent : 'rgba(255,255,255,0.4)'} />
          </Pressable>
        </View>
      </View> : null}
      {historyOpen && !showChatActions ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, justifyContent: 'flex-end', alignItems: 'center' }}>
          <Pressable
            onPress={() => setHistoryOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close chat history"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.74)' }}
          />
          <View style={{
            width: '100%',
            maxWidth: isWide ? 500 : 460,
            maxHeight: '72%',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: Platform.OS === 'android' ? 24 : 26,
            backgroundColor: 'rgba(14,14,16,0.97)',
            borderTopWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderColor: 'rgba(255,255,255,0.12)',
            gap: 14,
            ...(isWide ? { marginBottom: 24, borderBottomWidth: 1, borderRadius: 24 } : {}),
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 18, fontWeight: '700', letterSpacing: -0.3, includeFontPadding: false }}>
                History
              </Text>
              <Pressable
                onPress={() => setHistoryOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Dismiss history"
                hitSlop={10}
                style={{ width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}
              >
                <X size={17} color="rgba(255,255,255,0.68)" />
              </Pressable>
            </View>
            <Pressable
              onPress={startNewChat}
              accessibilityRole="button"
              accessibilityLabel="Start new chat"
              style={{ width: '100%', height: 46, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <Plus size={15} color={themeAccent.accent} />
              <Text style={{ color: '#FFFFFF', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 14.5, fontWeight: '600', includeFontPadding: false }}>New chat</Text>
            </Pressable>
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
              {conversations.map((conversation) => (
                <View
                  key={conversation.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    minHeight: 60,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: conversation.id === activeChatId ? themeAccent.bubbleBorder : 'rgba(255,255,255,0.06)',
                    backgroundColor: conversation.id === activeChatId ? themeAccent.bubbleBg : 'rgba(255,255,255,0.03)',
                    paddingLeft: 14,
                    paddingRight: 6,
                  }}
                >
                  <Pressable
                    onPress={() => openConversation(conversation.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open conversation ${conversation.title}`}
                    style={{ flex: 1, paddingVertical: 12, gap: 3 }}
                  >
                    <Text numberOfLines={1} style={{ color: '#FFFFFF', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 14.5, fontWeight: '500', includeFontPadding: false }}>
                      {conversation.title}
                    </Text>
                    <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.48)', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 12, includeFontPadding: false }}>
                      {conversation.messages.filter((message) => message.role === 'user').length} messages · {new Date(conversation.updatedAt).toLocaleDateString()}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => deleteConversation(conversation.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete conversation ${conversation.title}`}
                    disabled={isLoading}
                    hitSlop={8}
                    style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', opacity: isLoading ? 0.4 : 1 }}
                  >
                    <Trash2 size={14} color="rgba(255,255,255,0.4)" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      ) : null}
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
  const insets = useSafeAreaInsets();
  const chat = useAiChat(initialPrompt, true);
  const [showPremium, setShowPremium] = useState(false);
  const activeConversation = chat.conversations.find(
    (conversation) => conversation.id === chat.activeChatId,
  );
  const latestUserMessage = [...chat.messages].reverse().find((message) => message.role === 'user');
  const activeTheme = latestUserMessage
    ? getAiChatThemeForInput(latestUserMessage.content, activeConversation?.theme)
    : activeConversation?.theme ?? getAiChatGoalTheme();
  const themeAccent = AI_CHAT_ACCENTS[activeTheme];

  return (
    <View style={{ flex: 1, backgroundColor: '#000000', overflow: 'hidden' }}>
      <StatusBar barStyle="light-content" />
      <AtmosphericGlow theme={activeTheme} />
      <View
        testID="ai-chat-header"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          maxWidth: 520,
          alignSelf: 'center',
          paddingHorizontal: 18,
          paddingTop: insets.top + 12,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderColor: 'rgba(255,255,255,0.08)',
        }}
      >
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            minHeight: 40,
            minWidth: 74,
            paddingHorizontal: 6,
            marginLeft: -6,
            borderRadius: 10,
          }}
        >
          <ChevronLeft size={16} color="rgba(255,255,255,0.68)" />
          <Text style={{ color: 'rgba(255,255,255,0.68)', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 14, fontWeight: '500', includeFontPadding: false }}>Back</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <BrandLogo size={20} variant="inline" />
          <Text style={{ fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 13, fontWeight: '700', letterSpacing: 0.75, color: '#FFFFFF', includeFontPadding: false }}>
            REPLOOP AI
          </Text>
        </View>
        <Pressable
          testID="ai-chat-header-history"
          onPress={() => chat.setHistoryOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Chat history"
          hitSlop={8}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            minHeight: 34,
            paddingHorizontal: 10,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.14)',
            backgroundColor: 'rgba(255,255,255,0.06)',
          }}
        >
          <Clock3 size={13} color={themeAccent.accent} />
          <Text style={{ color: 'rgba(255,255,255,0.9)', fontFamily: AI_CHAT_FONT_FAMILY, fontSize: 12, fontWeight: '600', includeFontPadding: false }}>History</Text>
        </Pressable>
      </View>

      {/* Chat — the container pads itself by the measured keyboard height so
          the composer always sits fully above it. The bottom-sheet modal
          intentionally shares no wrapper: BottomSheet already shrinks for
          the keyboard and a second offset would double-shift. */}
      <ChatBody
        insetsBottom={insets.bottom}
        chat={chat}
        onGetMembership={() => setShowPremium(true)}
        showChatActions={false}
      />
      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="direct_chat" />
    </View>
  );
};
