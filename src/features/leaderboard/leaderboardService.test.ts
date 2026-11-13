import { mapWeeklyLeaderboardRows } from './leaderboardService';

describe('mapWeeklyLeaderboardRows', () => {
  it('maps selected profile photos alongside the public leaderboard fields', () => {
    expect(mapWeeklyLeaderboardRows([
      {
        rank: '1',
        display_name: 'Alex Morgan',
        avatar_url: 'https://example.test/alex.jpg',
        workouts: '5',
        is_current_user: true,
      },
      {
        rank: 2,
        display_name: 'Sam Lee',
        avatar_url: null,
        workouts: 3,
        is_current_user: false,
      },
    ])).toEqual([
      {
        rank: 1,
        displayName: 'Alex Morgan',
        avatarUrl: 'https://example.test/alex.jpg',
        workouts: 5,
        isCurrentUser: true,
      },
      {
        rank: 2,
        displayName: 'Sam Lee',
        avatarUrl: null,
        workouts: 3,
        isCurrentUser: false,
      },
    ]);
  });
});
