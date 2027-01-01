import React, { useMemo } from 'react';
import {
  Image,
  ImageSourcePropType,
  Pressable,
  Platform,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { Mail } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import { computeOrbGeometry, resolveSwipeDecision } from './kinematics';

export interface ReploopOnboardingProps {
  /** Image asset for the REPLOOP infinity mark. */
  logoSource?: ImageSourcePropType;
  /** Optional explicit theme override; defaults to device color scheme */
  theme?: 'light' | 'dark';
  /** Optional custom icon nodes for the auth buttons */
  googleIcon?: React.ReactNode;
  appleIcon?: React.ReactNode;
  onContinueWithGoogle: () => void;
  onContinueWithApple: () => void;
  onContinueWithEmail: () => void;
}

const SPRING_CONFIG = {
  damping: 22,
  stiffness: 140,
  mass: 1,
};

const GLASS_ORB_SHADER = Skia.RuntimeEffect.Make(`
uniform float2 uResolution;
uniform float2 uOrbCenter;
uniform float uOrbRadius;
uniform float uOrbOpacity;
uniform float uAuraIntensity;
uniform float uFrosted;
uniform float uIsDark;

half4 main(float2 px) {
  float2 delta = px - uOrbCenter;
  float dist = length(delta);

  float3 bg = mix(float3(1.0, 1.0, 1.0), float3(0.0, 0.0, 0.0), uIsDark);

  // Soft studio drop shadow for the light theme.
  float2 shadowDelta = px - (uOrbCenter + float2(0.0, uOrbRadius * 0.14));
  float shadowDist = length(shadowDelta) / max(1.0, uOrbRadius);
  float shadowMask = exp(-pow(max(0.0, shadowDist - 0.86), 2.0) * 9.0) * smoothstep(0.65, 1.05, shadowDist);
  if (uIsDark < 0.5) {
    bg *= (1.0 - shadowMask * mix(0.08, 0.13, uFrosted));
  }

  if (dist > uOrbRadius + 1.5) {
    return half4(bg, 1.0);
  }
  if (uOrbOpacity <= 0.001) {
    return half4(bg, 1.0);
  }

  float rNorm = clamp(dist / max(1.0, uOrbRadius), 0.0, 1.0);
  float2 dir = dist > 0.0001 ? delta / dist : float2(0.0, 1.0);

  float3 lightGlass = mix(
    float3(0.935, 0.94, 0.955),
    float3(0.996, 0.998, 1.0),
    clamp(0.55 - 0.45 * dir.y * rNorm, 0.0, 1.0)
  );
  float3 darkGlass = mix(
    float3(0.10, 0.11, 0.14),
    float3(0.20, 0.22, 0.27),
    clamp(0.55 - 0.45 * dir.y * rNorm, 0.0, 1.0)
  );
  float3 orbCol = mix(lightGlass, darkGlass, uIsDark);

  float fresnel = pow(rNorm, 3.6);
  float upperRim = fresnel * smoothstep(0.35, -0.8, dir.y);
  orbCol += float3(1.0) * upperRim * mix(0.58, 0.32, uIsDark);

  float rimLine = exp(-pow((rNorm - 0.985) / 0.02, 2.0));
  float3 edgeColor = mix(float3(0.84, 0.84, 0.87), float3(0.42, 0.45, 0.52), uIsDark);
  orbCol = mix(orbCol, edgeColor, rimLine * mix(0.35, 0.55, uIsDark));

  if (uAuraIntensity > 0.005) {
    float crescentMask = smoothstep(-0.12, 0.82, dir.y);
    float bandBlue = exp(-pow((rNorm - 0.86) / 0.105, 2.0));
    float bandCyan = exp(-pow((rNorm - 0.77) / 0.095, 2.0));
    float bandAmber = exp(-pow((rNorm - 0.955) / 0.045, 2.0)) * smoothstep(0.18, 0.92, dir.y);

    orbCol = mix(orbCol, float3(0.18, 0.68, 1.0), clamp(bandCyan * crescentMask * uAuraIntensity * 0.55, 0.0, 0.65));
    orbCol = mix(orbCol, float3(0.02, 0.34, 0.98), clamp(bandBlue * crescentMask * uAuraIntensity * 0.95, 0.0, 0.92));
    orbCol = mix(orbCol, float3(1.0, 0.52, 0.14), clamp(bandAmber * crescentMask * uAuraIntensity * 0.85, 0.0, 0.88));
  }

  float edgeAlpha = (1.0 - smoothstep(uOrbRadius - 1.5, uOrbRadius + 1.0, dist)) * uOrbOpacity;
  return half4(mix(bg, orbCol, edgeAlpha), 1.0);
}
`);

export function ReploopOnboarding({
  logoSource,
  theme,
  googleIcon,
  appleIcon,
  onContinueWithGoogle,
  onContinueWithApple,
  onContinueWithEmail,
}: ReploopOnboardingProps) {
  const systemScheme = useColorScheme();
  const isDark = (theme ?? systemScheme) === 'dark';
  const { width, height } = useWindowDimensions();

  const geom = useMemo(() => computeOrbGeometry(width, height), [width, height]);
  const progress = useSharedValue(0);
  const startProgress = useSharedValue(0);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onBegin(() => {
          startProgress.value = progress.value;
        })
        .onUpdate((e) => {
          const next = startProgress.value - e.translationY / geom.dragDistance;
          progress.value = Math.max(0, Math.min(1, next));
        })
        .onEnd((e) => {
          const velProgress = -e.velocityY / geom.dragDistance;
          const target = resolveSwipeDecision(progress.value, velProgress);
          progress.value = withSpring(target, SPRING_CONFIG);
        }),
    [geom.dragDistance, progress, startProgress],
  );

  const shaderUniforms = useDerivedValue(() => {
    const p = progress.value;
    const radius = interpolate(p, [0, 1], [geom.r0, geom.r1], Extrapolation.CLAMP);
    const orbY = interpolate(p, [0, 1], [geom.orbY0, geom.orbY1], Extrapolation.CLAMP);
    const aura = Math.sin(Math.PI * Math.min(1, Math.max(0, (p - 0.02) / 0.82))) * 1.1;
    const frosted = interpolate(p, [0.76, 1], [0, 1], Extrapolation.CLAMP);

    return {
      uResolution: [width, height],
      uOrbCenter: [width * 0.5, orbY],
      uOrbRadius: radius,
      uOrbOpacity: interpolate(p, [0.56, 0.82], [1, 0], Extrapolation.CLAMP),
      uAuraIntensity: Math.max(0, aura),
      uFrosted: frosted,
      uIsDark: isDark ? 1 : 0,
    };
  }, [width, height, geom, isDark]);

  const introTextStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.06, 0.34], [1, 0], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(progress.value, [0, 0.34], [0, -18], Extrapolation.CLAMP) },
    ],
  }));

  const swipeHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.14], [1, 0], Extrapolation.CLAMP),
  }));

  const logoMarkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.28, 0.56], [0, 1], Extrapolation.CLAMP),
    transform: [
      { scale: interpolate(progress.value, [0.28, 0.56], [0.85, 1], Extrapolation.CLAMP) },
    ],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.28, 0.56], [0, 1], Extrapolation.CLAMP),
  }));

  const ctaStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.82, 1], [0, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(progress.value, [0.82, 1], [20, 0], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <View style={[styles.root, { backgroundColor: isDark ? '#000000' : '#FFFFFF' }]}>
        {GLASS_ORB_SHADER && (
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Fill>
              <Shader source={GLASS_ORB_SHADER} uniforms={shaderUniforms} />
            </Fill>
          </Canvas>
        )}

        {/* Entry Headline */}
        <Animated.View
          pointerEvents="none"
          style={[styles.introContainer, { top: height * 0.33 }, introTextStyle]}
        >
          {logoSource ? (
            <Image
              source={logoSource}
              style={styles.introLogo}
              resizeMode="contain"
              accessibilityLabel="REPLOOP infinity logo"
            />
          ) : (
            <Text style={[styles.fallbackMark, { color: isDark ? '#FAFAFA' : '#111113' }]}>
              ∞
            </Text>
          )}
          <Text
            style={[
              styles.introBrandName,
              logoSource ? styles.introBrandNameWithLogo : undefined,
              { color: isDark ? '#FAFAFA' : '#111113' },
            ]}
          >
            REPLOOP
          </Text>
          <Text style={[styles.headline, { color: isDark ? '#FAFAFA' : '#111113' }]}>
            GROWTH OCCURS{'\n'}WHEN TRACKED.
          </Text>
        </Animated.View>

        {/* REPLOOP infinity mark */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.brandMarkWrapper,
            {
              top: geom.orbY1 - geom.r1 * 1.25,
              left: width * 0.5 - geom.r1 * 1.25,
              width: geom.r1 * 2.5,
              height: geom.r1 * 2.5,
            },
            logoMarkStyle,
          ]}
        >
          {logoSource ? (
            <Image
              source={logoSource}
              style={styles.brandMarkImage}
              resizeMode="contain"
              accessibilityLabel="REPLOOP infinity logo"
            />
          ) : (
            <Svg
              width="100%"
              height="58%"
              viewBox="0 0 100 60"
              accessibilityLabel="REPLOOP infinity logo"
            >
              <Path
                d="M 10 30 C 10 10 30 10 50 30 C 70 50 90 50 90 30 C 90 10 70 10 50 30 C 30 50 10 50 10 30"
                fill="none"
                stroke={isDark ? '#FFFFFF' : '#111113'}
                strokeWidth={10}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          )}
        </Animated.View>

        {/* Settled Copy */}
        <View
          pointerEvents="none"
          style={[styles.titleContainer, { top: geom.orbY1 + geom.r1 + 36 }]}
        >
          <Animated.Text
            style={[
              styles.welcomeEyebrow,
              { color: isDark ? '#FAFAFA' : '#111113' },
              titleStyle,
            ]}
          >
            WELCOME TO
          </Animated.Text>
          <Animated.Text
            style={[
              styles.brandWordmark,
              { color: isDark ? '#FAFAFA' : '#111113' },
              titleStyle,
            ]}
          >
            REPLOOP
          </Animated.Text>
        </View>

        {/* Bottom Swipe Cue */}
        <Animated.View style={[styles.swipeHint, swipeHintStyle]}>
          <Pressable
            onPress={() => {
              progress.value = withSpring(1, SPRING_CONFIG);
            }}
            hitSlop={20}
            accessibilityRole="button"
            accessibilityLabel="Swipe up to enter"
          >
            <Text style={[styles.swipeHintText, { color: isDark ? '#A1A1AA' : '#71717A' }]}>
              Swipe up to enter
            </Text>
          </Pressable>
        </Animated.View>

        {/* Glassmorphic Bottom Auth Dock */}
        <Animated.View style={[styles.ctaDockWrapper, ctaStyle]}>
          <BlurView
            intensity={isDark ? 45 : 65}
            tint={isDark ? 'dark' : 'light'}
            style={[
              styles.glassDock,
              {
                borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)',
                backgroundColor: isDark ? 'rgba(24,24,28,0.58)' : 'rgba(255,255,255,0.68)',
              },
            ]}
          >
            <Pressable
              onPress={onContinueWithGoogle}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: '#FFFFFF',
                  borderColor: 'rgba(0,0,0,0.08)',
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <View style={styles.btnContent}>
                {googleIcon}
                <Text style={[styles.btnText, { color: '#111113' }]}>
                  Continue with Google
                </Text>
              </View>
            </Pressable>

            {Platform.OS !== 'android' ? (
              <Pressable
                onPress={onContinueWithApple}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    backgroundColor: '#FFFFFF',
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <View style={styles.btnContent}>
                  {appleIcon}
                  <Text style={[styles.btnText, { color: '#111113' }]}>
                    Continue with Apple
                  </Text>
                </View>
              </Pressable>
            ) : null}

            <Pressable
              onPress={onContinueWithEmail}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: '#FFFFFF',
                  borderColor: 'rgba(0,0,0,0.08)',
                  opacity: pressed ? 0.82 : 1,
                },
              ]}
            >
              <View style={styles.btnContent}>
                <Mail size={18} color="#111113" />
                <Text style={[styles.btnText, { color: '#111113' }]}>
                  Continue with email
                </Text>
              </View>
            </Pressable>
          </BlurView>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  introContainer: { position: 'absolute', left: 24, right: 24, alignItems: 'center', gap: 10 },
  titleContainer: { position: 'absolute', left: 24, right: 24, alignItems: 'center', gap: 5 },
  welcomeEyebrow: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 3,
    lineHeight: 24,
    textAlign: 'center',
  },
  brandWordmark: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: 2,
    lineHeight: 46,
    textAlign: 'center',
  },
  headline: {
    marginTop: 8,
    fontSize: 32,
    fontWeight: '600',
    letterSpacing: -0.8,
    textAlign: 'center',
    lineHeight: 38,
  },
  introLogo: { width: 100, height: 100 },
  introBrandName: { fontSize: 18, fontWeight: '700', letterSpacing: 3, lineHeight: 24 },
  introBrandNameWithLogo: { marginTop: -24 },
  brandMarkWrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkImage: { width: '100%', height: '100%' },
  fallbackMark: { fontSize: 64, fontWeight: '500' },
  swipeHint: { position: 'absolute', bottom: 48, left: 0, right: 0, alignItems: 'center' },
  swipeHintText: { fontSize: 14, fontWeight: '500' },
  ctaDockWrapper: {
    position: 'absolute',
    bottom: 48,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  glassDock: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    overflow: 'hidden',
  },
  secondaryBtn: {
    height: 52,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnText: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
});
