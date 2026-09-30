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
}> = ({ isOpen, onClose, title, header, children, size = 'md', maxHeight, compact = false, scroll = true, sideMargin = 0 }) => {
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
            <View style={[styles.dragHandle, { backgroundColor: tokens.border }]} />

            {/* Header */}
            {header ?? (
              <View
                style={[
                  styles.modalHeader,
                  { borderBottomColor: tokens.border, borderColor: tokens.border },
                ]}
              >
                <Text
                  style={[
                    styles.modalTitle,
                    { color: tokens.textPrimary },
                  ]}
                  numberOfLines={1}
                >
                  {title || ''}
                </Text>
                <Pressable
                  onPress={requestClose}
                  accessibilityLabel="Close"
                  style={({ pressed }) => [
                    styles.closeButton,
                    {
                      backgroundColor: tokens.surfaceElevated,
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
  children,
  confirmText = 'Confirm',
  confirmVariant = 'primary',
  onConfirm,
  cancelText = 'Cancel',
}) => {
  const { tokens } = useTheme();

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlayCentered}>
        <Pressable style={[styles.backdrop, { backgroundColor: tokens.scrim }]} onPress={onClose} />
        <View
          style={[
            styles.dialogContainer,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
            },
          ]}
        >
          <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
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
        </View>
      </View>
    </Modal>
  );
};

export const AnchoredMenu: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<any>;
  items: {
    label: string;
    icon?: React.ReactNode;
    onPress: () => void;
    destructive?: boolean;
  }[];
}> = ({ isOpen, onClose, items, anchorRef }) => {
  const { tokens } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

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
        <View
          style={[
            styles.anchoredMenuContainer,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              right,
              top,
            },
          ]}
        >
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
                  backgroundColor: pressed ? 'rgba(0,0,0,0.05)' : 'transparent',
                },
              ]}
            >
              {item.icon ? <View style={styles.menuItemIcon}>{item.icon}</View> : null}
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
        </View>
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
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    flex: 1,
  },
  modalContentPlain: {
    flex: 1,
  },
  modalContentInner: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 16,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    paddingTop: 16,
    overflow: 'hidden',
  },
  dialogDescription: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  dialogChildren: {
    marginVertical: 8,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  dialogButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  dialogButtonText: {
    fontSize: 12,
    fontWeight: '600',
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
    paddingVertical: 10,
    borderRadius: 12,
  },
  menuItemIcon: {
    marginRight: 10,
  },
  menuItemText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
