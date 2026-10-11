import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Dimensions,
  useWindowDimensions,
  DimensionValue,
  Animated,
  PanResponder,
  Keyboard,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/tokens';
import { X } from 'lucide-react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const ENTRY_SPRING = { damping: 28, stiffness: 260, useNativeDriver: true };
const EXIT_DURATION = 220;
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 800;

export const BottomSheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  /** Secondary line under the title (counts, hints). */
  subtitle?: string;
  /** Fully custom header (replaces the default title + X row). */
  header?: React.ReactNode;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  maxHeight?: DimensionValue;
  compact?: boolean;
  /**
   * When false, children render in a plain flex container instead of the
   * built-in ScrollView — for sheets that manage their own scroll areas
   * and fixed footers.
   */
  scroll?: boolean;
  /**
   * Horizontal margin on both sides (floating-card look instead of
   * edge-to-edge). 0 (default) keeps the classic full-width sheet.
   */
  sideMargin?: number;
}> = ({ isOpen, onClose, title, subtitle, header, children, size = 'md', maxHeight, compact = false, scroll = true, sideMargin = 0 }) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  // Height mapping for calibrated sizes
  const heightMap: Record<'sm' | 'md' | 'lg', number> = {
    sm: Math.round(SCREEN_HEIGHT * 0.45), // Small modals (quick actions, 45%)
    md: Math.round(SCREEN_HEIGHT * 0.70), // Medium modals (standard, most common, 70%)
    lg: Math.round(SCREEN_HEIGHT * 0.85), // Large modals (long lists, detailed forms, 85%)
  };

  const targetHeight = (maxHeight ?? (compact ? heightMap.sm : heightMap[size])) as number;

  // Keyboard avoidance: a fixed-height sheet would sit behind the keyboard
  // (search box pushed off-screen, footer covered). Shrink the sheet by the
  // keyboard height instead — the sheet is bottom-anchored, so content stays
  // visible above the keyboard on both platforms. Manual shrink (not
  // KeyboardAvoidingView) avoids double-offsetting.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const MIN_SHEET_HEIGHT = 320;
  const sheetHeight =
    keyboardHeight > 0 ? Math.max(MIN_SHEET_HEIGHT, targetHeight - keyboardHeight) : targetHeight;

  // Internal mount state so the exit animation can play before unmounting.
  const [rendered, setRendered] = useState(isOpen);
  const closingRef = useRef(false);
  const translateY = useRef(new Animated.Value(targetHeight)).current;
  const dragOffset = useRef(0);

  const springToRest = () => {
    dragOffset.current = 0;
    Animated.spring(translateY, { toValue: 0, ...ENTRY_SPRING }).start();
  };

  const finishClose = () => {
    setRendered(false);
    onClose();
  };

  const animateOut = () => {
    Animated.timing(translateY, {
      toValue: sheetHeight,
      duration: EXIT_DURATION,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) finishClose();
    });
  };

  const requestClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    animateOut();
  };

  useEffect(() => {
    if (isOpen) {
      closingRef.current = false;
      setRendered(true);
      translateY.stopAnimation();
      dragOffset.current = 0;
      translateY.setValue(sheetHeight);
      Animated.spring(translateY, { toValue: 0, ...ENTRY_SPRING }).start();
    } else if (rendered && !closingRef.current) {
      requestClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Swipe-down-to-dismiss. The responder is attached to the handle + header
  // only, so list scrolling in the content area never fights the gesture and
  // header taps (close button) still work.
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) =>
        g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        translateY.stopAnimation();
        dragOffset.current = 0;
      },
      onPanResponderMove: (_e, g) => {
        // g.dy is cumulative from gesture start, so assign rather than add.
        if (g.dy > 0) {
          dragOffset.current = g.dy;
          translateY.setValue(g.dy);
        }
      },
      onPanResponderRelease: (_e, g) => {
        if (dragOffset.current > DISMISS_DISTANCE || g.vy > DISMISS_VELOCITY) {
          closingRef.current = true;
          animateOut();
        } else {
          springToRest();
        }
      },
      onPanResponderTerminate: springToRest,
    })
  ).current;

  // Animates the scrim token's own alpha (1 -> 0). Previously this multiplied a
  // separate constant against an opaque fill, which double-counted the alpha.
  const backdropOpacity = translateY.interpolate({
    inputRange: [0, sheetHeight],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  if (!rendered) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={requestClose}
    >
      <View style={styles.overlay}>
        <Animated.View
          style={[styles.backdrop, { backgroundColor: tokens.scrim, opacity: backdropOpacity }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={requestClose}
            accessibilityLabel="Close"
          />
        </Animated.View>
        <Animated.View
            style={[
              styles.bottomSheetContainer,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                height: sheetHeight,
                maxHeight: sheetHeight,
                transform: [{ translateY }],
              },
              sideMargin > 0 && {
                marginHorizontal: sideMargin,
                marginBottom: Math.max(insets.bottom, 12),
                borderRadius: 24,
                borderWidth: 1,
              },
            ]}
        >
          <View {...panResponder.panHandlers}>
            {/* Drag Handle */}
            <View style={[styles.dragHandle, { backgroundColor: tokens.textDisabled }]} />

            {/* Header */}
            {header ?? (
              <View
                style={[
                  styles.modalHeader,
                  { borderBottomColor: tokens.border, borderColor: tokens.border },
                ]}
              >
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text
                    style={[
                      styles.modalTitle,
                      { color: tokens.textPrimary },
                    ]}
                    numberOfLines={1}
                  >
                    {title || ''}
                  </Text>
                  {subtitle ? (
                    <Text
                      style={[styles.modalSubtitle, { color: tokens.textSecondary }]}
                      numberOfLines={1}
                    >
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={requestClose}
                  accessibilityLabel="Close"
                  style={({ pressed }) => [
                    styles.closeButton,
                    {
                      backgroundColor: tokens.surfaceElevated,
                      borderColor: tokens.border,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <X size={16} color={tokens.textSecondary} />
                </Pressable>
              </View>
            )}
          </View>

          {/* Content */}
          {scroll ? (
            <ScrollView
              style={styles.modalContent}
              contentContainerStyle={[
                styles.modalContentInner,
                { paddingBottom: insets.bottom + 16 },
              ]}
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.modalContentPlain, { paddingBottom: insets.bottom }]}>
              {children}
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

export const Dialog: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Optional leading icon (e.g. a warning mark for destructive confirms). */
  icon?: React.ReactNode;
  children?: React.ReactNode;
  confirmText?: string;
  confirmVariant?: 'primary' | 'destructive';
  onConfirm?: () => void;
  cancelText?: string;
}> = ({
  isOpen,
  onClose,
  title,
  description,
  icon,
  children,
  confirmText = 'Confirm',
  confirmVariant = 'primary',
  onConfirm,
  cancelText = 'Cancel',
}) => {
  const { tokens } = useTheme();
  // Pop on open: 0.96 → 1 spring, matching the AnchoredMenu entry feel.
  // The OS Modal handles the fade; this only scales the card itself.
  const pop = useRef(new Animated.Value(0.96)).current;
  useEffect(() => {
    if (isOpen) {
      pop.setValue(0.96);
      Animated.spring(pop, { toValue: 1, ...ENTRY_SPRING }).start();
    }
  }, [isOpen, pop]);

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlayCentered}>
        <Pressable style={[styles.backdrop, { backgroundColor: tokens.scrim }]} onPress={onClose} />
        <Animated.View
          style={[
            styles.dialogContainer,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              transform: [{ scale: pop }],
            },
          ]}
        >
          {icon ? <View style={styles.dialogIcon}>{icon}</View> : null}
          <Text style={[styles.dialogTitle, { color: tokens.textPrimary }]}>
            {title}
          </Text>
          {description ? (
            <Text style={[styles.dialogDescription, { color: tokens.textSecondary }]}>
              {description}
            </Text>
          ) : null}

          {children ? <View style={styles.dialogChildren}>{children}</View> : null}

          <View style={styles.dialogActions}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.dialogButton,
                {
                  backgroundColor: tokens.surfaceElevated,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text style={[styles.dialogButtonText, { color: tokens.textPrimary }]}>
                {cancelText}
              </Text>
            </Pressable>

            {onConfirm ? (
              <Pressable
                onPress={onConfirm}
                style={({ pressed }) => [
                  styles.dialogButton,
                  {
                    backgroundColor:
                      confirmVariant === 'destructive'
                        ? tokens.destructive
                        : tokens.accent,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dialogButtonText,
                    {
                      color:
                        confirmVariant === 'destructive' ? '#FFFFFF' : tokens.onAccent,
                    },
                  ]}
                >
                  {confirmText}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

export const AnchoredMenu: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<any>;
  /** Optional identity block rendered above the items. */
  header?: React.ReactNode;
  items: {
    label: string;
    icon?: React.ReactNode;
    onPress: () => void;
    destructive?: boolean;
  }[];
}> = ({ isOpen, onClose, items, anchorRef, header }) => {
  const { tokens } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  // Gentle pop-in: the Modal itself fades, the card settles from just above.
  // Plain animated values only (no interpolate) — the same pattern the
  // BottomSheet sheet translation uses.
  const enterOpacity = React.useRef(new Animated.Value(0)).current;
  const enterSlide = React.useRef(new Animated.Value(-6)).current;
  React.useEffect(() => {
    if (isOpen) {
      enterOpacity.setValue(0);
      enterSlide.setValue(-6);
      Animated.parallel([
        Animated.timing(enterOpacity, {
          toValue: 1,
          duration: 170,
          useNativeDriver: true,
        }),
        Animated.timing(enterSlide, {
          toValue: 0,
          duration: 170,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isOpen, enterOpacity, enterSlide]);

  // anchorRef was accepted but never read, so the menu ignored its trigger and
  // always appeared at the same hardcoded spot regardless of where it was
  // opened from.
  //
  // Coordinates here are `measureInWindow` values: measured from the window's
  // top-left. The `top` style is also measured from the top, so anchorBottom
  // maps across directly. `right` is NOT — it is an inset from the parent's
  // right edge, so it has to be converted.
  const [anchor, setAnchor] = useState<{ right: number; bottom: number } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setAnchor(null);
      return;
    }
    const node = anchorRef?.current;
    if (!node?.measureInWindow) return;
    node.measureInWindow((x: number, y: number, w: number, h: number) => {
      setAnchor({ right: x + w, bottom: y + h });
    });
  }, [isOpen, anchorRef]);

  // Fall back to the top-right corner if the anchor cannot be measured.
  const MENU_W = 192;
  const GAP = 8;
  // Convert the anchor's right edge (from the left) into an inset from the right,
  // then keep the menu on screen.
  const right = anchor
    ? Math.max(GAP, Math.min(windowWidth - anchor.right, windowWidth - MENU_W - GAP))
    : windowWidth - MENU_W - 24;
  const top = anchor ? anchor.bottom + GAP : 64;

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={[styles.backdrop, { backgroundColor: tokens.scrim }]} onPress={onClose} />
        <Animated.View
          style={[
            styles.anchoredMenuContainer,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              right,
              top,
              opacity: enterOpacity,
              transform: [{ translateY: enterSlide }],
            },
          ]}
        >
          {header ? (
            <View style={[styles.menuHeader, { borderBottomColor: tokens.border }]}>
              {header}
            </View>
          ) : null}
          {items.map((item, i) => (
            <Pressable
              key={i}
              onPress={() => {
                item.onPress();
                onClose();
              }}
              style={({ pressed }) => [
                styles.menuItem,
                {
                  backgroundColor: pressed ? 'rgba(127,127,127,0.18)' : 'transparent',
                  borderBottomWidth: i < items.length - 1 ? 1 : 0,
                  borderBottomColor: tokens.border,
                },
              ]}
            >
              {item.icon ? (
                <View
                  style={[
                    styles.menuItemIconTile,
                    {
                      backgroundColor: item.destructive
                        ? `${tokens.destructive}1A`
                        : tokens.surfaceElevated,
                      borderColor: item.destructive ? `${tokens.destructive}55` : tokens.border,
                    },
                  ]}
                >
                  {item.icon}
                </View>
              ) : null}
              <Text
                style={[
                  styles.menuItemText,
                  {
                    color: item.destructive ? tokens.destructive : tokens.textPrimary,
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlayCentered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  // Fill is supplied per-theme via tokens.scrim. An opaque fill here would hide
  // the screen behind the overlay outright rather than dimming it.
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  bottomSheetContainer: {
    width: '100%',
    maxWidth: 512,
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  dragHandle: {
    width: 48,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  modalSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  modalContent: {
    flex: 1,
  },
  modalContentPlain: {
    flex: 1,
  },
  modalContentInner: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: 16,
    gap: 16,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    paddingTop: 20,
    overflow: 'hidden',
  },
  dialogIcon: {
    marginBottom: 12,
  },
  dialogTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  dialogDescription: {
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  dialogChildren: {
    marginVertical: 8,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  dialogButton: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
  },
  dialogButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  anchoredMenuContainer: {
    position: 'absolute',
    // top / right are computed from the measured anchor.
    width: 192,
    borderRadius: 20,
    borderWidth: 1,
    padding: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
  },
  menuHeader: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  menuItemIconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  menuItemText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
