import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Home, Dumbbell, UtensilsCrossed, Compass } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InfinityLogo } from '../ui/InfinityLogo';

export type TabId = 'home' | 'workout' | 'diet' | 'coach';

interface FloatingNavProps {
  currentTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenAiSheet: () => void;
  visible?: boolean;
}

export const FloatingNav: React.FC<FloatingNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenAiSheet,
  visible = true,
}) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  const tabs: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ size?: number; color?: string }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'workout', label: 'Workout', icon: Dumbbell },
    { id: 'diet', label: 'Diet', icon: UtensilsCrossed },
    { id: 'coach', label: 'Coach', icon: Compass },
  ];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.container,
        { bottom: Math.max(insets.bottom, 10) + 8 },
      ]}
    >
      <View style={styles.navRow}>
        {/* Main Pill Bar (4 Tabs) */}
        <View
          style={[
            styles.pillBar,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              shadowOpacity: tokens.bg === '#F8F9FA' ? 0.08 : 0.25,
            },
          ]}
        >
          {tabs.map((tab) => {
            const isActive = currentTab === tab.id;
            const Icon = tab.icon;

            return (
              <Pressable
                key={tab.id}
                onPress={() => onSelectTab(tab.id)}
                style={({ pressed }) => [
                  styles.tabItem,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View
                  style={[
                    styles.tabIconCircle,
                    {
                      backgroundColor: isActive ? tokens.accent : 'transparent',
                    },
                  ]}
                >
                  <Icon
                    size={18}
                    color={isActive ? tokens.onAccent : tokens.textSecondary}
                  />
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    {
                      color: isActive ? tokens.accent : tokens.textSecondary,
                      fontWeight: isActive ? '700' : '500',
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* AI Chatbot Circular Button (64x64) */}
        <Pressable
          onPress={onOpenAiSheet}
          accessibilityLabel="AI Coach Assistant"
          style={({ pressed }) => [
            styles.aiButton,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              shadowOpacity: tokens.bg === '#F8F9FA' ? 0.08 : 0.25,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.aiButtonInner,
              {
                backgroundColor: tokens.accent,
                borderColor: tokens.accent,
              },
            ]}
          >
            <InfinityLogo size={22} color={tokens.onAccent} />
          </View>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 99,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navRow: {
    width: '100%',
    maxWidth: 512,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pillBar: {
    flex: 1,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  tabIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: -0.2,
    marginTop: 2,
  },
  aiButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  aiButtonInner: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
