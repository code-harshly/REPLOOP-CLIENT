import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text } from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface SquircleToggleProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  mode?: 'binary' | 'segmented';
  offLabel?: string;
  onLabel?: string;
  accentColor?: string;
}

export function SquircleToggle({
  checked,
  onToggle,
  ariaLabel,
  mode = 'binary',
  offLabel = 'Off',
  onLabel = 'On',
  accentColor = '#00B4D8',
}: SquircleToggleProps) {
  const thumbTranslate = useRef(
    new Animated.Value(checked ? (mode === 'segmented' ? 60 : 52) : 0)
  ).current;

  useEffect(() => {
    const target = checked ? (mode === 'segmented' ? 60 : 52) : 0;
    Animated.spring(thumbTranslate, {
      toValue: target,
      stiffness: 420,
      damping: 30,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [checked, mode, thumbTranslate]);

  if (mode === 'segmented') {
    return (
      <Pressable
        onPress={onToggle}
        accessibilityRole="switch"
        accessibilityState={{ checked }}
        accessibilityLabel={ariaLabel}
        style={styles.segmentedTrack}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentedThumb,
            { backgroundColor: accentColor },
            { transform: [{ translateX: thumbTranslate }] },
          ]}
        />
        <Text
          style={[
            styles.halfLabel,
            !checked ? styles.activeLabelInk : styles.inactiveLabelInk,
          ]}
        >
          {offLabel}
        </Text>
        <Text
          style={[
            styles.halfLabel,
            checked ? styles.activeLabelInk : styles.inactiveLabelInk,
          ]}
        >
          {onLabel}
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      accessibilityLabel={ariaLabel}
      style={styles.binaryTrack}
    >
      <Text
        style={[
          styles.halfLabel,
          { opacity: checked ? 1 : 0 },
          styles.inactiveLabelInk,
        ]}
      >
        {onLabel}
      </Text>
      <Text
        style={[
          styles.halfLabel,
          { opacity: !checked ? 1 : 0 },
          styles.inactiveLabelInk,
        ]}
      >
        {offLabel}
      </Text>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.binaryThumb,
          { backgroundColor: accentColor },
          { transform: [{ translateX: thumbTranslate }] },
        ]}
      />
    </Pressable>
  );
}

const FONT_SANS = Platform.select({
  web: '"Plus Jakarta Sans", sans-serif',
  default: undefined,
});

const styles = StyleSheet.create({
  segmentedTrack: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    width: 126,
    height: 48,
    borderRadius: 20,
    backgroundColor: '#091317',
    padding: 6,
  },
  segmentedThumb: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 6,
    width: 54,
    borderRadius: 14,
    backgroundColor: '#00B4D8',
  },
  binaryTrack: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    width: 112,
    height: 48,
    borderRadius: 20,
    backgroundColor: '#091317',
    padding: 6,
  },
  binaryThumb: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 6,
    width: 48,
    borderRadius: 14,
    backgroundColor: '#00B4D8',
  },
  halfLabel: {
    width: '50%',
    textAlign: 'center',
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
    zIndex: 2,
  },
  activeLabelInk: {
    color: '#091317',
  },
  inactiveLabelInk: {
    color: 'rgba(255,255,255,0.9)',
  },
});
