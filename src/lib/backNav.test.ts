import { resolveHardwareBackTarget, type OverlayBackState } from './backNav';

const idle: OverlayBackState = {
  coachChatOpen: false,
  myCoachOpen: false,
  addFoodOpen: false,
  aiChatOpen: false,
  profileOpen: false,
  muscleAnalysisOpen: false,
  settingsOpen: false,
  exploreOpen: false,
  currentTab: 'home',
  gated: false,
};

describe('resolveHardwareBackTarget', () => {
  it('exits when on home with nothing open', () => {
    expect(resolveHardwareBackTarget(idle)).toBe('exit');
  });

  it('never traps back behind the auth gate or onboarding', () => {
    expect(resolveHardwareBackTarget({ ...idle, gated: true, settingsOpen: true })).toBe('exit');
    expect(resolveHardwareBackTarget({ ...idle, gated: true, currentTab: 'diet' })).toBe('exit');
  });

  it.each([
    ['exploreOpen', 'explore'],
    ['settingsOpen', 'settings'],
    ['profileOpen', 'profile'],
    ['muscleAnalysisOpen', 'muscleAnalysis'],
    ['aiChatOpen', 'aiChat'],
    ['addFoodOpen', 'addFood'],
    ['myCoachOpen', 'myCoach'],
    ['coachChatOpen', 'coachChat'],
  ] as const)('closes the open %s overlay instead of exiting', (flag, expected) => {
    expect(resolveHardwareBackTarget({ ...idle, [flag]: true })).toBe(expected);
  });

  it('closes the topmost overlay first when stacked', () => {
    // Chat opens on top of My Coach; Profile/MyCoach can sit over Settings.
    expect(resolveHardwareBackTarget({ ...idle, myCoachOpen: true, coachChatOpen: true })).toBe('coachChat');
    expect(resolveHardwareBackTarget({ ...idle, settingsOpen: true, profileOpen: true })).toBe('profile');
    expect(resolveHardwareBackTarget({ ...idle, settingsOpen: true, myCoachOpen: true })).toBe('myCoach');
  });

  it.each(['workout', 'diet', 'coach'] as const)('falls back to the home tab from %s', (tab) => {
    expect(resolveHardwareBackTarget({ ...idle, currentTab: tab })).toBe('homeTab');
  });
});
