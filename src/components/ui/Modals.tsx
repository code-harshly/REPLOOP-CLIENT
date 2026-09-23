import React from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Dimensions,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { X } from 'lucide-react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const BottomSheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}> = ({ isOpen, onClose, title, children }) => {
  const { tokens } = useTheme();

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.bottomSheetContainer,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
            },
          ]}
        >
          {/* Drag Handle */}
          <View style={styles.dragHandle} />

          {/* Header */}
          <View style={[styles.modalHeader, { borderColor: tokens.border }]}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              {title || ''}
            </Text>
            <Pressable
              onPress={onClose}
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

          {/* Scrollable Content */}
          <ScrollView
            style={styles.modalContent}
            contentContainerStyle={styles.modalContentInner}
          >
            {children}
          </ScrollView>
        </View>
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
        <Pressable style={styles.backdrop} onPress={onClose} />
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
  anchorRef?: any;
  items: {
    label: string;
    icon?: React.ReactNode;
    onPress: () => void;
    destructive?: boolean;
  }[];
}> = ({ isOpen, onClose, items }) => {
  const { tokens } = useTheme();

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.anchoredMenuContainer,
            {
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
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
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  bottomSheetContainer: {
    width: '100%',
    maxWidth: 512,
    alignSelf: 'center',
    // Expand to 90% of the screen height (or full height on large screens)
    height: SCREEN_HEIGHT * 0.9,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
    elevation: 24,
  },
  dragHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(156, 163, 175, 0.4)',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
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
  modalContentInner: {
    padding: 24,
  },
  dialogContainer: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 24,
  },
  dialogDescription: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  dialogChildren: {
    marginVertical: 12,
  },
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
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
    top: 64,
    right: 24,
    width: 192,
    borderRadius: 20,
    borderWidth: 1,
    padding: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 16,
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
