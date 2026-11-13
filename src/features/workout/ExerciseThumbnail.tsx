import React from 'react';
import { Image } from 'expo-image';
import { View, StyleSheet, ImageStyle, StyleProp, ViewStyle } from 'react-native';
import Svg, { Line, Rect, Circle, Path } from 'react-native-svg';
import { useTheme } from '../../theme/tokens';
import type { Exercise } from '../../types';

interface ExerciseThumbnailProps {
  name: string;
  images?: Exercise['images'];
  size?: number;
  contentFit?: 'contain' | 'cover';
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
}

const REPDB_IMAGE_BASE = 'https://exercise-dataset.com/';

/** Uses the RepDB illustration when available, with the pictogram as fallback. */
export const ExerciseThumbnail = React.memo(({ name, images, size = 40, contentFit = 'contain', style, imageStyle }: ExerciseThumbnailProps) => {
  const { tokens } = useTheme();
  const [imageFailed, setImageFailed] = React.useState(false);
  const imagePath = images?.main ?? images?.start ?? images?.peak;
  const imageUri = imagePath
    ? `${REPDB_IMAGE_BASE}${imagePath.replace(/^\/+/, '')}`
    : null;

  React.useEffect(() => {
    setImageFailed(false);
  }, [imageUri]);

  if (imageUri && !imageFailed) {
    return (
      <Image
        source={{ uri: imageUri }}
        cachePolicy="disk"
        contentFit={contentFit}
        style={[
          styles.image,
          { width: size, height: size },
          imageStyle,
        ]}
        onError={() => setImageFailed(true)}
        accessibilityLabel={`${name} exercise illustration`}
      />
    );
  }

  const lower = name.toLowerCase();

  const containerStyle = [
    styles.container,
    {
      width: size,
      height: size,
      backgroundColor: tokens.surfaceElevated,
    },
    style,
  ];

  const iconColor = tokens.textPrimary;
  const accentColor = tokens.accent;

  // Bench Press
  if (lower.includes('bench') || lower.includes('chest press')) {
    return (
      <View style={containerStyle}>
        <Svg viewBox="0 0 48 48" width="100%" height="100%">
          <Line x1="8" y1="34" x2="40" y2="34" stroke={iconColor} strokeWidth="3" strokeLinecap="round" />
          <Line x1="12" y1="34" x2="12" y2="42" stroke={iconColor} strokeWidth="2" strokeLinecap="round" />
          <Line x1="36" y1="34" x2="36" y2="42" stroke={iconColor} strokeWidth="2" strokeLinecap="round" />
          <Line x1="6" y1="18" x2="42" y2="18" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          <Rect x="10" y="14" width="3" height="8" rx="1" fill={accentColor} />
          <Rect x="35" y="14" width="3" height="8" rx="1" fill={accentColor} />
          <Line x1="16" y1="20" x2="16" y2="34" stroke={iconColor} strokeWidth="2" strokeLinecap="round" />
          <Line x1="32" y1="20" x2="32" y2="34" stroke={iconColor} strokeWidth="2" strokeLinecap="round" />
          <Circle cx="18" cy="27" r="3" fill={iconColor} />
          <Path d="M21 28 L30 28" stroke={iconColor} strokeWidth="3.5" strokeLinecap="round" />
          <Path d="M24 28 L24 21" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" />
          <Path d="M28 28 L28 21" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" />
        </Svg>
      </View>
    );
  }

  // Chest Fly / Machine Fly / Pec Deck
  if (lower.includes('fly') || lower.includes('pec deck') || lower.includes('cable')) {
    return (
      <View style={containerStyle}>
        <Svg viewBox="0 0 48 48" width="100%" height="100%">
          <Rect x="18" y="10" width="12" height="30" rx="2" stroke={iconColor} strokeWidth="2" />
          <Line x1="12" y1="40" x2="36" y2="40" stroke={iconColor} strokeWidth="3" strokeLinecap="round" />
          <Path d="M12 20 Q16 28 20 28" stroke={accentColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <Path d="M36 20 Q32 28 28 28" stroke={accentColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <Circle cx="12" cy="19" r="2.5" fill={accentColor} />
          <Circle cx="36" cy="19" r="2.5" fill={accentColor} />
          <Rect x="21" y="27" width="6" height="3" rx="1" fill={iconColor} />
          <Circle cx="24" cy="20" r="3" fill={iconColor} />
        </Svg>
      </View>
    );
  }

  // Squat / Leg Press
  if (lower.includes('squat') || lower.includes('leg') || lower.includes('lunge')) {
    return (
      <View style={containerStyle}>
        <Svg viewBox="0 0 48 48" width="100%" height="100%">
          <Line x1="10" y1="8" x2="10" y2="42" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" />
          <Line x1="38" y1="8" x2="38" y2="42" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" />
          <Line x1="6" y1="16" x2="42" y2="16" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          <Rect x="8" y="13" width="3" height="6" rx="1" fill={accentColor} />
          <Rect x="37" y="13" width="3" height="6" rx="1" fill={accentColor} />
          <Circle cx="24" cy="16" r="3" fill={iconColor} />
          <Path d="M24 19 L24 28 L20 37" stroke={iconColor} strokeWidth="3" strokeLinecap="round" fill="none" />
          <Path d="M24 28 L28 37" stroke={iconColor} strokeWidth="3" strokeLinecap="round" fill="none" />
        </Svg>
      </View>
    );
  }

  // Deadlift / Back Row / Pull
  if (lower.includes('deadlift') || lower.includes('row') || lower.includes('pull')) {
    return (
      <View style={containerStyle}>
        <Svg viewBox="0 0 48 48" width="100%" height="100%">
          <Line x1="6" y1="36" x2="42" y2="36" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          <Circle cx="11" cy="36" r="5" fill={accentColor} />
          <Circle cx="37" cy="36" r="5" fill={accentColor} />
          <Circle cx="24" cy="18" r="3" fill={iconColor} />
          <Path d="M24 21 L24 30 L22 36" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <Path d="M24 23 L18 36" stroke={iconColor} strokeWidth="2" strokeLinecap="round" fill="none" />
          <Path d="M24 23 L30 36" stroke={iconColor} strokeWidth="2" strokeLinecap="round" fill="none" />
        </Svg>
      </View>
    );
  }

  // Shoulder / Press
  if (lower.includes('press') || lower.includes('shoulder') || lower.includes('overhead')) {
    return (
      <View style={containerStyle}>
        <Svg viewBox="0 0 48 48" width="100%" height="100%">
          <Line x1="8" y1="12" x2="40" y2="12" stroke={accentColor} strokeWidth="2.5" strokeLinecap="round" />
          <Rect x="10" y="9" width="3" height="6" rx="1" fill={accentColor} />
          <Rect x="35" y="9" width="3" height="6" rx="1" fill={accentColor} />
          <Circle cx="24" cy="22" r="3" fill={iconColor} />
          <Path d="M24 25 L24 35 L20 42" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <Path d="M24 35 L28 42" stroke={iconColor} strokeWidth="2.5" strokeLinecap="round" fill="none" />
          <Path d="M24 26 L17 14" stroke={iconColor} strokeWidth="2" strokeLinecap="round" fill="none" />
          <Path d="M24 26 L31 14" stroke={iconColor} strokeWidth="2" strokeLinecap="round" fill="none" />
        </Svg>
      </View>
    );
  }

  // Default Dumbbell / Equipment
  return (
    <View style={containerStyle}>
      <Svg viewBox="0 0 48 48" width="100%" height="100%">
        <Line x1="16" y1="24" x2="32" y2="24" stroke={accentColor} strokeWidth="3" strokeLinecap="round" />
        <Rect x="10" y="16" width="6" height="16" rx="2" fill={accentColor} />
        <Rect x="32" y="16" width="6" height="16" rx="2" fill={accentColor} />
        <Rect x="7" y="18" width="3" height="12" rx="1" stroke={accentColor} strokeWidth="2.5" />
        <Rect x="38" y="18" width="3" height="12" rx="1" stroke={accentColor} strokeWidth="2.5" />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  image: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    padding: 4,
  },
});
