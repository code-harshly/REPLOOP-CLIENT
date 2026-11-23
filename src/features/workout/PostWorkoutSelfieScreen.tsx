import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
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

type SelfieFilter = {
  id: string;
  label: string;
  tint: string;
};

const SELFIE_FILTERS: SelfieFilter[] = [
  { id: 'natural', label: 'Natural', tint: 'transparent' },
  { id: 'contrast', label: 'Gym Contrast', tint: 'rgba(2, 8, 12, 0.18)' },
  { id: 'cyan', label: 'Neon Cyan', tint: 'rgba(0, 180, 212, 0.14)' },
  { id: 'warm', label: 'Warm', tint: 'rgba(255, 154, 80, 0.1)' },
];

type OverlayPlacement = 'top-left' | 'bottom-bar';

interface PostWorkoutSelfieScreenProps {
  visible: boolean;
  sessionName: string;
  totalVolume: string;
  totalSets: string;
  duration: string;
  onClose: () => void;
}

export const PostWorkoutSelfieScreen: React.FC<PostWorkoutSelfieScreenProps> = ({
  visible,
  sessionName,
  totalVolume,
  totalSets,
  duration,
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
  const [selectedFilter, setSelectedFilter] = useState(SELFIE_FILTERS[0]);
  const [placement, setPlacement] = useState<OverlayPlacement>('top-left');
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setCameraReady(false);
      setCameraError(null);
      setCapturedUri(null);
      setPreviewReady(false);
      setSelectedFilter(SELFIE_FILTERS[0]);
      setPlacement('top-left');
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
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.95 });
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
      const permissionResult = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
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

  const activeTint = selectedFilter.tint;
  const hudStyle =
    placement === 'top-left'
      ? { top: insets.top + 76, left: 18, right: 18 }
      : { bottom: insets.bottom + 280, left: 18, right: 18 };

  const hud = (
    <View
      pointerEvents="none"
      style={[
        {
          position: 'absolute' as const,
          padding: 14,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: 'rgba(0,180,212,0.64)',
          backgroundColor: 'rgba(3,10,14,0.78)',
        },
        hudStyle,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <InfinityIcon size={20} color="#00B4D8" strokeWidth={2.2} />
        <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 2 }}>
          REPLOOP
        </Text>
      </View>
      <Text
        numberOfLines={1}
        style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginTop: 10 }}
      >
        {sessionName}
      </Text>
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 10 }}>
        <HudStat label="VOLUME" value={totalVolume} />
        <HudStat label="SETS" value={totalSets} />
        <HudStat label="DURATION" value={duration} />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#05090B' }}>
      <StatusBar hidden />
      {capturedUri ? (
        <ViewShot ref={compositeRef} style={StyleSheetAbsoluteFill}>
          <View style={{ flex: 1 }}>
            <Image
              source={{ uri: capturedUri }}
              resizeMode="cover"
              style={{ ...StyleSheetAbsoluteFill }}
              onLoadEnd={() => setPreviewReady(true)}
            />
            {activeTint !== 'transparent' && (
              <View
                pointerEvents="none"
                style={{ ...StyleSheetAbsoluteFill, backgroundColor: activeTint }}
              />
            )}
            {hud}
          </View>
        </ViewShot>
      ) : permission?.granted ? (
        <View style={{ flex: 1 }}>
          <CameraView
            ref={cameraRef}
            style={{ flex: 1 }}
            facing={facing}
            flash={flash}
            onCameraReady={() => setCameraReady(true)}
            onMountError={(event) => {
              setCameraReady(false);
              setCameraError(event.message);
            }}
          />
          {activeTint !== 'transparent' && (
            <View
              pointerEvents="none"
              style={{ ...StyleSheetAbsoluteFill, backgroundColor: activeTint }}
            />
          )}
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
          <Camera size={40} color="#00B4D8" />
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
      )}

      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.5)', 'transparent', 'transparent', 'rgba(0,0,0,0.88)']}
        locations={[0, 0.22, 0.58, 1]}
        style={{ ...StyleSheetAbsoluteFill }}
      />

      <View
        style={{
          position: 'absolute',
          top: insets.top + 10,
          left: 18,
          right: 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <RoundControl label="Close selfie camera" onPress={onClose}>
          <X size={20} color="#FFFFFF" />
        </RoundControl>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!capturedUri && (
            <RoundControl
              label={flash === 'on' ? 'Turn flash off' : 'Turn flash on'}
              onPress={() => setFlash((value) => (value === 'on' ? 'off' : 'on'))}
            >
              {flash === 'on' ? <Zap size={19} color="#00B4D8" /> : <ZapOff size={19} color="#FFFFFF" />}
            </RoundControl>
          )}
          {!capturedUri && (
            <RoundControl
              label="Flip camera"
              onPress={() => setFacing((value) => (value === 'front' ? 'back' : 'front'))}
            >
              <FlipHorizontal size={19} color="#FFFFFF" />
            </RoundControl>
          )}
        </View>
      </View>

      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingBottom: Math.max(insets.bottom, 14),
          paddingTop: 18,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 10 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>
            HUD
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle workout stats overlay placement"
            onPress={() => setPlacement((value) => (value === 'top-left' ? 'bottom-bar' : 'top-left'))}
            style={{
              paddingVertical: 6,
              paddingHorizontal: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.38)',
              backgroundColor: 'rgba(5,9,11,0.68)',
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
              {placement === 'top-left' ? 'Top-left' : 'Bottom bar'}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 18, gap: 8 }}
        >
          {SELFIE_FILTERS.map((filter) => {
            const selected = filter.id === selectedFilter.id;
            return (
              <Pressable
                key={filter.id}
                accessibilityRole="button"
                accessibilityLabel={`Apply ${filter.label} filter`}
                accessibilityState={{ selected }}
                onPress={() => setSelectedFilter(filter)}
                style={{
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: selected ? '#00B4D8' : 'rgba(255,255,255,0.32)',
                  backgroundColor: selected ? 'rgba(0,180,212,0.22)' : 'rgba(5,9,11,0.7)',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: selected ? '800' : '600' }}>
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {capturedUri ? (
          <View style={{ paddingHorizontal: 18, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save selfie to gallery"
                disabled={isBusy || !previewReady}
                onPress={saveToGallery}
                style={[primaryActionStyle, { flex: 1, opacity: isBusy || !previewReady ? 0.6 : 1 }]}
              >
                {isBusy ? <ActivityIndicator color="#001014" /> : <Check size={18} color="#001014" />}
                <Text style={primaryActionTextStyle}>Save to Gallery</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share selfie"
                disabled={isBusy || !previewReady}
                onPress={shareSelfie}
                style={{
                  flex: 1,
                  height: 50,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#00B4D8',
                  backgroundColor: 'rgba(5,9,11,0.78)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  opacity: isBusy || !previewReady ? 0.6 : 1,
                }}
              >
                <Share2 size={18} color="#00B4D8" />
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
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take workout selfie"
              disabled={isBusy || !cameraReady || !permission?.granted}
              onPress={takePhoto}
              style={{
                width: 70,
                height: 70,
                borderRadius: 35,
                borderWidth: 3,
                borderColor: '#00B4D8',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.95)',
                opacity: !cameraReady || isBusy ? 0.58 : 1,
              }}
            >
              {isBusy ? <ActivityIndicator color="#001014" /> : <Camera size={27} color="#001014" />}
            </Pressable>
            <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
              {cameraError ?? (cameraReady ? 'Tap to capture' : 'Starting camera…')}
            </Text>
          </View>
        )}
      </View>

      {notice ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: insets.bottom + (capturedUri ? 178 : 130),
            alignSelf: 'center',
            maxWidth: '90%',
            paddingHorizontal: 16,
            paddingVertical: 11,
            borderRadius: 16,
            backgroundColor: 'rgba(13,17,20,0.95)',
            borderWidth: 1,
            borderColor: 'rgba(0,180,212,0.55)',
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
            {notice}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const HudStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={{ flex: 1, gap: 3 }}>
    <Text style={{ color: '#9AA9AF', fontSize: 8, fontWeight: '800', letterSpacing: 0.8 }}>
      {label}
    </Text>
    <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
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
      width: 42,
      height: 42,
      borderRadius: 21,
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
  backgroundColor: '#00B4D8',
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
