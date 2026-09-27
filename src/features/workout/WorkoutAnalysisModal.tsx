import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, Dimensions } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { BottomSheet } from '../../components/ui/Modals';
import { WorkoutSession, LoggedSet, Exercise } from '../../types';
import { EXERCISE_LIBRARY } from '../../data/exercises';
import { localDb } from '../../db/localDb';
import { kgToLb } from '../../lib/calc';
import { MuscleAnatomyIcon } from './MuscleAnatomyIcon';
import { PRLineChart } from '../../components/ui/DataVisuals';
import { Button, Card, SectionHeader, SegmentedControl } from '../../components/ui/BasicComponents';
import {
  Heart,
  MessageCircle,
  Share2,
  TrendingUp,
  Trophy,
  Clock,
  Flame,
  Dumbbell,
  X,
  Award,
} from 'lucide-react-native';

interface WorkoutAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: WorkoutSession | null;
  allSets: LoggedSet[];
}

export const WorkoutAnalysisModal: React.FC<WorkoutAnalysisModalProps> = ({
  isOpen,
  onClose,
  session,
  allSets,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const [activeTab, setActiveTab] = useState<'overview' | 'graph' | 'prs'>('overview');
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  // Single source of truth for units: profile pref, default kg.
  const weightUnit: 'kg' | 'lb' = localDb.getUser()?.unitPrefs?.weight === 'lb' ? 'lb' : 'kg';
  const formatWeight = (kg: number) =>
    weightUnit === 'lb' ? `${Math.round(kgToLb(kg))} lb` : `${kg} kg`;

  if (!isOpen || !session) return null;

  const sessionSets = allSets.filter((s) => s.sessionId === session.id);
  const workingSets = sessionSets.filter((s) => s.type !== 'warmup');

  // Compute total volume (logged sets only)
  const totalVolumeKg = workingSets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
  const totalVolumeDisplay =
    weightUnit === 'lb' ? `${Math.round(kgToLb(totalVolumeKg))} lb` : `${Math.round(totalVolumeKg)} kg`;

  // Compute duration from real session data (no fallback)
  const durationMins = Math.round(session.durationSeconds / 60);
  const hours = Math.floor(durationMins / 60);
  const mins = durationMins % 60;
  const durationFormatted = durationMins <= 0 ? '<1 min' : hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  const calories = durationMins > 0 ? durationMins * 7 : 0;

  const exerciseIds = Array.from(new Set(workingSets.map((s) => s.exerciseId)));
  const performedExercises = exerciseIds
    .map((id) => EXERCISE_LIBRARY.find((e) => e.id === id))
    .filter(Boolean) as Exercise[];

  const primaryMusclesSet = new Set<string>();
  const secondaryMusclesSet = new Set<string>();

  performedExercises.forEach((ex) => {
    if (ex.primaryMuscle) primaryMusclesSet.add(ex.primaryMuscle);
    ex.secondaryMuscles?.forEach((m) => secondaryMusclesSet.add(m));
  });

  const primaryMuscles = Array.from(primaryMusclesSet);
  const secondaryMuscles = Array.from(secondaryMusclesSet).filter(
    (m) => !primaryMusclesSet.has(m)
  );

  const dateFormatted = new Date(session.startedAt).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const handleLike = () => {
    setLikeCount(liked ? likeCount - 1 : likeCount + 1);
    setLiked(!liked);
  };

  const chartData = workingSets.map((s, idx) => ({
    date: `Set ${idx + 1}`,
    value: weightUnit === 'lb' ? Math.round(kgToLb(s.weightKg)) : s.weightKg,
  }));

  // Logged bests only — no fabricated PR flags or improvements.
  const prList = performedExercises.map((ex) => {
    const exSets = workingSets.filter((s) => s.exerciseId === ex.id);
    const maxWeight = exSets.length > 0 ? Math.max(...exSets.map((s) => s.weightKg)) : 0;
    const maxReps = exSets.length > 0 ? Math.max(...exSets.map((s) => s.reps)) : 0;
    return {
      exerciseName: ex.name,
      maxWeight,
      maxReps,
      isPr: exSets.length > 0,
      improvement: exSets.length > 0 ? `Best ${weightUnit === 'lb' ? Math.round(kgToLb(maxWeight)) : maxWeight}${weightUnit} x ${maxReps}` : 'No sets',
    };
  });

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      maxHeight={Math.round(Dimensions.get('window').height * 0.9)}
      scroll={false}
      header={
        <>
          <View className="flex-row items-center justify-between px-5 py-4 border-b" style={{ borderColor: tokens.border }}>
            <View className="flex-row items-center gap-3">
              <View className="w-9 h-9 rounded-full items-center justify-center" style={{ backgroundColor: tokens.surfaceElevated }}>
                <Text className="font-bold text-xs" style={{ color: tokens.textPrimary }}>
                  {localDb.getUser()?.name?.[0] || 'A'}
                </Text>
              </View>
              <View>
                <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>{localDb.getUser()?.name?.trim().split(' ')[0] || 'Athlete'}</Text>
                <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>{dateFormatted}</Text>
              </View>
            </View>
            <Pressable onPress={onClose} className="w-8 h-8 rounded-full items-center justify-center" style={{ backgroundColor: tokens.surfaceElevated }}>
              <X size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>

          <View className="px-5 py-2" style={{ backgroundColor: tokens.surfaceElevated }}>
            <SegmentedControl
              options={[
                { value: 'overview', label: 'Overview' },
                { value: 'graph', label: 'Analysis' },
                { value: 'prs', label: 'PRs' },
              ]}
              value={activeTab}
              onChange={(v) => setActiveTab(v as any)}
            />
          </View>
        </>
      }
    >

          <ScrollView className="flex-1 p-5" showsVerticalScrollIndicator={false}>
            <Text className="text-xl font-bold mb-4" style={{ color: tokens.textPrimary }}>{session.name}</Text>

            {/* Stats Row */}
            <View className="flex-row gap-2 mb-6">
              <View className="flex-1 p-3 rounded-2xl items-center border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                <Clock size={14} color={tokens.textSecondary} />
                <Text className="text-sm font-bold mt-1" style={{ color: tokens.textPrimary }}>{durationFormatted}</Text>
              </View>
              <View className="flex-1 p-3 rounded-2xl items-center border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                <Dumbbell size={14} color={tokens.textSecondary} />
                <Text className="text-sm font-bold mt-1" style={{ color: tokens.textPrimary }}>{totalVolumeDisplay}</Text>
              </View>
              <View className="flex-1 p-3 rounded-2xl items-center border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                <Flame size={14} color={tokens.textSecondary} />
                <Text className="text-sm font-bold mt-1" style={{ color: tokens.textPrimary }}>{calories} kcal</Text>
              </View>
            </View>

            {activeTab === 'overview' && (
              <View className="gap-6">
                <Card elevated className="p-4 gap-4">
                  <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tokens.textSecondary }}>Muscle Map</Text>
                  <View className="flex-row justify-around py-4">
                    <View className="items-center">
                      <Text className="text-[10px] mb-2" style={{ color: tokens.textSecondary }}>Anterior</Text>
                      <View className="p-2 rounded-2xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                        <MuscleAnatomyIcon muscle={primaryMuscles[0] || 'Chest'} size={100} highlightColor={tokens.accent} baseColor={resolvedMode === 'dark' ? '#3F3F46' : '#E4E4E7'} />
                      </View>
                    </View>
                    <View className="items-center">
                      <Text className="text-[10px] mb-2" style={{ color: tokens.textSecondary }}>Posterior</Text>
                      <View className="p-2 rounded-2xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                        <MuscleAnatomyIcon muscle={primaryMuscles[1] || 'Back'} size={100} highlightColor={tokens.accent} baseColor={resolvedMode === 'dark' ? '#3F3F46' : '#E4E4E7'} />
                      </View>
                    </View>
                  </View>
                </Card>

                <View className="gap-2 pb-2">
                  <Text className="text-xs font-bold mb-1" style={{ color: tokens.textSecondary }}>Exercises</Text>
                  {performedExercises.map(ex => (
                    <Card key={ex.id} elevated className="p-3.5 flex-row justify-between items-center">
                      <View>
                        <Text className="text-sm font-bold" style={{ color: tokens.textPrimary }}>{ex.name}</Text>
                        <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>
                          {workingSets.filter(s => s.exerciseId === ex.id).length} sets
                        </Text>
                      </View>
                      <View className="px-2 py-1 rounded-lg" style={{ backgroundColor: tokens.surfaceElevated }}>
                        <Text className="text-[10px] font-bold text-blue-400">{ex.primaryMuscle}</Text>
                      </View>
                    </Card>
                  ))}
                </View>
              </View>
            )}

            {activeTab === 'graph' && (
              <View className="gap-6">
                <Card elevated className="p-4 gap-4">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>Session Load</Text>
                  </View>
                  <PRLineChart unit={weightUnit} data={chartData} />
                </Card>
                <View className="p-4 rounded-2xl" style={{ backgroundColor: tokens.surfaceElevated }}>
                  <Text className="text-xs font-bold mb-1" style={{ color: tokens.textPrimary }}>Insight</Text>
                  <Text className="text-[11px] leading-relaxed" style={{ color: tokens.textSecondary }}>
                    {workingSets.length > 0
                      ? `${workingSets.length} logged working sets this session. Chart reflects your actual set-by-set load.`
                      : 'No working sets logged in this session yet.'}
                  </Text>
                </View>
              </View>
            )}

            {activeTab === 'prs' && (
              <View className="gap-3">
                {prList.map((pr, idx) => (
                  <Card key={idx} elevated className="p-4 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-3">
                      <View className="w-10 h-10 rounded-2xl items-center justify-center border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: pr.isPr ? tokens.accent : tokens.border }}>
                        <Trophy size={20} color={pr.isPr ? tokens.accent : tokens.textDisabled} />
                      </View>
                      <View>
                        <Text className="text-sm font-bold" style={{ color: tokens.textPrimary }}>{pr.exerciseName}</Text>
                        <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>Best: {formatWeight(pr.maxWeight)} x {pr.maxReps}</Text>
                      </View>
                    </View>
                    <View className="px-2.5 py-1 rounded-full" style={{ backgroundColor: pr.isPr ? tokens.accent : tokens.surfaceElevated }}>
                      <Text className="text-[10px] font-bold" style={{ color: pr.isPr ? 'white' : tokens.textSecondary }}>{pr.improvement}</Text>
                    </View>
                  </Card>
                ))}
              </View>
            )}
          </ScrollView>

          {/* Social */}
          <View className="p-5 flex-row items-center justify-between border-t" style={{ borderColor: tokens.border }}>
            <View className="flex-row gap-6">
              <Pressable onPress={handleLike} className="flex-row items-center gap-1.5">
                <Heart size={20} color={liked ? '#EF4444' : tokens.textSecondary} fill={liked ? '#EF4444' : 'transparent'} />
                <Text className="text-xs font-bold" style={{ color: liked ? '#EF4444' : tokens.textSecondary }}>{likeCount}</Text>
              </Pressable>
              <View className="flex-row items-center gap-1.5">
                <MessageCircle size={20} color={tokens.textSecondary} />
                <Text className="text-xs font-bold" style={{ color: tokens.textSecondary }}>0</Text>
              </View>
            </View>
            <Pressable className="flex-row items-center gap-1.5">
              <Share2 size={20} color={tokens.textSecondary} />
              <Text className="text-xs font-bold" style={{ color: tokens.textSecondary }}>Share</Text>
            </Pressable>
          </View>

          <View className="p-5 border-t" style={{ borderColor: tokens.border, backgroundColor: tokens.surfaceElevated }}>
            <Button onPress={onClose} fullWidth variant="secondary">Close</Button>
          </View>
    </BottomSheet>
  );
};
