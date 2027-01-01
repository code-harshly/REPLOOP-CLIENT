import { Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const BRAND_LOGO_SOURCE = require('../../../../assets/splash.png');

interface BrandLogoProps {
  size: number;
  variant?: 'hero' | 'inline' | 'watermark';
  style?: StyleProp<ViewStyle>;
}

/**
 * Renders the REPLOOP infinity mark across web and native mobile.
 * When bundling natively with Metro (iOS/Android), swap `source` to
 * `require('../../assets/reploop-logo.jpeg')`.
 */
export function BrandLogo({
  size,
  variant = 'hero',
  style,
}: BrandLogoProps) {
  if (variant === 'inline') {
    const height = Math.round(size * 0.62);
    return (
      <View
        style={[
          styles.inlineWrap,
          { width: size, height },
          style,
        ]}
        accessibilityLabel="REPLOOP logo"
      >
        <Image
          source={BRAND_LOGO_SOURCE}
          resizeMode="contain"
          style={[
            styles.imageBase,
            styles.inlineImage,
            { width: size, height: size },
          ]}
        />
      </View>
    );
  }

  if (variant === 'watermark') {
    return (
      <View
        pointerEvents="none"
        aria-hidden={true}
        style={[
          styles.watermarkWrap,
          style,
        ]}
      >
        <Image
          source={BRAND_LOGO_SOURCE}
          resizeMode="contain"
          style={[
            styles.imageBase,
            styles.watermarkImage,
            { width: size, height: size },
          ]}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.heroWrap,
        { width: size, height: size },
        style,
      ]}
      accessibilityLabel="REPLOOP logo"
    >
      <Image
        source={BRAND_LOGO_SOURCE}
        resizeMode="contain"
        style={[
          styles.imageBase,
          styles.heroImage,
          { width: size, height: size },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  imageBase: {
    ...Platform.select({
      web: {
        mixBlendMode: 'screen',
      },
      default: {},
    }),
  },
  inlineWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  inlineImage: {
    opacity: 0.92,
  },
  heroWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImage: {
    opacity: 0.96,
  },
  watermarkWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkImage: {
    opacity: 0.055,
  },
});
