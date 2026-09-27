import React, { useState, useRef, useMemo } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, Dimensions, ActivityIndicator } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { localDb } from '../../db/localDb';
import { toLocalDateKey } from '../../lib/dates';
import {
  Star,
  CheckCircle2,
  MessageCircle,
  UserPlus,
  MapPin,
  X,
  ShieldCheck,
  Search,
  ChevronLeft,
} from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '../../components/ui/Modals';

export interface Coach {
  id: string;
  name: string;
  title: string;
  rating: number;
  reviewsCount: number;
  avatar: string;
  bio: string;
  specialties: string[];
  experience: string;
  location: string;
  followers: string;
  successRate: string;
  philosophy: string;
}

const EXPERT_COACHES: Coach[] = [
  {
    id: 'c1',
    name: 'Marcus Vance',
    title: 'Strength & Hypertrophy Specialist',
    rating: 4.9,
    reviewsCount: 128,
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=800&auto=format&fit=crop',
    bio: 'Former collegiate athlete and IFBB Pro coach with 10+ years helping lifters break through plateaus and build dense muscle mass.',
    specialties: ['Hypertrophy', 'Powerbuilding', 'Overload'],
    experience: '10 Years Exp',
    location: 'Austin, TX',
    followers: '24.5K',
    successRate: '98%',
    philosophy: 'Volume, recovery, and relentless execution of compound movements.',
  },
  {
    id: 'c2',
    name: 'Elena Rostova',
    title: 'Powerlifting & Biomechanics Coach',
    rating: 5.0,
    reviewsCount: 94,
    avatar: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=800&auto=format&fit=crop',
    bio: 'National powerlifting champion and strength coach. Specializing in injury-free squat, bench, and deadlift optimization.',
    specialties: ['Powerlifting', 'Barbell Mechanics', 'Mobility'],
    experience: '8 Years Exp',
    location: 'Denver, CO',
    followers: '19.2K',
    successRate: '99%',
    philosophy: 'Technique is the ultimate gateway to superhuman strength.',
  },
  {
    id: 'c3',
    name: 'Jordan Lee',
    title: 'Sports Nutritionist & Fat Loss Expert',
    rating: 4.8,
    reviewsCount: 156,
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=800&auto=format&fit=crop',
    bio: 'MS in Nutrition Science. Helping busy professionals shred body fat while retaining peak gym performance.',
    specialties: ['Macro Coaching', 'Body Recomp', 'Metabolic'],
    experience: '7 Years Exp',
    location: 'Miami, FL',
    followers: '31.8K',
    successRate: '97%',
    philosophy: 'Sustainable nutrition without starvation or losing your social life.',
  },
  {
    id: 'c4',
    name: 'Maya Lin',
    title: 'Functional & Athletic Conditioning',
    rating: 4.9,
    reviewsCount: 112,
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=800&auto=format&fit=crop',
    bio: 'CrossFit regional athlete and endurance coach. Focused on bulletproofing joints and building unmatched work capacity.',
    specialties: ['Conditioning', 'Agility', 'Core Stability'],
    experience: '6 Years Exp',
    location: 'Seattle, WA',
    followers: '15.4K',
    successRate: '96%',
    philosophy: 'True fitness means being capable in any physical domain.',
  },
];

export const CoachScreen: React.FC = () => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const [selectedCoach, setSelectedCoach] = useState<Coach | null>(null);
  const [isConnected, setIsConnected] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');

  const handleToggleConnect = (coachId: string) => {
    setIsConnected((prev) => ({
      ...prev,
      [coachId]: !prev[coachId],
    }));
  };

  const filteredCoaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return EXPERT_COACHES;
    return EXPERT_COACHES.filter(
      (coach) =>
        coach.name.toLowerCase().includes(q) ||
        coach.title.toLowerCase().includes(q) ||
        coach.specialties.some((s) => s.toLowerCase().includes(q)) ||
        coach.location.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 96,
        }}
      >
        {/* Header */}
        <View className="mb-6">
          <Text className="text-2xl font-black" style={{ color: tokens.textPrimary }}>
            Expert Coaches
          </Text>
          <Text className="text-sm mt-1" style={{ color: tokens.textSecondary }}>
            Connect with elite trainers and nutritionists.
          </Text>
        </View>

        {/* Search */}
        <View className="relative mb-6">
          <View className="absolute left-4 top-3.5 z-10">
            <Search size={18} color={tokens.textDisabled} />
          </View>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by name or specialty..."
            placeholderTextColor={tokens.textDisabled}
            className="w-full pl-11 pr-4 py-3 rounded-2xl border"
            style={{
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.border,
              color: tokens.textPrimary,
            }}
          />
        </View>

        {/* Grid */}
        {filteredCoaches.length === 0 ? (
          <View className="items-center py-12 rounded-3xl border border-dashed" style={{ borderColor: tokens.border }}>
            <Text className="font-bold mb-1" style={{ color: tokens.textPrimary }}>No coaches found</Text>
            <Text className="text-xs" style={{ color: tokens.textSecondary }}>Try a different keyword.</Text>
          </View>
        ) : (
          <View className="flex-row flex-wrap justify-between">
            {filteredCoaches.map((coach) => (
              <CoachCard
                key={coach.id}
                coach={coach}
                isConnected={!!isConnected[coach.id]}
                onPress={() => setSelectedCoach(coach)}
                onToggleConnect={() => handleToggleConnect(coach.id)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Modal Detail */}
      {selectedCoach && (
        <CoachDetailModal
          coach={selectedCoach}
          isConnected={!!isConnected[selectedCoach.id]}
          onClose={() => setSelectedCoach(null)}
          onToggleConnect={() => handleToggleConnect(selectedCoach.id)}
        />
      )}
    </View>
  );
};

const CoachCard: React.FC<{
  coach: Coach;
  isConnected: boolean;
  onPress: () => void;
  onToggleConnect: () => void;
}> = React.memo(({ coach, isConnected, onPress, onToggleConnect }) => {
  const { tokens } = useTheme();
  const screenWidth = Dimensions.get('window').width;
  const cardWidth = (screenWidth - 48) / 2;

  return (
    <Pressable
      onPress={onPress}
      className="mb-4 rounded-3xl overflow-hidden border shadow-sm"
      style={{
        width: cardWidth,
        backgroundColor: tokens.surfaceElevated,
        borderColor: tokens.border,
      }}
    >
      <View className="aspect-[3/4] w-full relative">
        <ExpoImage
          source={{ uri: coach.avatar }}
          className="w-full h-full"
          contentFit="cover"
          cachePolicy="disk"
          priority="low"
          recyclingKey={coach.id}
        />
        <View className="absolute inset-0 bg-black/30" />
        <View className="absolute top-3 right-3 bg-black/60 px-2 py-1 rounded-full flex-row items-center">
          <Star size={10} color="#FBBF24" fill="#FBBF24" />
          <Text className="text-white text-[10px] font-bold ml-1">{coach.rating}</Text>
        </View>
        <View className="absolute bottom-3 left-3 right-3">
          <Text className="text-white text-[10px] opacity-80">{coach.location}</Text>
          <Text className="text-white font-bold" numberOfLines={1}>{coach.name}</Text>
        </View>
      </View>

      <View className="p-3">
        <Text className="text-[10px] font-bold mb-1" style={{ color: tokens.textSecondary }} numberOfLines={1}>
          {coach.title}
        </Text>
        <Pressable
          onPress={onToggleConnect}
          className="py-2 rounded-xl flex-row items-center justify-center"
          style={{ backgroundColor: isConnected ? tokens.surfaceElevated : tokens.accent, borderColor: isConnected ? '#10B981' : 'transparent', borderWidth: isConnected ? 1 : 0 }}
        >
          {isConnected ? (
            <CheckCircle2 size={12} color="#10B981" />
          ) : (
            <UserPlus size={12} color={tokens.onAccent} />
          )}
          <Text
            className="text-[10px] font-bold ml-1"
            style={{ color: isConnected ? '#10B981' : tokens.onAccent }}
          >
            {isConnected ? 'Connected' : 'Connect'}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  );
});

const CoachDetailModal: React.FC<{
  coach: Coach;
  isConnected: boolean;
  onClose: () => void;
  onToggleConnect: () => void;
}> = ({ coach, isConnected, onClose, onToggleConnect }) => {
  const { tokens } = useTheme();

  return (
    <BottomSheet
      isOpen
      onClose={onClose}
      maxHeight={Math.round(Dimensions.get('window').height * 0.85)}
      scroll={false}
      header={
          <View className="px-5 py-4 flex-row items-center justify-between border-b" style={{ borderColor: tokens.border }}>
            <View className="flex-row items-center">
              <ShieldCheck size={18} color={tokens.accent} />
              <Text className="ml-2 font-bold" style={{ color: tokens.textPrimary }}>Verified Profile</Text>
            </View>
            <Pressable onPress={onClose} className="p-2 rounded-full" style={{ backgroundColor: tokens.surfaceElevated }}>
              <X size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>
      }
    >

          <ScrollView className="p-5 flex-1" showsVerticalScrollIndicator={false}>
            <View className="flex-row mb-6">
              <ExpoImage
                source={{ uri: coach.avatar }}
                className="w-24 h-32 rounded-2xl"
                contentFit="cover"
              />
              <View className="flex-1 ml-4">
                <View className="flex-row items-center mb-1">
                  <Text className="text-xl font-bold mr-2" style={{ color: tokens.textPrimary }}>{coach.name}</Text>
                  <CheckCircle2 size={16} color={tokens.accent} />
                </View>
                <Text className="text-xs font-bold mb-2" style={{ color: tokens.textSecondary }}>{coach.title}</Text>
                <View className="flex-row items-center mb-4">
                  <MapPin size={12} color={tokens.textSecondary} />
                  <Text className="text-[10px] ml-1 mr-2" style={{ color: tokens.textSecondary }}>{coach.location}</Text>
                  <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>• {coach.experience}</Text>
                </View>

                <View className="flex-row gap-2">
                  <View className="flex-1 items-center p-2 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>{coach.followers}</Text>
                    <Text className="text-[8px]" style={{ color: tokens.textSecondary }}>Followers</Text>
                  </View>
                  <View className="flex-1 items-center p-2 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>{coach.rating}★</Text>
                    <Text className="text-[8px]" style={{ color: tokens.textSecondary }}>Rating</Text>
                  </View>
                </View>
              </View>
            </View>

            <View className="mb-6 p-4 rounded-2xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
              <Text className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: tokens.textSecondary }}>About</Text>
              <Text className="text-xs leading-relaxed" style={{ color: tokens.textSecondary }}>{coach.bio}</Text>
            </View>

            <View className="mb-6">
              <Text className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: tokens.textSecondary }}>Specialties</Text>
              <View className="flex-row flex-wrap">
                {coach.specialties.map(s => (
                  <View key={s} className="mr-2 mb-2 px-3 py-1 rounded-xl border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                    <Text className="text-xs" style={{ color: tokens.textPrimary }}>✓ {s}</Text>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>

          <View className="p-5 flex-row gap-3 border-t" style={{ borderColor: tokens.border, backgroundColor: tokens.surfaceElevated }}>
            <Pressable className="flex-1 py-3 rounded-xl border flex-row items-center justify-center" style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}>
              <MessageCircle size={16} color={tokens.textPrimary} />
              <Text className="ml-2 font-bold text-xs" style={{ color: tokens.textPrimary }}>Message</Text>
            </Pressable>
            <Pressable
              onPress={onToggleConnect}
              className="flex-1 py-3 rounded-xl flex-row items-center justify-center"
              style={{ backgroundColor: isConnected ? tokens.surfaceElevated : tokens.accent, borderColor: isConnected ? '#10B981' : 'transparent', borderWidth: isConnected ? 1 : 0 }}
            >
              <UserPlus size={16} color={isConnected ? '#10B981' : tokens.onAccent} />
              <Text className="ml-2 font-bold text-xs" style={{ color: isConnected ? '#10B981' : tokens.onAccent }}>
                {isConnected ? 'Connected' : 'Connect'}
              </Text>
            </Pressable>
          </View>
    </BottomSheet>
  );
};

type ChatMessage = { role: 'user' | 'assistant'; content: string };

/** Generous enough for a cold Gemini call, short enough to not hang the UI. */
const CHAT_TIMEOUT_MS = 30000;

/**
 * A compact snapshot of the athlete's own data, sent alongside the chat so the
 * Coach can answer from their logs instead of generic advice. The server
 * injects this into the system prompt. Keep it small — it is token spend on
 * every turn — and prefer derived totals over raw rows.
 */
function buildCoachContext() {
  const today = toLocalDateKey(new Date());

  const sessions = localDb.getSessions();
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());

  const recent = completed.slice(0, 5).map((s) => {
    const sets = localDb.getSets(s.id).filter((st) => st.type !== 'warmup');
    const volumeKg = sets.reduce((sum, st) => sum + st.weightKg * st.reps, 0);
    const topSet = sets.reduce(
      (best, st) => (st.weightKg > best.weightKg ? { weightKg: st.weightKg, reps: st.reps } : best),
      { weightKg: 0, reps: 0 }
    );
    return {
      date: s.startedAt.slice(0, 10),
      name: s.name || 'Workout',
      workingSets: sets.length,
      volumeKg: Math.round(volumeKg),
      topSet,
    };
  });

  const foodLogs = localDb.getFoodLogs(today);
  const kcal = foodLogs.reduce((sum, f) => sum + (f.kcal || 0), 0);
  const protein = foodLogs.reduce((sum, f) => sum + (f.proteinG || 0), 0);
  const waterMl = localDb.getWaterTotal(today);

  const user = localDb.getUser();
  const diet = localDb.getDietProfile();

  return {
    today,
    athlete: user
      ? {
          heightCm: user.heightCm,
          weightKg: user.weightKg,
          sex: user.sex,
          age: user.dob ? Math.floor((Date.now() - new Date(user.dob).getTime()) / 31557600000) : undefined,
        }
      : undefined,
    targets: diet
      ? { goal: diet.goal, kcal: diet.calorieTarget, proteinG: diet.proteinG, carbsG: diet.carbsG, fatG: diet.fatG }
      : undefined,
    todayIntake: { kcal: Math.round(kcal), proteinG: Math.round(protein), waterMl },
    recentWorkouts: recent,
    totals: { completedSessions: completed.length },
  };
}

const useAiChat = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', content: 'Hello! I am your REPLOOP AI Coach. How can I help you today?' },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    const userMsg = input.trim();
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: userMsg }];
    setInput('');
    setMessages(nextMessages);
    setIsLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

    try {
      const { apiUrl, authHeaders, isApiConfigured } = await import('../../lib/apiConfig');
      if (!isApiConfigured()) {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content:
              'AI Coach needs a configured API URL (EXPO_PUBLIC_API_URL) and a running Coach server. Your message is not lost — try again once configured.',
          },
        ]);
        return;
      }
      const response = await fetch(apiUrl('/v1/chat'), {
        method: 'POST',
        headers: authHeaders(),
        signal: controller.signal,
        body: JSON.stringify({ messages: nextMessages, context: buildCoachContext() }),
      });
      const data = await response.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.content || data.error?.message || 'Error fetching response',
        },
      ]);
    } catch (err: any) {
      const timedOut = err?.name === 'AbortError';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: timedOut ? 'The AI Coach took too long to respond. Please try again.' : 'Connection error. Please try again.',
        },
      ]);
    } finally {
      clearTimeout(timer);
      setIsLoading(false);
    }
  };

  return { messages, input, setInput, isLoading, handleSend };
};

const AiChatThread: React.FC<ReturnType<typeof useAiChat>> = ({
  messages,
  input,
  setInput,
  isLoading,
  handleSend,
}) => {
  const { tokens } = useTheme();
  const scrollRef = useRef<ScrollView>(null);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        className="flex-1"
        showsVerticalScrollIndicator={false}
      >
        {messages.map((m, i) => (
          <View key={i} className={`mb-4 flex-row ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <View
              className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                m.role === 'user' ? 'rounded-tr-none' : 'rounded-tl-none border'
              }`}
              style={{
                backgroundColor: m.role === 'user' ? tokens.accent : tokens.surfaceElevated,
                borderColor: m.role === 'user' ? undefined : tokens.border,
              }}
            >
              <Text style={{ color: m.role === 'user' ? tokens.onAccent : tokens.textPrimary }} className="text-sm leading-relaxed">
                {m.content}
              </Text>
            </View>
          </View>
        ))}
        {isLoading && (
          <View className="flex-row justify-start mb-4">
            <View className="px-4 py-3 rounded-2xl rounded-tl-none border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
              <ActivityIndicator size="small" color={tokens.textSecondary} />
            </View>
          </View>
        )}
      </ScrollView>

      <View className="flex-row items-center gap-2 pt-4 border-t" style={{ borderColor: tokens.border }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask anything..."
          placeholderTextColor={tokens.textDisabled}
          className="flex-1 p-3 rounded-xl border"
          style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, color: tokens.textPrimary }}
        />
        <Pressable
          onPress={handleSend}
          disabled={!input.trim() || isLoading}
          className="w-12 h-12 rounded-xl items-center justify-center opacity-90"
          style={{ backgroundColor: '#000000' }}
        >
          <ExpoImage
            source={require('../../../assets/splash.png')}
            style={{ width: 26, height: 26, borderRadius: 7 }}
            contentFit="contain"
            accessibilityLabel="Send message"
          />
        </Pressable>
      </View>
    </View>
  );
};

export const AiChatModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const chat = useAiChat();

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="AI Coach Assistant">
      <View style={{ height: Dimensions.get('window').height * 0.6 }}>
        <AiChatThread {...chat} />
      </View>
    </BottomSheet>
  );
};

export const AiChatScreen: React.FC<{
  onBack: () => void;
}> = ({ onBack }) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const chat = useAiChat();

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          // Parent SafeAreaView already applies the notch inset — no extra top padding here.
          paddingTop: 4,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: tokens.border,
          gap: 12,
        }}
      >
        <Pressable
          onPress={onBack}
          accessibilityLabel="Back"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: tokens.surfaceElevated,
            borderWidth: 1,
            borderColor: tokens.border,
          }}
        >
          <ChevronLeft size={20} color={tokens.textPrimary} />
        </Pressable>
        <ExpoImage
          source={require('../../../assets/splash.png')}
          style={{ width: 36, height: 36, borderRadius: 10 }}
          contentFit="contain"
          accessibilityLabel="REPLOOP logo"
        />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: tokens.textPrimary }}>
            REPLOOP AI
          </Text>
          <Text style={{ fontSize: 12, color: tokens.textSecondary }}>
            Your personal training assistant
          </Text>
        </View>
      </View>

      {/* Chat */}
      <View
        style={{
          flex: 1,
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 8,
        }}
      >
        <AiChatThread {...chat} />
      </View>
    </View>
  );
};
