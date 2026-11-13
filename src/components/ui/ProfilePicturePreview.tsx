import React, { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../../theme/tokens';

interface ProfilePicturePreviewProps {
  avatarUrl?: string | null;
  name: string;
  size: number;
  displayWidth?: number;
  displayHeight?: number;
  displayBorderRadius?: number;
  testID?: string;
  onPressWithoutImage?: () => void;
}

const initialsFor = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';

const PAN_SENSITIVITY = 0.4;

export const ProfilePicturePreview: React.FC<ProfilePicturePreviewProps> = ({
  avatarUrl,
  name,
  size,
  displayWidth = size,
  displayHeight = size,
  displayBorderRadius = size / 2,
  testID,
  onPressWithoutImage,
}) => {
  const { tokens } = useTheme();
  const { width } = useWindowDimensions();
  const previewSize = Math.max(0, Math.min(width - 48, 320));
  const [isOpen, setIsOpen] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const pinchStartDistance = useRef<number | null>(null);
  const pinchStartZoom = useRef(1);
  const panStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const updatePan = (x: number, y: number, currentZoom = zoomRef.current) => {
    const maxOffset = (previewSize * (currentZoom - 1)) / 2;
    const boundedPan = {
      x: Math.max(-maxOffset, Math.min(maxOffset, x)),
      y: Math.max(-maxOffset, Math.min(maxOffset, y)),
    };
    panRef.current = boundedPan;
    setPan(boundedPan);
    return boundedPan;
  };

  const updateZoom = (value: number) => {
    const boundedZoom = Math.max(1, Math.min(3, value));
    zoomRef.current = boundedZoom;
    setZoom(boundedZoom);
    if (boundedZoom === 1) updatePan(0, 0, boundedZoom);
  };

  const touchDistance = (event: GestureResponderEvent): number | null => {
    const { touches } = event.nativeEvent;
    if (touches.length < 2) return null;
    const [first, second] = touches;
    return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
  };

  const touchMidpoint = (event: GestureResponderEvent): { x: number; y: number } | null => {
    const { touches } = event.nativeEvent;
    if (touches.length < 2) return null;
    const [first, second] = touches;
    return {
      x: (first.pageX + second.pageX) / 2,
      y: (first.pageY + second.pageY) / 2,
    };
  };

  const handleTouchStart = (event: GestureResponderEvent) => {
    const distance = touchDistance(event);
    const midpoint = touchMidpoint(event);
    if (distance !== null && midpoint) {
      pinchStartDistance.current = distance;
      pinchStartZoom.current = zoomRef.current;
      panStart.current = {
        x: midpoint.x,
        y: midpoint.y,
        panX: panRef.current.x,
        panY: panRef.current.y,
      };
      return;
    }
    pinchStartDistance.current = null;
    const touch = event.nativeEvent.touches[0];
    panStart.current = touch && zoomRef.current > 1
      ? {
          x: touch.pageX,
          y: touch.pageY,
          panX: panRef.current.x,
          panY: panRef.current.y,
        }
      : null;
  };

  const handleTouchMove = (event: GestureResponderEvent) => {
    const distance = touchDistance(event);
    const midpoint = touchMidpoint(event);
    if (distance !== null && midpoint) {
      if (pinchStartDistance.current === null || pinchStartDistance.current === 0) return;
      updateZoom(pinchStartZoom.current * (distance / pinchStartDistance.current));
      const start = panStart.current;
      if (start && zoomRef.current > 1) {
        updatePan(
          start.panX + (midpoint.x - start.x) * PAN_SENSITIVITY,
          start.panY + (midpoint.y - start.y) * PAN_SENSITIVITY,
        );
      }
      return;
    }

    const touch = event.nativeEvent.touches[0];
    const start = panStart.current;
    if (touch && start && zoomRef.current > 1) {
      updatePan(
        start.panX + (touch.pageX - start.x) * PAN_SENSITIVITY,
        start.panY + (touch.pageY - start.y) * PAN_SENSITIVITY,
      );
    }
  };

  const handleTouchEnd = (event: GestureResponderEvent) => {
    pinchStartDistance.current = null;
    pinchStartZoom.current = zoomRef.current;
    const remainingTouch = event.nativeEvent.touches[0];
    panStart.current = remainingTouch && zoomRef.current > 1
      ? {
          x: remainingTouch.pageX,
          y: remainingTouch.pageY,
          panX: panRef.current.x,
          panY: panRef.current.y,
        }
      : null;
  };

  const handleTouchCancel = () => {
    pinchStartDistance.current = null;
    pinchStartZoom.current = zoomRef.current;
    panStart.current = null;
  };

  const openPreview = () => {
    if (avatarUrl) {
      if (!imageFailed) {
        updateZoom(1);
        updatePan(0, 0, 1);
        setIsOpen(true);
      }
      return;
    }
    onPressWithoutImage?.();
  };

  const closePreview = () => {
    setIsOpen(false);
    updateZoom(1);
    updatePan(0, 0, 1);
    handleTouchCancel();
  };

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={avatarUrl ? `View ${name}'s profile picture` : `Profile picture for ${name}`}
        accessibilityState={{ disabled: !avatarUrl && !onPressWithoutImage }}
        disabled={!avatarUrl && !onPressWithoutImage}
        onPress={openPreview}
        style={[
          styles.avatar,
          {
            width: displayWidth,
            height: displayHeight,
            borderRadius: displayBorderRadius,
            borderColor: tokens.border,
            backgroundColor: tokens.surfaceElevated,
          },
        ]}
      >
        {avatarUrl && !imageFailed ? (
          <Image
            source={{ uri: avatarUrl }}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
            onError={() => setImageFailed(true)}
            accessibilityLabel={`${name}'s profile photo`}
          />
        ) : (
          <Text style={{ color: tokens.textPrimary, fontSize: size * 0.32, fontWeight: '800' }}>
            {initialsFor(name)}
          </Text>
        )}
      </Pressable>

      {isOpen && avatarUrl && (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={closePreview}
        >
          <View style={styles.overlay}>
            <Pressable
              testID="profile-picture-preview-backdrop"
              accessibilityRole="button"
              accessibilityLabel="Close profile picture"
              onPress={closePreview}
              style={[StyleSheet.absoluteFill, { backgroundColor: tokens.scrim }]}
            />
            <View style={styles.modalContent}>
              <View
                accessibilityLabel={`${name}'s profile picture preview`}
                testID="profile-picture-preview"
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchCancel}
                style={[
                  styles.preview,
                  {
                    width: previewSize,
                    aspectRatio: 1,
                    borderRadius: previewSize / 2,
                    borderColor: tokens.border,
                    backgroundColor: tokens.surface,
                  },
                ]}
              >
                <Image
                  source={{ uri: avatarUrl }}
                  contentFit="cover"
                  style={[
                    StyleSheet.absoluteFill,
                    { transform: [{ scale: zoom }, { translateX: pan.x }, { translateY: pan.y }] },
                  ]}
                  accessibilityLabel={`${name}'s enlarged profile photo`}
                  onError={() => {
                    setImageFailed(true);
                    closePreview();
                  }}
                />
              </View>
              <Text style={{ color: tokens.textSecondary, fontSize: 12, fontWeight: '600' }}>
                Pinch to zoom, drag to move
              </Text>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  avatar: {
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalContent: {
    alignItems: 'center',
    gap: 20,
  },
  preview: {
    overflow: 'hidden',
    borderWidth: 2,
  },
});
