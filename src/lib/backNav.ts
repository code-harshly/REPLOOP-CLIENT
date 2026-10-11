/**
 * Android system-back routing for the overlay-based navigation.
 *
 * Screens are plain overlay Views (not a nav stack), so without interception
 * the system back button exits the app from anywhere — even with Settings or
 * Profile open. Priority: close the topmost overlay first, then fall back to
 * the home tab; on home idle ask for exit confirmation instead of exiting.
 *
 * NOTE: COACH/src/lib is a symlink to this directory, so this file carries
 * the client resolver and the coach resolver side by side. Both must stay
 * dependency-free so either app compiles it standalone. Shared tests run
 * under the CLIENTS suite (COACH jest only matches files under its rootDir).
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
  | 'confirmExit'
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
  return 'confirmExit';
}

export type CoachBackTarget =
  | 'dismissExit'
  | 'thread'
  | 'detail'
  | 'mealBuilder'
  | 'settings'
  | 'profile'
  | 'confirmExit'
  | 'exit';

export interface CoachOverlayBackState {
  showExitConfirm: boolean;
  threadClientId: string | null;
  detailClientId: string | null;
  isMealBuilderOpen: boolean;
  isSettingsOpen: boolean;
  isProfileOpen: boolean;
  currentTab: string;
}

export function resolveCoachBackTarget(s: CoachOverlayBackState): CoachBackTarget {
  if (s.showExitConfirm) return 'dismissExit';
  if (s.threadClientId) return 'thread';
  if (s.detailClientId) return 'detail';
  if (s.isMealBuilderOpen) return 'mealBuilder';
  if (s.isSettingsOpen) return 'settings';
  if (s.isProfileOpen) return 'profile';
  if (s.currentTab === 'home') return 'confirmExit';
  return 'exit';
}
