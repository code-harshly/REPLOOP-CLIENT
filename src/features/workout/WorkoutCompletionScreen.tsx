import React, { useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import { Image as ExpoImage } from 'expo-image';
import { Camera, ChartNoAxesColumnIncreasing, ChevronRight, Clock3, Dumbbell } from 'lucide-react-native';
import { PRLineChart } from '../../components/ui/DataVisuals';
import { Button } from '../../components/ui/BasicComponents';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { kgToLb } from '../../lib/calc';
import { localDb } from '../../db/localDb';
import { confirm } from '../../lib/feedback';
import type { WorkoutSession, LoggedSet } from '../../types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MuscleAnatomyIcon } from './MuscleAnatomyIcon';
import { getWorkoutCompletionSummary } from './workoutCompletion';
import { PostWorkoutSelfieScreen } from './PostWorkoutSelfieScreen';
import { getPostWorkoutDiagnostics } from './workoutDiagnostics';
import { WorkoutDiagnosticCard } from './WorkoutDiagnosticCard';
import { useWorkoutDiagnosticCooldowns } from './useWorkoutDiagnosticCooldowns';
import { captureAnalyticsEvent } from '../../lib/analytics';

const CELEBRATION_CHIME = require('../../../assets/celebration.wav');
const MONOCHROME = {
  background: '#000000',
  primary: '#FFFFFF',
  secondary: '#A0A0A0',
  separator: '#292929',
};

interface WorkoutCompletionScreenProps {
  session: WorkoutSession;
  allSessions: WorkoutSession[];
  allSets: LoggedSet[];
  weightUnit: 'kg' | 'lb';
  onDone: () => void;
  onAskAiAboutExercise?: (prompt: string) => void;
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours > 0) return `${hours}h ${remainingMinutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return '<1m';
}

export const WorkoutCompletionScreen: React.FC<WorkoutCompletionScreenProps> = ({
  session,
  allSessions,
  allSets,
  weightUnit,
  onDone,
  onAskAiAboutExercise,
}) => {
  const insets = useSafeAreaInsets();
  const player = useAudioPlayer(CELEBRATION_CHIME);
  const logoEntrance = useRef(new Animated.Value(0)).current;
  const celebration = useRef(new Animated.Value(0)).current;
  const headingEntrance = useRef(new Animated.Value(0)).current;
  const subtitleEntrance = useRef(new Animated.Value(0)).current;
  const contentEntrance = useRef(new Animated.Value(0)).current;
  const [isSelfieOpen, setIsSelfieOpen] = React.useState(false);
  const summary = useMemo(
    () => getWorkoutCompletionSummary(session, allSessions, allSets, EXERCISE_LIBRARY),
    [session, allSessions, allSets],
  );
  const postWorkoutDiagnostics = useMemo(
    () => getPostWorkoutDiagnostics(session, summary, allSessions, allSets, EXERCISE_LIBRARY, weightUnit),
    [session, summary, allSessions, allSets, weightUnit],
  );
  const { isCoolingDown, suppress } = useWorkoutDiagnosticCooldowns(session.userId);
  const formatWeight = (kg: number) =>
    weightUnit === 'lb' ? `${Math.round(kgToLb(kg)).toLocaleString()} lb` : `${Math.round(kg).toLocaleString()} kg`;
  const formatVolume = (kg: number) =>
    weightUnit === 'lb'
      ? `${Math.round(kgToLb(kg)).toLocaleString()} lb`
      : `${Math.round(kg).toLocaleString()} kg`;

  useEffect(() => {
    confirm();
    let mounted = true;
    const startSequence = async () => {
      const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      if (!mounted) return;
      const animations = reduceMotion
        ? [
            Animated.timing(logoEntrance, { toValue: 1, duration: 1, useNativeDriver: true }),
            Animated.timing(headingEntrance, { toValue: 1, duration: 1, useNativeDriver: true }),
            Animated.timing(subtitleEntrance, { toValue: 1, duration: 1, useNativeDriver: true }),
            Animated.timing(contentEntrance, { toValue: 1, duration: 1, useNativeDriver: true }),
          ]
        : [
            Animated.spring(logoEntrance, {
              toValue: 1,
              speed: 30,
              bounciness: 4,
              useNativeDriver: true,
            }),
            Animated.timing(celebration, {
              toValue: 1,
              duration: 480,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(headingEntrance, {
              toValue: 1,
              duration: 300,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
              delay: 70,
            }),
            Animated.timing(subtitleEntrance, {
              toValue: 1,
              duration: 300,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
              delay: 130,
            }),
            Animated.timing(contentEntrance, {
              toValue: 1,
              duration: 320,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
              delay: 180,
            }),
          ];
      Animated.parallel(animations).start();
    };
    void startSequence();
    try {
      player.volume = 0.45;
      player.play();
    } catch (error) {
      console.warn('Unable to play workout completion sound.', error);
    }
    return () => {
      mounted = false;
      logoEntrance.stopAnimation();
      celebration.stopAnimation();
      headingEntrance.stopAnimation();
      subtitleEntrance.stopAnimation();
      contentEntrance.stopAnimation();
    };
  }, [logoEntrance, celebration, headingEntrance, subtitleEntrance, contentEntrance, player]);

  const comparison = summary.volumeComparison;
  const comparisonMessage = !comparison
    ? 'Complete this workout again to compare your volume.'
    : comparison.differencePercent == null
      ? 'Your previous workout had no logged volume to compare.'
      : comparison.differencePercent > 0
        ? `Up ${Math.round(comparison.differencePercent)}% from your last session`
        : comparison.differencePercent < 0
          ? `Down ${Math.abs(Math.round(comparison.differencePercent))}% from your last session`
          : 'Matched your last session volume';
  const chartData = summary.volumeBySetKg.map((value, index) => ({
    date: `Set ${index + 1}`,
    value: weightUnit === 'lb' ? kgToLb(value) : value,
  }));
  const intensityLabel =
    summary.intensityPerHour == null ? '—' : summary.intensityPerHour.toFixed(1);
  const logoScale = logoEntrance.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1],
  });
  const logoOpacity = logoEntrance.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [0, 0.8, 1],
  });
  const headingOpacity = headingEntrance;
  const headingTranslateY = headingEntrance.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });
  const subtitleOpacity = subtitleEntrance;
  const subtitleTranslateY = subtitleEntrance.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });
  const contentOpacity = contentEntrance;
  const contentTranslateY = contentEntrance.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });
  const particles = [
    { left: 4, top: 12, width: 5, height: 2, rotation: '-35deg' },
    { left: 16, top: 2, width: 7, height: 2, rotation: '-15deg' },
    { left: 70, top: 4, width: 6, height: 2, rotation: '18deg' },
    { left: 82, top: 18, width: 4, height: 4, rotation: '45deg' },
    { left: 64, top: 58, width: 8, height: 2, rotation: '32deg' },
    { left: 10, top: 54, width: 6, height: 2, rotation: '-28deg' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: MONOCHROME.background }}>
      <ScrollView
        testID="workout-completion-scroll"
        contentContainerStyle={{
          paddingTop: insets.top + 20,
          paddingBottom: 32,
          paddingHorizontal: 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          testID="workout-completion-hero"
          style={{ opacity: 1 }}
        >
          <View style={{ position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {particles.map((particle, index) => {
              const phase = celebration.interpolate({
                inputRange: [0, 0.42, 1],
                outputRange: [0, index % 2 === 0 ? 0.8 : 0.5, 0],
              });
              const expand = celebration.interpolate({
                inputRange: [0, 1],
                outputRange: [0.4, index % 2 === 0 ? 1.55 : 1.25],
              });
              return (
                <Animated.View
                  key={`${particle.left}-${particle.top}`}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: particle.left,
                    top: particle.top,
                    width: particle.width,
                    height: particle.height,
                    borderRadius: particle.width,
                    backgroundColor: index % 2 === 0 ? '#FFFFFF' : '#A0A0A0',
                    opacity: phase,
                    transform: [
                      { scale: expand },
                      { rotate: particle.rotation },
                    ],
                  }}
                />
              );
            })}
            <Animated.View
              style={{
                width: 68,
                height: 68,
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ExpoImage
                source={require('../../../assets/splash.png')}
                style={{ width: 68, height: 68 }}
                contentFit="contain"
                accessibilityLabel="REPLOOP logo"
              />
            </Animated.View>
            <View>
              <Text style={{ color: MONOCHROME.primary, fontSize: 16, fontWeight: '900', letterSpacing: 1.8 }}>
                REPLOOP
              </Text>
              <Text style={{ color: MONOCHROME.secondary, fontSize: 13, marginTop: 3 }}>
                Workout complete
              </Text>
            </View>
          </View>
          <Animated.Text
            style={{
              color: MONOCHROME.primary,
              fontSize: 36,
              fontWeight: '800',
              letterSpacing: -0.8,
              marginTop: 26,
              opacity: headingOpacity,
              transform: [{ translateY: headingTranslateY }],
            }}
          >
            Nice work!
          </Animated.Text>
          <Animated.Text
            numberOfLines={2}
            style={{
              color: MONOCHROME.secondary,
              fontSize: 16,
              lineHeight: 23,
              marginTop: 8,
              opacity: subtitleOpacity,
              transform: [{ translateY: subtitleTranslateY }],
            }}
          >
            You completed {session.name}
          </Animated.Text>
        </Animated.View>

        <Animated.View
          style={{
            opacity: contentOpacity,
            transform: [{ translateY: contentTranslateY }],
          }}
        >
        <Pressable
          testID="post-workout-selfie-cta"
          accessibilityRole="button"
          accessibilityLabel="Post-workout selfie"
          accessibilityHint="Open the camera to create a workout selfie"
          onPress={() => setIsSelfieOpen(true)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            marginTop: 28,
            paddingVertical: 18,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: MONOCHROME.separator,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'transparent',
            }}
          >
            <Camera size={24} color={MONOCHROME.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: MONOCHROME.primary, fontSize: 17, fontWeight: '700' }}>
              Capture your finish
            </Text>
            <Text style={{ color: MONOCHROME.secondary, fontSize: 14, marginTop: 4 }}>
              Create a shareable workout selfie
            </Text>
          </View>
          <ChevronRight size={21} color={MONOCHROME.secondary} />
        </Pressable>

        <View
          testID="workout-completion-statistics"
          style={{
            flexDirection: 'row',
            alignItems: 'stretch',
            marginTop: 26,
            paddingVertical: 20,
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: MONOCHROME.separator,
          }}
        >
          <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
            <Dumbbell size={18} color={MONOCHROME.secondary} />
            <Text style={{ color: MONOCHROME.secondary, fontSize: 13, marginTop: 11 }}>
              Total volume
            </Text>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ color: MONOCHROME.primary, fontSize: 29, fontWeight: '800', marginTop: 5 }}
            >
              {formatVolume(summary.totalVolumeKg)}
            </Text>
          </View>
          <View style={{ width: 1, backgroundColor: MONOCHROME.separator }} />
          <View style={{ flex: 1, minWidth: 0, paddingLeft: 16 }}>
            <ChartNoAxesColumnIncreasing size={18} color={MONOCHROME.secondary} />
            <Text style={{ color: MONOCHROME.secondary, fontSize: 13, marginTop: 11 }}>
              Intensity
            </Text>
            <Text style={{ color: MONOCHROME.primary, fontSize: 29, fontWeight: '800', marginTop: 5 }}>
              {intensityLabel}
            </Text>
            <Text style={{ color: MONOCHROME.secondary, fontSize: 13, marginTop: 3 }}>
              exercises / hour
            </Text>
          </View>
        </View>

        <View
          style={{
            marginTop: 26,
            paddingBottom: 22,
            borderBottomWidth: 1,
            borderColor: MONOCHROME.separator,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <Clock3 size={19} color={MONOCHROME.secondary} />
            <Text style={{ color: MONOCHROME.primary, fontSize: 20, fontWeight: '700' }}>
              Workout duration
            </Text>
          </View>
          <Text style={{ color: MONOCHROME.primary, fontSize: 30, fontWeight: '800', marginTop: 13 }}>
            {formatDuration(session.durationSeconds)}
          </Text>
          <Text style={{ color: MONOCHROME.secondary, fontSize: 15, marginTop: 5 }}>
            {summary.performedExercises.length} exercises · {summary.completedSets.length} sets
          </Text>
        </View>

        <View style={{ marginTop: 26 }}>
          <Text style={{ color: MONOCHROME.primary, fontSize: 20, fontWeight: '700' }}>
            Volume vs. last session
          </Text>
          <Text style={{ color: MONOCHROME.secondary, fontSize: 15, lineHeight: 22, marginTop: 8 }}>
            {comparisonMessage}
          </Text>
          {comparison && (
            <Text style={{ color: MONOCHROME.secondary, fontSize: 14, marginTop: 5 }}>
              {comparison.differenceKg > 0 ? '+' : ''}
              {formatVolume(comparison.differenceKg)} · last time {formatVolume(comparison.previousVolumeKg)}
            </Text>
          )}
        </View>

        {postWorkoutDiagnostics.map((diagnostic) =>
          isCoolingDown(diagnostic.type, diagnostic.cooldownScopeId) ? null : (
            <WorkoutDiagnosticCard
              key={`${diagnostic.type}:${diagnostic.cooldownScopeId}`}
              diagnostic={diagnostic}
              accessibilityPrefix={session.name}
              monochrome
              onDismiss={() => suppress(diagnostic.type, diagnostic.cooldownScopeId)}
              onFix={() => {
                captureAnalyticsEvent('ai_diagnostic_clicked', {
                  source: 'inline_diagnostic',
                  trigger_type: diagnostic.type,
                });
                suppress(diagnostic.type, diagnostic.cooldownScopeId);
                onAskAiAboutExercise?.(diagnostic.prompt);
              }}
            />
          ),
        )}

        <View
          style={{
            marginTop: 26,
            paddingTop: 20,
            borderTopWidth: 1,
            borderColor: MONOCHROME.separator,
          }}
        >
          <Text style={{ color: MONOCHROME.primary, fontSize: 20, fontWeight: '700' }}>
            Personal records
          </Text>
          {summary.loadPrs.length > 0 ? (
            summary.loadPrs.map((pr) => (
              <View
                key={pr.exerciseId}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  paddingVertical: 11,
                  borderBottomWidth: 1,
                  borderColor: MONOCHROME.separator,
                }}
              >
                <Text style={{ color: MONOCHROME.primary, fontSize: 15, flex: 1 }}>
                  {pr.exerciseName}
                </Text>
                <Text style={{ color: MONOCHROME.primary, fontSize: 15, fontWeight: '700' }}>
                  {formatWeight(pr.weightKg)}
                </Text>
              </View>
            ))
          ) : (
            <Text style={{ color: MONOCHROME.secondary, fontSize: 15, lineHeight: 22, marginTop: 8 }}>
              No new load PRs this time. Keep building!
            </Text>
          )}
        </View>

        <View
          style={{
            marginTop: 26,
            paddingTop: 20,
            borderTopWidth: 1,
            borderColor: MONOCHROME.separator,
          }}
        >
          <Text style={{ color: MONOCHROME.primary, fontSize: 20, fontWeight: '700' }}>
            Set-by-set volume
          </Text>
          <View style={{ marginTop: 12 }}>
            <PRLineChart
              data={chartData}
              unit={`${weightUnit} × reps`}
              height={160}
              monochrome
            />
          </View>
        </View>

        <View
          style={{
            marginTop: 26,
            paddingTop: 20,
            borderTopWidth: 1,
            borderColor: MONOCHROME.separator,
          }}
        >
          <Text style={{ color: MONOCHROME.primary, fontSize: 20, fontWeight: '700' }}>
            Muscles trained
          </Text>
          {summary.musclesTrained.length > 0 ? (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                rowGap: 12,
                marginTop: 12,
              }}
            >
              {summary.musclesTrained.map((muscle) => (
                <View
                  key={muscle}
                  style={{
                    width: '48%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    minHeight: 40,
                  }}
                >
                  <MuscleAnatomyIcon
                    muscle={muscle}
                    size={28}
                    highlightColor={MONOCHROME.primary}
                    baseColor="#666666"
                  />
                  <Text
                    numberOfLines={1}
                    style={{ color: MONOCHROME.primary, fontSize: 14, fontWeight: '600', flexShrink: 1 }}
                  >
                    {muscle}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: MONOCHROME.secondary, fontSize: 15, marginTop: 8 }}>
              Complete an exercise to see the muscles trained.
            </Text>
          )}
        </View>
        </Animated.View>
      </ScrollView>

      <View
        testID="workout-completion-footer"
        style={{
          paddingHorizontal: 24,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 14),
          backgroundColor: MONOCHROME.background,
          borderTopWidth: 1,
          borderColor: MONOCHROME.separator,
        }}
      >
        <Button
          fullWidth
          onPress={onDone}
          variant="secondary"
          size="lg"
          style={{
            backgroundColor: MONOCHROME.primary,
            borderColor: MONOCHROME.primary,
            borderRadius: 8,
          }}
          textColor={MONOCHROME.background}
        >
          Done
        </Button>
      </View>
      <Modal
        visible={isSelfieOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setIsSelfieOpen(false)}
      >
        <PostWorkoutSelfieScreen
          visible={isSelfieOpen}
          totalVolume={formatVolume(summary.totalVolumeKg)}
          totalSets={`${summary.completedSets.length}`}
          duration={formatDuration(session.durationSeconds)}
          userHandle={localDb.getUser()?.name}
          onClose={() => setIsSelfieOpen(false)}
        />
      </Modal>
    </View>
  );
};
