import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Button } from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { parseQuoteText } from '../../data/quotes';
import {
  Quote,
  Plus,
  Trash2,
} from 'lucide-react-native';

interface MotivationQuotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentQuote: string;
  customQuotes: string[];
  onAddCustomQuote: (quote: string) => void;
  onDeleteCustomQuote: (index: number) => void;
  onSelectCustomQuote: (quote: string) => void;
  onNextQuote: () => void;
}

export const MotivationQuotesModal: React.FC<MotivationQuotesModalProps> = ({
  isOpen,
  onClose,
  currentQuote,
  customQuotes,
  onAddCustomQuote,
  onDeleteCustomQuote,
  onSelectCustomQuote,
  onNextQuote,
}) => {
  const { tokens } = useTheme();
  const [newQuoteInput, setNewQuoteInput] = useState('');
  const [isPressed, setIsPressed] = useState(false);
  const preview = parseQuoteText(currentQuote);

  if (!isOpen) return null;

  const handleAddQuote = () => {
    const trimmed = newQuoteInput.trim();
    if (!trimmed) return;
    onAddCustomQuote(trimmed);
    setNewQuoteInput('');
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Motivational Quotes" size="lg" scroll={false}>
          <ScrollView className="flex-1" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Current Preview — tap anywhere to shuffle */}
            {/* Array style, not style={({ pressed }) => ...}: NativeWind drops
                a function-form style on any element that also has a className,
                which would strip both the fill and the className padding. */}
            <Pressable
              onPress={onNextQuote}
              className="p-4 rounded-2xl border mb-6"
              onPressIn={() => setIsPressed(true)}
              onPressOut={() => setIsPressed(false)}
              style={[
                { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
                { opacity: isPressed ? 0.75 : 1 },
              ]}
            >
              <View className="flex-row items-center gap-1.5 mb-2">
                <Quote size={12} color={tokens.accent} />
                <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tokens.accent }}>Live Preview</Text>
              </View>
              <Text className="text-sm font-medium italic" style={{ color: tokens.textPrimary }}>"{preview.text}"</Text>
              {preview.author ? (
                <Text className="text-[11px] mt-1 text-right" style={{ color: tokens.textSecondary }}>— {preview.author}</Text>
              ) : null}
              <Text className="text-[10px] mt-2 text-center" style={{ color: tokens.textDisabled }}>Tap to shuffle</Text>
            </Pressable>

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

              <View className="gap-2 pb-2">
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

          <View className="pt-4">
            <Button onPress={onClose} fullWidth>Done</Button>
          </View>
    </BottomSheet>
  );
};
