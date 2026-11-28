import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import { Image as ExpoImage } from 'expo-image';
import { Camera, ChartNoAxesColumnIncreasing, ChevronRight, Clock3, Dumbbell } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PRLineChart } from '../../components/ui/DataVisuals';
import { Button, Card } from '../../components/ui/BasicComponents';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { kgToLb } from '../../lib/calc';
import { localDb } from '../../db/localDb';
import { confirm } from '../../lib/feedback';
import { useTheme } from '../../theme/tokens';
import type { WorkoutSession, LoggedSet } from '../../types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MuscleAnatomyIcon } from './MuscleAnatomyIcon';
import { getWorkoutCompletionSummary } from './workoutCompletion';
import { PostWorkoutSelfieScreen } from './PostWorkoutSelfieScreen';
import { getPostWorkoutDiagnostics } from './workoutDiagnostics';
import { WorkoutDiagnosticCard } from './WorkoutDiagnosticCard';
import { useWorkoutDiagnosticCooldowns } from './useWorkoutDiagnosticCooldowns';

const CELEBRATION_CHIME = require('../../../assets/celebration.wav');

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
  const { tokens, resolvedMode } = useTheme();
  const insets = useSafeAreaInsets();
  const player = useAudioPlayer(CELEBRATION_CHIME);
  const entrance = useRef(new Animated.Value(0)).current;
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
    Animated.spring(entrance, {
      toValue: 1,
      useNativeDriver: true,
      speed: 18,
      bounciness: 7,
    }).start();
    try {
      player.volume = 0.45;
      player.play();
    } catch (error) {
      console.warn('Unable to play workout completion sound.', error);
    }
  }, [entrance, player]);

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
  const comparisonColor =
    comparison && comparison.differenceKg > 0
      ? '#16A34A'
      : comparison && comparison.differenceKg < 0
        ? tokens.textSecondary
        : tokens.textSecondary;

  const chartData = summary.volumeBySetKg.map((value, index) => ({
    date: `Set ${index + 1}`,
    value: weightUnit === 'lb' ? kgToLb(value) : value,
  }));
  const intensityLabel =
    summary.intensityPerHour == null ? '—' : summary.intensityPerHour.toFixed(1);
  const isDark = resolvedMode === 'dark';
  const cardSurface = isDark ? '#0D1114' : tokens.surface;
  const cardBorder = isDark ? 'rgba(255,255,255,0.1)' : tokens.border;
  const cardBaseStyle = { backgroundColor: cardSurface, borderColor: cardBorder, borderWidth: 1 };
  const fullCardStyle = { ...cardBaseStyle, width: '100%' as const };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 300, zIndex: 0 }}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(0,180,212,0.22)', 'rgba(0,180,212,0.08)', 'rgba(0,180,212,0)']
              : ['#FFFFFF', 'rgba(255,255,255,0.94)', 'rgba(255,255,255,0)']
          }
          locations={[0, 0.45, 1]}
          style={{ flex: 1 }}
        />
      </View>
      <ScrollView
        testID="workout-completion-scroll"
        contentContainerStyle={{
          paddingTop: insets.top + 20,
          paddingBottom: 24,
          paddingHorizontal: 20,
          gap: 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          testID="workout-completion-hero"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 16,
            padding: 18,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(0,180,216,0.28)' : 'rgba(0,140,170,0.18)',
            backgroundColor: isDark ? '#07151A' : '#F0FBFD',
            opacity: entrance,
            transform: [{ scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
          }}
        >
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: 'rgba(0,180,212,0.45)',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isDark ? 'rgba(0,180,216,0.1)' : '#FFFFFF',
              shadowColor: '#00B4D8',
              shadowOpacity: isDark ? 0.22 : 0.1,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 2 },
              elevation: 2,
            }}
          >
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 54, height: 54, borderRadius: 16 }}
              contentFit="contain"
              accessibilityLabel="REPLOOP logo"
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: '#00B4D8', fontSize: 10, fontWeight: '900', letterSpacing: 1.1 }}>
              WORKOUT COMPLETE
            </Text>
            <Text style={{ color: tokens.textPrimary, fontSize: 27, fontWeight: '900', marginTop: 4 }}>
              Nice work!
            </Text>
            <Text numberOfLines={2} style={{ color: tokens.textSecondary, fontSize: 13, marginTop: 3 }}>
              You completed {session.name}
            </Text>
          </View>
        </Animated.View>

        <Pressable
          testID="post-workout-selfie-cta"
          accessibilityRole="button"
          accessibilityLabel="Post-workout selfie"
          accessibilityHint="Open the camera to create a workout selfie"
          onPress={() => setIsSelfieOpen(true)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: isDark ? 'rgba(0,180,216,0.3)' : 'rgba(0,140,170,0.2)',
            backgroundColor: isDark ? '#0B171B' : '#F6FCFD',
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 15,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,180,216,0.12)',
            }}
          >
            <Camera size={20} color="#00B4D8" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '800' }}>
              Capture your finish
            </Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 12, marginTop: 3 }}>
              Create a shareable workout selfie
            </Text>
          </View>
          <ChevronRight size={19} color={tokens.textSecondary} />
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Card elevated className="flex-1 p-4 gap-2" style={{ ...cardBaseStyle, flex: 1, minWidth: 0 }}>
            <Dumbbell size={17} color={tokens.accent} />
            <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>TOTAL VOLUME</Text>
            <Text style={{ color: tokens.textPrimary, fontSize: 19, fontWeight: '800' }}>
              {formatVolume(summary.totalVolumeKg)}
            </Text>
          </Card>
          <Card elevated className="flex-1 p-4 gap-2" style={{ ...cardBaseStyle, flex: 1, minWidth: 0 }}>
            <ChartNoAxesColumnIncreasing size={17} color={tokens.accent} />
            <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>INTENSITY</Text>
            <Text style={{ color: tokens.textPrimary, fontSize: 19, fontWeight: '800' }}>
              {intensityLabel}
            </Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 10 }}>exercises / hour</Text>
          </Card>
        </View>

        <Card elevated className="p-4 gap-2" style={fullCardStyle}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Clock3 size={16} color={tokens.textSecondary} />
            <Text style={{ color: tokens.textSecondary, fontSize: 11, fontWeight: '700' }}>
              WORKOUT DURATION
            </Text>
          </View>
          <Text style={{ color: tokens.textPrimary, fontSize: 22, fontWeight: '800' }}>
            {formatDuration(session.durationSeconds)}
          </Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
            {summary.performedExercises.length} exercises · {summary.completedSets.length} sets
          </Text>
        </Card>

        <Card elevated className="p-4 gap-2" style={fullCardStyle}>
          <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '800' }}>
            Volume vs. last session
          </Text>
          <Text style={{ color: comparisonColor, fontSize: 13, fontWeight: '700' }}>
            {comparisonMessage}
          </Text>
          {comparison && (
            <Text style={{ color: tokens.textSecondary, fontSize: 11 }}>
              {comparison.differenceKg > 0 ? '+' : ''}
              {formatVolume(comparison.differenceKg)} · last time {formatVolume(comparison.previousVolumeKg)}
            </Text>
          )}
        </Card>

        {postWorkoutDiagnostics.map((diagnostic) =>
          isCoolingDown(diagnostic.type, diagnostic.cooldownScopeId) ? null : (
            <WorkoutDiagnosticCard
              key={`${diagnostic.type}:${diagnostic.cooldownScopeId}`}
              diagnostic={diagnostic}
              accessibilityPrefix={session.name}
              onDismiss={() => suppress(diagnostic.type, diagnostic.cooldownScopeId)}
              onFix={() => {
                suppress(diagnostic.type, diagnostic.cooldownScopeId);
                onAskAiAboutExercise?.(diagnostic.prompt);
              }}
            />
          ),
        )}

        <Card elevated className="p-4 gap-3" style={fullCardStyle}>
          <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '800' }}>
            Personal records
          </Text>
          {summary.loadPrs.length > 0 ? (
            summary.loadPrs.map((pr) => (
              <View
                key={pr.exerciseId}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <Text style={{ color: tokens.textPrimary, fontSize: 13, flex: 1 }}>
                  {pr.exerciseName}
                </Text>
                <Text style={{ color: tokens.accent, fontSize: 12, fontWeight: '800' }}>
                  {formatWeight(pr.weightKg)}
                </Text>
              </View>
            ))
          ) : (
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
              No new load PRs this time. Keep building!
            </Text>
          )}
        </Card>

        <Card elevated className="p-4 gap-2" style={fullCardStyle}>
          <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '800' }}>
            Set-by-set volume
          </Text>
          <PRLineChart data={chartData} unit={`${weightUnit} × reps`} height={140} />
        </Card>

        <Card elevated className="p-4 gap-3" style={fullCardStyle}>
          <Text style={{ color: tokens.textPrimary, fontSize: 14, fontWeight: '800' }}>
            Muscles trained
          </Text>
          {summary.musclesTrained.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {summary.musclesTrained.map((muscle) => (
                <View
                  key={muscle}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: 'rgba(0,180,212,0.35)',
                    paddingHorizontal: 8,
                    paddingVertical: 5,
                    backgroundColor: isDark ? 'rgba(0,180,212,0.1)' : 'rgba(0,180,212,0.07)',
                  }}
                >
                  <MuscleAnatomyIcon
                    muscle={muscle}
                    size={24}
                    highlightColor={tokens.accent}
                    baseColor={resolvedMode === 'dark' ? '#3F3F46' : '#E4E4E7'}
                  />
                  <Text style={{ color: '#00B4D8', fontSize: 11, fontWeight: '700' }}>
                    {muscle}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
              Complete an exercise to see the muscles trained.
            </Text>
          )}
        </Card>
      </ScrollView>

      <View
        testID="workout-completion-footer"
        style={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 14),
          backgroundColor: tokens.bg,
        }}
      >
        <Button fullWidth onPress={onDone}>Done</Button>
      </View>
      <Modal
        visible={isSelfieOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setIsSelfieOpen(false)}
      >
        <PostWorkoutSelfieScreen
          visible={isSelfieOpen}
          sessionName={session.name}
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
