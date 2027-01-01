import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GoogleGlyph, MailGlyph } from './InlineGlyphs';

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

interface AuthActionGroupProps {
  context: 'save' | 'returning';
  onGooglePress?: () => void;
  onEmailPress?: () => void;
  secondaryFooterLabel?: string;
  onSecondaryFooterPress?: () => void;
}

export function AuthActionGroup({
  context,
  onGooglePress,
  onEmailPress,
  secondaryFooterLabel,
  onSecondaryFooterPress,
}: AuthActionGroupProps) {
  return (
    <View style={styles.root}>
      <View style={styles.buttonStack}>
        <Pressable
          onPress={onGooglePress}
          accessibilityRole="button"
          accessibilityLabel={context === 'save' ? 'Sign up with Google' : 'Login with Google'}
          android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: false }}
          style={({ pressed, hovered }) => [
            styles.googleButton,
            hovered && styles.googleButtonHovered,
            pressed && styles.buttonPressed,
          ]}
        >
          <GoogleGlyph size={18} />
          <Text style={styles.googleButtonText} maxFontSizeMultiplier={1.2}>
            {context === 'save' ? 'Sign up with Google' : 'Login with Google'}
          </Text>
        </Pressable>

        <Pressable
          onPress={onEmailPress}
          accessibilityRole="button"
          accessibilityLabel={
            context === 'save' ? 'Continue with email' : 'Login with email'
          }
          android_ripple={{ color: 'rgba(255,255,255,0.18)', borderless: false }}
          style={({ pressed, hovered }) => [
            styles.emailButton,
            hovered && styles.emailButtonHovered,
            pressed && styles.emailButtonPressed,
          ]}
        >
          <MailGlyph size={18} color="#FFFFFF" />
          <Text style={styles.emailButtonText} maxFontSizeMultiplier={1.2}>
            {context === 'save' ? 'Continue with email' : 'Login with email'}
          </Text>
        </Pressable>
      </View>

      {secondaryFooterLabel && onSecondaryFooterPress ? (
        <Pressable
          onPress={onSecondaryFooterPress}
          accessibilityRole="button"
          accessibilityLabel={secondaryFooterLabel}
          hitSlop={8}
          style={({ pressed }) => [
            styles.textLinkBtn,
            pressed && styles.textLinkPressed,
          ]}
        >
          <Text style={styles.textLinkLabel} maxFontSizeMultiplier={1.2}>
            {secondaryFooterLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    gap: 10,
  },
  buttonStack: {
    width: '100%',
    gap: 10,
  },
  googleButton: {
    width: '100%',
    height: 54,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleButtonHovered: {
    opacity: 0.93,
  },
  googleButtonText: {
    fontFamily: FONT_FAMILY,
    fontSize: 15.5,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: '#0A0A0A',
    includeFontPadding: false,
  },
  emailButton: {
    width: '100%',
    height: 54,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emailButtonHovered: {
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  emailButtonPressed: {
    transform: [{ scale: 0.985 }],
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  emailButtonText: {
    fontFamily: FONT_FAMILY,
    fontSize: 15.5,
    fontWeight: '500',
    letterSpacing: -0.16,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  buttonPressed: {
    transform: [{ scale: 0.985 }],
    opacity: 0.9,
  },
  textLinkBtn: {
    alignSelf: 'center',
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textLinkPressed: {
    opacity: 0.65,
  },
  textLinkLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.5)',
    includeFontPadding: false,
  },
});
