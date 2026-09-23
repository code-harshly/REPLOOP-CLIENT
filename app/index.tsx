import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../src/theme/tokens';
import { Screen } from '../src/components/ui/BasicComponents';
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

  // Active workout session
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(localDb.getActiveSession());

  useEffect(() => {
    const unsubDb = localDb.subscribe(() => {
      setUser(localDb.getUser());
      setActiveSession(localDb.getActiveSession());
    });
    return () => {
      unsubDb();
    };
  }, []);

  // Seed default athlete if fresh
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
        unitPrefs: {
          weight: 'kg',
          height: 'cm',
          water: 'ml',
        },
        createdAt: now,
        updatedAt: now,
      };
      localDb.setUser(defaultAthlete);
      setUser(defaultAthlete);
    }
  }, []);

  // If settings view is open, render settings
  if (isSettingsOpen) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg }} edges={['top', 'left', 'right']}>
        <SettingsScreen
          onBack={() => setIsSettingsOpen(false)}
          onLogout={() => {
            localDb.wipe();
            setIsSettingsOpen(false);
            setIsAuthOpen(true);
          }}
          onOpenProfile={() => {
            setIsSettingsOpen(false);
            setIsProfileOpen(true);
          }}
        />
      </SafeAreaView>
    );
  }

  // If muscle analysis view is open, render muscle analysis screen
  if (isMuscleAnalysisOpen) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg }} edges={['top', 'left', 'right']}>
        <MuscleAnalysisScreen onBack={() => setIsMuscleAnalysisOpen(false)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg }} edges={['top', 'left', 'right']}>
      {/* Main Tabs */}
      <View style={{ flex: 1 }}>
        {currentTab === 'home' && (
          <HomeScreen
            user={user}
            onOpenProfile={() => setIsProfileOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onLogout={() => {
              localDb.wipe();
              setIsAuthOpen(true);
            }}
            onNavigateToWorkout={() => setCurrentTab('workout')}
            onOpenMuscleAnalysis={() => setIsMuscleAnalysisOpen(true)}
          />
        )}

        {currentTab === 'workout' && <WorkoutScreen />}

        {currentTab === 'diet' && <DietScreen />}

        {currentTab === 'coach' && <CoachScreen />}
      </View>

      {/* Floating Bottom Navigation */}
      <FloatingNav
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onOpenAiSheet={() => setIsAiChatOpen(true)}
        visible={!activeSession}
      />

      {/* AI Coach Assistant Modal */}
      <AiChatModal
        isOpen={isAiChatOpen}
        onClose={() => setIsAiChatOpen(false)}
      />

      {/* Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        user={user}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={(u) => setUser(u)}
      />
    </SafeAreaView>
  );
}
