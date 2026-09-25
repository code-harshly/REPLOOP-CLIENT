import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../src/theme/tokens';
import { FloatingNav, TabId } from '../src/components/nav/FloatingNav';
import { HomeScreen } from '../src/features/home/HomeScreen';
import { WorkoutScreen } from '../src/features/workout/WorkoutScreen';
import { DietScreen } from '../src/features/diet/DietScreen';
import { CoachScreen, AiChatModal } from '../src/features/coach/CoachViews';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';
import { MuscleAnalysisScreen } from '../src/features/workout/MuscleAnalysisScreen';
import { ProfileModal } from '../src/features/profile/ProfileModal';
import { AuthModal } from '../src/features/auth/AuthModal';
import { getStoredSession, signOut } from '../src/features/auth/authService';
import { localDb } from '../src/db/localDb';
import { syncEngine } from '../src/sync/syncEngine';
import { User, WorkoutSession } from '../src/types';

export default function MainApp() {
  const { tokens } = useTheme();
  const [user, setUser] = useState<User | null>(localDb.getUser());
  const [currentTab, setCurrentTab] = useState<TabId>('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMuscleAnalysisOpen, setIsMuscleAnalysisOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [isBooting, setIsBooting] = useState(true);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(localDb.getActiveSession());

  useEffect(() => {
    const unsub = localDb.subscribe(() => {
      setUser(localDb.getUser());
      setActiveSession(localDb.getActiveSession());
    });
    return () => { unsub(); };
  }, []);

  // Boot: restore persisted session (works offline) or force login.
  // No demo seed user — first launch requires online login.
  useEffect(() => {
    (async () => {
      try {
        await localDb.init();
        await localDb.loadActiveUserStore();
        const session = await getStoredSession();
        const localUser = localDb.getUser();
        if (session && localUser && localUser.id === session.supabaseUserId) {
          setUser(localUser);
          setIsAuthOpen(false);
          // Opportunistic sync (no-op when offline)
          syncEngine.triggerSync('app_boot');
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
    localDb.wipe();
    setIsAuthOpen(true);
  };

  const isOverlayOpen = isSettingsOpen || isMuscleAnalysisOpen;

  if (isBooting) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: tokens.bg }]} edges={['top', 'left', 'right']}>
        <View style={styles.bootWrap}>
          <Text style={[styles.bootText, { color: tokens.textSecondary }]}>Loading REPLOOP…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Gate the app behind auth (offline OK if session was persisted)
  if (!user) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: tokens.bg }]} edges={['top', 'left', 'right']}>
        <View style={styles.bootWrap}>
          <Text style={[styles.bootTitle, { color: tokens.textPrimary }]}>Welcome to REPLOOP</Text>
          <Text style={[styles.bootText, { color: tokens.textSecondary }]}>
            Sign in (internet required once) to start. Afterwards the app works fully offline.
          </Text>
        </View>
        <AuthModal isOpen={isAuthOpen || !user} onClose={() => {}} onSuccess={(u) => { setUser(u); setIsAuthOpen(false); }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: tokens.bg }]} edges={['top', 'left', 'right']}>
      <View style={styles.container}>

        {/* Tab Screens */}
        <View style={[styles.screen, isOverlayOpen && styles.hidden]}
              pointerEvents={isOverlayOpen ? 'none' : 'auto'}>
          {currentTab === 'home' && (
            <HomeScreen
              user={user}
              onOpenProfile={() => setIsProfileOpen(true)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onLogout={handleLogout}
              onNavigateToWorkout={() => setCurrentTab('workout')}
              onOpenMuscleAnalysis={() => setIsMuscleAnalysisOpen(true)}
            />
          )}
          {currentTab === 'workout' && <WorkoutScreen />}
          {currentTab === 'diet'    && <DietScreen />}
          {currentTab === 'coach'   && <CoachScreen />}
        </View>

        {/* Full-screen overlay: Settings */}
        {isSettingsOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <SettingsScreen
              onBack={() => setIsSettingsOpen(false)}
              onLogout={() => { handleLogout(); setIsSettingsOpen(false); }}
              onOpenProfile={() => { setIsSettingsOpen(false); setIsProfileOpen(true); }}
            />
          </View>
        )}

        {/* Full-screen overlay: Muscle Analysis */}
        {isMuscleAnalysisOpen && (
          <View style={[styles.overlay, { backgroundColor: tokens.bg }]}>
            <MuscleAnalysisScreen onBack={() => setIsMuscleAnalysisOpen(false)} />
          </View>
        )}

        {/* FloatingNav lives inside the SAME container as all screens so
            its position:absolute anchors to the full container height */}
        <FloatingNav
          currentTab={currentTab}
          onSelectTab={(tab) => {
            setIsSettingsOpen(false);
            setIsMuscleAnalysisOpen(false);
            setCurrentTab(tab);
          }}
          onOpenAiSheet={() => setIsAiChatOpen(true)}
          visible={!activeSession && !isOverlayOpen}
        />
      </View>

      {/* Sheet-style modals rendered outside so they cover the full SafeAreaView */}
      <AiChatModal isOpen={isAiChatOpen} onClose={() => setIsAiChatOpen(false)} />
      <ProfileModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} user={user} />
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} onSuccess={(u) => { setUser(u); setIsAuthOpen(false); }} />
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
