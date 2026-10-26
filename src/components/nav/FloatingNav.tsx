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
  /** Green new-activity dots per tab (e.g. unread coach messages). */
  dots?: Partial<Record<TabId, boolean>>;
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

/**
 * Absolute-fill frosted layer. Childless + memoized on theme values only, so
 * tab switches (which re-render the pill content) never tear down and
 * rebuild the Android blur surface mid-indicator-animation.
 */
const PillBlur = React.memo(function PillBlur({
  tint,
  backgroundColor,
}: {
  tint: 'dark' | 'light';
  backgroundColor: string;
}) {
  return (
    <BlurView
      intensity={85}
      tint={tint}
      style={[StyleSheet.absoluteFill, { backgroundColor }]}
    />
  );
});

/** AI button: none of its visuals depend on the active tab, so memoize the
 * whole button — it skips re-render on tab switches entirely. */
const AiButton = React.memo(function AiButton({
  onPress,
  borderColor,
  tint,
  backgroundColor,
  accent,
}: {
  onPress: () => void;
  borderColor: string;
  tint: 'dark' | 'light';
  backgroundColor: string;
  accent: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="AI Coach Assistant"
      style={({ pressed }) => [
        styles.aiButton,
        {
          backgroundColor: 'transparent',
          borderColor,
          opacity: pressed ? 0.8 : 1,
          overflow: 'hidden',
        },
      ]}
    >
      <BlurView
        intensity={85}
        tint={tint}
        style={[StyleSheet.absoluteFill, { backgroundColor }]}
      />
      <View
        style={[
          styles.aiButtonInner,
          {
            backgroundColor: '#000000',
            borderColor: accent,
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
  );
});

/**
 * Memoized: the parent re-renders on every store notification and overlay
 * change, but the nav must only re-render when its own props change.
 * Without this, each MainApp render re-inflates 2 Android BlurViews in the
 * same commit as a tab unmount/mount — the hitch felt in the indicator.
 */
export const FloatingNav: React.FC<FloatingNavProps> = React.memo(({
  currentTab,
  onSelectTab,
  onOpenAiSheet,
  dots,
  visible = true,
}: FloatingNavProps) => {
  const { tokens, resolvedMode } = useTheme();
  const insets = useSafeAreaInsets();

  // Every hook below must run on every render, including while hidden — an
  // early `return null` above them changes the hook count when `visible`
  // flips (e.g. opening an overlay, or starting a workout) and React throws.
  const [selectedTab, setSelectedTab] = React.useState(currentTab);
  const [pillWidth, setPillWidth] = React.useState(0);
  const [tabOffsets, setTabOffsets] = React.useState<{ [key: number]: number }>({});
  const indicatorX = React.useRef(new Animated.Value(0)).current;
  const activeIconScale = React.useRef(new Animated.Value(1)).current;
  const previousSelectedTab = React.useRef(selectedTab);
  const isFirstRender = React.useRef(true);
  // Last target an animation was commanded to. The optimistic press path and
  // the currentTab effect below both consult it, so an in-flight glide is
  // never stopped and restarted toward the same position — on Android,
  // stopAnimation() on a native-driven value is a bridge round-trip and each
  // restart reads as a stutter of the indicator.
  const commandedTarget = React.useRef<number | null>(null);

  const tabs = TABS;

  const handleTabLayout = React.useCallback((index: number, e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    const target = Math.round(x + (width - INDICATOR_SIZE) / 2);
    setTabOffsets((prev) => {
      if (prev[index] === target) return prev;
      return { ...prev, [index]: target };
    });
  }, []);

  const targetXForIndex = React.useCallback((index: number): number | null => {
    if (tabOffsets[index] !== undefined) return tabOffsets[index];
    if (pillWidth > 0) {
      const availableWidth = pillWidth - PILL_PADDING_H * 2;
      const tabWidth = availableWidth / tabs.length;
      return Math.round(PILL_PADDING_H + index * tabWidth + (tabWidth - INDICATOR_SIZE) / 2);
    }
    return null;
  }, [tabOffsets, pillWidth, tabs]);

  // Single driver for the glide: command an animation only when the target
  // actually changed. Sub-pixel layout settling (font loads, late onLayout
  // passes) recomputes effectively the same target — restarting there is what
  // stuttered on Android, so those no-op.
  const animateIndicatorTo = React.useCallback((targetX: number) => {
    if (commandedTarget.current !== null && Math.abs(commandedTarget.current - targetX) < 0.5) {
      return;
    }
    commandedTarget.current = targetX;
    isFirstRender.current = false;
    // Timing (not spring) on Android: fixed 180ms, no physics overshoot,
    // cheaper while the target tab is mounting on the JS thread.
    indicatorX.stopAnimation();
    Animated.timing(indicatorX, {
      toValue: targetX,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [indicatorX]);

  // Optimistic indicator: start gliding on press, before the parent's heavy
  // unmount/mount commit lands. The currentTab effect below recomputes the
  // same target and no-ops via commandedTarget — the animation leads the
  // content instead of trailing it, with no restart.
  const handlePressTab = React.useCallback((index: number, id: TabId) => {
    setSelectedTab(id);
    const targetX = targetXForIndex(index);
    if (targetX !== null) {
      animateIndicatorTo(targetX);
    }
    onSelectTab(id);
  }, [targetXForIndex, animateIndicatorTo, onSelectTab]);

  React.useEffect(() => {
    if (previousSelectedTab.current === selectedTab) return;
    previousSelectedTab.current = selectedTab;
    activeIconScale.stopAnimation();
    Animated.sequence([
      Animated.spring(activeIconScale, {
        toValue: 1.14,
        useNativeDriver: true,
        speed: 28,
        bounciness: 8,
      }),
      Animated.spring(activeIconScale, {
        toValue: 1,
        useNativeDriver: true,
        speed: 22,
        bounciness: 6,
      }),
    ]).start();
  }, [selectedTab, activeIconScale]);

  React.useEffect(() => {
    setSelectedTab(currentTab);
    const tabIndex = tabs.findIndex((t) => t.id === currentTab);
    if (tabIndex === -1) return;

    const targetX = targetXForIndex(tabIndex);
    if (targetX === null) return;

    if (isFirstRender.current) {
      indicatorX.setValue(targetX);
      commandedTarget.current = targetX;
      isFirstRender.current = false;
    } else {
      // Covers non-press changes (e.g. hardware-back routing home): the
      // press path already commanded press-driven changes, so this no-ops
      // for those and never restarts an in-flight glide.
      animateIndicatorTo(targetX);
    }
  }, [currentTab, targetXForIndex, animateIndicatorTo, indicatorX]);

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
        {/* Main Pill Bar (4 Tabs) — plain View container (cheap re-render)
            with a memoized absolute blur behind the content. */}
        <View
          style={[
            styles.pillBar,
            { borderColor: tokens.border },
          ]}
          onLayout={(e) => setPillWidth(e.nativeEvent.layout.width)}
        >
          <PillBlur
            tint={resolvedMode === 'dark' ? 'dark' : 'light'}
            backgroundColor={resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)'}
          />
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
            const isActive = selectedTab === tab.id;
            const Icon = tab.icon;

            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                onPress={() => handlePressTab(index, tab.id)}
                onLayout={(e) => handleTabLayout(index, e)}
                style={({ pressed }) => [
                  styles.tabItem,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={styles.tabIconCircle}>
                <Animated.View style={isActive ? { transform: [{ scale: activeIconScale }] } : undefined}>
                  <Icon
                    size={18}
                    color={isActive ? tokens.onAccent : tokens.textSecondary}
                  />
                </Animated.View>
                  {dots?.[tab.id] ? (
                    <View
                      accessibilityRole="text"
                      accessibilityLabel="New activity"
                      style={styles.dot}
                    />
                  ) : null}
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
        </View>

        {/* AI Chatbot Circular Button (64x64) — fully memoized, skips
            re-render on tab switches. */}
        <AiButton
          onPress={onOpenAiSheet}
          borderColor={tokens.border}
          tint={resolvedMode === 'dark' ? 'dark' : 'light'}
          backgroundColor={resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)'}
          accent={tokens.accent}
        />
      </View>
    </View>
  );
});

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
  /** New-activity dot: same green as the chat buttons. */
  dot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 13,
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
