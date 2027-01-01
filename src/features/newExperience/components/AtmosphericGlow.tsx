import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import type { GlowTheme } from '../utils/rhythm';

interface AtmosphericGlowProps {
  theme: GlowTheme;
}

interface GlowStop {
  offset: string;
  color: string;
  opacity: number;
}

interface GlowLayerPalette {
  outer: [GlowStop, GlowStop, GlowStop];
  mid: [GlowStop, GlowStop, GlowStop];
  rim: [GlowStop, GlowStop, GlowStop];
}

const GLOW_PALETTES: Record<GlowTheme, GlowLayerPalette> = {
  warm: {
    outer: [
      { offset: '0%', color: 'rgb(154, 134, 114)', opacity: 0.36 },
      { offset: '55%', color: 'rgb(96, 82, 70)', opacity: 0.18 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    mid: [
      { offset: '0%', color: 'rgb(226, 206, 186)', opacity: 0.44 },
      { offset: '58%', color: 'rgb(140, 120, 102)', opacity: 0.16 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    rim: [
      { offset: '0%', color: 'rgb(255, 240, 224)', opacity: 0.5 },
      { offset: '60%', color: 'rgb(220, 198, 176)', opacity: 0.14 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
  },
  emerald: {
    outer: [
      { offset: '0%', color: 'rgb(38, 118, 44)', opacity: 0.64 },
      { offset: '55%', color: 'rgb(16, 68, 22)', opacity: 0.34 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    mid: [
      { offset: '0%', color: 'rgb(92, 168, 48)', opacity: 0.58 },
      { offset: '58%', color: 'rgb(36, 110, 42)', opacity: 0.25 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    rim: [
      { offset: '0%', color: 'rgb(190, 224, 78)', opacity: 0.74 },
      { offset: '62%', color: 'rgb(122, 178, 52)', opacity: 0.22 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
  },
  'emerald-deep': {
    outer: [
      { offset: '0%', color: 'rgb(34, 104, 38)', opacity: 0.66 },
      { offset: '56%', color: 'rgb(15, 60, 20)', opacity: 0.36 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    mid: [
      { offset: '0%', color: 'rgb(102, 164, 46)', opacity: 0.54 },
      { offset: '58%', color: 'rgb(34, 96, 36)', opacity: 0.24 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    rim: [
      { offset: '0%', color: 'rgb(202, 212, 68)', opacity: 0.76 },
      { offset: '62%', color: 'rgb(132, 168, 48)', opacity: 0.24 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
  },
  crimson: {
    outer: [
      { offset: '0%', color: 'rgb(150, 22, 38)', opacity: 0.66 },
      { offset: '55%', color: 'rgb(76, 8, 18)', opacity: 0.36 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    mid: [
      { offset: '0%', color: 'rgb(204, 52, 34)', opacity: 0.6 },
      { offset: '58%', color: 'rgb(126, 18, 30)', opacity: 0.26 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    rim: [
      { offset: '0%', color: 'rgb(255, 134, 52)', opacity: 0.8 },
      { offset: '62%', color: 'rgb(210, 64, 34)', opacity: 0.26 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
  },
  cobalt: {
    outer: [
      { offset: '0%', color: 'rgb(30, 74, 152)', opacity: 0.64 },
      { offset: '55%', color: 'rgb(14, 38, 86)', opacity: 0.34 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    mid: [
      { offset: '0%', color: 'rgb(56, 122, 210)', opacity: 0.56 },
      { offset: '58%', color: 'rgb(24, 64, 132)', opacity: 0.24 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    rim: [
      { offset: '0%', color: 'rgb(138, 198, 255)', opacity: 0.72 },
      { offset: '62%', color: 'rgb(76, 138, 224)', opacity: 0.22 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
  },
  amber: {
    outer: [
      { offset: '0%', color: 'rgb(146, 94, 24)', opacity: 0.6 },
      { offset: '55%', color: 'rgb(78, 48, 12)', opacity: 0.32 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    mid: [
      { offset: '0%', color: 'rgb(206, 142, 42)', opacity: 0.54 },
      { offset: '58%', color: 'rgb(122, 78, 20)', opacity: 0.24 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
    rim: [
      { offset: '0%', color: 'rgb(255, 212, 118)', opacity: 0.74 },
      { offset: '62%', color: 'rgb(214, 152, 56)', opacity: 0.22 },
      { offset: '100%', color: 'rgb(0, 0, 0)', opacity: 0 },
    ],
  },
};

const THEME_KEYS = Object.keys(GLOW_PALETTES) as GlowTheme[];

export function AtmosphericGlow({ theme }: AtmosphericGlowProps) {
  const opacitiesRef = useRef<Record<GlowTheme, Animated.Value>>({
    warm: new Animated.Value(theme === 'warm' ? 1 : 0),
    emerald: new Animated.Value(theme === 'emerald' ? 1 : 0),
    'emerald-deep': new Animated.Value(theme === 'emerald-deep' ? 1 : 0),
    crimson: new Animated.Value(theme === 'crimson' ? 1 : 0),
    cobalt: new Animated.Value(theme === 'cobalt' ? 1 : 0),
    amber: new Animated.Value(theme === 'amber' ? 1 : 0),
  });

  useEffect(() => {
    const animations = THEME_KEYS.map((key) =>
      Animated.timing(opacitiesRef.current[key], {
        toValue: key === theme ? 1 : 0,
        duration: 650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    Animated.parallel(animations).start();
  }, [theme]);

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      aria-hidden={true}
    >
      {THEME_KEYS.map((key) => {
        const p = GLOW_PALETTES[key];
        const outerId = `glow-outer-${key}`;
        const midId = `glow-mid-${key}`;
        const rimId = `glow-rim-${key}`;

        return (
          <Animated.View
            key={key}
            style={[
              StyleSheet.absoluteFill,
              { opacity: opacitiesRef.current[key] },
            ]}
          >
            <Svg
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <Defs>
                <RadialGradient
                  id={outerId}
                  cx="50%"
                  cy="104%"
                  rx="82%"
                  ry="54%"
                  fx="50%"
                  fy="104%"
                >
                  {p.outer.map((s) => (
                    <Stop
                      key={s.offset}
                      offset={s.offset}
                      stopColor={s.color}
                      stopOpacity={s.opacity}
                    />
                  ))}
                </RadialGradient>
                <RadialGradient
                  id={midId}
                  cx="50%"
                  cy="102%"
                  rx="56%"
                  ry="36%"
                  fx="50%"
                  fy="102%"
                >
                  {p.mid.map((s) => (
                    <Stop
                      key={s.offset}
                      offset={s.offset}
                      stopColor={s.color}
                      stopOpacity={s.opacity}
                    />
                  ))}
                </RadialGradient>
                <RadialGradient
                  id={rimId}
                  cx="50%"
                  cy="101%"
                  rx="36%"
                  ry="16%"
                  fx="50%"
                  fy="101%"
                >
                  {p.rim.map((s) => (
                    <Stop
                      key={s.offset}
                      offset={s.offset}
                      stopColor={s.color}
                      stopOpacity={s.opacity}
                    />
                  ))}
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={100} fill={`url(#${outerId})`} />
              <Rect x={0} y={0} width={100} height={100} fill={`url(#${midId})`} />
              <Rect x={0} y={0} width={100} height={100} fill={`url(#${rimId})`} />
            </Svg>
          </Animated.View>
        );
      })}

      {/* Top OLED black vignette ensuring pure #000000 upper half */}
      <View style={styles.topVignette} pointerEvents="none">
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="oled-top-vignette" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0%" stopColor="#000000" stopOpacity={1} />
              <Stop offset="65%" stopColor="#000000" stopOpacity={0.85} />
              <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={100} fill="url(#oled-top-vignette)" />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topVignette: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '44%',
  },
});
