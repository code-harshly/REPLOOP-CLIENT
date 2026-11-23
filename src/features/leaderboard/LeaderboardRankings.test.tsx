import { create, act } from 'react-test-renderer';
import { Modal, StyleSheet, Text } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { DARK_THEME, LIGHT_THEME } from '../../theme/tokens';
import { LeaderboardRankings } from './LeaderboardRankings';
import type { LeaderboardEntry } from './leaderboardService';

const entries: LeaderboardEntry[] = [
  { rank: 1, displayName: 'Alex Morgan', avatarUrl: 'https://example.test/alex.jpg', workouts: 5, isCurrentUser: true },
  { rank: 2, displayName: 'Sam Lee', avatarUrl: null, workouts: 4, isCurrentUser: false },
  { rank: 3, displayName: 'Jordan Park', avatarUrl: null, workouts: 3, isCurrentUser: false },
  { rank: 4, displayName: 'Taylor Reed', avatarUrl: null, workouts: 2, isCurrentUser: false },
];

describe('LeaderboardRankings', () => {
  it('uses a gold podium for first place in dark mode', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <LeaderboardRankings entries={entries} tokens={DARK_THEME} />
      );
    });

    const firstPlacePodium = tree!.root.findByProps({ testID: 'leaderboard-podium-1' });
    expect(firstPlacePodium.findByType(LinearGradient).props.colors)
      .toEqual(['#F6D878', '#B88A1B', '#2A1D00']);

    act(() => tree!.unmount());
  });

  it('shows a balanced podium and keeps every participant in the ranked list', () => {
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
    expect(tree!.root.findByProps({ testID: 'leaderboard-standing-1' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-standing-2' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-standing-4' })).toBeTruthy();
    expect(tree!.root.findAllByType(Image).some((image) =>
      image.props.source.uri === entries[0].avatarUrl
    )).toBe(true);

    act(() => tree!.unmount());
  });

  it('shows an open third podium slot when there are only two participants', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <LeaderboardRankings entries={entries.slice(0, 2)} tokens={DARK_THEME} />
      );
    });

    expect(tree!.root.findByProps({ testID: 'leaderboard-podium-3-placeholder' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-standing-1' })).toBeTruthy();
    expect(tree!.root.findByProps({ testID: 'leaderboard-standing-2' })).toBeTruthy();

    act(() => tree!.unmount());
  });

  it('uses light surfaces and readable text when light theme tokens are provided', () => {
    let tree: ReturnType<typeof create> | undefined;
    act(() => {
      tree = create(
        <LeaderboardRankings entries={entries} tokens={LIGHT_THEME} />
      );
    });

    const row = tree!.root.findByProps({ testID: 'leaderboard-standing-2' });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({
      backgroundColor: LIGHT_THEME.surfaceElevated,
      borderColor: LIGHT_THEME.border,
    });
    expect(StyleSheet.flatten(row.findAllByType(Text)[0].props.style).color)
      .toBe('rgba(10,10,10,0.56)');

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
    const visiblePreviewModal = tree!.root.findAllByType(Modal).find((modal) =>
      modal.props.visible === true
    );
    expect(visiblePreviewModal?.props.visible).toBe(true);
    expect(tree!.root.findByProps({ testID: 'profile-picture-preview' })).toBeTruthy();

    act(() => tree!.root.findByProps({ testID: 'profile-picture-preview-backdrop' }).props.onPress());
    act(() => tree!.unmount());
  });
});
