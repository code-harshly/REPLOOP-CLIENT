import {
  resolveHardwareBackTarget,
  resolveCoachBackTarget,
  type OverlayBackState,
  type CoachOverlayBackState,
} from './backNav';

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

const coachIdle: CoachOverlayBackState = {
  showExitConfirm: false,
  threadClientId: null,
  detailClientId: null,
  isMealBuilderOpen: false,
  isSettingsOpen: false,
  isProfileOpen: false,
  currentTab: 'home',
};

describe('resolveHardwareBackTarget', () => {
  it('asks for exit confirmation when on home with nothing open', () => {
    expect(resolveHardwareBackTarget(idle)).toBe('confirmExit');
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

describe('resolveCoachBackTarget', () => {
  it('asks for exit confirmation on home idle', () => {
    expect(resolveCoachBackTarget(coachIdle)).toBe('confirmExit');
  });

  it('dismisses the open exit dialog first', () => {
    expect(resolveCoachBackTarget({ ...coachIdle, showExitConfirm: true })).toBe('dismissExit');
    expect(
      resolveCoachBackTarget({ ...coachIdle, showExitConfirm: true, threadClientId: 'c1' })
    ).toBe('dismissExit');
  });

  it.each([
    ['threadClientId', 'thread', 'c1'],
    ['detailClientId', 'detail', 'c1'],
    ['isMealBuilderOpen', 'mealBuilder', true],
    ['isSettingsOpen', 'settings', true],
    ['isProfileOpen', 'profile', true],
  ] as const)('closes %s instead of exiting', (flag, expected, value) => {
    expect(resolveCoachBackTarget({ ...coachIdle, [flag]: value } as CoachOverlayBackState)).toBe(expected);
  });

  it('closes the topmost overlay first when stacked', () => {
    expect(
      resolveCoachBackTarget({ ...coachIdle, detailClientId: 'c1', threadClientId: 'c2' })
    ).toBe('thread');
    expect(
      resolveCoachBackTarget({ ...coachIdle, isProfileOpen: true, isSettingsOpen: true })
    ).toBe('settings');
  });

  it.each(['workout', 'diet', 'chat'] as const)('exits directly from %s', (tab) => {
    expect(resolveCoachBackTarget({ ...coachIdle, currentTab: tab })).toBe('exit');
  });
});
