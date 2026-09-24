import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Home, Dumbbell, UtensilsCrossed, Compass } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { Animated, Easing, LayoutAnimation, UIManager, Platform } from 'react-native';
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
  // Enable LayoutAnimation on Android
  if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }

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

  // State for pill bar width to calculate indicator position
  const [pillWidth, setPillWidth] = React.useState(0);
  // Animated value for indicator horizontal movement
  const indicatorX = React.useRef(new Animated.Value(0)).current;

  // Update indicator position when currentTab or pill width changes
  React.useEffect(() => {
    const tabIndex = tabs.findIndex((t) => t.id === currentTab);
    if (pillWidth > 0) {
      const tabWidth = pillWidth / tabs.length;
      const targetX = tabIndex * tabWidth + (tabWidth - 38) / 2; // 38 is indicator size
      Animated.timing(indicatorX, {
        toValue: targetX,
        duration: 250,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();
    }
  }, [currentTab, pillWidth]);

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
            { backgroundColor: tokens.surface, borderColor: tokens.border, shadowOpacity: 0.08 },
          ]}
          onLayout={(e) => setPillWidth(e.nativeEvent.layout.width)}
        >
          {/* Animated active circle indicator */}
          <Animated.View
            style={[
              styles.activeIndicator,
              {
                backgroundColor: '#fff',
                borderColor: tokens.border,
                transform: [{ translateX: indicatorX }],
              },
            ]}
          />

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
                <View style={styles.tabContent}>
                  <View style={styles.tabIconCircle}>
                    <Icon
                      size={18}
                      color={isActive ? tokens.onAccent : tokens.textSecondary}
                    />
                  </View>
                  <Text
                    style={[styles.tabLabel, { color: isActive ? tokens.onAccent : tokens.textSecondary, fontWeight: isActive ? '700' : '500' }]}
                  >
                    {tab.label}
                  </Text>
                </View>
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
              shadowOpacity: 0.08,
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
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden', // ensure animated circle stays within bounds
  },
  activeIndicator: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    top: 8, // raise to align with icon center
    left: 0,
    // background and border will be set dynamically
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    // remove individual background; indicator handles active styling
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    // background is handled by activeIndicator; keep transparent here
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
