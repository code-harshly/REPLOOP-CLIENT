import React from 'react';
import { Image, StyleSheet, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PermissionStatus } from 'expo-modules-core';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import ViewShot, { captureRef } from 'react-native-view-shot';
import {
  PostWorkoutSelfieScreen,
  shouldRequestGalleryPermission,
} from './PostWorkoutSelfieScreen';

const mockTakePictureAsync = jest.fn();

jest.mock('expo-camera', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  return {
    CameraView: ReactModule.forwardRef(
      (
        props: React.ComponentProps<typeof NativeView> & {
          facing?: 'front' | 'back';
          mirror?: boolean;
          onCameraReady?: () => void;
        },
        ref: React.Ref<unknown>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({
          takePictureAsync: mockTakePictureAsync,
        }));
        return ReactModule.createElement(NativeView, {
          testID: 'mock-camera-view',
          style: props.style,
          facing: props.facing,
          mirror: props.mirror,
          onCameraReady: props.onCameraReady,
        });
      },
    ),
    useCameraPermissions: () => [{ granted: true }, jest.fn(), jest.fn()],
  };
});

jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(),
  saveToLibraryAsync: jest.fn(),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

jest.mock('react-native-view-shot', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  return {
    __esModule: true,
    default: ReactModule.forwardRef(
      (props: React.ComponentProps<typeof NativeView>, ref: React.Ref<unknown>) =>
        ReactModule.createElement(NativeView, { ...props, ref }),
    ),
    captureRef: jest.fn(),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function mountSelfie(onClose: () => void = jest.fn(), userHandle = 'Alex Morgan') {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PostWorkoutSelfieScreen
          visible
          totalVolume="2,600 kg"
          totalSets="3"
          duration="53m"
          userHandle={userHandle}
          onClose={onClose}
        />
      </SafeAreaProvider>,
    );
  });
  return tree!;
}

function textOf(tree: ReturnType<typeof create>) {
  return tree.root
    .findAllByType(Text)
    .map((node) => String(node.props.children ?? ''))
    .join(' ');
}

describe('PostWorkoutSelfieScreen', () => {
  beforeEach(() => {
    mockTakePictureAsync.mockResolvedValue({ uri: 'file://raw-selfie.jpg' });
  });

  it('avoids media-library permission prompts on Android 13 and newer', () => {
    expect(shouldRequestGalleryPermission('android', 32)).toBe(true);
    expect(shouldRequestGalleryPermission('android', 33)).toBe(false);
    expect(shouldRequestGalleryPermission('android', 35)).toBe(false);
    expect(shouldRequestGalleryPermission('ios', 18)).toBe(true);
  });

  it('shows the three-column stats and bottom branding without filter controls', () => {
    const tree = mountSelfie();
    const text = textOf(tree);
    expect(text).toContain('DURATION');
    expect(text).toContain('VOLUME');
    expect(text).toContain('SETS');
    expect(text).not.toContain('Full Body Preview');
    expect(text).toContain('2,600 kg');
    expect(text).toContain('3');
    expect(text).toContain('53m');
    expect(text.indexOf('DURATION')).toBeLessThan(text.indexOf('VOLUME'));
    expect(text.indexOf('VOLUME')).toBeLessThan(text.indexOf('SETS'));
    expect(text).toContain('REPLOOP');
    expect(text).toContain('@alexmorgan');
    expect(tree.root.findByProps({ testID: 'selfie-stats-header' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'selfie-branding-footer' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'selfie-stats-header' }).props.style).not.toHaveProperty(
      'backgroundColor',
    );
    expect(tree.root.findByProps({ testID: 'selfie-branding-footer' }).props.style).not.toHaveProperty(
      'backgroundColor',
    );
    expect(tree.root.findByProps({ testID: 'selfie-frame' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'selfie-controls' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'selfie-top-controls' }).props.style.top).toBe(47);
    expect(tree.root.findByProps({ testID: 'selfie-captured-overlay' }).props.style.paddingBottom)
      .toBe(166);
    expect(tree.root.findByProps({ testID: 'selfie-capture-control' }).props.style).toMatchObject({
      position: 'absolute',
      bottom: 46,
    });
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Close selfie camera' }).props.style.width,
    ).toBe(48);
    const statTexts = tree.root.findByProps({ testID: 'selfie-stats-header' }).findAllByType(Text);
    expect(statTexts.find((node) => node.props.children === 'DURATION')?.props.style.fontSize)
      .toBe(10);
    expect(statTexts.find((node) => node.props.children === '53m')?.props.style.fontSize)
      .toBe(17);
    const brandTexts = tree.root.findByProps({ testID: 'selfie-branding-footer' }).findAllByType(Text);
    expect(brandTexts.find((node) => node.props.children === 'REPLOOP')?.props.style.fontSize)
      .toBe(16);
    expect(brandTexts.find((node) => node.props.children === '@alexmorgan')?.props.style.fontSize)
      .toBe(14);
    const shutterStyle = StyleSheet.flatten(
      tree.root.findByProps({ accessibilityLabel: 'Take workout selfie' }).props.style,
    );
    expect(shutterStyle.width).toBe(82);
    expect(shutterStyle.backgroundColor).toBe('#FFFFFF');
    expect(shutterStyle.borderColor).toBe('#FFFFFF');
    expect(tree.root.findByProps({ testID: 'mock-camera-view' }).props).toMatchObject({
      facing: 'front',
      mirror: true,
    });
    expect(text).not.toContain('FILTER');
    expect(text).not.toContain('Gym Contrast');
    expect(text).not.toContain('Neon Cyan');
    expect(text).not.toContain('Mono');
    const cameraViewStyle = StyleSheet.flatten(
      tree.root.findByProps({ testID: 'mock-camera-view' }).props.style,
    );
    expect(cameraViewStyle)
      .toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
    expect(cameraViewStyle.filter).toBeUndefined();
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Toggle workout stats overlay placement' }))
      .toHaveLength(0);
    act(() => tree.unmount());
  });

  it('mirrors front-camera captures to match the preview but leaves the back camera natural', () => {
    const tree = mountSelfie();
    const cameraView = tree.root.findByProps({ testID: 'mock-camera-view' });
    expect(cameraView.props).toMatchObject({ facing: 'front', mirror: true });

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Flip camera' }).props.onPress();
    });
    expect(cameraView.props).toMatchObject({ facing: 'back', mirror: false });
    act(() => tree.unmount());
  });

  it('uses a clean brand fallback when no user handle is set', () => {
    const tree = mountSelfie(jest.fn(), '');
    expect(textOf(tree)).toContain('REPLOOP MEMBER');
    act(() => tree.unmount());
  });

  it('calls onClose from the close camera control', () => {
    const onClose = jest.fn();
    const tree = mountSelfie(onClose);
    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Close selfie camera' }).props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('captures the branded preview for saving and sharing', async () => {
    jest.mocked(captureRef).mockResolvedValue('file://branded-selfie.jpg');
    jest.mocked(MediaLibrary.requestPermissionsAsync).mockResolvedValue({
      canAskAgain: true,
      expires: 'never',
      granted: true,
      status: PermissionStatus.GRANTED,
      accessPrivileges: 'all',
    });
    jest.mocked(MediaLibrary.saveToLibraryAsync).mockResolvedValue();
    jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
    jest.mocked(Sharing.shareAsync).mockResolvedValue();

    const tree = mountSelfie();
    act(() => {
      tree.root.findByProps({ testID: 'mock-camera-view' }).props.onCameraReady();
    });
    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Take workout selfie' }).props.onPress();
    });
    expect(mockTakePictureAsync).toHaveBeenCalledWith({
      quality: 0.95,
      exif: false,
      skipProcessing: false,
      imageType: 'jpg',
    });
    act(() => {
      tree.root.findByType(Image).props.onLoadEnd();
    });
    const composite = tree.root.findByType(ViewShot);
    const capturedStats = composite.findByProps({ testID: 'selfie-stats-header' });
    const capturedBranding = composite.findByProps({ testID: 'selfie-branding-footer' });
    expect(capturedStats).toBeTruthy();
    expect(capturedBranding).toBeTruthy();
    const capturedStatsText = capturedStats.findAllByType(Text)
      .map((node) => String(node.props.children))
      .join(' ');
    expect(capturedStatsText.indexOf('DURATION')).toBeLessThan(capturedStatsText.indexOf('VOLUME'));
    expect(capturedStatsText.indexOf('VOLUME')).toBeLessThan(capturedStatsText.indexOf('SETS'));
    expect(capturedBranding.findAllByType(Text).map((node) => String(node.props.children)).join(' '))
      .toContain('@alexmorgan');
    expect(composite.findAllByProps({ testID: 'selfie-controls' })).toHaveLength(0);
    expect(StyleSheet.flatten(tree.root.findByType(Image).props.style).filter).toBeUndefined();

    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Save selfie to gallery' }).props.onPress();
    });
    expect(MediaLibrary.saveToLibraryAsync).toHaveBeenCalledWith('file://branded-selfie.jpg');

    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Share selfie' }).props.onPress();
    });
    expect(tree.root.findByProps({ accessibilityLabel: 'Share selfie' }).props.accessibilityHint)
      .toContain('Instagram');
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file://branded-selfie.jpg',
      expect.objectContaining({ mimeType: 'image/jpeg' }),
    );
    act(() => tree.unmount());
  });
});
