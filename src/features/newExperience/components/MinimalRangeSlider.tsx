import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { clampNumber, ratioFromValue, valueFromTrackRatio } from '../utils/rhythm';

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

interface MinimalRangeSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (nextValue: number) => void;
  markers: readonly { value: number; label: string }[];
  accessibilityLabel: string;
}

const TICK_COUNT = 21;
const THUMB_SIZE = 20;
const THUMB_RADIUS = THUMB_SIZE / 2;

export function MinimalRangeSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  markers,
  accessibilityLabel,
}: MinimalRangeSliderProps) {
  const [railWidth, setRailWidth] = useState<number>(280);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const railRef = useRef<React.ElementRef<typeof View> | null>(null);
  const railWidthRef = useRef<number>(280);
  const originPageXRef = useRef<number>(0);
  const minRef = useRef<number>(min);
  const maxRef = useRef<number>(max);
  const stepRef = useRef<number>(step);
  const onChangeRef = useRef(onChange);

  minRef.current = min;
  maxRef.current = max;
  stepRef.current = step;
  onChangeRef.current = onChange;

  const updateFromPageX = (pageX: number) => {
    const width = railWidthRef.current;
    if (width <= 0) {
      return;
    }
    const localX = pageX - originPageXRef.current;
    const ratio = localX / width;
    const next = valueFromTrackRatio(ratio, minRef.current, maxRef.current, stepRef.current);
    onChangeRef.current(next);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (e: GestureResponderEvent) => {
          setIsDragging(true);
          const { locationX, pageX } = e.nativeEvent;
          if (Platform.OS !== 'web' && typeof railRef.current?.measureInWindow === 'function') {
            railRef.current.measureInWindow((x, _y, width) => {
              if (width > 0) {
                originPageXRef.current = x;
                railWidthRef.current = width;
                setRailWidth(width);
                updateFromPageX(pageX);
              }
            });
            return;
          }
          originPageXRef.current = pageX - locationX + THUMB_RADIUS;
          updateFromPageX(pageX);
        },
        onPanResponderMove: (e: GestureResponderEvent) => {
          updateFromPageX(e.nativeEvent.pageX);
        },
        onPanResponderRelease: () => {
          setIsDragging(false);
        },
        onPanResponderTerminate: () => {
          setIsDragging(false);
        },
      }),
    [],
  );

  const handleRailLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0) {
      railWidthRef.current = width;
      setRailWidth(width);
    }
  };

  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    const action = event.nativeEvent.actionName;
    if (action === 'increment') {
      onChangeRef.current(clampNumber(value + step, min, max));
    } else if (action === 'decrement') {
      onChangeRef.current(clampNumber(value - step, min, max));
    }
  };

  const ratio = ratioFromValue(value, min, max);
  const thumbLeft = ratio * railWidth;

  return (
    <View style={styles.container}>
      <View
        accessible={true}
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min, max, now: Math.round(value) }}
        accessibilityActions={[
          { name: 'increment', label: 'Increase' },
          { name: 'decrement', label: 'Decrease' },
        ]}
        onAccessibilityAction={handleAccessibilityAction}
        style={styles.touchArea}
        {...panResponder.panHandlers}
      >
        <View
          ref={railRef}
          collapsable={false}
          onLayout={handleRailLayout}
          style={styles.rail}
          pointerEvents="none"
        >
          {/* Subtle hairline ruler ticks */}
          <View style={styles.tickRow}>
            {Array.from({ length: TICK_COUNT }).map((_, i) => {
              const isMajor = i % 5 === 0;
              return (
                <View
                  key={i}
                  style={[styles.tick, isMajor ? styles.tickMajor : styles.tickMinor]}
                />
              );
            })}
          </View>

          {/* Active hairline fill */}
          <View style={styles.trackBg}>
            <View
              style={[
                styles.trackFill,
                { width: `${ratio * 100}%` },
              ]}
            />
          </View>
        </View>

        {/* Glowing minimal white thumb inset inside bounds so Android never clips */}
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            isDragging && styles.thumbActive,
            { left: thumbLeft },
          ]}
        />
      </View>

      {/* Clean anchor markers aligned beneath major ticks */}
      <View style={styles.markerRow} pointerEvents="none">
        {markers.map((marker) => (
          <Text
            key={marker.label}
            style={styles.markerText}
            maxFontSizeMultiplier={1.15}
          >
            {marker.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginTop: 12,
  },
  touchArea: {
    height: 48,
    paddingHorizontal: THUMB_RADIUS,
    justifyContent: 'center',
    position: 'relative',
    ...Platform.select({
      web: {
        cursor: 'ew-resize',
        touchAction: 'none',
        userSelect: 'none',
      },
      default: {},
    }),
  },
  rail: {
    width: '100%',
    height: 20,
    justifyContent: 'center',
    position: 'relative',
  },
  tickRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tick: {
    width: 1,
    borderRadius: 1,
  },
  tickMajor: {
    height: 12,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  tickMinor: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  trackBg: {
    width: '100%',
    height: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.45)',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.42,
    shadowRadius: 8,
    elevation: 4,
  },
  thumbActive: {
    transform: [{ scale: 1.18 }],
  },
  markerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 2,
  },
  markerText: {
    fontFamily: FONT_FAMILY,
    fontSize: 11.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.42)',
    letterSpacing: -0.1,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
});
