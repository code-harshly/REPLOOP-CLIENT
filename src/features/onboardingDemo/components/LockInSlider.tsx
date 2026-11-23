import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../../../theme/tokens';
import { ChevronIcon, PlayTriangleIcon } from './RnIcons';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface LockInSliderProps {
  onLockIn: () => void;
  disabled?: boolean;
  errorMessage?: string;
}

export function LockInSlider({
  onLockIn,
  disabled = false,
  errorMessage,
}: LockInSliderProps) {
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const dragX = useRef(new Animated.Value(0)).current;
  const [trackWidth, setTrackWidth] = useState(320);
  const completingRef = useRef(false);
  const trackWidthRef = useRef(trackWidth);
  const disabledRef = useRef(disabled);
  const onLockInRef = useRef(onLockIn);

  useEffect(() => {
    trackWidthRef.current = trackWidth;
    disabledRef.current = disabled;
    onLockInRef.current = onLockIn;
  }, [trackWidth, disabled, onLockIn]);

  useEffect(() => {
    completingRef.current = false;
    dragX.setValue(0);
  }, [disabled, dragX]);

  const getMaxTravel = () => Math.max(120, trackWidthRef.current - 78);

  const triggerComplete = () => {
    if (disabledRef.current || completingRef.current) return;
    completingRef.current = true;
    Animated.timing(dragX, {
      toValue: getMaxTravel(),
      duration: 180,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      onLockInRef.current();
      completingRef.current = false;
      dragX.setValue(0);
    });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        !disabledRef.current &&
        !completingRef.current &&
        Math.abs(gesture.dx) > 6 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onMoveShouldSetPanResponder: (_, gesture) =>
        !disabledRef.current &&
        !completingRef.current &&
        Math.abs(gesture.dx) > 6 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        const clamped = Math.max(0, Math.min(getMaxTravel(), gesture.dx));
        dragX.setValue(clamped);
      },
      onPanResponderRelease: (_, gesture) => {
        const maxTravel = getMaxTravel();
        if (gesture.dx >= maxTravel * 0.6) {
          triggerComplete();
        } else {
          Animated.spring(dragX, {
            toValue: 0,
            stiffness: 360,
            damping: 28,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragX, {
          toValue: 0,
          stiffness: 360,
          damping: 28,
          useNativeDriver: USE_NATIVE_DRIVER,
        }).start();
      },
    })
  ).current;

  return (
    <View style={styles.container}>
      <View
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        {...panResponder.panHandlers}
      >
        <Pressable
          testID="lock-in-slider"
          disabled={disabled}
          onPress={triggerComplete}
          accessibilityRole="button"
          accessibilityLabel="Lock in"
          accessibilityState={{ disabled }}
          style={({ pressed }) => [
            styles.track,
            {
              backgroundColor: isDark ? '#1A2024' : '#F4F6F8',
              borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#DCE3E8',
            },
            disabled && styles.trackDisabled,
            pressed &&
              !disabled && {
                backgroundColor: isDark ? '#20282D' : '#EDF2F5',
              },
          ]}
        >
          <Animated.View
            style={[
              styles.thumb,
              { backgroundColor: isDark ? '#FFFFFF' : '#00B4D8' },
              { transform: [{ translateX: dragX }] },
            ]}
          >
            <PlayTriangleIcon color="#091317" size={14} />
          </Animated.View>

          <View pointerEvents="none" style={styles.labelOverlay}>
            <View style={styles.labelRow}>
              <Text style={[styles.labelText, { color: tokens.textPrimary }]}>
                Lock in
              </Text>
              <View style={styles.chevrons}>
                <ChevronIcon
                  color={isDark ? '#FFFFFF' : tokens.textSecondary}
                  size={8}
                  opacity={0.9}
                />
                <ChevronIcon
                  color={isDark ? '#FFFFFF' : tokens.textSecondary}
                  size={8}
                  opacity={0.55}
                />
                <ChevronIcon
                  color={isDark ? '#FFFFFF' : tokens.textSecondary}
                  size={8}
                  opacity={0.25}
                />
              </View>
            </View>
          </View>
        </Pressable>
      </View>

      {errorMessage ? (
        <Text
          accessibilityRole="alert"
          style={[styles.errorAlert, { color: isDark ? '#FCA5A5' : '#B42318' }]}
        >
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const FONT_DISPLAY = Platform.select({
  web: '"Outfit", sans-serif',
  default: undefined,
});

const FONT_SANS = Platform.select({
  web: '"Plus Jakarta Sans", sans-serif',
  default: undefined,
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 360,
  },
  track: {
    position: 'relative',
    height: 74,
    width: '100%',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#1A2024',
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackDisabled: {
    opacity: 0.6,
  },
  thumb: {
    zIndex: 10,
    width: 62,
    height: 58,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  labelOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 48,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  labelText: {
    fontFamily: FONT_DISPLAY,
    fontSize: 16,
    fontWeight: '600',
  },
  chevrons: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 2,
  },
  errorAlert: {
    marginTop: 10,
    textAlign: 'center',
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    color: '#FCA5A5',
  },
});
