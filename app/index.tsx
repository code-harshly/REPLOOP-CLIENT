import { useState, useEffect, useCallback, useRef } from 'react';
import { View, StyleSheet, Text, BackHandler } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../src/theme/tokens';
import { FloatingNav, TabId } from '../src/components/nav/FloatingNav';
import { HomeScreen } from '../src/features/home/HomeScreen';
import { WorkoutScreen } from '../src/features/workout/WorkoutScreen';
import { DietScreen } from '../src/features/diet/DietScreen';
import { AddFoodScreen } from '../src/features/diet/AddFoodScreen';
import { CoachScreen, AiChatScreen } from '../src/features/coach/CoachViews';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';
import { MyCoachScreen } from '../src/features/mycoach/MyCoachScreen';
import { CoachChatScreen } from '../src/features/mycoach/CoachChatScreen';
import { MuscleAnalysisScreen } from '../src/features/workout/MuscleAnalysisScreen';
import { ExploreScreen } from '../src/features/explore/ExploreScreen';
import { ProfileScreen } from '../src/features/profile/ProfileScreen';
import { AuthModal } from '../src/features/auth/AuthModal';
import { OnboardingFlow } from '../src/features/onboarding/OnboardingFlow';
import { hasCompletedOnboarding } from '../src/features/onboarding/onboardingService';
import { getStoredSession, signOut } from '../src/features/auth/authService';
import { localDb } from '../src/db/localDb';
import { syncEngine } from '../src/sync/syncEngine';
import { resolveHardwareBackTarget } from '../src/lib/backNav';
import { toLocalDateKey } from '../src/lib/dates';
import { User, WorkoutSession, MealSlot } from '../src/types';

export default function MainApp() {
  // TESTING ONLY — set true to force onboarding open on every boot.
  // Production behavior (false): one-time flow after signup only.
  const TEST_ALWAYS_SHOW_ONBOARDING = false;
  const { tokens } = useTheme();
  const [user, setUser] = useState<User | null>(localDb.getUser());
  const [currentTab, setCurrentTab] = useState<TabId>('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMuscleAnalysisOpen, setIsMuscleAnalysisOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMyCoachOpen, setIsMyCoachOpen] = useState(false);
  const [coachChatCtx, setCoachChatCtx] = useState<{ coachId: string; coachName: string } | null>(null);
  const isCoachChatOpen = coachChatCtx !== null;
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [exploreCtx, setExploreCtx] = useState<{ tab: 'workouts' | 'meals'; date: string } | null>(null);
  const isExploreOpen = exploreCtx !== null;
  const [addFoodCtx, setAddFoodCtx] = useState<{ slot: MealSlot; date: string } | null>(null);
  const isAddFoodOpen = addFoodCtx !== null;
  const [isBooting, setIsBooting] = useState(true);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(localDb.getActiveSession());

  // Mount-only-active: only the selected tab is mounted. This keeps tab
  // switches fast on low-end Android (Expo Go) — hidden tabs unmount so
  // their subscriptions, timers and sensors stop instead of piling up.
  // Stable identity (useCallback with empty deps + state refs) + memoized
  // FloatingNav: the nav skips re-render on parent renders and tab switches,
  // so its indicator animation and BlurViews aren't re-inflated mid-switch
  // (the stutter felt on Android). Reading state through refs keeps the
  // identity stable — listing the states as deps would mint a new callback
  // every switch and defeat the memo.
  const tabSelectState = useRef({ currentTab, isSettingsOpen, isMuscleAnalysisOpen, isAiChatOpen, exploreCtx, isProfileOpen, addFoodCtx, isMyCoachOpen, coachChatCtx, isOnboardingOpen });
  tabSelectState.current = { currentTab, isSettingsOpen, isMuscleAnalysisOpen, isAiChatOpen, exploreCtx, isProfileOpen, addFoodCtx, isMyCoachOpen, coachChatCtx, isOnboardingOpen };
  const handleSelectTab = useCallback((tab: TabId) => {
    const s = tabSelectState.current;
    // Re-selecting the active tab with no overlay open is a no-op — bail
    // before touching state to avoid a wasted unmount/remount of the whole
    // tab (felt as lag on Android). When an overlay IS open the calls below
    // still run so e.g. Explore closes correctly even on the same tab.
    if (
      tab === s.currentTab &&
      !s.isSettingsOpen &&
      !s.isMuscleAnalysisOpen &&
      !s.isAiChatOpen &&
      !s.exploreCtx &&
      !s.isProfileOpen &&
      !s.addFoodCtx &&
      !s.isMyCoachOpen &&
      !s.coachChatCtx &&
      !s.isOnboardingOpen
    ) {
      return;
    }
    // Phase 1 (this frame): close overlays — cheap, lets the press ripple
    // and nav indicator own the frame.
    setIsSettingsOpen(false);
    setIsMuscleAnalysisOpen(false);
    setIsAiChatOpen(false);
    setExploreCtx(null);
    setIsProfileOpen(false);
    setIsMyCoachOpen(false);
    setCoachChatCtx(null);
    setAddFoodCtx(null);
    if (tab === s.currentTab) return;
    // Phase 2 (next frame): the heavy unmount/remount lands after the nav
    // has started animating instead of competing with it.
    requestAnimationFrame(() => setCurrentTab(tab));
  }, []);

  const handleOpenAiSheet = useCallback(() => setIsAiChatOpen(true), []);

  const handleOpenAddFood = (slot: MealSlot, date: string) => {
    setAddFoodCtx({ slot, date });
  };

  useEffect(() => {
    const unsub = localDb.subscribe(() => {
      setUser(localDb.getUser());
      setActiveSession(localDb.getActiveSession());
    });
    return () => { unsub(); };
  }, []);

  // Boot: restore persisted session (works offline) or force login.
  // No demo seed user — first launch requires online login.
  // Onboarding guard: newly signed-up users (profileCompleted=false and no
  // local flag) are forced through the one-time flow; afterwards they route
  // straight to the dashboard. TEST flag forces it open every boot.
  useEffect(() => {
    (async () => {
      try {
        await localDb.init();
        const session = await getStoredSession();
        const localUser = localDb.getUser();
        if (session && localUser && localUser.id === session.supabaseUserId) {
          setUser(localUser);
          setIsAuthOpen(false);
          // Opportunistic sync (no-op when offline)
          syncEngine.triggerSync('app_boot');
          if (TEST_ALWAYS_SHOW_ONBOARDING) {
            setIsOnboardingOpen(true);
          } else {
            const done = await hasCompletedOnboarding();
            if (!done) setIsOnboardingOpen(true);
          }
        } else if (session && !localUser) {
          // Session exists but namespaced store empty (reinstall) — force login to rebuild
          setIsAuthOpen(true);
        } else {
          setIsAuthOpen(true);
        }
      } catch {
        setIsAuthOpen(true);
      } finally {
        setIsBooting(false);
      }
    })();
  }, []);

  const handleLogout = async () => {
    // Push any pending workouts/diet to the cloud BEFORE wiping the device,
    // otherwise unsynced changes are lost. Best-effort: logout proceeds regardless.
    try {
      await syncEngine.triggerSync('pre_logout');
    } catch { /* ignore */ }
    await signOut();
    // Awaited: storage removal is async, and racing it would let the next
    // account's writes land before the previous athlete's data is erased.
    await localDb.wipe();
    setUser(null);
    setIsAuthOpen(true);
  };

  const handleAuthSuccess = async (u: User) => {
    setUser(u);
    setIsAuthOpen(false);
    // Force newly signed-up users through onboarding once (dashboard after).
    if (TEST_ALWAYS_SHOW_ONBOARDING) {
      setIsOnboardingOpen(true);
    } else {
      const done = await hasCompletedOnboarding();
      if (!done) setIsOnboardingOpen(true);
    }
  };

  const isOverlayOpen = isSettingsOpen || isMuscleAnalysisOpen || isAiChatOpen || isExploreOpen || isProfileOpen || isAddFoodOpen || isMyCoachOpen || isCoachChatOpen || isOnboardingOpen;

  // Android system back: overlays are plain Views (no nav stack), so without
  // this the OS exits the app from anywhere. Close the topmost overlay
  // first, then fall back to the home tab — exit only from home idle.
  // No-op on iOS (the event never fires there).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const target = resolveHardwareBackTarget({
        coachChatOpen: isCoachChatOpen,
        myCoachOpen: isMyCoachOpen,
        addFoodOpen: isAddFoodOpen,
        aiChatOpen: isAiChatOpen,
        profileOpen: isProfileOpen,
        muscleAnalysisOpen: isMuscleAnalysisOpen,
        settingsOpen: isSettingsOpen,
        exploreOpen: isExploreOpen,
        currentTab,
        gated: !user || isOnboardingOpen,
      });
      switch (target) {
        case 'coachChat': setCoachChatCtx(null); return true;
        case 'myCoach': setIsMyCoachOpen(false); return true;
        case 'addFood': setAddFoodCtx(null); return true;
        case 'aiChat': setIsAiChatOpen(false); return true;
        case 'profile': setIsProfileOpen(false); return true;
        case 'muscleAnalysis': setIsMuscleAnalysisOpen(false); return true;
        case 'settings': setIsSettingsOpen(false); return true;
        case 'explore': setExploreCtx(null); return true;
        case 'homeTab': handleSelectTab('home'); return true;
        case 'exit': return false;
      }
    });
    return () => sub.remove();
  });

  const dimsBackground = isOverlayOpen;

  // While booting, render nothing — the native splash covers the app
  // until the session restore finishes. No separate JS loading screen.
  if (isBooting) return null;

  // Gate the app behind auth (offline OK if session was persisted)
  if (!user) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: '#000000' }]} edges={['top', 'left', 'right']}>
        <View style={styles.bootWrap}>
          <ExpoImage
            source={require('../assets/splash.png')}
            style={{ width: 96, height: 96, borderRadius: 22, marginBottom: 16 }}
            contentFit="contain"
            accessibilityLabel="REPLOOP logo"
          />
          <Text style={[styles.bootTitle, { color: '#FFFFFF' }]}>Welcome to REPLOOP</Text>
          <Text style={[styles.bootText, { color: '#A0A0A0' }]}>
            Sign in (internet required once) to start. Afterwards the app works fully offline.
          </Text>
        </View>
        <AuthModal isOpen={isAuthOpen || !user} onClose={() => {}} onSuccess={handleAuthSuccess} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: tokens.bg }]} edges={['top', 'left', 'right']}>
      <View style={styles.container}>

        {/* Tab Screens — mount-only-active for speed. Inactive tabs unmount
            so their store subscriptions, timers and pedometer listeners stop
            instead of re-rendering in the background during the transition. */}
        <View style={[styles.screen, dimsBackground && styles.hidden]}
              pointerEvents={isOverlayOpen ? 'none' : 'auto'}>
          {currentTab === 'home' && (
              <HomeScreen
                user={user}
                onOpenProfile={() => setIsProfileOpen(true)}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onLogout={handleLogout}
                onNavigateToWorkout={() => handleSelectTab('workout')}
                onOpenMuscleAnalysis={() => setIsMuscleAnalysisOpen(true)}
              />
          )}
          {currentTab === 'workout' && (
              <WorkoutScreen onOpenExplore={() => setExploreCtx({ tab: 'workouts', date: toLocalDateKey() })} />
          )}
          {currentTab === 'diet' && (
              <DietScreen
                onOpenAddFood={handleOpenAddFood}
                onOpenExplore={(date: string) => setExploreCtx({ tab: 'meals', date })}
              />
          )}
          {currentTab === 'coach' && (
              <CoachScreen
                onManageCoach={() => setIsMyCoachOpen(true)}
                onOpenChat={(coachId, coachName) => setCoachChatCtx({ coachId, coachName })}
              />
          )}
        </View>

        {/* Full-screen overlay: Settings */}
        {isSettingsOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <SettingsScreen
              onBack={() => setIsSettingsOpen(false)}
              onLogout={() => { handleLogout(); setIsSettingsOpen(false); }}
              onOpenProfile={() => { setIsSettingsOpen(false); setIsProfileOpen(true); }}
              onOpenMyCoach={() => { setIsSettingsOpen(false); setIsMyCoachOpen(true); }}
            />
          </View>
        )}

        {/* Full-screen overlay: Muscle Analysis */}
        {isMuscleAnalysisOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <MuscleAnalysisScreen onBack={() => setIsMuscleAnalysisOpen(false)} />
          </View>
        )}

        {/* Full-screen overlay: REPLOOP AI chat */}
        {isAiChatOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <AiChatScreen onBack={() => setIsAiChatOpen(false)} />
          </View>
        )}

        {/* Full-screen overlay: Explore (blank page for now) */}
        {exploreCtx && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <ExploreScreen
              key={`${exploreCtx.tab}-${exploreCtx.date}`}
              initialTab={exploreCtx.tab}
              date={exploreCtx.date}
              onBack={() => setExploreCtx(null)}
              onStartWorkout={() => handleSelectTab('workout')}
            />
          </View>
        )}

        {/* Full-screen overlay: Profile */}
        {isProfileOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <ProfileScreen onBack={() => setIsProfileOpen(false)} />
          </View>
        )}

        {/* Full-screen overlay: My Coach */}
        {isMyCoachOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <MyCoachScreen
              onBack={() => setIsMyCoachOpen(false)}
              onOpenChat={(coachId, coachName) => {
                setIsMyCoachOpen(false);
                setCoachChatCtx({ coachId, coachName });
              }}
            />
          </View>
        )}

        {/* Full-screen overlay: Coach Chat */}
        {isCoachChatOpen && coachChatCtx && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg, zIndex: 20 }]}>
            <CoachChatScreen
              coachId={coachChatCtx.coachId}
              coachName={coachChatCtx.coachName}
              onBack={() => setCoachChatCtx(null)}
            />
          </View>
        )}

        {/* Full-screen overlay: Log Food */}
        {isAddFoodOpen && addFoodCtx && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <AddFoodScreen
              key={`${addFoodCtx.date}-${addFoodCtx.slot}`}
              date={addFoodCtx.date}
              initialMealSlot={addFoodCtx.slot}
              onBack={() => setAddFoodCtx(null)}
            />
          </View>
        )}

        {/* FloatingNav lives inside the SAME container as all screens so
            its position:absolute anchors to the full container height */}
        <FloatingNav
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          onOpenAiSheet={handleOpenAiSheet}
          visible={!activeSession && !isOverlayOpen}
        />
      </View>

      {/* Sheet-style modals rendered outside so they cover the full SafeAreaView */}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} onSuccess={handleAuthSuccess} />
      {/* One-time post-signup onboarding (TEST flag forces every boot) */}
      <OnboardingFlow isOpen={isOnboardingOpen} onDone={() => setIsOnboardingOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  screen: {
    flex: 1,
  },
  hidden: {
    opacity: 0,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
  },
  bootWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 8,
  },
  bootTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  bootText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
