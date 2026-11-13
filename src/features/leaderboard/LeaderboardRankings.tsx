import React from 'react';
import { Crown, Medal } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import type { ThemeTokens } from '../../types';
import { ProfilePicturePreview } from '../../components/ui/ProfilePicturePreview';
import type { LeaderboardEntry } from './leaderboardService';

interface Props {
  entries: LeaderboardEntry[];
  currentUserAvatarUrl?: string | null;
  tokens: ThemeTokens;
}

const rankColors = {
  1: '#D6B35A',
  2: '#AEB7C2',
  3: '#C58D62',
} as const;

const Avatar: React.FC<{
  entry: LeaderboardEntry;
  size: number;
}> = ({ entry, size }) => (
    <ProfilePicturePreview
      testID={`leaderboard-avatar-${entry.rank}`}
      avatarUrl={entry.avatarUrl}
      name={entry.displayName}
      size={size}
    />
  );

const PodiumCard: React.FC<{
  entry: LeaderboardEntry;
  isChampion: boolean;
  tokens: ThemeTokens;
}> = ({ entry, isChampion, tokens }) => {
  const medalColor = rankColors[entry.rank as keyof typeof rankColors] ?? tokens.textSecondary;
  return (
    <View
      testID={`leaderboard-podium-${entry.rank}`}
      style={[
        styles.podiumCard,
        {
          minHeight: isChampion ? 190 : 164,
          borderColor: isChampion ? medalColor : tokens.border,
          backgroundColor: tokens.surface,
        },
      ]}
    >
      {isChampion ? (
        <View accessibilityLabel="#1 crown" style={[styles.crownBadge, { backgroundColor: `${medalColor}22` }]}>
          <Crown size={18} color={medalColor} fill={medalColor} />
        </View>
      ) : (
        <View style={[styles.podiumMedal, { backgroundColor: tokens.surfaceElevated }]}>
          <Medal size={16} color={medalColor} />
        </View>
      )}
      <Avatar entry={entry} size={isChampion ? 62 : 48} />
      <Text numberOfLines={1} style={[styles.podiumName, { color: tokens.textPrimary }]}>
        {entry.displayName}{entry.isCurrentUser ? ' (You)' : ''}
      </Text>
      <Text style={{ color: medalColor, fontSize: 11, fontWeight: '900', letterSpacing: 0.7 }}>
        {isChampion ? 'CHAMPION' : `#${entry.rank}`}
      </Text>
      <Text style={[styles.podiumScore, { color: tokens.textSecondary }]}>
        {entry.workouts} {entry.workouts === 1 ? 'workout' : 'workouts'}
      </Text>
    </View>
  );
};

const StandingRow: React.FC<{
  entry: LeaderboardEntry;
  avatarUrl?: string | null;
  tokens: ThemeTokens;
}> = ({ entry, avatarUrl, tokens }) => {
  const rowEntry = entry.avatarUrl || !entry.isCurrentUser
    ? entry
    : { ...entry, avatarUrl: avatarUrl ?? null };
  return (
    <View
      testID={`leaderboard-standing-${entry.rank}`}
      style={[
        styles.standingRow,
        {
          borderColor: entry.isCurrentUser ? tokens.accent : tokens.border,
          backgroundColor: tokens.surface,
        },
      ]}
    >
      <Text style={[styles.rankNumber, { color: tokens.textSecondary }]}>#{entry.rank}</Text>
      <Avatar entry={rowEntry} size={42} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '800' }}>
          {entry.displayName}{entry.isCurrentUser ? '  YOU' : ''}
        </Text>
        <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
          {entry.isCurrentUser ? 'Your weekly total' : 'Weekly total'}
        </Text>
      </View>
      <View style={[styles.scorePill, { backgroundColor: tokens.surfaceElevated }]}>
        <Text style={{ color: tokens.textPrimary, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
          {entry.workouts}
        </Text>
      </View>
    </View>
  );
};

export const LeaderboardRankings: React.FC<Props> = ({ entries, currentUserAvatarUrl, tokens }) => {
  const podiumSlots = [
    { rank: 2, entry: entries.find((entry) => entry.rank === 2) },
    { rank: 1, entry: entries.find((entry) => entry.rank === 1) },
    { rank: 3, entry: entries.find((entry) => entry.rank === 3) },
  ];
  const podiumSet = new Set(podiumSlots.flatMap(({ entry }) => entry ? [entry] : []));
  const standings = entries.filter((entry) => !podiumSet.has(entry));

  return (
    <View style={{ gap: 18 }}>
      {podiumSet.size > 0 && (
        <View testID="leaderboard-podium-section" style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Crown size={17} color={tokens.premium ?? tokens.accent} />
            <Text style={{ color: tokens.textPrimary, fontSize: 17, fontWeight: '900' }}>
              Weekly podium
            </Text>
          </View>
          <Text style={{ color: tokens.textSecondary, fontSize: 12, marginTop: -8 }}>
            Consistency earns the crown. Keep showing up.
          </Text>
          <View style={styles.podiumRow}>
            {podiumSlots.map(({ rank, entry }) => (
              entry ? (
                <PodiumCard
                  key={`${entry.rank}-${entry.displayName}`}
                  entry={entry.isCurrentUser && !entry.avatarUrl
                    ? { ...entry, avatarUrl: currentUserAvatarUrl ?? null }
                    : entry}
                  isChampion={entry.rank === 1}
                  tokens={tokens}
                />
              ) : (
                <View key={`podium-empty-${rank}`} style={{ flex: 1 }} />
              )
            ))}
          </View>
        </View>
      )}

      {standings.length > 0 && (
        <View testID="leaderboard-standings-section" style={{ gap: 9 }}>
          <View style={styles.standingsHeading}>
            <Text style={{ color: tokens.textPrimary, fontSize: 16, fontWeight: '900' }}>
              Standings
            </Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
              {entries.length} {entries.length === 1 ? 'athlete' : 'athletes'}
            </Text>
          </View>
          {standings.map((entry) => (
            <StandingRow
              key={`${entry.rank}-${entry.displayName}`}
              entry={entry}
              avatarUrl={currentUserAvatarUrl}
              tokens={tokens}
            />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  podiumCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 7,
    paddingHorizontal: 7,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  crownBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  podiumMedal: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  podiumName: {
    width: '100%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
  },
  podiumScore: {
    fontSize: 10,
    fontWeight: '700',
  },
  standingsHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  standingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  rankNumber: {
    width: 30,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  scorePill: {
    minWidth: 38,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
});
