import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, Dimensions } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { Button } from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';
import { parseQuoteText } from '../../data/quotes';
import { QUOTE_PACKS } from '../../data/quotePacks';
import {
  Quote,
  Plus,
  Trash2,
  Lock,
  Crown,
  Check,
  ChevronLeft,
  ChevronRight,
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
  /** Premium unlocks the Library packs into the rotation. */
  isPremium: boolean;
  enabledPackIds: string[];
  onTogglePack: (packId: string) => void;
  onFeaturePackQuote: (text: string) => void;
  onOpenPremium: () => void;
}

const packInitials = (name: string) =>
  name
    .trim()
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'Q';

export const MotivationQuotesModal: React.FC<MotivationQuotesModalProps> = ({
  isOpen,
  onClose,
  currentQuote,
  customQuotes,
  onAddCustomQuote,
  onDeleteCustomQuote,
  onSelectCustomQuote,
  onNextQuote,
  isPremium,
  enabledPackIds,
  onTogglePack,
  onFeaturePackQuote,
  onOpenPremium,
}) => {
  const { tokens } = useTheme();
  const [newQuoteInput, setNewQuoteInput] = useState('');
  const [isPressed, setIsPressed] = useState(false);
  // Carousel page index (drives the dots below the cards).
  const [packPage, setPackPage] = useState(0);
  // One visible quote per pack card — flip through with the arrows.
  const [quoteIndexByPack, setQuoteIndexByPack] = useState<Record<string, number>>({});
  const preview = parseQuoteText(currentQuote);

  // Pack cards swipe left/right: fixed width + snap interval so one card
  // settles per swipe. Quotes scroll vertically inside each card.
  const CARD_WIDTH = Math.min(Math.round(Dimensions.get('window').width * 0.72), 320);
  const CARD_GAP = 12;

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
            <View className="gap-4 mb-6">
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

            {/* Quote Library — premium packs as swipeable cards (left/right).
                Each pack is one card = a bundle of many quotes. */}
            <View className="gap-3 mb-2">
              <View className="flex-row items-center justify-between">
                <Text className="text-[10px] font-bold uppercase tracking-wider" style={{ color: tokens.textSecondary }}>
                  Quote Library
                </Text>
                {isPremium ? (
                  <View
                    className="flex-row items-center px-2 py-1 rounded-full"
                    style={{ backgroundColor: `${tokens.premium ?? tokens.accent}1A` }}
                  >
                    <Crown size={10} color={tokens.premium ?? tokens.accent} />
                    <Text className="text-[10px] font-bold ml-1" style={{ color: tokens.premium ?? tokens.accent }}>
                      Premium unlocked
                    </Text>
                  </View>
                ) : (
                  <View className="flex-row items-center">
                    <Lock size={10} color={tokens.textDisabled} />
                    <Text className="text-[10px] font-bold ml-1" style={{ color: tokens.textDisabled }}>
                      Premium
                    </Text>
                  </View>
                )}
              </View>
              <Text className="text-[11px]" style={{ color: tokens.textDisabled }}>
                Swipe left or right to browse the packs.
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={CARD_WIDTH + CARD_GAP}
                snapToAlignment="start"
                contentContainerStyle={{ gap: CARD_GAP, paddingRight: 4 }}
                onMomentumScrollEnd={(e) => {
                  const x = e.nativeEvent.contentOffset.x;
                  setPackPage(Math.round(x / (CARD_WIDTH + CARD_GAP)));
                }}
              >
                {QUOTE_PACKS.map((pack) => {
                  const enabled = enabledPackIds.includes(pack.id);
                  return (
                    <View
                      key={pack.id}
                      className="rounded-2xl border overflow-hidden"
                      style={{
                        width: CARD_WIDTH,
                        backgroundColor: tokens.surfaceElevated,
                        borderColor: tokens.border,
                      }}
                    >
                      {/* Card header */}
                      <View className="flex-row items-center p-3 gap-3">
                        <View
                          className="items-center justify-center"
                          style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: tokens.accent }}
                        >
                          <Text className="text-xs font-black" style={{ color: tokens.onAccent }}>
                            {packInitials(pack.name)}
                          </Text>
                        </View>
                        <View className="flex-1">
                          <Text className="text-sm font-bold" style={{ color: tokens.textPrimary }} numberOfLines={1}>
                            {pack.name}
                          </Text>
                          <Text className="text-[11px]" style={{ color: tokens.textSecondary }} numberOfLines={1}>
                            {pack.quotes.length} quotes · {pack.source}
                          </Text>
                        </View>
                        {!isPremium && <Lock size={14} color={tokens.textDisabled} />}
                        {isPremium && (
                          <Pressable
                            onPress={() => onTogglePack(pack.id)}
                            accessibilityLabel={`${enabled ? 'Remove' : 'Add'} ${pack.name} ${enabled ? 'from' : 'to'} rotation`}
                            accessibilityRole="switch"
                            accessibilityState={{ checked: enabled }}
                            className="items-center justify-center"
                            style={{
                              width: 44,
                              height: 26,
                              borderRadius: 13,
                              backgroundColor: enabled ? tokens.accent : tokens.border,
                              alignItems: enabled ? 'flex-end' : 'flex-start',
                              justifyContent: 'center',
                              paddingHorizontal: 3,
                            }}
                          >
                            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: tokens.onAccent }} />
                          </Pressable>
                        )}
                      </View>

                      <Text className="text-[11px] px-3 pb-2" style={{ color: tokens.textSecondary }} numberOfLines={2}>
                        {pack.description}
                        {isPremium ? ' Tap a quote to feature it today.' : ''}
                      </Text>

                      {/* Card body: exactly one quote per card — flip with arrows,
                          tap to feature it today. */}
                      {isPremium ? (
                        <View className="px-3 pb-3 gap-2">
                          {(() => {
                            const qi =
                              ((quoteIndexByPack[pack.id] ?? 0) % pack.quotes.length +
                                pack.quotes.length) %
                              pack.quotes.length;
                            const q = pack.quotes[qi];
                            const isCurrent = currentQuote === q.text;
                            const step = (dir: 1 | -1) =>
                              setQuoteIndexByPack((prev) => ({
                                ...prev,
                                [pack.id]:
                                  (((prev[pack.id] ?? 0) + dir) % pack.quotes.length +
                                    pack.quotes.length) %
                                  pack.quotes.length,
                              }));
                            return (
                              <>
                                <Pressable
                                  onPress={() => onFeaturePackQuote(q.text)}
                                  accessibilityLabel={`Feature quote ${qi + 1} of ${pack.quotes.length} from ${pack.name}`}
                                  className="p-3 rounded-xl border flex-row gap-2"
                                  style={{
                                    backgroundColor: tokens.surface,
                                    borderColor: isCurrent ? tokens.accent : tokens.border,
                                    borderWidth: isCurrent ? 1.5 : 1,
                                    opacity: !enabled ? 0.55 : 1,
                                    minHeight: 120,
                                  }}
                                >
                                  <Quote size={12} color={isCurrent ? tokens.accent : tokens.textDisabled} />
                                  <View className="flex-1">
                                    <Text
                                      className="text-xs italic"
                                      style={{ color: isCurrent ? tokens.accent : tokens.textPrimary }}
                                    >
                                      "{q.text}"
                                    </Text>
                                    <Text className="text-[11px] mt-1 text-right" style={{ color: tokens.textSecondary }}>
                                      — {q.author}
                                    </Text>
                                  </View>
                                  {isCurrent && <Check size={14} color={tokens.accent} />}
                                </Pressable>
                                <View className="flex-row items-center justify-between">
                                  <Pressable
                                    onPress={() => step(-1)}
                                    accessibilityLabel={`Previous quote in ${pack.name}`}
                                    className="p-2 rounded-full border"
                                    style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                                  >
                                    <ChevronLeft size={14} color={tokens.textPrimary} />
                                  </Pressable>
                                  <Text className="text-[11px] font-bold" style={{ color: tokens.textSecondary }}>
                                    {qi + 1} / {pack.quotes.length}
                                  </Text>
                                  <Pressable
                                    onPress={() => step(1)}
                                    accessibilityLabel={`Next quote in ${pack.name}`}
                                    className="p-2 rounded-full border"
                                    style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                                  >
                                    <ChevronRight size={14} color={tokens.textPrimary} />
                                  </Pressable>
                                </View>
                                {!enabled && (
                                  <Text className="text-[11px] text-center" style={{ color: tokens.textSecondary }}>
                                    Pack is off — toggle it on to include these quotes in your rotation.
                                  </Text>
                                )}
                              </>
                            );
                          })()}
                        </View>
                      ) : (
                        <Pressable
                          onPress={onOpenPremium}
                          accessibilityLabel={`${pack.name} pack locked, unlock with premium`}
                          className="mx-3 mb-3 p-4 rounded-xl border items-center"
                          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                        >
                          <Lock size={16} color={tokens.textDisabled} />
                          <Text className="text-xs font-bold mt-2 text-center" style={{ color: tokens.textPrimary }}>
                            {pack.quotes.length} quotes inside
                          </Text>
                          <Text className="text-[11px] mt-1 text-center" style={{ color: tokens.textSecondary }}>
                            Unlock with Premium to read and rotate them.
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </ScrollView>

              {/* Pager dots */}
              <View className="flex-row items-center justify-center gap-1.5">
                {QUOTE_PACKS.map((pack, i) => (
                  <View
                    key={pack.id}
                    style={{
                      width: packPage === i ? 20 : 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: packPage === i ? (tokens.premium ?? tokens.accent) : tokens.border,
                    }}
                  />
                ))}
              </View>

              {!isPremium && (
                <Pressable
                  onPress={onOpenPremium}
                  className="p-4 rounded-2xl border items-center"
                  style={{ backgroundColor: tokens.surface, borderColor: tokens.premium ?? tokens.accent }}
                >
                  <View className="flex-row items-center gap-1.5 mb-1">
                    <Crown size={14} color={tokens.premium ?? tokens.accent} />
                    <Text className="text-xs font-bold" style={{ color: tokens.textPrimary }}>
                      Unlock the Quote Library
                    </Text>
                  </View>
                  <Text className="text-[11px] text-center" style={{ color: tokens.textSecondary }}>
                    Gita, Bible + Stoic packs join your daily rotation with Premium.
                  </Text>
                </Pressable>
              )}
            </View>
          </ScrollView>

          <View className="pt-4">
            <Button onPress={onClose} fullWidth>Done</Button>
          </View>
     </BottomSheet>
  );
};
