import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, {
  Defs,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useTheme } from '../../../../theme/tokens';
import type { GlowTheme } from '../utils/rhythm';

interface AtmosphericGlowProps {
  theme: GlowTheme;
}

interface GlowPalette {
  core: string;
  mid: string;
  edge: string;
}

const GLOW_PALETTES: Record<GlowTheme, GlowPalette> = {
  warm: {
    core: 'rgb(205, 127, 50)',
    mid: 'rgb(151, 75, 38)',
    edge: 'rgb(82, 42, 26)',
  },
  emerald: {
    core: 'rgb(34, 197, 94)',
    mid: 'rgb(22, 101, 52)',
    edge: 'rgb(16, 68, 34)',
  },
  'emerald-deep': {
    core: 'rgb(16, 185, 129)',
    mid: 'rgb(6, 95, 70)',
    edge: 'rgb(4, 55, 45)',
  },
  crimson: {
    core: 'rgb(244, 63, 94)',
    mid: 'rgb(190, 18, 60)',
    edge: 'rgb(127, 29, 61)',
  },
};

const THEME_KEYS = Object.keys(GLOW_PALETTES) as GlowTheme[];

export function AtmosphericGlow({ theme }: AtmosphericGlowProps) {
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const opacitiesRef = useRef<Record<GlowTheme, Animated.Value>>({
    warm: new Animated.Value(theme === 'warm' ? 1 : 0),
    emerald: new Animated.Value(theme === 'emerald' ? 1 : 0),
    'emerald-deep': new Animated.Value(theme === 'emerald-deep' ? 1 : 0),
    crimson: new Animated.Value(theme === 'crimson' ? 1 : 0),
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
        const gradientId = `glow-${key}`;
        const coreOpacity = isDark
          ? key === 'crimson' ? 0.48 : 0.42
          : key === 'crimson' ? 0.18 : 0.14;
        const midOpacity = isDark
          ? key === 'crimson' ? 0.3 : 0.24
          : 0.08;
        const edgeOpacity = isDark
          ? key === 'crimson' ? 0.12 : 0.1
          : 0.025;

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
                  id={gradientId}
                  cx="50%"
                  cy="92%"
                  rx="78%"
                  ry="44%"
                  fx="50%"
                  fy="92%"
                >
                  <Stop
                    offset="0%"
                    stopColor={p.core}
                    stopOpacity={coreOpacity}
                  />
                  <Stop
                    offset="42%"
                    stopColor={p.mid}
                    stopOpacity={midOpacity}
                  />
                  <Stop
                    offset="74%"
                    stopColor={p.edge}
                    stopOpacity={edgeOpacity}
                  />
                  <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={100} height={100} fill={`url(#${gradientId})`} />
            </Svg>
          </Animated.View>
        );
      })}
    </View>
  );
}
