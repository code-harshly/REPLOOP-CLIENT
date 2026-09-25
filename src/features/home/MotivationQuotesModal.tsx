import React, { useState } from 'react';
import { View, Text, Modal, ScrollView, Pressable, TextInput, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Button } from '../../components/ui/BasicComponents';
import { parseQuoteText } from '../../data/quotes';
import {
  X,
  RotateCw,
  Quote,
  Plus,
  Trash2,
  Check,
  Shuffle,
  Sparkles,
  Clock,
} from 'lucide-react-native';

interface MotivationQuotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentQuote: string;
  mode: 'rotate' | 'custom';
  onModeChange: (mode: 'rotate' | 'custom') => void;
  customQuotes: string[];
  onAddCustomQuote: (quote: string) => void;
  onDeleteCustomQuote: (index: number) => void;
  onSelectCustomQuote: (quote: string) => void;
  autoRotate: boolean;
  onToggleAutoRotate: (enabled: boolean) => void;
  autoRotateInterval: number;
  onChangeAutoRotateInterval: (sec: number) => void;
  includeCustomInRotation: boolean;
  onToggleIncludeCustom: (include: boolean) => void;
  onNextQuote: () => void;
}

export const MotivationQuotesModal: React.FC<MotivationQuotesModalProps> = ({
  isOpen,
  onClose,
  currentQuote,
  mode,
  onModeChange,
  customQuotes,
  onAddCustomQuote,
  onDeleteCustomQuote,
  onSelectCustomQuote,
  autoRotate,
  onToggleAutoRotate,
  autoRotateInterval,
  onChangeAutoRotateInterval,
  includeCustomInRotation,
  onToggleIncludeCustom,
  onNextQuote,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const [newQuoteInput, setNewQuoteInput] = useState('');
  const preview = parseQuoteText(currentQuote);

  if (!isOpen) return null;

  const handleAddQuote = () => {
    const trimmed = newQuoteInput.trim();
    if (!trimmed) return;
    onAddCustomQuote(trimmed);
    setNewQuoteInput('');
  };

  const isLight = resolvedMode === 'light';

  return (
    <Modal visible={isOpen} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable className="absolute inset-0 bg-black/60" onPress={onClose} />
        <View
          className="w-full rounded-t-[32px] overflow-hidden"
          style={{ backgroundColor: tokens.surface, height: '85%' }}
        >
          {/* Header */}
          <View className="flex-row items-center justify-between px-6 py-4 border-b" style={{ borderColor: tokens.border }}>
            <View className="flex-row items-center gap-3">
              <View className="w-8 h-8 rounded-xl items-center justify-center" style={{ backgroundColor: tokens.surfaceElevated }}>
                <Sparkles size={18} color={tokens.accent} />
              </View>
              <View>
                <Text className="text-base font-bold" style={{ color: tokens.textPrimary }}>Motivational Quotes</Text>
                <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>Personalize your inspiration</Text>
              </View>
            </View>
            <Pressable onPress={onClose} className="w-8 h-8 rounded-full items-center justify-center" style={{ backgroundColor: tokens.surfaceElevated }}>
              <X size={16} color={tokens.textSecondary} />
            </Pressable>
          </View>

          <ScrollView className="flex-1 p-6" showsVerticalScrollIndicator={false}>
            {/* Current Preview */}
            <View className="p-4 rounded-2xl border mb-6" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
              <View className="flex-row items-center justify-between mb-2">
                <View className="flex-row items-center gap-1.5">
                  <Quote size={12} color={tokens.accent} />
                  <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tokens.accent }}>Live Preview</Text>
                </View>
                {mode === 'rotate' && (
                  <Pressable onPress={onNextQuote} className="flex-row items-center gap-1 px-2 py-1 rounded-lg border" style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}>
                    <Shuffle size={12} color={tokens.textPrimary} />
                    <Text className="text-[10px] font-bold" style={{ color: tokens.textPrimary }}>Shuffle</Text>
                  </Pressable>
                )}
              </View>
              <Text className="text-sm font-medium italic" style={{ color: tokens.textPrimary }}>"{preview.text}"</Text>
              {preview.author ? (
                <Text className="text-[11px] mt-1 text-right" style={{ color: tokens.textSecondary }}>— {preview.author}</Text>
              ) : null}
            </View>

            {/* Mode Toggle */}
            <View className="flex-row gap-3 mb-8">
              <Pressable
                onPress={() => onModeChange('rotate')}
                className="flex-1 p-4 rounded-2xl border gap-2"
                style={{
                  backgroundColor: mode === 'rotate' ? tokens.surface : tokens.surfaceElevated,
                  borderColor: mode === 'rotate' ? tokens.accent : tokens.border,
                  borderWidth: mode === 'rotate' ? 1.5 : 1,
                }}
              >
                <View className="flex-row justify-between">
                  <RotateCw size={18} color={mode === 'rotate' ? tokens.accent : tokens.textSecondary} />
                  {mode === 'rotate' && <Check size={14} color={tokens.accent} />}
                </View>
                <Text className="text-xs font-bold" style={{ color: mode === 'rotate' ? tokens.accent : tokens.textPrimary }}>Rotate</Text>
                <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>Cycle library</Text>
              </Pressable>

              <Pressable
                onPress={() => onModeChange('custom')}
                className="flex-1 p-4 rounded-2xl border gap-2"
                style={{
                  backgroundColor: mode === 'custom' ? tokens.surface : tokens.surfaceElevated,
                  borderColor: mode === 'custom' ? tokens.accent : tokens.border,
                  borderWidth: mode === 'custom' ? 1.5 : 1,
                }}
              >
                <View className="flex-row justify-between">
                  <Quote size={18} color={mode === 'custom' ? tokens.accent : tokens.textSecondary} />
                  {mode === 'custom' && <Check size={14} color={tokens.accent} />}
                </View>
                <Text className="text-xs font-bold" style={{ color: mode === 'custom' ? tokens.accent : tokens.textPrimary }}>Custom</Text>
                <Text className="text-[10px]" style={{ color: tokens.textSecondary }}>Your mantras</Text>
              </Pressable>
            </View>

            {/* Rotate Settings */}
            {mode === 'rotate' && (
              <View className="p-4 rounded-2xl border gap-4 mb-8" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}>
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <Clock size={16} color={tokens.accent} />
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>Auto-Rotate</Text>
                  </View>
                  <Pressable
                    onPress={() => onToggleAutoRotate(!autoRotate)}
                    className="w-10 h-5 rounded-full p-0.5"
                    style={{ backgroundColor: autoRotate ? tokens.accent : tokens.textDisabled }}
                  >
                    <View className={`w-4 h-4 rounded-full bg-white ${autoRotate ? 'self-end' : 'self-start'}`} />
                  </Pressable>
                </View>

                {autoRotate && (
                  <View className="flex-row items-center justify-between pt-2 border-t" style={{ borderColor: tokens.border }}>
                    <Text className="text-[11px]" style={{ color: tokens.textSecondary }}>Interval</Text>
                    <View className="flex-row gap-1.5">
                      {[15, 30, 60].map(s => (
                        <Pressable
                          key={s}
                          onPress={() => onChangeAutoRotateInterval(s)}
                          className="px-2 py-1 rounded-lg border"
                          style={{
                            backgroundColor: autoRotateInterval === s ? tokens.accent : tokens.surface,
                            borderColor: autoRotateInterval === s ? tokens.accent : tokens.border
                          }}
                        >
                          <Text className="text-[10px] font-bold" style={{ color: autoRotateInterval === s ? 'white' : tokens.textSecondary }}>{s}s</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Custom Quotes List */}
            <View className="gap-4">
              <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tokens.textSecondary }}>Custom Library</Text>

              <View className="flex-row gap-2">
                <TextInput
                  className="flex-1 h-10 px-4 rounded-xl border text-xs"
                  placeholder="New quote..."
                  placeholderTextColor={tokens.textDisabled}
                  value={newQuoteInput}
                  onChangeText={setNewQuoteInput}
                  style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, color: tokens.textPrimary }}
                />
                <Pressable
                  onPress={handleAddQuote}
                  disabled={!newQuoteInput.trim()}
                  className="h-10 px-4 rounded-xl items-center justify-center"
                  style={{ backgroundColor: tokens.accent, opacity: newQuoteInput.trim() ? 1 : 0.5 }}
                >
                  <Plus size={18} color="white" />
                </Pressable>
              </View>

              <View className="gap-2 pb-20">
                {customQuotes.map((q, idx) => {
                  const isCurrent = currentQuote === q;
                  return (
                    <View
                      key={idx}
                      className="p-3.5 rounded-xl border flex-row items-center justify-between gap-3"
                      style={{
                        backgroundColor: isCurrent ? tokens.surface : tokens.surfaceElevated,
                        borderColor: isCurrent ? tokens.accent : tokens.border,
                        borderWidth: isCurrent ? 1.5 : 1,
                      }}
                    >
                      <Pressable onPress={() => onSelectCustomQuote(q)} className="flex-1 flex-row gap-2">
                        <Quote size={12} color={isCurrent ? tokens.accent : tokens.textDisabled} />
                        <Text className="text-xs italic flex-1" style={{ color: isCurrent ? tokens.accent : tokens.textPrimary }}>"{q}"</Text>
                      </Pressable>
                      <Pressable onPress={() => onDeleteCustomQuote(idx)}>
                        <Trash2 size={14} color={tokens.textDisabled} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View className="p-6 border-t" style={{ borderColor: tokens.border, backgroundColor: tokens.surface }}>
            <Button onPress={onClose} fullWidth>Done</Button>
          </View>
        </View>
      </View>
    </Modal>
  );
};
