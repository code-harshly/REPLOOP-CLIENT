import React, { useId } from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Circle, Stop } from 'react-native-svg';
import { BORDER_RADIUS } from '../../theme/spacing';

/** Darken a #RGB / #RRGGBB hex by factor f (0-1). Falls back to the input. */
export function darkenHex(hex: string, f = 0.55): string {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return hex;
  const mix = (i: number) =>
    Math.round(parseInt(h.slice(i, i + 2), 16) * f)
      .toString(16)
      .padStart(2, '0');
  return `#${mix(0)}${mix(2)}${mix(4)}`;
}

interface CardArtHeaderProps {
  /** Accent color — gradient runs from this to its darkened shade. */
  color: string;
  height?: number;
  pictogram?: React.ReactNode;
  topLeft?: React.ReactNode;
  topRight?: React.ReactNode;
  bottomLeft?: React.ReactNode;
  bottomRight?: React.ReactNode;
  radius?: number;
}

/**
 * Gradient art header for Explore and Workout cards. Pure react-native-svg
 * (no new deps): accent-color gradient, decorative circles, and an RN overlay
 * for pills / pictograms / titles in white.
 */
export const CardArtHeader: React.FC<CardArtHeaderProps> = ({
  color,
  height = 132,
  pictogram,
  topLeft,
  topRight,
  bottomLeft,
  bottomRight,
  radius = BORDER_RADIUS.lg,
}) => {
  const gid = `card-art-${useId().replace(/:/g, '')}`;
  const deep = darkenHex(color);
  return (
    <View style={[styles.wrap, { height, borderRadius: radius }]}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 400 ${height}`}
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color} />
            <Stop offset="1" stopColor={deep} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height={height} fill={`url(#${gid})`} />
        <Circle cx="340" cy="10" r="90" fill="#FFFFFF" opacity="0.12" />
        <Circle cx="370" cy="110" r="55" fill="#FFFFFF" opacity="0.10" />
        <Circle cx="40" cy={height + 30} r="70" fill="#000000" opacity="0.12" />
      </Svg>
      <View style={styles.overlay}>
        <View style={styles.row}>
          <View style={styles.side}>{topLeft}</View>
          <View style={styles.side}>{topRight}</View>
        </View>
        <View style={[styles.row, styles.bottomRow]}>
          <View style={[styles.side, styles.bottomSide]}>
            {pictogram}
            {bottomLeft}
          </View>
          <View style={styles.side}>{bottomRight}</View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    position: 'relative',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    padding: 12,
    justifyContent: 'space-between',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  bottomRow: {
    alignItems: 'flex-end',
  },
  side: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bottomSide: {
    flex: 1,
  },
});
