/**
 * Android system-back routing for the overlay-based navigation.
 *
 * Screens are plain overlay Views (not a nav stack), so without interception
 * the system back button exits the app from anywhere — even with Settings or
 * Profile open. Priority: close the topmost overlay first, then fall back to
 * the home tab; only exit when already on home with nothing open.
 */
export type HardwareBackTarget =
  | 'coachChat'
  | 'myCoach'
  | 'addFood'
  | 'aiChat'
  | 'profile'
  | 'muscleAnalysis'
  | 'settings'
  | 'explore'
  | 'homeTab'
  | 'exit';

export interface OverlayBackState {
  coachChatOpen: boolean;
  myCoachOpen: boolean;
  addFoodOpen: boolean;
  aiChatOpen: boolean;
  profileOpen: boolean;
  muscleAnalysisOpen: boolean;
  settingsOpen: boolean;
  exploreOpen: boolean;
  currentTab: string;
  /** Auth gate / forced onboarding: never trap back, let the OS decide. */
  gated: boolean;
}

export function resolveHardwareBackTarget(s: OverlayBackState): HardwareBackTarget {
  if (s.gated) return 'exit';
  if (s.coachChatOpen) return 'coachChat';
  if (s.myCoachOpen) return 'myCoach';
  if (s.addFoodOpen) return 'addFood';
  if (s.aiChatOpen) return 'aiChat';
  if (s.profileOpen) return 'profile';
  if (s.muscleAnalysisOpen) return 'muscleAnalysis';
  if (s.settingsOpen) return 'settings';
  if (s.exploreOpen) return 'explore';
  if (s.currentTab !== 'home') return 'homeTab';
  return 'exit';
}
