import React from 'react';
import { View, Text, Pressable, StyleSheet, Animated, LayoutChangeEvent } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { Home, Dumbbell, UtensilsCrossed, Compass } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';

export type TabId = 'home' | 'workout' | 'diet' | 'coach';

interface FloatingNavProps {
  currentTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenAiSheet: () => void;
  visible?: boolean;
}

const INDICATOR_SIZE = 38;
const INDICATOR_TOP = 6;
const PILL_PADDING_H = 8;

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'workout', label: 'Workout', icon: Dumbbell },
  { id: 'diet', label: 'Diet', icon: UtensilsCrossed },
  { id: 'coach', label: 'Coach', icon: Compass },
];

export const FloatingNav: React.FC<FloatingNavProps> = ({
  currentTab,
  onSelectTab,
  onOpenAiSheet,
  visible = true,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const insets = useSafeAreaInsets();

  // Every hook below must run on every render, including while hidden — an
  // early `return null` above them changes the hook count when `visible`
  // flips (e.g. opening an overlay, or starting a workout) and React throws.
  const [pillWidth, setPillWidth] = React.useState(0);
  const [tabOffsets, setTabOffsets] = React.useState<{ [key: number]: number }>({});
  const indicatorX = React.useRef(new Animated.Value(0)).current;
  const isFirstRender = React.useRef(true);

  const tabs = TABS;

  const handleTabLayout = React.useCallback((index: number, e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    const target = Math.round(x + (width - INDICATOR_SIZE) / 2);
    setTabOffsets((prev) => {
      if (prev[index] === target) return prev;
      return { ...prev, [index]: target };
    });
  }, []);

  React.useEffect(() => {
    const tabIndex = tabs.findIndex((t) => t.id === currentTab);
    if (tabIndex === -1) return;

    let targetX: number;
    if (tabOffsets[tabIndex] !== undefined) {
      targetX = tabOffsets[tabIndex];
    } else if (pillWidth > 0) {
      const availableWidth = pillWidth - PILL_PADDING_H * 2;
      const tabWidth = availableWidth / tabs.length;
      targetX = Math.round(PILL_PADDING_H + tabIndex * tabWidth + (tabWidth - INDICATOR_SIZE) / 2);
    } else {
      return;
    }

    if (isFirstRender.current) {
      indicatorX.setValue(targetX);
      isFirstRender.current = false;
    } else {
      // Timing (not spring) on Android: fixed 180ms, no physics overshoot,
      // cheaper while the target tab is mounting on the JS thread.
      indicatorX.stopAnimation();
      Animated.timing(indicatorX, {
        toValue: targetX,
        duration: 180,
        useNativeDriver: true,
      }).start();
    }
  }, [currentTab, pillWidth, tabOffsets]);

  if (!visible) return null;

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
        <BlurView
          intensity={85}
          tint={resolvedMode === 'dark' ? 'dark' : 'light'}
          style={[
            styles.pillBar,
            { backgroundColor: resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)', borderColor: tokens.border },
          ]}
          onLayout={(e) => setPillWidth(e.nativeEvent.layout.width)}
        >
          {/* Animated active circle indicator */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeIndicator,
              {
                backgroundColor: tokens.accent,
                transform: [{ translateX: indicatorX }],
              },
            ]}
          />

          {tabs.map((tab, index) => {
            const isActive = currentTab === tab.id;
            const Icon = tab.icon;

            return (
              <Pressable
                key={tab.id}
                onPress={() => onSelectTab(tab.id)}
                onLayout={(e) => handleTabLayout(index, e)}
                style={({ pressed }) => [
                  styles.tabItem,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={styles.tabIconCircle}>
                  <Icon
                    size={18}
                    color={isActive ? tokens.onAccent : tokens.textSecondary}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    {
                      color: isActive ? tokens.textPrimary : tokens.textSecondary,
                      fontWeight: isActive ? '700' : '500',
                    },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </BlurView>

        {/* AI Chatbot Circular Button (64x64) */}
        <Pressable
          onPress={onOpenAiSheet}
          accessibilityLabel="AI Coach Assistant"
          style={({ pressed }) => [
            styles.aiButton,
            {
              backgroundColor: 'transparent',
              borderColor: tokens.border,
              opacity: pressed ? 0.8 : 1,
              overflow: 'hidden',
            },
          ]}
        >
          <BlurView
            intensity={85}
            tint={resolvedMode === 'dark' ? 'dark' : 'light'}
            style={[StyleSheet.absoluteFill, { backgroundColor: resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)' }]}
          />
          <View
            style={[
              styles.aiButtonInner,
              {
                backgroundColor: '#000000',
                borderColor: tokens.accent,
              },
            ]}
          >
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 28, height: 28, borderRadius: 14 }}
              contentFit="contain"
              accessibilityLabel="REPLOOP AI"
            />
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
    alignItems: 'stretch',
    paddingHorizontal: PILL_PADDING_H,
    overflow: 'hidden',
  },
  activeIndicator: {
    position: 'absolute',
    width: INDICATOR_SIZE,
    height: INDICATOR_SIZE,
    borderRadius: INDICATOR_SIZE / 2,
    top: INDICATOR_TOP,
    left: 0,
    zIndex: 0,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: INDICATOR_TOP,
    zIndex: 1,
  },
  tabIconCircle: {
    width: INDICATOR_SIZE,
    height: INDICATOR_SIZE,
    borderRadius: INDICATOR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: -0.2,
    marginTop: 3,
    textAlign: 'center',
  },
  aiButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
