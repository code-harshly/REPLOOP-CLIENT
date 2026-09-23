import React from 'react';
import {
  View as RNView,
  Text as RNText,
  Pressable as RNPressable,
  TextInput as RNTextInput,
  Image as RNImage,
  ScrollView as RNScrollView,
  StyleProp,
  ViewStyle,
  TextStyle,
  ImageStyle,
} from 'react-native';

export type HTMLTagProps = {
  children?: React.ReactNode;
  style?: any;
  className?: string;
  onClick?: (e?: any) => void;
  onPress?: (e?: any) => void;
  id?: string;
  key?: any;
  title?: string;
  disabled?: boolean;
  type?: string;
  value?: any;
  onChange?: any;
  placeholder?: string;
  src?: string;
  alt?: string;
  numberOfLines?: number;
  autoCapitalize?: any;
  keyboardType?: any;
  maxLength?: number;
  rows?: number;
  referrerPolicy?: string;
};

// Global Div proxy -> RN View
export const div: React.FC<HTMLTagProps> = ({
  children,
  style,
  onClick,
  onPress,
  ...rest
}) => {
  const handler = onClick || onPress;
  if (handler) {
    return (
      <RNPressable
        onPress={handler}
        style={({ pressed }) => [style, pressed && { opacity: 0.85 }]}
      >
        {children}
      </RNPressable>
    );
  }
  return <RNView style={style}>{children}</RNView>;
};

// Global P proxy -> RN Text
export const p: React.FC<HTMLTagProps> = ({ children, style, onClick, onPress }) => {
  const handler = onClick || onPress;
  return (
    <RNText
      onPress={handler}
      style={[{ fontSize: 13, lineHeight: 18 }, style]}
    >
      {children}
    </RNText>
  );
};

// Global Span proxy -> RN Text
export const span: React.FC<HTMLTagProps> = ({ children, style, onClick, onPress }) => {
  const handler = onClick || onPress;
  return (
    <RNText onPress={handler} style={style}>
      {children}
    </RNText>
  );
};

// Global H1 proxy -> RN Text
export const h1: React.FC<HTMLTagProps> = ({ children, style }) => (
  <RNText style={[{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }, style]}>
    {children}
  </RNText>
);

// Global H2 proxy -> RN Text
export const h2: React.FC<HTMLTagProps> = ({ children, style }) => (
  <RNText style={[{ fontSize: 18, fontWeight: '700' }, style]}>
    {children}
  </RNText>
);

// Global H3 proxy -> RN Text
export const h3: React.FC<HTMLTagProps> = ({ children, style }) => (
  <RNText style={[{ fontSize: 15, fontWeight: '600' }, style]}>
    {children}
  </RNText>
);

// Global Button proxy -> RN Pressable
export const button: React.FC<HTMLTagProps> = ({
  children,
  style,
  onClick,
  onPress,
  disabled,
}) => {
  const handler = onClick || onPress;
  return (
    <RNPressable
      disabled={disabled}
      onPress={handler}
      style={({ pressed }) => [
        { opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {typeof children === 'string' ? (
        <RNText style={{ fontSize: 13, fontWeight: '600', textAlign: 'center' }}>
          {children}
        </RNText>
      ) : (
        children
      )}
    </RNPressable>
  );
};

// Global Input proxy -> RN TextInput
export const input: React.FC<HTMLTagProps> = ({
  value,
  onChange,
  placeholder,
  style,
  type,
  disabled,
}) => {
  const handleChangeText = (text: string) => {
    if (!onChange) return;
    if (typeof onChange === 'function') {
      onChange({ target: { value: text } });
    }
  };

  return (
    <RNTextInput
      value={value !== undefined ? String(value) : ''}
      onChangeText={handleChangeText}
      placeholder={placeholder}
      editable={!disabled}
      keyboardType={type === 'number' ? 'numeric' : 'default'}
      style={[{ paddingHorizontal: 10, paddingVertical: 6, fontSize: 13 }, style]}
    />
  );
};

// Global Img proxy -> RN Image
export const img: React.FC<HTMLTagProps> = ({ src, style, alt }) => {
  if (!src) return null;
  return (
    <RNImage
      source={{ uri: src }}
      accessibilityLabel={alt}
      style={[{ width: '100%', height: '100%' }, style]}
      resizeMode="cover"
    />
  );
};

// Global Strong proxy -> RN Text (bold)
export const strong: React.FC<HTMLTagProps> = ({ children, style }) => (
  <RNText style={[{ fontWeight: '700' }, style]}>{children}</RNText>
);

// Global Label proxy -> RN Text
export const label: React.FC<HTMLTagProps> = ({ children, style }) => (
  <RNText style={[{ fontSize: 12, fontWeight: '600' }, style]}>{children}</RNText>
);

// Global Svg fallback for Native
export const svg: React.FC<any> = ({ children, width = 24, height = 24, style }) => {
  return (
    <RNView
      style={[
        {
          width: Number(width) || 24,
          height: Number(height) || 24,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      {children}
    </RNView>
  );
};

export const path: React.FC<any> = () => null;
export const circle: React.FC<any> = () => null;
export const rect: React.FC<any> = () => null;
export const line: React.FC<any> = () => null;
