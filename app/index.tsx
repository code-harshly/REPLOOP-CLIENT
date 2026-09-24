import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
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
import { localDb } from '../src/db/localDb';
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
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(localDb.getActiveSession());

  useEffect(() => {
    const unsub = localDb.subscribe(() => {
      setUser(localDb.getUser());
      setActiveSession(localDb.getActiveSession());
    });
    return () => { unsub(); };
  }, []);

  useEffect(() => {
    if (!localDb.getUser()) {
      const now = new Date().toISOString();
      const defaultAthlete: User = {
        id: 'user_athlete_01',
        email: 'athlete@reploop.app',
        name: 'Alex Mercer',
        dob: '1998-06-12',
        sex: 'male',
        heightCm: 182,
        weightKg: 84,
        unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
        createdAt: now,
        updatedAt: now,
      };
      localDb.setUser(defaultAthlete);
      setUser(defaultAthlete);
    }
  }, []);

  const isOverlayOpen = isSettingsOpen || isMuscleAnalysisOpen;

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
              onLogout={() => { localDb.wipe(); setIsAuthOpen(true); }}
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
              onLogout={() => { localDb.wipe(); setIsSettingsOpen(false); setIsAuthOpen(true); }}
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
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} onSuccess={(u) => setUser(u)} />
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
