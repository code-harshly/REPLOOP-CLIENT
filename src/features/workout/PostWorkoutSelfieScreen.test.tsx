import React from 'react';
import { Image, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PermissionStatus } from 'expo-modules-core';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { PostWorkoutSelfieScreen } from './PostWorkoutSelfieScreen';

jest.mock('expo-camera', () => {
  const ReactModule = require('react');
  const { View: NativeView } = require('react-native');
  return {
    CameraView: ReactModule.forwardRef(
      (props: { onCameraReady?: () => void }, ref: React.Ref<unknown>) => {
        ReactModule.useImperativeHandle(ref, () => ({
          takePictureAsync: jest.fn().mockResolvedValue({ uri: 'file://raw-selfie.jpg' }),
        }));
        return ReactModule.createElement(NativeView, {
          testID: 'mock-camera-view',
          onCameraReady: props.onCameraReady,
        });
      },
    ),
    useCameraPermissions: () => [{ granted: true }, jest.fn(), jest.fn()],
  };
});

jest.mock('expo-media-library', () => ({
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

function mountSelfie(onClose: () => void = jest.fn()) {
  let tree: ReturnType<typeof create> | undefined;
  act(() => {
    tree = create(
      <SafeAreaProvider initialMetrics={METRICS}>
        <PostWorkoutSelfieScreen
          visible
          sessionName="Full Body Preview"
          totalVolume="2,600 kg"
          totalSets="3 sets"
          duration="53m"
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
  it('shows the workout HUD and stats and allows changing filters and placement', () => {
    const tree = mountSelfie();
    const text = textOf(tree);
    expect(text).toContain('REPLOOP');
    expect(text).toContain('Full Body Preview');
    expect(text).toContain('2,600 kg');
    expect(text).toContain('3 sets');
    expect(text).toContain('53m');

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Apply Neon Cyan filter' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Apply Neon Cyan filter' }).props.accessibilityState.selected,
    ).toBe(true);

    act(() => {
      tree.root.findByProps({ accessibilityLabel: 'Toggle workout stats overlay placement' }).props.onPress();
    });
    expect(textOf(tree)).toContain('Bottom bar');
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
    act(() => {
      tree.root.findByType(Image).props.onLoadEnd();
    });

    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Save selfie to gallery' }).props.onPress();
    });
    expect(MediaLibrary.saveToLibraryAsync).toHaveBeenCalledWith('file://branded-selfie.jpg');

    await act(async () => {
      await tree.root.findByProps({ accessibilityLabel: 'Share selfie' }).props.onPress();
    });
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file://branded-selfie.jpg',
      expect.objectContaining({ mimeType: 'image/jpeg' }),
    );
    act(() => tree.unmount());
  });
});
