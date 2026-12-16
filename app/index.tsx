import { useState, useEffect, useCallback, useRef, startTransition } from 'react';
import { View, StyleSheet, Text, BackHandler, AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Apple, Compass } from 'lucide-react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../src/theme/tokens';
import { FloatingNav, TabId } from '../src/components/nav/FloatingNav';
import { FadeIn } from '../src/components/ui/BasicComponents';
import { HomeScreen } from '../src/features/home/HomeScreen';
import { WorkoutScreen } from '../src/features/workout/WorkoutScreen';
import { DietScreen } from '../src/features/diet/DietScreen';
import { AddFoodScreen } from '../src/features/diet/AddFoodScreen';
import { CoachScreen, AiChatScreen } from '../src/features/coach/CoachViews';
import { AiOnboardingFlow } from '../src/features/coach/aiOnboarding/AiOnboardingFlow';
import { claimAiOnboarding } from '../src/features/coach/aiOnboarding/aiOnboardingStorage';
import { PremiumSheet } from '../src/features/explore/PremiumSheet';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';
import { MyCoachScreen } from '../src/features/mycoach/MyCoachScreen';
import { CoachChatScreen } from '../src/features/mycoach/CoachChatScreen';
import { MuscleAnalysisScreen } from '../src/features/workout/MuscleAnalysisScreen';
import { LeaderboardScreen } from '../src/features/leaderboard/LeaderboardScreen';
import { ExploreScreen } from '../src/features/explore/ExploreScreen';
import { ProfileScreen } from '../src/features/profile/ProfileScreen';
import { AuthModal } from '../src/features/auth/AuthModal';
import { ReploopOnboarding } from '../src/features/welcome/ReploopOnboarding';
import { shouldShowOnboarding } from '../src/features/onboarding/onboardingService';
import { OnboardingDemo } from '../src/features/onboardingDemo/OnboardingDemo';
import {
  getInitialOnboardingProfile,
  submitNewOnboarding,
} from '../src/features/onboardingDemo/onboardingPersistence';
import { getStoredSession, signOut } from '../src/features/auth/authService';
import { fetchHasUnreadCoachMessages, subscribeMyMessages } from '../src/features/mycoach/myCoachService';
import { localDb } from '../src/db/localDb';
import { isPremiumUser } from '../src/lib/premium';
import { syncEngine } from '../src/sync/syncEngine';
import { Dialog } from '../src/components/ui/Modals';
import { resolveHardwareBackTarget } from '../src/lib/backNav';
import { toLocalDateKey } from '../src/lib/dates';
import { WeeklyStepsProvider } from '../src/lib/useWeeklySteps';
import { User, MealSlot } from '../src/types';

const COACH_TAB_AVAILABLE = false;

export default function MainApp() {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState<User | null>(localDb.getUser());
  const [appOpenGeneration, setAppOpenGeneration] = useState(0);
  const previousAppState = useRef(AppState.currentState);
  const [currentTab, setCurrentTab] = useState<TabId>('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMuscleAnalysisOpen, setIsMuscleAnalysisOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMyCoachOpen, setIsMyCoachOpen] = useState(false);
  const [coachChatCtx, setCoachChatCtx] = useState<{ coachId: string; coachName: string } | null>(null);
  const isCoachChatOpen = coachChatCtx !== null;
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [aiChatInitialPrompt, setAiChatInitialPrompt] = useState<string | null>(null);
  const [isAiOnboardingOpen, setIsAiOnboardingOpen] = useState(false);
  const [isAiPaywallOpen, setIsAiPaywallOpen] = useState(false);
  const [exploreCtx, setExploreCtx] = useState<{ tab: 'workouts' | 'meals'; date: string } | null>(null);
  const isExploreOpen = exploreCtx !== null;
  const [addFoodCtx, setAddFoodCtx] = useState<{ slot: MealSlot; date: string } | null>(null);
  const isAddFoodOpen = addFoodCtx !== null;
  const [isBooting, setIsBooting] = useState(true);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  // Green nav dot: an unread coach message exists. Realtime insert lights it
  // live; opening the chat (mark-read) or foregrounding recomputes it.
  const [hasCoachUnread, setHasCoachUnread] = useState(false);
  const [isTemplateEditorOpen, setIsTemplateEditorOpen] = useState(false);
  const [isWorkoutCompletionOpen, setIsWorkoutCompletionOpen] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const previousState = previousAppState.current;
      previousAppState.current = nextState;
      if (
        nextState === 'active' &&
        (previousState === 'background' || previousState === 'inactive')
      ) {
        setAppOpenGeneration((generation) => generation + 1);
      }
    });
    return () => sub.remove();
  }, []);

  // Mount-only-active: only the selected tab is mounted. This keeps tab
  // switches fast on low-end Android (Expo Go) — hidden tabs unmount so
  // their subscriptions, timers and sensors stop instead of piling up.
  // Stable identity (useCallback with empty deps + state refs) + memoized
  // FloatingNav: the nav skips re-render on parent renders and tab switches,
  // so its indicator animation and BlurViews aren't re-inflated mid-switch
  // (the stutter felt on Android). Reading state through refs keeps the
  // identity stable — listing the states as deps would mint a new callback
  // every switch and defeat the memo.
  const tabSelectState = useRef({ currentTab, isSettingsOpen, isMuscleAnalysisOpen, isLeaderboardOpen, isAiChatOpen, isAiOnboardingOpen, exploreCtx, isProfileOpen, addFoodCtx, isMyCoachOpen, coachChatCtx, isOnboardingOpen });
  tabSelectState.current = { currentTab, isSettingsOpen, isMuscleAnalysisOpen, isLeaderboardOpen, isAiChatOpen, isAiOnboardingOpen, exploreCtx, isProfileOpen, addFoodCtx, isMyCoachOpen, coachChatCtx, isOnboardingOpen };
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
      !s.isLeaderboardOpen &&
      !s.isAiChatOpen &&
      !s.isAiOnboardingOpen &&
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
    setIsLeaderboardOpen(false);
    setIsAiChatOpen(false);
    setAiChatInitialPrompt(null);
    setIsAiOnboardingOpen(false);
    setExploreCtx(null);
    setIsProfileOpen(false);
    setIsMyCoachOpen(false);
    setCoachChatCtx(null);
    setAddFoodCtx(null);
    if (tab === s.currentTab) return;
    // Start the heavy unmount/remount as a transition after the nav has begun
    // animating, so mounting Home/Workout does not delay the indicator update.
    requestAnimationFrame(() => {
      startTransition(() => setCurrentTab(tab));
    });
  }, []);

  const aiOnboardingOpenRef = useRef(false);
  const handleOpenAiSheet = useCallback(async () => {
    if (aiOnboardingOpenRef.current) return;
    aiOnboardingOpenRef.current = true;
    try {
      const userId = localDb.getUser()?.id;
      if (!userId || await claimAiOnboarding(userId)) {
        setIsAiOnboardingOpen(true);
      } else {
        setIsAiChatOpen(true);
      }
    } finally {
      aiOnboardingOpenRef.current = false;
    }
  }, []);

  const handleOpenAiChatWithPrompt = useCallback((prompt: string) => {
    setAiChatInitialPrompt(prompt);
    setIsAiChatOpen(true);
  }, []);

  const handleAiOnboardingUnlock = useCallback(() => {
    setIsAiOnboardingOpen(false);
    if (isPremiumUser(localDb.getUser())) {
      setIsAiChatOpen(true);
    } else {
      setIsAiPaywallOpen(true);
    }
  }, []);

  const handleAiPaywallClose = useCallback(() => {
    setIsAiPaywallOpen(false);
    if (isPremiumUser(localDb.getUser())) setIsAiChatOpen(true);
  }, []);

  const handleOpenAddFood = (slot: MealSlot, date: string) => {
    setAddFoodCtx({ slot, date });
  };

  useEffect(() => {
    const unsub = localDb.subscribe(() => {
      setUser(localDb.getUser());
    });
    return () => { unsub(); };
  }, []);

  // Coach-message green dot. Signed-in only: realtime insert lights it,
  // foreground + overlay changes recompute it (the chat marks the thread
  // read on open, so closing the chat is what clears it).
  const refreshCoachDot = useCallback(() => {
    if (!user) {
      setHasCoachUnread(false);
      return;
    }
    void fetchHasUnreadCoachMessages().then(setHasCoachUnread).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) {
      setHasCoachUnread(false);
      return;
    }
    refreshCoachDot();
    const unsubInsert = subscribeMyMessages(() => setHasCoachUnread(true));
    const appStateSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshCoachDot();
    });
    return () => {
      unsubInsert();
      appStateSub.remove();
    };
  }, [user, refreshCoachDot]);

  // Opening/closing the chat or My Coach changes what is marked read.
  useEffect(() => {
    if (!isCoachChatOpen && !isMyCoachOpen) refreshCoachDot();
  }, [isCoachChatOpen, isMyCoachOpen, refreshCoachDot]);

  // Boot: restore a persisted session (works offline), otherwise show welcome.
  // No demo seed user — first launch requires online login.
  // Only accounts explicitly marked during signup can enter onboarding.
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
          if (await shouldShowOnboarding(localUser.id)) setIsOnboardingOpen(true);
        }
      } catch (error) {
        console.warn('[app] session restore failed; showing welcome screen:', error);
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
    // Onboarding state is device-global storage: drop it so the next account
    // on this phone gets its own first-run flow (returning athletes still
    // skip via their cloud-restored profileCompleted).
    try {
      const { resetOnboardingForNewUser } = await import(
        '../src/features/onboarding/onboardingService'
      );
      if (user?.id) await resetOnboardingForNewUser(user.id);
    } catch { /* ignore */ }
    // Drop session-only coach caches (directory / my-coach / threads) so the
    // next account never paints the previous athlete's roster from memory.
    // (The caches also guard by userId, this just frees memory promptly.)
    try {
      const { clearDirectorySnapshot, clearMyCoachSnapshot, clearThreadSnapshots } = await import(
        '../src/features/mycoach/myCoachService'
      );
      clearDirectorySnapshot();
      clearMyCoachSnapshot();
      clearThreadSnapshots();
    } catch { /* ignore */ }
    setUser(null);
    setIsAuthOpen(false);
  };

  const handleAuthSuccess = async (u: User) => {
    setUser(u);
    setIsAuthOpen(false);
    // Newly signed-up users complete onboarding once before reaching Home.
    if (await shouldShowOnboarding(u.id)) setIsOnboardingOpen(true);
  };

  const isOverlayOpen = isSettingsOpen || isMuscleAnalysisOpen || isLeaderboardOpen || isAiChatOpen || isAiOnboardingOpen || isAiPaywallOpen || isExploreOpen || isProfileOpen || isAddFoodOpen || isMyCoachOpen || isCoachChatOpen || isOnboardingOpen;

  // Android system back: overlays are plain Views (no nav stack), so without
  // this the OS exits the app from anywhere. Close the topmost overlay
  // first, then fall back to the home tab — exit only from home idle.
  // No-op on iOS (the event never fires there).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isLeaderboardOpen) {
        setIsLeaderboardOpen(false);
        return true;
      }
      if (isAiOnboardingOpen) {
        setIsAiOnboardingOpen(false);
        return true;
      }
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
        case 'aiChat':
          setIsAiChatOpen(false);
          setAiChatInitialPrompt(null);
          return true;
        case 'profile': setIsProfileOpen(false); return true;
        case 'muscleAnalysis': setIsMuscleAnalysisOpen(false); return true;
        case 'settings': setIsSettingsOpen(false); return true;
        case 'explore': setExploreCtx(null); return true;
        case 'homeTab': handleSelectTab('home'); return true;
        case 'confirmExit': setShowExitConfirm(true); return true;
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
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000000' }}>
        <ReploopOnboarding
          logoSource={require('../assets/splash.png')}
          theme="dark"
          googleIcon={<Text style={{ color: '#00b4d8', fontSize: 18, fontWeight: '800' }}>G</Text>}
          appleIcon={<Apple size={18} color="#111113" />}
          onContinueWithGoogle={() => setIsAuthOpen(true)}
          onContinueWithApple={() => setIsAuthOpen(true)}
          onContinueWithEmail={() => setIsAuthOpen(true)}
        />
        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => setIsAuthOpen(false)}
          onSuccess={handleAuthSuccess}
        />
      </GestureHandlerRootView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: tokens.bg }]}
      edges={isWorkoutCompletionOpen ? ['left', 'right'] : ['top', 'left', 'right']}
    >
      <WeeklyStepsProvider>
      <View style={styles.container}>

        {/* Tab Screens — mount-only-active for speed. Inactive tabs unmount
            so their store subscriptions, timers and pedometer listeners stop
            instead of re-rendering in the background during the transition. */}
        <View style={[styles.screen, dimsBackground && styles.hidden]}
              pointerEvents={isOverlayOpen ? 'none' : 'auto'}>
          {currentTab === 'home' && (
              <HomeScreen
                appOpenGeneration={appOpenGeneration}
                user={user}
                onOpenProfile={() => setIsProfileOpen(true)}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onLogout={handleLogout}
                onNavigateToWorkout={() => handleSelectTab('workout')}
                onOpenMuscleAnalysis={() => setIsMuscleAnalysisOpen(true)}
                onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
                onAskAiAboutDiagnostic={handleOpenAiChatWithPrompt}
              />
          )}
          {currentTab === 'workout' && (
              <WorkoutScreen
                onOpenExplore={() => setExploreCtx({ tab: 'workouts', date: toLocalDateKey() })}
                onTemplateEditorVisibilityChange={setIsTemplateEditorOpen}
                onCompletionVisibilityChange={setIsWorkoutCompletionOpen}
                onAskAiAboutExercise={handleOpenAiChatWithPrompt}
                onCreateWorkoutWithAi={handleOpenAiChatWithPrompt}
              />
          )}
          {currentTab === 'diet' && (
              <DietScreen
                onOpenAddFood={handleOpenAddFood}
                onOpenExplore={(date: string) => setExploreCtx({ tab: 'meals', date })}
              />
          )}
          {currentTab === 'coach' && (
            COACH_TAB_AVAILABLE ? (
              <CoachScreen
                onManageCoach={() => setIsMyCoachOpen(true)}
                onOpenChat={(coachId, coachName) => setCoachChatCtx({ coachId, coachName })}
              />
            ) : (
              <View
                testID="coach-coming-soon"
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 32,
                  paddingBottom: 90,
                }}
              >
                <View
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: 38,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    backgroundColor: tokens.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 22,
                  }}
                >
                  <Compass size={34} color={tokens.accent} />
                </View>
                <Text
                  style={{
                    color: tokens.textPrimary,
                    fontSize: 26,
                    fontWeight: '800',
                    textAlign: 'center',
                  }}
                >
                  Coming soon
                </Text>
                <Text
                  style={{
                    color: tokens.textSecondary,
                    fontSize: 15,
                    lineHeight: 22,
                    marginTop: 10,
                    textAlign: 'center',
                  }}
                >
                  The Coach experience is being prepared and will be available in a future update.
                </Text>
              </View>
            )
          )}
        </View>

        {/* Full-screen overlay: Settings */}
        {isSettingsOpen && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <SettingsScreen
              onBack={() => setIsSettingsOpen(false)}
              onLogout={() => { handleLogout(); setIsSettingsOpen(false); }}
              onOpenProfile={() => { setIsSettingsOpen(false); setIsProfileOpen(true); }}
              onOpenMyCoach={() => { setIsSettingsOpen(false); setIsMyCoachOpen(true); }}
            />
          </FadeIn>
        )}

        {/* Full-screen overlay: Muscle Analysis */}
        {isMuscleAnalysisOpen && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <MuscleAnalysisScreen onBack={() => setIsMuscleAnalysisOpen(false)} />
          </FadeIn>
        )}

        {isLeaderboardOpen && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <LeaderboardScreen onBack={() => setIsLeaderboardOpen(false)} />
          </FadeIn>
        )}

        {isAiOnboardingOpen && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <AiOnboardingFlow onUnlock={handleAiOnboardingUnlock} />
          </FadeIn>
        )}

        {/* Full-screen overlay: REPLOOP AI chat */}
        {isAiChatOpen && (
          <FadeIn style={[styles.overlay, { top: -insets.top, backgroundColor: tokens.bg }]}>
            <AiChatScreen
              onBack={() => {
                setIsAiChatOpen(false);
                setAiChatInitialPrompt(null);
              }}
              initialPrompt={aiChatInitialPrompt ?? undefined}
            />
          </FadeIn>
        )}

        {/* Full-screen overlay: Explore (blank page for now) */}
        {exploreCtx && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <ExploreScreen
              key={`${exploreCtx.tab}-${exploreCtx.date}`}
              initialTab={exploreCtx.tab}
              date={exploreCtx.date}
              onBack={() => setExploreCtx(null)}
              onStartWorkout={() => handleSelectTab('workout')}
            />
          </FadeIn>
        )}

        {/* Full-screen overlay: Profile */}
        {isProfileOpen && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <ProfileScreen onBack={() => setIsProfileOpen(false)} />
          </FadeIn>
        )}

        {/* Full-screen overlay: My Coach */}
        {isMyCoachOpen && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <MyCoachScreen
              onBack={() => setIsMyCoachOpen(false)}
              onOpenChat={(coachId, coachName) => {
                setIsMyCoachOpen(false);
                setCoachChatCtx({ coachId, coachName });
              }}
            />
          </FadeIn>
        )}

        {/* Full-screen overlay: Coach Chat */}
        {isCoachChatOpen && coachChatCtx && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg, zIndex: 20 }]}>
            <CoachChatScreen
              coachId={coachChatCtx.coachId}
              coachName={coachChatCtx.coachName}
              onBack={() => setCoachChatCtx(null)}
            />
          </FadeIn>
        )}

        {/* Full-screen overlay: Log Food */}
        {isAddFoodOpen && addFoodCtx && (
          <FadeIn style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <AddFoodScreen
              key={`${addFoodCtx.date}-${addFoodCtx.slot}`}
              date={addFoodCtx.date}
              initialMealSlot={addFoodCtx.slot}
              onBack={() => setAddFoodCtx(null)}
            />
          </FadeIn>
        )}

        {/* FloatingNav lives inside the SAME container as all screens so
            its position:absolute anchors to the full container height */}
        <FloatingNav
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          onOpenAiSheet={handleOpenAiSheet}
          dots={{ coach: COACH_TAB_AVAILABLE && hasCoachUnread }}
          visible={!isOverlayOpen && !isTemplateEditorOpen && !isWorkoutCompletionOpen}
        />
      </View>
      </WeeklyStepsProvider>

      {/* Sheet-style modals rendered outside so they cover the full SafeAreaView */}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} onSuccess={handleAuthSuccess} />
      <PremiumSheet isOpen={isAiPaywallOpen} onClose={handleAiPaywallClose} source="home_ai" />
      <Dialog
        isOpen={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        title="Exit app?"
        description="Are you sure you want to exit or not?"
        confirmText="Exit"
        confirmVariant="destructive"
        onConfirm={() => BackHandler.exitApp()}
        cancelText="Stay"
      />
      {isOnboardingOpen ? (
        <OnboardingDemo
          isOpen
          initialProfile={getInitialOnboardingProfile(user)}
          onClose={() => setIsOnboardingOpen(false)}
          onSave={async (profile) => {
            await submitNewOnboarding(profile);
            setIsOnboardingOpen(false);
          }}
        />
      ) : null}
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
});
