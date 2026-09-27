import React from 'react';
import { View, Text, Pressable, StyleSheet, Animated } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/tokens';

const PILL_HEIGHT = 52;
const PILL_PADDING = 4;

interface GlassToggleProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
}

/**
 * Glassmorphic segmented toggle matching the FloatingNav pill:
 * blurred translucent track + sliding solid active indicator.
 * Segments share equal width so the indicator position is computed
 * from the container width (no per-segment measurement needed).
 */
export function GlassToggle<T extends string>({ options, value, onChange }: GlassToggleProps<T>) {
  const { tokens, resolvedMode } = useTheme();
  const [trackWidth, setTrackWidth] = React.useState(0);
  const indicatorX = React.useRef(new Animated.Value(PILL_PADDING)).current;
  const isFirstRender = React.useRef(true);

  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const segWidth = trackWidth > 0 ? (trackWidth - PILL_PADDING * 2) / options.length : 0;

  React.useEffect(() => {
    if (trackWidth <= 0) return;
    const targetX = PILL_PADDING + activeIndex * segWidth;
    if (isFirstRender.current) {
      indicatorX.setValue(targetX);
      isFirstRender.current = false;
    } else {
      Animated.spring(indicatorX, {
        toValue: targetX,
        damping: 22,
        stiffness: 260,
        mass: 0.6,
        useNativeDriver: true,
      }).start();
    }
  }, [activeIndex, trackWidth, segWidth]);

  return (
    <BlurView
      intensity={85}
      tint={resolvedMode === 'dark' ? 'dark' : 'light'}
      style={[
        styles.pill,
        {
          backgroundColor:
            resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)',
          borderColor: tokens.border,
        },
      ]}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w !== trackWidth) setTrackWidth(w);
      }}
    >
      {/* Sliding active indicator */}
      {segWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              width: segWidth,
              backgroundColor: tokens.accent,
              transform: [{ translateX: indicatorX }],
            },
          ]}
        />
      )}

      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [styles.segment, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: isActive ? tokens.onAccent : tokens.textSecondary,
                  fontWeight: isActive ? '700' : '500',
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </BlurView>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: PILL_PADDING,
    overflow: 'hidden',
  },
  indicator: {
    position: 'absolute',
    top: PILL_PADDING,
    left: 0,
    height: PILL_HEIGHT - PILL_PADDING * 2,
    borderRadius: (PILL_HEIGHT - PILL_PADDING * 2) / 2,
    zIndex: 0,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    paddingHorizontal: 4,
  },
  label: {
    fontSize: 12,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
});
