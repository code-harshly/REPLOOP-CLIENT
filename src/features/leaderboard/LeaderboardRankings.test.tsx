import { create, act } from 'react-test-renderer';
import { Modal } from 'react-native';
import { Image } from 'expo-image';
import { DARK_THEME } from '../../theme/tokens';
import { LeaderboardRankings } from './LeaderboardRankings';
import type { LeaderboardEntry } from './leaderboardService';

const entries: LeaderboardEntry[] = [
  { rank: 1, displayName: 'Alex Morgan', avatarUrl: 'https://example.test/alex.jpg', workouts: 5, isCurrentUser: true },
  { rank: 2, displayName: 'Sam Lee', avatarUrl: null, workouts: 4, isCurrentUser: false },
  { rank: 3, displayName: 'Jordan Park', avatarUrl: null, workouts: 3, isCurrentUser: false },
  { rank: 4, displayName: 'Taylor Reed', avatarUrl: null, workouts: 2, isCurrentUser: false },
];

describe('LeaderboardRankings', () => {
  it('highlights the champion, shows profile photos, and keeps remaining standings', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <LeaderboardRankings
          entries={entries}
          currentUserAvatarUrl={entries[0].avatarUrl}
          tokens={DARK_THEME}
        />
      );
    });

    expect(tree!.root.findByProps({ accessibilityLabel: '#1 crown' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-podium-1' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-podium-2' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-podium-3' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-standing-4' })).toBeTruthy();
    expect(tree!.root.findAllByType(Image).some((image) =>
      image.props.source.uri === entries[0].avatarUrl
    )).toBe(true);

    act(() => tree!.unmount());
  });

  it('shows initials when a participant has not selected a profile photo', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <LeaderboardRankings entries={[entries[0], entries[1]]} tokens={DARK_THEME} />
      );
    });

    expect(tree!.root.findByProps({ testID: 'leaderboard-avatar-2' }).findByType('Text').children)
      .toEqual(['SL']);
    act(() => tree!.unmount());
  });

  it('opens a circular preview when a leaderboard profile photo is tapped', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <LeaderboardRankings entries={entries} tokens={DARK_THEME} />
      );
    });

    const avatar = tree!.root
      .findAllByProps({ testID: 'leaderboard-avatar-1' })
      .find((node) => typeof node.props.onPress === 'function');
    expect(avatar).toBeTruthy();
    act(() => avatar!.props.onPress());
    expect(tree!.root.findByType(Modal).props.visible).toBe(true);
    expect(tree!.root.findByProps({ testID: 'profile-picture-preview' })).toBeTruthy();

    act(() => tree!.root.findByProps({ testID: 'profile-picture-preview-backdrop' }).props.onPress());
    act(() => tree!.unmount());
  });
});
