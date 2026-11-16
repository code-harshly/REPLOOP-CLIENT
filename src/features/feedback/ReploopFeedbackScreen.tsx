import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type MoodTier = 'bad' | 'not-bad' | 'good';
export type ViewMode = 'slider' | 'note' | 'submitted';
export type FeedbackThemeMode = 'light' | 'dark';

export interface FeedbackSubmission {
  id: string;
  rating: number;
  tier: MoodTier;
  label: string;
  note: string;
  workoutName?: string;
  submittedAt: string;
}

export interface ReploopFeedbackScreenProps {
  /** Optional workout or session label shown in feedback metadata */
  workoutName?: string;
  /** App theme used for the screen background and neutral foreground */
  themeMode?: FeedbackThemeMode;
  /** Initial slider value from 0 (Bad) to 1 (Good). Defaults to 1. */
  initialValue?: number;
  /** Called when the user taps Submit */
  onSubmit?: (submission: FeedbackSubmission) => void;
  /** Called when the user taps the top-left close (X) button */
  onClose?: () => void;
  /** Called when the user taps "Continue my training" on the thank-you screen */
  onContinue?: () => void;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface MoodPalette {
  background: string;
  ink: string;
  mutedInk: string;
  track: string;
  surfaceTint: string;
  noteSurface: string;
  subtleBorder: string;
}

interface FaceGeometry {
  eyeOffsetX: number;
  eyeCenterY: number;
  eyeWidth: number;
  eyeHeight: number;
  eyeRx: number;
  cheekOffsetX: number;
  cheekCenterY: number;
  cheekRadius: number;
  cheekOpacity: number;
  mouthSpanX: number;
  mouthArchY: number;
  mouthCenterY: number;
  mouthRotationDeg: number;
  thumbMouthRotationDeg: number;
}

const MOOD_COLORS: Record<MoodTier, string> = {
  bad: '#EF4444',
  'not-bad': '#FACC15',
  good: '#22C55E',
};

const STOPS: Array<{ label: string; value: number }> = [
  { label: 'Bad', value: 0 },
  { label: 'Not bad', value: 0.5 },
  { label: 'Good', value: 1 },
];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function rgbToCss(color: RGB, alpha = 1): string {
  if (alpha >= 1) {
    return `rgb(${color.r}, ${color.g}, ${color.b})`;
  }
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
}

function getMoodTier(value: number): MoodTier {
  const t = clamp01(value);
  if (t < 0.25) return 'bad';
  if (t < 0.75) return 'not-bad';
  return 'good';
}

function getMoodLabel(tier: MoodTier): string {
  switch (tier) {
    case 'bad':
      return 'Bad';
    case 'not-bad':
      return 'Not bad';
    case 'good':
      return 'Good';
  }
}

function getMoodColor(tier: MoodTier): string {
  return MOOD_COLORS[tier];
}

function getMoodPalette(themeMode: FeedbackThemeMode): MoodPalette {
  const isDark = themeMode === 'dark';
  const neutralRgb: RGB = isDark ? { r: 255, g: 255, b: 255 } : { r: 10, g: 10, b: 10 };
  return {
    background: isDark ? '#000000' : '#FFFFFF',
    ink: isDark ? '#FFFFFF' : '#0A0A0A',
    mutedInk: rgbToCss(neutralRgb, 0.5),
    track: rgbToCss(neutralRgb, 0.16),
    surfaceTint: rgbToCss(neutralRgb, 0.08),
    noteSurface: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(10, 10, 10, 0.04)',
    subtleBorder: rgbToCss(neutralRgb, 0.28),
  };
}

function getFaceGeometry(value: number): FaceGeometry {
  const t = clamp01(value);

  if (t <= 0.5) {
    const u = t / 0.5;
    const transitionMid = Math.sin(u * Math.PI);
    const eyeWidth = lerp(42, 84, smoothstep(0.15, 0.95, u));
    const eyeHeight = lerp(42, 24, smoothstep(0.05, 0.9, u)) + transitionMid * 10;
    const eyeRx = Math.min(eyeWidth, eyeHeight) / 2;
    const cheekAppear = 1 - smoothstep(0.05, 0.45, u);

    return {
      eyeOffsetX: lerp(38, 48, u),
      eyeCenterY: lerp(70, 82, u),
      eyeWidth,
      eyeHeight,
      eyeRx,
      cheekOffsetX: lerp(64, 52, u),
      cheekCenterY: lerp(96, 86, u),
      cheekRadius: 11.5 * cheekAppear,
      cheekOpacity: cheekAppear,
      mouthSpanX: lerp(32, 23, u),
      mouthArchY: lerp(-22, -16, u),
      mouthCenterY: lerp(142, 138, u),
      mouthRotationDeg: 0,
      thumbMouthRotationDeg: 0,
    };
  }

  const u = (t - 0.5) / 0.5;
  const eyeWidth = lerp(84, 88, u);
  const eyeHeight = lerp(24, 88, smoothstep(0.05, 0.95, u));
  const eyeRx = Math.min(eyeWidth, eyeHeight) / 2;
  const rot = smoothstep(0.08, 0.92, u) * 180;

  return {
    eyeOffsetX: lerp(48, 47, u),
    eyeCenterY: lerp(82, 74, u),
    eyeWidth,
    eyeHeight,
    eyeRx,
    cheekOffsetX: 52,
    cheekCenterY: 86,
    cheekRadius: 0,
    cheekOpacity: 0,
    mouthSpanX: lerp(23, 27, u),
    mouthArchY: lerp(-16, -20, u),
    mouthCenterY: lerp(138, 144, u),
    mouthRotationDeg: rot,
    thumbMouthRotationDeg: rot,
  };
}

function getLabelBlends(value: number) {
  const t = clamp01(value);
  return [
    {
      tier: 'bad' as MoodTier,
      text: 'BAD',
      opacity: clamp01(1 - t / 0.24),
      offsetX: (0 - t) * 280,
    },
    {
      tier: 'not-bad' as MoodTier,
      text: 'NOT BAD',
      opacity: clamp01(1 - Math.abs(t - 0.5) / 0.22),
      offsetX: (0.5 - t) * 280,
    },
    {
      tier: 'good' as MoodTier,
      text: 'GOOD',
      opacity: clamp01(1 - (1 - t) / 0.24),
      offsetX: (1 - t) * 280,
    },
  ];
}

function getThankYouCopy(tier: MoodTier): { title: string; subtitle: string } {
  switch (tier) {
    case 'bad':
      return {
        title: 'Thank you for your feedback!',
        subtitle:
          "We're sorry that session felt off. REPLOOP is working hard to improve your training!",
      };
    case 'not-bad':
      return {
        title: 'Thank you for your feedback!',
        subtitle:
          "Thanks for sharing! REPLOOP is always refining your workouts and recovery flow.",
      };
    case 'good':
      return {
        title: 'Thank you for your feedback!',
        subtitle:
          'Crushed it! Glad you enjoyed your REPLOOP workout. Keep the momentum going.',
      };
  }
}

function MoodFace({
  geometry,
  inkColor,
  size = 230,
}: {
  geometry: FaceGeometry;
  inkColor: string;
  size?: number;
}) {
  const {
    eyeOffsetX,
    eyeCenterY,
    eyeWidth,
    eyeHeight,
    eyeRx,
    cheekOffsetX,
    cheekCenterY,
    cheekRadius,
    cheekOpacity,
    mouthSpanX,
    mouthArchY,
    mouthCenterY,
    mouthRotationDeg,
  } = geometry;

  const leftEyeX = 130 - eyeOffsetX - eyeWidth / 2;
  const rightEyeX = 130 + eyeOffsetX - eyeWidth / 2;
  const eyeY = eyeCenterY - eyeHeight / 2;
  const mouthPath = `M ${-mouthSpanX} 8 Q 0 ${mouthArchY} ${mouthSpanX} 8`;
  const height = Math.round((size * 185) / 260);

  return (
    <Svg width={size} height={height} viewBox="0 0 260 185">
      <Rect
        x={leftEyeX}
        y={eyeY}
        width={eyeWidth}
        height={eyeHeight}
        rx={eyeRx}
        ry={eyeRx}
        fill={inkColor}
      />
      <Rect
        x={rightEyeX}
        y={eyeY}
        width={eyeWidth}
        height={eyeHeight}
        rx={eyeRx}
        ry={eyeRx}
        fill={inkColor}
      />
      {cheekOpacity > 0.01 && (
        <G opacity={cheekOpacity}>
          <Circle cx={130 - cheekOffsetX} cy={cheekCenterY} r={cheekRadius} fill={inkColor} />
          <Circle cx={130 + cheekOffsetX} cy={cheekCenterY} r={cheekRadius} fill={inkColor} />
        </G>
      )}
      <G x={130} y={mouthCenterY}>
        <G rotation={mouthRotationDeg}>
          <Path
            d={mouthPath}
            fill="none"
            stroke={inkColor}
            strokeWidth={14}
            strokeLinecap="round"
          />
        </G>
      </G>
    </Svg>
  );
}

function CloseIcon({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d="M18 6L6 18M6 6l12 12"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function InfoIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Circle cx={12} cy={8} r={1.3} fill={color} />
      <Path
        d="M12 11.5v5.5"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function ArrowRightIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ReploopFeedbackScreen({
  workoutName = 'Strength & Conditioning',
  themeMode = 'light',
  initialValue = 1,
  onSubmit,
  onClose,
  onContinue,
}: ReploopFeedbackScreenProps) {
  const [value, setValue] = useState<number>(clamp01(initialValue));
  const [viewMode, setViewMode] = useState<ViewMode>('slider');
  const [note, setNote] = useState<string>('');
  const [isInfoOpen, setIsInfoOpen] = useState<boolean>(false);
  const [history, setHistory] = useState<FeedbackSubmission[]>([]);
  const [lastSubmission, setLastSubmission] = useState<FeedbackSubmission | null>(null);
  const [trackWidth, setTrackWidth] = useState<number>(0);

  const animatedValue = useRef(new Animated.Value(clamp01(initialValue))).current;
  const trackWidthRef = useRef(0);
  const valueAtGrantRef = useRef(clamp01(initialValue));
  const currentValueRef = useRef(clamp01(initialValue));
  const noteInputRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    const listenerId = animatedValue.addListener(({ value: next }) => {
      const clamped = clamp01(next);
      currentValueRef.current = clamped;
      setValue(clamped);
    });
    return () => {
      animatedValue.removeListener(listenerId);
    };
  }, [animatedValue]);

  useEffect(() => {
    if (viewMode !== 'note') return;
    const timer = setTimeout(() => {
      noteInputRef.current?.focus();
    }, 80);
    return () => clearTimeout(timer);
  }, [viewMode]);

  const animateToValue = useCallback(
    (target: number) => {
      const clamped = clamp01(target);
      animatedValue.stopAnimation();
      Animated.timing(animatedValue, {
        toValue: clamped,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    },
    [animatedValue],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          animatedValue.stopAnimation();
          const width = trackWidthRef.current;
          if (width > 0) {
            const tapRatio = clamp01(evt.nativeEvent.locationX / width);
            valueAtGrantRef.current = tapRatio;
            animatedValue.setValue(tapRatio);
          } else {
            valueAtGrantRef.current = currentValueRef.current;
          }
        },
        onPanResponderMove: (_evt, gestureState) => {
          const width = trackWidthRef.current;
          if (width <= 0) return;
          const next = clamp01(valueAtGrantRef.current + gestureState.dx / width);
          animatedValue.setValue(next);
        },
      }),
    [animatedValue],
  );

  const handleTrackLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    trackWidthRef.current = width;
    setTrackWidth(width);
  };

  const handleSubmit = () => {
    const rating = clamp01(value);
    const tier = getMoodTier(rating);
    const entry: FeedbackSubmission = {
      id: `reploop-fb-${Date.now()}`,
      rating: Math.round(rating * 100) / 100,
      tier,
      label: getMoodLabel(tier),
      note: note.trim(),
      workoutName,
      submittedAt: new Date().toISOString(),
    };
    setLastSubmission(entry);
    setHistory((prev) => [entry, ...prev].slice(0, 20));
    setViewMode('submitted');
    onSubmit?.(entry);
  };

  const handleTopClose = () => {
    if (viewMode === 'note') {
      setViewMode('slider');
      return;
    }
    if (onClose) {
      onClose();
    } else {
      setNote('');
      animateToValue(0.5);
      setViewMode('slider');
    }
  };

  const handleContinue = () => {
    if (onContinue) {
      onContinue();
    } else {
      setNote('');
      animateToValue(0.5);
      setViewMode('slider');
    }
  };

  const palette = getMoodPalette(themeMode);
  const geometry = getFaceGeometry(value);
  const labelBlends = getLabelBlends(value);
  const currentTier = getMoodTier(value);
  const thankYouCopy = getThankYouCopy(lastSubmission?.tier ?? currentTier);
  const thumbLeft = trackWidth * clamp01(value);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Bar */}
        <View style={styles.header}>
          <Pressable
            onPress={handleTopClose}
            accessibilityRole="button"
            accessibilityLabel={viewMode === 'note' ? 'Back to rating' : 'Close feedback'}
            style={({ pressed }) => [
              styles.iconButton,
              { backgroundColor: palette.surfaceTint, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            <CloseIcon color={palette.ink} />
          </Pressable>

          <Pressable
            onPress={() => setIsInfoOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="REPLOOP feedback info and history"
            style={({ pressed }) => [
              styles.iconButton,
              {
                borderWidth: 1.5,
                borderColor: palette.subtleBorder,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <InfoIcon color={palette.ink} />
          </Pressable>
        </View>

        {/* Main Content */}
        {viewMode === 'slider' && (
          <View style={styles.mainStage}>
            <Text style={[styles.questionTitle, { color: palette.ink }]}>
              How was your workout{'\n'}with REPLOOP?
            </Text>

            <View style={styles.faceStage}>
              <MoodFace geometry={geometry} inkColor={getMoodColor(currentTier)} size={235} />

              <View style={styles.bigLabelViewport}>
                {labelBlends.map((item) => (
                  <Text
                    key={item.tier}
                    numberOfLines={1}
                    style={[
                      styles.bigMoodLabel,
                      {
                        color: getMoodColor(item.tier),
                        opacity: item.opacity,
                        transform: [{ translateX: item.offsetX }],
                      },
                    ]}
                  >
                    {item.text}
                  </Text>
                ))}
              </View>
            </View>

            <View style={styles.bottomControls}>
              {/* Continuous Slider */}
              <View style={styles.sliderWrapper}>
                <View
                  onLayout={handleTrackLayout}
                  {...panResponder.panHandlers}
                  accessible
                  accessibilityRole="adjustable"
                  accessibilityLabel="REPLOOP workout experience rating"
                  accessibilityValue={{
                    min: 0,
                    max: 100,
                    now: Math.round(value * 100),
                    text: getMoodLabel(currentTier),
                  }}
                  style={styles.sliderTouchArea}
                >
                  <View style={[styles.sliderRail, { backgroundColor: palette.track }]}>
                    {STOPS.map((stop) => (
                      <View
                        key={stop.label}
                        style={[
                          styles.sliderDot,
                          {
                            left: `${stop.value * 100}%`,
                            backgroundColor: palette.ink,
                          },
                        ]}
                      />
                    ))}
                  </View>

                  {trackWidth > 0 && (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.sliderThumb,
                        {
                          backgroundColor: palette.ink,
                          transform: [{ translateX: thumbLeft - 20 }],
                        },
                      ]}
                    >
                      <Svg width={20} height={20} viewBox="0 0 24 24">
                        <G x={12} y={12}>
                          <G rotation={geometry.thumbMouthRotationDeg}>
                            <Path
                              d="M -5.5 2.5 Q 0 -3.5 5.5 2.5"
                              fill="none"
                              stroke={palette.background}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                            />
                          </G>
                        </G>
                      </Svg>
                    </View>
                  )}
                </View>

                <View style={styles.stopLabelsRow}>
                  {STOPS.map((stop, idx) => {
                    const isActive =
                      (stop.value === 0 && currentTier === 'bad') ||
                      (stop.value === 0.5 && currentTier === 'not-bad') ||
                      (stop.value === 1 && currentTier === 'good');

                    return (
                      <Pressable
                        key={stop.label}
                        onPress={() => animateToValue(stop.value)}
                        accessibilityRole="button"
                        style={[
                          styles.stopButton,
                          idx === 0 && styles.stopLeft,
                          idx === 1 && styles.stopCenter,
                          idx === 2 && styles.stopRight,
                        ]}
                      >
                        <Text
                          style={[
                            styles.stopLabelText,
                            {
                              color: palette.ink,
                              opacity: isActive ? 1 : 0.52,
                              fontWeight: isActive ? '700' : '500',
                            },
                          ]}
                        >
                          {stop.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Action Pill Buttons */}
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => setViewMode('note')}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    { backgroundColor: palette.surfaceTint, opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <Text style={[styles.buttonText, { color: palette.ink }]}>
                    {note.trim() ? 'Edit note' : 'Add note'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSubmit}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.primaryButton,
                    { backgroundColor: palette.ink, opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <Text style={[styles.buttonText, { color: palette.background }]}>Submit</Text>
                  <ArrowRightIcon color={palette.background} />
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {viewMode === 'note' && (
          <View style={styles.noteStage}>
            <MoodFace geometry={geometry} inkColor={getMoodColor(currentTier)} size={184} />

            <View style={[styles.noteCard, { backgroundColor: palette.noteSurface }]}>
              <TextInput
                ref={noteInputRef}
                value={note}
                onChangeText={setNote}
                placeholder="Add note"
                placeholderTextColor={palette.mutedInk}
                multiline
                maxLength={500}
                textAlignVertical="top"
                style={[styles.noteInput, { color: palette.ink }]}
              />

              <View style={styles.noteCardFooter}>
                <Pressable
                  onPress={() => setViewMode('slider')}
                  accessibilityRole="button"
                  style={styles.backTextButton}
                >
                  <Text style={[styles.backText, { color: palette.ink }]}>Back</Text>
                </Pressable>

                <Pressable
                  onPress={handleSubmit}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.noteSubmitButton,
                    { backgroundColor: palette.ink, opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <Text style={[styles.buttonText, { color: palette.background }]}>Submit</Text>
                  <ArrowRightIcon color={palette.background} />
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {viewMode === 'submitted' && (
          <View style={styles.submittedStage}>
            <View style={styles.submittedCenter}>
              <MoodFace geometry={geometry} inkColor={getMoodColor(currentTier)} size={196} />

              <Text style={[styles.thankYouTitle, { color: palette.ink }]}>
                {thankYouCopy.title}
              </Text>
              <Text style={[styles.thankYouSubtitle, { color: palette.ink }]}>
                {thankYouCopy.subtitle}
              </Text>

              {!!lastSubmission?.note && (
                <Text style={[styles.thankYouNote, { color: palette.ink }]}>
                  &ldquo;{lastSubmission.note}&rdquo;
                </Text>
              )}
            </View>

            <Pressable
              onPress={handleContinue}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.continueButton,
                { backgroundColor: palette.ink, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Text style={[styles.buttonText, { color: palette.background }]}>
                Continue my training
              </Text>
              <ArrowRightIcon color={palette.background} />
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Info & Session History Modal */}
      <Modal
        visible={isInfoOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsInfoOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setIsInfoOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              { backgroundColor: palette.background, borderColor: palette.subtleBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.ink }]}>
                About REPLOOP feedback
              </Text>
              <Pressable
                onPress={() => setIsInfoOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close info panel"
                style={[styles.modalCloseBtn, { backgroundColor: palette.surfaceTint }]}
              >
                <CloseIcon color={palette.ink} />
              </Pressable>
            </View>

            <Text style={[styles.modalBody, { color: palette.ink }]}>
              Drag the mood slider anywhere from Bad to Good to rate your {workoutName} session on
              REPLOOP. Add an optional note before submitting.
            </Text>

            <View style={[styles.modalSection, { borderTopColor: palette.track }]}>
              <Text style={[styles.modalSectionTitle, { color: palette.ink }]}>Jump to mood</Text>
              <View style={styles.presetRow}>
                {STOPS.map((stop) => (
                  <Pressable
                    key={stop.label}
                    onPress={() => {
                      setViewMode('slider');
                      animateToValue(stop.value);
                      setIsInfoOpen(false);
                    }}
                    style={[styles.presetButton, { backgroundColor: palette.surfaceTint }]}
                  >
                    <Text style={[styles.presetButtonText, { color: palette.ink }]}>
                      {stop.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={[styles.modalSection, { borderTopColor: palette.track }]}>
              <View style={styles.historyHeader}>
                <Text style={[styles.modalSectionTitle, { color: palette.ink }]}>
                  Recent submissions ({history.length})
                </Text>
                {history.length > 0 && (
                  <Pressable onPress={() => setHistory([])}>
                    <Text style={[styles.clearText, { color: palette.ink }]}>Clear</Text>
                  </Pressable>
                )}
              </View>

              <ScrollView style={styles.historyList}>
                {history.length === 0 ? (
                  <Text style={[styles.emptyHistoryText, { color: palette.ink }]}>
                    No workout feedback submitted yet in this session.
                  </Text>
                ) : (
                  history.slice(0, 5).map((entry) => (
                    <View
                      key={entry.id}
                      style={[styles.historyItem, { borderBottomColor: palette.track }]}
                    >
                      <Text style={[styles.historyMeta, { color: palette.ink }]}>
                        {entry.label} · {Math.round(entry.rating * 100)}%
                      </Text>
                      {!!entry.note && (
                        <Text style={[styles.historyNote, { color: palette.ink }]}>
                          {entry.note}
                        </Text>
                      )}
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

export default ReploopFeedbackScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingBottom: 8,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  questionTitle: {
    fontSize: 24,
    fontWeight: '600',
    lineHeight: 30,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  faceStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 'auto',
  },
  bigLabelViewport: {
    width: '100%',
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginTop: 4,
  },
  bigMoodLabel: {
    position: 'absolute',
    fontSize: 56,
    fontWeight: '800',
    letterSpacing: -1.5,
    textTransform: 'uppercase',
  },
  bottomControls: {
    width: '100%',
    gap: 24,
  },
  sliderWrapper: {
    width: '100%',
  },
  sliderTouchArea: {
    width: '100%',
    height: 48,
    justifyContent: 'center',
  },
  sliderRail: {
    width: '100%',
    height: 3,
    borderRadius: 2,
    position: 'relative',
  },
  sliderDot: {
    position: 'absolute',
    top: -2.5,
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: -4,
    opacity: 0.45,
  },
  sliderThumb: {
    position: 'absolute',
    top: 4,
    left: 0,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 3,
  },
  stopLabelsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  stopButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  stopLeft: {
    alignItems: 'flex-start',
  },
  stopCenter: {
    alignItems: 'center',
  },
  stopRight: {
    alignItems: 'flex-end',
  },
  stopLabelText: {
    fontSize: 14,
    letterSpacing: -0.2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  noteStage: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 16,
  },
  noteCard: {
    width: '100%',
    minHeight: 200,
    borderRadius: 24,
    padding: 20,
    marginTop: 20,
    justifyContent: 'space-between',
  },
  noteInput: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 22,
    minHeight: 112,
  },
  noteCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  backTextButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    opacity: 0.72,
  },
  noteSubmitButton: {
    minHeight: 46,
    borderRadius: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  submittedStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 24,
  },
  submittedCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  thankYouTitle: {
    marginTop: 32,
    fontSize: 30,
    fontWeight: '700',
    lineHeight: 35,
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  thankYouSubtitle: {
    marginTop: 14,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
    textAlign: 'center',
    opacity: 0.8,
  },
  thankYouNote: {
    marginTop: 14,
    fontSize: 14,
    fontStyle: 'italic',
    textAlign: 'center',
    opacity: 0.7,
  },
  continueButton: {
    width: '100%',
    minHeight: 54,
    borderRadius: 27,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.38)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 20,
    opacity: 0.85,
  },
  modalSection: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  modalSectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.72,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  presetButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  historyList: {
    marginTop: 10,
    maxHeight: 180,
  },
  emptyHistoryText: {
    fontSize: 14,
    opacity: 0.65,
  },
  historyItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  historyMeta: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.8,
  },
  historyNote: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 19,
  },
});
