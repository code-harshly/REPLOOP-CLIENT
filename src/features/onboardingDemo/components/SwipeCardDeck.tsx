import { ReactNode, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '../../../theme/tokens';
import { clamp } from '../utils/fitness';
import { ONBOARDING_CARD_PALETTES, OnboardingCardId } from './cardPalette';
import { ChevronIcon } from './RnIcons';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const CARD_STEP_WIDTH = 236;

export interface DeckCardItem {
  id: OnboardingCardId;
  label: string;
  render: (isActive: boolean) => ReactNode;
}

interface SwipeCardDeckProps {
  cards: DeckCardItem[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  clipOverflow?: boolean;
}

export function SwipeCardDeck({
  cards,
  activeIndex,
  onSelectIndex,
  clipOverflow = false,
}: SwipeCardDeckProps) {
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const scrollIndex = useRef(new Animated.Value(activeIndex)).current;
  const activeIndexRef = useRef(activeIndex);
  const cardsLenRef = useRef(cards.length);
  const onSelectRef = useRef(onSelectIndex);

  activeIndexRef.current = activeIndex;
  cardsLenRef.current = cards.length;
  onSelectRef.current = onSelectIndex;

  useEffect(() => {
    Animated.spring(scrollIndex, {
      toValue: activeIndex,
      stiffness: 220,
      damping: 24,
      mass: 0.9,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeIndex, scrollIndex]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-8, 8])
        .failOffsetY([-24, 24])
        .runOnJS(true)
        .onUpdate((event) => {
          const base = activeIndexRef.current;
          const maxIdx = cardsLenRef.current - 1;
          const nextVal = clamp(
            base - event.translationX / CARD_STEP_WIDTH,
            -0.25,
            maxIdx + 0.25
          );
          scrollIndex.setValue(nextVal);
        })
        .onEnd((event) => {
          const idx = activeIndexRef.current;
          const maxIdx = cardsLenRef.current - 1;
          const swipeLeft = event.translationX < -32 || event.velocityX < -350;
          const swipeRight = event.translationX > 32 || event.velocityX > 350;

          if (swipeLeft && idx < maxIdx) {
            onSelectRef.current(idx + 1);
          } else if (swipeRight && idx > 0) {
            onSelectRef.current(idx - 1);
          } else {
            Animated.spring(scrollIndex, {
              toValue: idx,
              stiffness: 240,
              damping: 24,
              mass: 0.9,
              useNativeDriver: USE_NATIVE_DRIVER,
            }).start();
          }
        })
        .onFinalize((_event, success) => {
          if (success) return;
          Animated.spring(scrollIndex, {
            toValue: activeIndexRef.current,
            stiffness: 240,
            damping: 24,
            mass: 0.9,
            useNativeDriver: USE_NATIVE_DRIVER,
          }).start();
        }),
    [scrollIndex]
  );

  const canGoPrev = activeIndex > 0;
  const canGoNext = activeIndex < cards.length - 1;

  return (
    <View
      style={[
        styles.wrapper,
        clipOverflow ? styles.overflowHidden : styles.overflowVisible,
      ]}
    >
      <GestureDetector gesture={panGesture}>
        <View
          testID="swipe-card-deck"
          collapsable={false}
          style={styles.stage}
        >
          {cards.map((card, index) => {
            const glowOpacity = scrollIndex.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: [0, 0.34, 0],
              extrapolate: 'clamp',
            });
            const palette = ONBOARDING_CARD_PALETTES[card.id];
            return (
              <Animated.View
                key={`${card.id}-glow`}
                pointerEvents="none"
                style={[
                  styles.ambientGlow,
                  {
                    backgroundColor: palette.glow,
                    shadowColor: palette.glow,
                    opacity: glowOpacity,
                  },
                ]}
              />
            );
          })}
          {cards.map((card, index) => {
            const offset = index - activeIndex;
            const isActive = offset === 0;
            const isAdjacent = Math.abs(offset) === 1;

            const translateX = scrollIndex.interpolate({
              inputRange: [
                index - 2,
                index - 1,
                index,
                index + 1,
                index + 2,
              ],
              outputRange: [
                CARD_STEP_WIDTH * 1.85,
                CARD_STEP_WIDTH,
                0,
                -CARD_STEP_WIDTH,
                -CARD_STEP_WIDTH * 1.85,
              ],
              extrapolate: 'clamp',
            });

            const translateY = scrollIndex.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: [14, 0, 14],
              extrapolate: 'clamp',
            });

            const rotate = scrollIndex.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: ['6deg', '-2.5deg', '-7deg'],
              extrapolate: 'clamp',
            });

            const scale = scrollIndex.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: [0.9, 1, 0.9],
              extrapolate: 'clamp',
            });

            const opacity = scrollIndex.interpolate({
              inputRange: [
                index - 1.65,
                index - 1,
                index,
                index + 1,
                index + 1.65,
              ],
              outputRange: [0, 0.85, 1, 0.55, 0],
              extrapolate: 'clamp',
            });
            const colorOpacity = scrollIndex.interpolate({
              inputRange: [index - 1, index, index + 1],
              outputRange: [0, 1, 0],
              extrapolate: 'clamp',
            });
            const palette = ONBOARDING_CARD_PALETTES[card.id];

            return (
              <Animated.View
                key={card.id}
                testID={`deck-card-${card.id}`}
                pointerEvents={isActive || isAdjacent ? 'auto' : 'none'}
                style={[
                  styles.cardShell,
                  isActive ? styles.activeCard : styles.inactiveCard,
                  {
                    zIndex: isActive ? 30 : isAdjacent ? 15 : 5,
                    opacity,
                    shadowColor: palette.glow,
                    shadowOpacity: isActive ? 0.16 : 0,
                    transform: [
                      { translateX },
                      { translateY },
                      { rotate },
                      { scale },
                    ],
                  },
                ]}
              >
                <View style={styles.cardClip}>
                  <LinearGradient
                    pointerEvents="none"
                    colors={['#20272C', '#141A1E']}
                    start={{ x: 0.08, y: 0 }}
                    end={{ x: 0.94, y: 1 }}
                    style={styles.cardGradient}
                  />
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.cardGradient, { opacity: colorOpacity }]}
                  >
                    <LinearGradient
                      colors={palette.gradient}
                      start={{ x: 0.08, y: 0 }}
                      end={{ x: 0.94, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                  </Animated.View>
                  {isAdjacent && (
                    <Pressable
                      onPress={() => onSelectIndex(index)}
                      accessibilityRole="button"
                      accessibilityLabel={`Switch to ${card.label}`}
                      style={styles.inactiveOverlayTrigger}
                    />
                  )}
                  <View
                    pointerEvents={isActive ? 'auto' : 'none'}
                    style={[styles.cardInner, !isActive && styles.inactiveInner]}
                  >
                    {card.render(isActive)}
                  </View>
                </View>
              </Animated.View>
            );
          })}
        </View>
      </GestureDetector>

      <View style={styles.paginationRow}>
        <Pressable
          onPress={() => canGoPrev && onSelectIndex(activeIndex - 1)}
          disabled={!canGoPrev}
          accessibilityRole="button"
          accessibilityLabel="Previous card"
          accessibilityState={{ disabled: !canGoPrev }}
          style={[
            styles.navArrowBtn,
            {
              backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F4F6F8',
              borderColor: isDark ? 'transparent' : tokens.border,
              borderWidth: isDark ? 0 : 1,
            },
            !canGoPrev && styles.navArrowDisabled,
          ]}
        >
          <ChevronIcon
            direction="left"
            color={isDark ? '#FFFFFF' : tokens.textPrimary}
            size={9}
          />
        </Pressable>

        <View
          accessibilityRole="tablist"
          accessibilityLabel="Onboarding cards"
          style={styles.dashList}
        >
          {cards.map((card, index) => {
            const active = index === activeIndex;
            return (
              <Pressable
                key={card.id}
                onPress={() => onSelectIndex(index)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Card ${index + 1}: ${card.label}`}
                style={styles.dashHitTarget}
              >
                <View
                  style={[
                    active ? styles.dashActive : styles.dashInactive,
                    {
                      backgroundColor: active
                        ? tokens.textPrimary
                        : isDark
                          ? 'rgba(255,255,255,0.32)'
                          : 'rgba(10,10,10,0.28)',
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => canGoNext && onSelectIndex(activeIndex + 1)}
          disabled={!canGoNext}
          accessibilityRole="button"
          accessibilityLabel="Next card"
          accessibilityState={{ disabled: !canGoNext }}
          style={[
            styles.navArrowBtn,
            {
              backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F4F6F8',
              borderColor: isDark ? 'transparent' : tokens.border,
              borderWidth: isDark ? 0 : 1,
            },
            !canGoNext && styles.navArrowDisabled,
          ]}
        >
          <ChevronIcon
            direction="right"
            color={isDark ? '#FFFFFF' : tokens.textPrimary}
            size={9}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
  },
  overflowHidden: {
    overflow: 'hidden',
  },
  overflowVisible: {
    overflow: 'visible',
  },
  stage: {
    position: 'relative',
    width: '100%',
    maxWidth: 440,
    height: 392,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambientGlow: {
    position: 'absolute',
    top: 42,
    left: '50%',
    width: 260,
    height: 310,
    marginLeft: -130,
    borderRadius: 160,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 48,
    elevation: 18,
  },
  cardShell: {
    position: 'absolute',
    width: 302,
    height: 360,
    borderRadius: 26,
  },
  activeCard: {
    backgroundColor: 'transparent',
    shadowColor: '#00B4D8',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 12,
  },
  inactiveCard: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  cardGradient: {
    ...StyleSheet.absoluteFill,
    borderRadius: 26,
  },
  cardClip: {
    ...StyleSheet.absoluteFill,
    borderRadius: 26,
    overflow: 'hidden',
    padding: 24,
  },
  inactiveOverlayTrigger: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 20,
    borderRadius: 26,
  },
  cardInner: {
    flex: 1,
  },
  inactiveInner: {
    opacity: 0.82,
  },
  paginationRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  navArrowBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowDisabled: {
    opacity: 0.25,
  },
  dashList: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dashHitTarget: {
    minHeight: 44,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashActive: {
    width: 32,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  dashInactive: {
    width: 16,
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
});
