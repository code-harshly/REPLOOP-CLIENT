import React, { useMemo, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Crown, Medal } from 'lucide-react-native';
import type { LeaderboardEntry } from './leaderboardService';
import type { ThemeTokens } from '../../types';
import { ProfilePicturePreview } from '../../components/ui/ProfilePicturePreview';

interface Props {
  entries: LeaderboardEntry[];
  currentUserAvatarUrl?: string | null;
  tokens: ThemeTokens;
  query?: string;
  onRefresh?: () => void;
  hidePodium?: boolean;
  hideStandings?: boolean;
}

const Avatar: React.FC<{
  entry: LeaderboardEntry;
  size: number;
  currentUserAvatarUrl?: string | null;
  testID?: string;
}> = ({ entry, size, currentUserAvatarUrl, testID }) => (
  <ProfilePicturePreview
    testID={testID ?? `leaderboard-avatar-${entry.rank}`}
    avatarUrl={entry.isCurrentUser ? (entry.avatarUrl ?? currentUserAvatarUrl) : entry.avatarUrl}
    name={entry.displayName}
    size={size}
  />
);

export const LeaderboardRankings: React.FC<Props> = ({
  entries,
  currentUserAvatarUrl,
  tokens,
  query = '',
  hidePodium = false,
  hideStandings = false,
}) => {
  const [selectedEntry, setSelectedEntry] = useState<LeaderboardEntry | null>(null);
  const isDark = tokens.bg === '#000000';
  const primaryText = tokens.textPrimary;
  const secondaryText = isDark ? 'rgba(255,255,255,0.68)' : tokens.textSecondary;
  const podiumWorkoutsText = isDark ? 'rgba(255,255,255,0.78)' : tokens.textSecondary;
  const detailWorkoutsText = isDark ? 'rgba(255,255,255,0.82)' : tokens.textSecondary;
  const placeholderNameText = isDark ? 'rgba(255,255,255,0.5)' : tokens.textSecondary;
  const placeholderWorkoutsText = isDark ? 'rgba(255,255,255,0.38)' : tokens.textSecondary;
  const faintText = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(10,10,10,0.56)';
  const rankText = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(10,10,10,0.56)';
  const podiumSlots = [
    { rank: 2, entry: entries.find((entry) => entry.rank === 2) },
    { rank: 1, entry: entries.find((entry) => entry.rank === 1) },
    { rank: 3, entry: entries.find((entry) => entry.rank === 3) },
  ];
  const visibleStandings = useMemo(() => {
    const standings = [...entries].sort((a, b) => a.rank - b.rank);
    const normalized = query.trim().toLowerCase();
    if (!normalized) return standings;
    return standings.filter((entry) =>
      entry.displayName.toLowerCase().includes(normalized)
      || String(entry.rank) === normalized
    );
  }, [entries, query]);

  const openEntry = (entry: LeaderboardEntry) => setSelectedEntry(entry);

  return (
    <View style={styles.root}>
      {!hidePodium && entries.length > 0 && (
        <View testID="leaderboard-podium-section" style={styles.podiumSection}>
          <View style={styles.podiumRow}>
            {podiumSlots.map(({ rank, entry }) => {
              if (!entry) {
                return (
                  <View
                    key={`empty-${rank}`}
                    testID={`leaderboard-podium-${rank}-placeholder`}
                    accessibilityLabel={`Rank ${rank} is open`}
                    style={styles.podiumColumn}
                  >
                    <View
                      style={[
                        styles.placeholderAvatar,
                        {
                          borderColor: isDark ? 'rgba(255,255,255,0.28)' : tokens.border,
                          backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F4F7F8',
                        },
                      ]}
                    >
                      <Text style={[styles.placeholderDash, { color: faintText }]}>—</Text>
                    </View>
                    <Text numberOfLines={1} style={[styles.placeholderName, { color: placeholderNameText }]}>Open spot</Text>
                    <Text style={[styles.placeholderWorkouts, { color: placeholderWorkoutsText }]}>0 workouts</Text>
                    <View style={[styles.pedestal, styles.placeholderPedestal]}>
                      <Text style={[styles.pedestalRank, !isDark && styles.pedestalRankLight]}>{rank}</Text>
                    </View>
                  </View>
                );
              }
              const champion = rank === 1;
              return (
                <Pressable
                  key={entry.rank}
                  testID={`leaderboard-podium-${rank}`}
                  onPress={() => openEntry(entry)}
                  accessibilityRole="button"
                  accessibilityLabel={`Rank ${rank}: ${entry.displayName}, ${entry.workouts} workouts`}
                  style={[styles.podiumColumn, champion && styles.championColumn]}
                >
                  <View style={styles.avatarWrap}>
                    <Avatar
                      entry={entry}
                      size={champion ? 76 : 64}
                      currentUserAvatarUrl={currentUserAvatarUrl}
                      testID={`leaderboard-podium-avatar-${entry.rank}`}
                    />
                    <View
                      accessibilityLabel={rank === 1 ? '#1 crown' : `Rank ${rank} medal`}
                      style={[
                        styles.medal,
                        { borderColor: tokens.bg },
                        { backgroundColor: rank === 1 ? '#E5B93B' : rank === 2 ? '#CDD5E0' : '#C98249' },
                      ]}
                    >
                      {rank === 1
                        ? <Crown size={13} color="#5A4300" />
                        : <Medal size={13} color="#27303D" />}
                    </View>
                  </View>
                  <Text numberOfLines={1} style={[styles.podiumName, { color: primaryText }]}>
                    {entry.displayName}{entry.isCurrentUser ? ' (You)' : ''}
                  </Text>
                  <Text style={[styles.podiumWorkouts, { color: podiumWorkoutsText }]}>
                    {entry.workouts} {entry.workouts === 1 ? 'workout' : 'workouts'}
                  </Text>
                  <LinearGradient
                    colors={rank === 1
                      ? isDark
                        ? ['#F6D878', '#B88A1B', '#2A1D00']
                        : ['#FFF4C7', '#E5B93B', '#FFFDF4']
                      : rank === 2
                        ? isDark
                          ? ['#CBD3DE', '#626A78', '#000000']
                          : ['#F3F5F7', '#AEB7C4', '#FFFFFF']
                        : isDark
                          ? ['#AAB2C0', '#4A5060', '#000000']
                          : ['#F8E8DE', '#C98249', '#FFFDFC']}
                    locations={[0, 0.18, 1]}
                    style={[styles.pedestal, champion ? styles.pedestalChampion : undefined]}
                  >
                    <Text style={[styles.pedestalRank, !isDark && styles.pedestalRankLight]}>{rank}</Text>
                  </LinearGradient>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {!hideStandings && visibleStandings.length > 0 && (
        <View testID="leaderboard-standings-section" style={styles.standings}>
          {visibleStandings.map((entry) => (
            <Pressable
              key={`${entry.rank}-${entry.displayName}`}
              testID={`leaderboard-standing-${entry.rank}`}
              onPress={() => openEntry(entry)}
              accessibilityRole="button"
              accessibilityLabel={`Rank ${entry.rank}: ${entry.displayName}, ${entry.workouts} workouts`}
              style={[
                styles.standingRow,
                {
                  borderColor: isDark ? 'rgba(255,255,255,0.15)' : tokens.border,
                  backgroundColor: tokens.surfaceElevated,
                },
                entry.isCurrentUser && styles.currentStanding,
              ]}
            >
              <Text style={[styles.rankNumber, { color: rankText }]}>#{entry.rank}</Text>
              <Avatar entry={entry} size={48} currentUserAvatarUrl={currentUserAvatarUrl} />
              <View style={styles.standingInfo}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.standingName, { color: primaryText }]}>
                  {entry.displayName}{entry.isCurrentUser ? '  YOU' : ''}
                </Text>
              </View>
              <View style={styles.scoreColumn}>
                <Text style={[styles.scoreValue, { color: primaryText }]}>{entry.workouts}</Text>
                <Text style={[styles.standingWorkouts, { color: secondaryText }]}>
                  {entry.workouts === 1 ? 'workout' : 'workouts'}
                </Text>
              </View>
              <ChevronRight size={18} color={isDark ? 'rgba(255,255,255,0.28)' : 'rgba(10,10,10,0.3)'} />
            </Pressable>
          ))}
        </View>
      )}

      <Modal
        visible={selectedEntry !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedEntry(null)}
      >
        {selectedEntry && (
          <View style={[
            styles.detailBackdrop,
            { backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : tokens.scrim },
          ]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close athlete details"
              onPress={() => setSelectedEntry(null)}
              style={StyleSheet.absoluteFill}
            />
            <View style={[
              styles.detailSheet,
              {
                backgroundColor: tokens.surface,
                borderColor: isDark ? 'rgba(255,255,255,0.15)' : tokens.border,
              },
            ]}>
              <View style={[styles.detailHandle, { backgroundColor: isDark ? 'rgba(255,255,255,0.45)' : 'rgba(10,10,10,0.2)' }]} />
              <View style={styles.detailProfile}>
                <Avatar
                  entry={selectedEntry}
                  size={72}
                  currentUserAvatarUrl={currentUserAvatarUrl}
                  testID={`leaderboard-detail-avatar-${selectedEntry.rank}`}
                />
                <View style={styles.detailMeta}>
                  <Text style={[styles.detailRank, !isDark && styles.detailRankLight]}>
                    Rank #{selectedEntry.rank} · This week
                  </Text>
                  <Text numberOfLines={1} style={[styles.detailName, { color: primaryText }]}>
                    {selectedEntry.displayName}
                  </Text>
                  <Text style={[styles.detailWorkouts, { color: detailWorkoutsText }]}>
                    {selectedEntry.workouts} workouts performed
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => setSelectedEntry(null)}
                accessibilityRole="button"
                style={styles.doneButton}
              >
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 14 },
  podiumSection: { paddingHorizontal: 2, paddingBottom: 2 },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  podiumColumn: {
    flex: 1,
    alignItems: 'center',
    minWidth: 0,
  },
  championColumn: {
    zIndex: 2,
  },
  avatarWrap: {
    position: 'relative',
  },
  medal: {
    position: 'absolute',
    right: -5,
    top: -5,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#000',
    backgroundColor: '#CDD5E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderDash: { color: 'rgba(255,255,255,0.4)', fontSize: 30, fontWeight: '500' },
  placeholderName: { color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: '700', marginTop: 7 },
  placeholderWorkouts: { color: 'rgba(255,255,255,0.38)', fontSize: 11, fontWeight: '600', marginTop: 2 },
  podiumName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    maxWidth: 110,
    marginTop: 7,
  },
  podiumWorkouts: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  pedestal: {
    width: '100%',
    height: 92,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
  },
  pedestalChampion: {
    height: 128,
  },
  placeholderPedestal: {
    opacity: 0.45,
  },
  pedestalRank: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 40,
    lineHeight: 48,
    fontWeight: '900',
  },
  pedestalRankLight: {
    color: 'rgba(10,10,10,0.82)',
  },
  standings: { gap: 10 },
  standingRow: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: '#000',
  },
  currentStanding: {
    borderColor: 'rgba(0,180,216,0.55)',
  },
  rankNumber: {
    width: 34,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.16)',
    fontSize: 22,
    fontWeight: '900',
  },
  standingInfo: { flex: 1, minWidth: 0 },
  standingName: { color: '#FFF', fontSize: 14, fontWeight: '800' },
  standingWorkouts: { color: 'rgba(255,255,255,0.68)', fontSize: 11, marginTop: 2 },
  scoreColumn: { minWidth: 54, alignItems: 'flex-end' },
  scoreValue: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  detailBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  detailSheet: {
    backgroundColor: '#000',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  detailHandle: {
    width: 56,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.45)',
    alignSelf: 'center',
    marginTop: 10,
  },
  detailProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 20,
  },
  detailMeta: { flex: 1, minWidth: 0 },
  detailRank: { color: '#7DE8FF', fontSize: 12, fontWeight: '700' },
  detailRankLight: { color: '#007C99' },
  detailName: { color: '#FFF', fontSize: 20, fontWeight: '900', marginTop: 3 },
  detailWorkouts: { color: 'rgba(255,255,255,0.82)', fontSize: 14, marginTop: 6 },
  doneButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#00B4D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: { color: '#051820', fontSize: 14, fontWeight: '800' },
});
