import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, Dimensions, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { BottomSheet } from '../../components/ui/Modals';
import { parseQuoteText } from '../../data/quotes';
import { QUOTE_PACKS } from '../../data/quotePacks';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import {
  Quote,
  Plus,
  Trash2,
  Lock,
  Crown,
  Check,
  ChevronLeft,
  ChevronRight,
  Shuffle,
} from 'lucide-react-native';

const BRAND_ACCENT = '#00B4D8';
const BRAND_ACCENT_TINT = 'rgba(0, 180, 216, 0.15)';
const BRAND_ACCENT_BORDER = 'rgba(0, 180, 216, 0.4)';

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
  const [isQuoteInputFocused, setIsQuoteInputFocused] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isHeroHovered, setIsHeroHovered] = useState(false);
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
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Motivational Quotes"
      subtitle="Your daily mindset, in one place"
      size="lg"
      scroll={false}
    >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Current Preview — tap anywhere to shuffle */}
            {/* Array style, not style={({ pressed }) => ...}: NativeWind drops
                a function-form style on any element that also has a className,
                which would strip both the fill and the className padding. */}
            <Pressable
              onPress={onNextQuote}
              style={[
                styles.quoteHero,
                {
                  backgroundColor: tokens.surfaceElevated,
                  borderColor: 'rgba(0, 180, 216, 0.3)',
                },
                { opacity: isPressed ? 0.75 : 1 },
              ]}
              onPressIn={() => setIsPressed(true)}
              onPressOut={() => setIsPressed(false)}
              onHoverIn={() => setIsHeroHovered(true)}
              onHoverOut={() => setIsHeroHovered(false)}
            >
              <Svg pointerEvents="none" width={180} height={180} style={styles.heroGlow}>
                <Defs>
                  <RadialGradient id="motivationHeroGlow" cx="50%" cy="50%" rx="50%" ry="50%">
                    <Stop offset="0%" stopColor={BRAND_ACCENT} stopOpacity="0.18" />
                    <Stop offset="100%" stopColor={BRAND_ACCENT} stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Rect width="180" height="180" fill="url(#motivationHeroGlow)" />
              </Svg>
              <View style={styles.heroTopRow}>
                <View style={[styles.heroIcon, { backgroundColor: BRAND_ACCENT_TINT }]}>
                  <Quote size={16} color={BRAND_ACCENT} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.eyebrow, { color: tokens.textSecondary }]}>TODAY&apos;S MOTIVATION</Text>
                  <Text style={[styles.heroHint, { color: tokens.textDisabled }]}>Tap the card for another thought</Text>
                </View>
                <View
                  style={[
                    styles.shuffleChip,
                    {
                      borderColor: isPressed || isHeroHovered ? BRAND_ACCENT_BORDER : 'rgba(0, 180, 216, 0.3)',
                      backgroundColor: isPressed || isHeroHovered ? 'rgba(0, 180, 216, 0.15)' : 'rgba(0, 180, 216, 0.06)',
                    },
                  ]}
                >
                  <Shuffle size={13} color={BRAND_ACCENT} />
                </View>
              </View>
              <Text style={[styles.heroQuote, { color: tokens.textPrimary }]}>"{preview.text}"</Text>
              {preview.author ? (
                <Text style={[styles.heroAuthor, { color: BRAND_ACCENT }]}>— {preview.author}</Text>
              ) : null}
            </Pressable>

            {/* Custom Quotes List */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.eyebrow, { color: tokens.textSecondary }]}>CUSTOM LIBRARY</Text>
                <Text style={[styles.sectionMeta, { color: tokens.textDisabled }]}>{customQuotes.length} saved</Text>
              </View>

              <View style={styles.quoteInputRow}>
                <TextInput
                  style={[
                    styles.quoteInput,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: isQuoteInputFocused ? BRAND_ACCENT : tokens.border,
                      color: tokens.textPrimary,
                    },
                  ]}
                  placeholder="New quote..."
                  placeholderTextColor={tokens.textDisabled}
                  value={newQuoteInput}
                  onChangeText={setNewQuoteInput}
                  onFocus={() => setIsQuoteInputFocused(true)}
                  onBlur={() => setIsQuoteInputFocused(false)}
                />
                <Pressable
                  onPress={handleAddQuote}
                  disabled={!newQuoteInput.trim()}
                  accessibilityLabel="Add custom quote"
                  style={[styles.addQuoteButton, { backgroundColor: BRAND_ACCENT, opacity: newQuoteInput.trim() ? 1 : 0.5 }]}
                >
                  <Plus size={18} color="#000000" />
                </Pressable>
              </View>

              <View style={styles.customQuoteList}>
                {customQuotes.map((q, idx) => {
                  const isCurrent = currentQuote === q;
                  return (
                    <View
                      key={idx}
                      style={[styles.customQuoteRow, {
                        backgroundColor: isCurrent ? tokens.surface : tokens.surfaceElevated,
                        borderColor: isCurrent ? BRAND_ACCENT : tokens.border,
                        borderWidth: isCurrent ? 1.5 : 1,
                      }]}
                    >
                      <Pressable onPress={() => onSelectCustomQuote(q)} className="flex-1 flex-row gap-2">
                        <Quote size={12} color={isCurrent ? BRAND_ACCENT : tokens.textDisabled} />
                        <Text className="text-xs italic flex-1" style={{ color: isCurrent ? BRAND_ACCENT : tokens.textPrimary }}>"{q}"</Text>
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
            <View style={[styles.section, styles.librarySection]}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.eyebrow, { color: tokens.textSecondary }]}>
                  Quote Library
                </Text>
                {isPremium ? (
                  <View
                    className="flex-row items-center px-2 py-1 rounded-full"
                    style={[
                      styles.premiumBadge,
                      {
                        backgroundColor: BRAND_ACCENT_TINT,
                        borderColor: BRAND_ACCENT_BORDER,
                      },
                    ]}
                  >
                    <Crown size={10} color={BRAND_ACCENT} />
                    <Text className="text-[10px] font-bold ml-1" style={{ color: BRAND_ACCENT }}>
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
              <Text style={[styles.libraryHint, { color: tokens.textDisabled }]}>
                Swipe left or right to browse the packs.
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={CARD_WIDTH + CARD_GAP}
                snapToAlignment="start"
                contentContainerStyle={{ gap: CARD_GAP, paddingRight: 8 }}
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
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            backgroundColor: BRAND_ACCENT_TINT,
                            borderWidth: 1,
                            borderColor: BRAND_ACCENT_BORDER,
                          }}
                        >
                          <Text className="text-xs font-black" style={{ color: BRAND_ACCENT }}>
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
                              backgroundColor: enabled ? BRAND_ACCENT : tokens.border,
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
                            const q = pack.quotes[qi] ?? pack.quotes[0];
                            if (!q) return null;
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
                              <View style={styles.packQuoteBody}>
                                <Pressable
                                  onPress={() => onFeaturePackQuote(q.text)}
                                  accessibilityLabel={`Feature quote ${qi + 1} of ${pack.quotes.length} from ${pack.name}`}
                                  className="p-3 rounded-xl border flex-row gap-2"
                                  style={{
                                    backgroundColor: tokens.surface,
                                    borderColor: isCurrent ? BRAND_ACCENT : tokens.border,
                                    borderWidth: isCurrent ? 1.5 : 1,
                                    opacity: !enabled ? 0.55 : 1,
                                    minHeight: 120,
                                  }}
                                >
                                  <Quote size={12} color={isCurrent ? BRAND_ACCENT : tokens.textDisabled} />
                                  <View className="flex-1">
                                    <Text
                                      className="text-xs italic"
                                      style={{ color: isCurrent ? BRAND_ACCENT : tokens.textPrimary }}
                                    >
                                      "{q.text}"
                                    </Text>
                                    <Text className="text-[11px] mt-1 text-right" style={{ color: tokens.textSecondary }}>
                                      — {q.author}
                                    </Text>
                                  </View>
                                  {isCurrent && <Check size={14} color={BRAND_ACCENT} />}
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
                              </View>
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
                      backgroundColor: packPage === i ? BRAND_ACCENT : tokens.border,
                    }}
                  />
                ))}
              </View>

              {!isPremium && (
                <Pressable
                  onPress={onOpenPremium}
                  className="p-4 rounded-2xl border items-center"
                  style={{ backgroundColor: tokens.surface, borderColor: BRAND_ACCENT }}
                >
                  <View className="flex-row items-center gap-1.5 mb-1">
                    <Crown size={14} color={BRAND_ACCENT} />
                    <Text className="text-xs font-bold" style={{ color: BRAND_ACCENT }}>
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

          <View style={[styles.footer, { borderTopColor: tokens.border, backgroundColor: tokens.surface }]}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.doneButton,
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.doneButtonText}>Done</Text>
            </Pressable>
          </View>
     </BottomSheet>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  quoteHero: {
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  heroGlow: { position: 'absolute', top: -82, right: -78 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  heroIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.15 },
  heroHint: { fontSize: 11, marginTop: 2 },
  shuffleChip: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heroQuote: { fontSize: 18, lineHeight: 27, fontWeight: '600', fontStyle: 'italic' },
  heroAuthor: { fontSize: 12, marginTop: 10, textAlign: 'right', fontWeight: '600' },
  section: { marginBottom: 26 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionMeta: { fontSize: 11, fontWeight: '600' },
  quoteInputRow: { flexDirection: 'row', gap: 8 },
  quoteInput: { flex: 1, height: 44, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, fontSize: 13 },
  addQuoteButton: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  customQuoteList: { gap: 8, marginTop: 12 },
  customQuoteRow: { padding: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  librarySection: { marginBottom: 4 },
  libraryHint: { fontSize: 11, marginBottom: 12 },
  premiumBadge: { borderWidth: 1 },
  packQuoteBody: { gap: 8 },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1 },
  doneButton: {
    height: 44,
    width: '100%',
    borderRadius: 12,
    backgroundColor: BRAND_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  doneButtonText: { color: '#000000', fontSize: 14, fontWeight: '700' },
});
