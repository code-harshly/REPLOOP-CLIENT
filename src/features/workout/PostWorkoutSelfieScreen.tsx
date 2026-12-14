import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  Platform,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import ViewShot, { captureRef, type ViewShotRef } from 'react-native-view-shot';
import {
  Camera,
  Check,
  ChevronLeft,
  FlipHorizontal,
  Infinity as InfinityIcon,
  Share2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function shouldRequestGalleryPermission(platformOS: string, platformVersion: number): boolean {
  return platformOS !== 'android' || platformVersion < 33;
}

interface PostWorkoutSelfieScreenProps {
  visible: boolean;
  totalVolume: string;
  totalSets: string;
  duration: string;
  userHandle?: string;
  onClose: () => void;
}

export const PostWorkoutSelfieScreen: React.FC<PostWorkoutSelfieScreenProps> = ({
  visible,
  totalVolume,
  totalSets,
  duration,
  userHandle,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const compositeRef = useRef<ViewShotRef>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [previewReady, setPreviewReady] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setCameraReady(false);
      setCameraError(null);
      setCapturedUri(null);
      setPreviewReady(false);
      setNotice(null);
    }
  }, [visible]);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const showNotice = (message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2600);
  };

  const requestCamera = async () => {
    try {
      const response = await requestPermission();
      if (!response.granted) {
        showNotice('Camera access is needed to take a workout selfie.');
      }
    } catch (error) {
      console.error('Unable to request camera permission.', error);
      showNotice('Camera permission could not be requested.');
    }
  };

  const openSystemSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (error) {
      console.error('Unable to open app settings.', error);
      showNotice('Open REPLOOP settings to update permissions.');
    }
  };

  const takePhoto = async () => {
    if (!cameraRef.current || !cameraReady || isBusy) {
      showNotice('The camera is still getting ready.');
      return;
    }
    setIsBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.95,
        exif: false,
        skipProcessing: false,
        imageType: 'jpg',
      });
      if (!photo?.uri) {
        throw new Error('The camera did not return a photo.');
      }
      setPreviewReady(false);
      setCapturedUri(photo.uri);
    } catch (error) {
      console.error('Unable to capture post-workout selfie.', error);
      showNotice('Could not take the photo. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const captureComposite = () => {
    if (!compositeRef.current || !previewReady) {
      throw new Error('The selfie preview is not ready to capture.');
    }
    return captureRef(compositeRef.current, {
      format: 'jpg',
      quality: 0.95,
      result: 'tmpfile',
    });
  };

  const saveToGallery = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (shouldRequestGalleryPermission(Platform.OS, Number(Platform.Version))) {
        const permissionResult = await MediaLibrary.requestPermissionsAsync(
          true,
          Platform.OS === 'android' ? [] : ['photo'],
        );
        if (!permissionResult.granted) {
          if (!permissionResult.canAskAgain) {
            Alert.alert(
              'Photo access required',
              'Allow REPLOOP to add the branded selfie to your gallery.',
              [
                { text: 'Not now', style: 'cancel' },
                { text: 'Open Settings', onPress: () => void openSystemSettings() },
              ],
            );
          } else {
            showNotice('Allow photo access to save your selfie to the gallery.');
          }
          return;
        }
      }
      const uri = await captureComposite();
      await MediaLibrary.saveToLibraryAsync(uri);
      showNotice('Saved to your gallery.');
    } catch (error) {
      console.error('Unable to save post-workout selfie.', error);
      showNotice('Could not save the selfie. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const shareSelfie = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        showNotice('Sharing is not available on this device.');
        return;
      }
      const uri = await captureComposite();
      await Sharing.shareAsync(uri, {
        mimeType: 'image/jpeg',
        dialogTitle: 'Share your REPLOOP workout',
        UTI: 'public.jpeg',
      });
    } catch (error) {
      console.error('Unable to share post-workout selfie.', error);
      showNotice('Could not share the selfie. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const displayHandle = userHandle?.trim()
    ? `@${userHandle.trim().replace(/^@/, '').replace(/\s+/g, '').toLowerCase()}`
    : 'REPLOOP MEMBER';
  const captureControlBottom = Math.max(insets.bottom, 14) + 12;
  const captureControlHeight = 82 + 8 + 18;

  const hud = (
    <View
      testID="selfie-captured-overlay"
      pointerEvents="none"
      style={{
        ...StyleSheetAbsoluteFill,
        paddingHorizontal: 16,
        paddingTop: insets.top + 66,
        paddingBottom: capturedUri
          ? Math.max(insets.bottom, 14) + 12
          : captureControlBottom + captureControlHeight + 12,
        justifyContent: 'space-between',
      }}
    >
      <View
        testID="selfie-stats-header"
        style={{
          paddingHorizontal: 6,
          paddingVertical: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <HudStat label="DURATION" value={duration} />
          <View style={{ width: 1.5, height: 36, backgroundColor: 'rgba(255,255,255,0.5)' }} />
          <HudStat label="VOLUME" value={totalVolume} />
          <View style={{ width: 1.5, height: 36, backgroundColor: 'rgba(255,255,255,0.5)' }} />
          <HudStat label="SETS" value={totalSets} />
        </View>
      </View>

      <View
        testID="selfie-branding-footer"
        style={{
          minHeight: 56,
          paddingHorizontal: 8,
          paddingVertical: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <InfinityIcon size={28} color="#FFFFFF" strokeWidth={2.2} />
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: 16,
              fontWeight: '900',
              letterSpacing: 1.8,
              textShadowColor: 'rgba(0,0,0,0.9)',
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 3,
            }}
          >
            REPLOOP
          </Text>
        </View>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={{
            flexShrink: 1,
            color: '#FFFFFF',
            fontSize: 14,
            fontWeight: '800',
            textAlign: 'right',
            textShadowColor: 'rgba(0,0,0,0.9)',
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 3,
          }}
        >
          {displayHandle}
        </Text>
      </View>
    </View>
  );

  const photoContent = capturedUri ? (
    <ViewShot ref={compositeRef} style={StyleSheetAbsoluteFill}>
      <View style={{ flex: 1 }}>
        <Image
          source={{ uri: capturedUri }}
          resizeMode="cover"
          style={StyleSheetAbsoluteFill}
          onLoadEnd={() => setPreviewReady(true)}
        />
        {hud}
      </View>
    </ViewShot>
  ) : permission?.granted ? (
    <View style={StyleSheetAbsoluteFill}>
      <CameraView
        ref={cameraRef}
        style={StyleSheetAbsoluteFill}
        facing={facing}
        flash={flash}
        mirror={facing === 'front'}
        onCameraReady={() => setCameraReady(true)}
        onMountError={(event) => {
          setCameraReady(false);
          setCameraError(event.message);
        }}
      />
      {hud}
    </View>
  ) : (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        gap: 14,
      }}
    >
      <Camera size={48} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800', textAlign: 'center' }}>
        Camera access needed
      </Text>
      <Text style={{ color: '#B7C2C7', fontSize: 14, lineHeight: 21, textAlign: 'center' }}>
        REPLOOP uses your camera to create a branded post-workout selfie.
      </Text>
      {cameraError ? (
        <Text style={{ color: '#FCA5A5', fontSize: 12, textAlign: 'center' }}>
          {cameraError}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={
          permission?.granted === false && !permission.canAskAgain
            ? openSystemSettings
            : requestCamera
        }
        style={primaryActionStyle}
      >
        <Text style={primaryActionTextStyle}>
          {permission?.granted === false && !permission.canAskAgain ? 'Open Settings' : 'Enable camera'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#05090B' }}>
      <StatusBar
        hidden={Platform.OS !== 'android'}
        style="light"
      />
      <View testID="selfie-frame" style={{ flex: 1, position: 'relative' }}>
        {photoContent}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0.5)', 'transparent', 'transparent', 'rgba(0,0,0,0.88)']}
          locations={[0, 0.22, 0.58, 1]}
          style={StyleSheetAbsoluteFill}
        />
        <View
          testID="selfie-top-controls"
          style={{
            position: 'absolute',
            top: insets.top,
            left: 16,
            right: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <RoundControl label="Close selfie camera" onPress={onClose}>
            <X size={24} color="#FFFFFF" />
          </RoundControl>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {!capturedUri && (
              <RoundControl
                label={flash === 'on' ? 'Turn flash off' : 'Turn flash on'}
                onPress={() => setFlash((value) => (value === 'on' ? 'off' : 'on'))}
              >
                {flash === 'on' ? <Zap size={23} color="#FFFFFF" /> : <ZapOff size={23} color="#FFFFFF" />}
              </RoundControl>
            )}
            {!capturedUri && (
              <RoundControl
                label="Flip camera"
                onPress={() => setFacing((value) => (value === 'front' ? 'back' : 'front'))}
              >
                <FlipHorizontal size={23} color="#FFFFFF" />
              </RoundControl>
            )}
          </View>
        </View>
        {!capturedUri && permission?.granted && (
          <View
            testID="selfie-capture-control"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: captureControlBottom,
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take workout selfie"
              disabled={isBusy || !cameraReady}
              onPress={takePhoto}
              style={{
                width: 82,
                height: 82,
                borderRadius: 41,
                borderWidth: 3,
                borderColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#FFFFFF',
              }}
            >
              {isBusy ? (
                <ActivityIndicator color="#001014" />
              ) : (
                <Camera size={33} color="#001014" />
              )}
            </Pressable>
            <Text
              style={{
                color: '#FFFFFF',
                fontSize: 13,
                fontWeight: '700',
                textShadowColor: 'rgba(0,0,0,0.9)',
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 3,
              }}
            >
              {cameraError ?? (cameraReady ? 'Tap to capture' : 'Starting camera…')}
            </Text>
          </View>
        )}
      </View>

      <View
        testID="selfie-controls"
        style={{
          paddingTop: capturedUri || notice ? 12 : 0,
          paddingBottom: capturedUri || notice ? Math.max(insets.bottom, 14) : 0,
          gap: 12,
          backgroundColor: 'transparent',
        }}
      >
        {notice ? (
          <View
            style={{
              marginHorizontal: 18,
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: 14,
              backgroundColor: 'rgba(13,17,20,0.95)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.55)',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
              {notice}
            </Text>
          </View>
        ) : null}
        {capturedUri ? (
          <View style={{ paddingHorizontal: 18, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save selfie to gallery"
                disabled={isBusy || !previewReady}
                onPress={saveToGallery}
                style={[
                  primaryActionStyle,
                  { flex: 1, opacity: isBusy || !previewReady ? 0.6 : 1 },
                ]}
              >
                {isBusy ? <ActivityIndicator color="#001014" /> : <Check size={18} color="#001014" />}
                <Text style={primaryActionTextStyle}>Save to Gallery</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share selfie"
                accessibilityHint="Opens the system share sheet, where Instagram and other installed social apps may be available."
                disabled={isBusy || !previewReady}
                onPress={shareSelfie}
                style={{
                  flex: 1,
                  height: 50,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#FFFFFF',
                  backgroundColor: 'rgba(5,9,11,0.78)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  opacity: isBusy || !previewReady ? 0.6 : 1,
                }}
              >
                <Share2 size={18} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>Share</Text>
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retake selfie"
              disabled={isBusy}
              onPress={() => {
                setCapturedUri(null);
                setPreviewReady(false);
                setCameraReady(false);
              }}
              style={{
                height: 46,
                borderRadius: 14,
                backgroundColor: 'rgba(255,255,255,0.14)',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
              }}
            >
              <ChevronLeft size={17} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>Retake</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const HudStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 5, paddingHorizontal: 5 }}>
    <Text
      numberOfLines={1}
      style={{
        color: '#C4D0D5',
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 1,
        textShadowColor: 'rgba(0,0,0,0.95)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
      }}
    >
      {label}
    </Text>
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
      style={{
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '900',
        textShadowColor: 'rgba(0,0,0,0.95)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
      }}
    >
      {value}
    </Text>
  </View>
);

const RoundControl: React.FC<{
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}> = ({ label, onPress, children }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    style={{
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.28)',
      backgroundColor: 'rgba(5,9,11,0.62)',
    }}
  >
    {children}
  </Pressable>
);

const primaryActionStyle = {
  height: 50,
  borderRadius: 16,
  backgroundColor: '#FFFFFF',
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  gap: 7,
};

const primaryActionTextStyle = {
  color: '#001014',
  fontSize: 14,
  fontWeight: '800' as const,
};

const StyleSheetAbsoluteFill = {
  position: 'absolute' as const,
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};
