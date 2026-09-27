import React from 'react';
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACING, BORDER_RADIUS, SHADOWS } from '../../theme/spacing';

export const Screen: React.FC<{
  children: React.ReactNode;
  hasFloatingNav?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
  safeTop?: boolean;
}> = ({ children, hasFloatingNav = true, style, className, safeTop = false }) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        {
          flex: 1,
          width: '100%',
          backgroundColor: tokens.bg,
          paddingTop: safeTop ? insets.top : 0,
        },
        style,
      ]}
    >
      <View style={{
        flex: 1,
        width: '100%',
        maxWidth: 512,
        alignSelf: 'center',
        paddingHorizontal: SPACING.screenPadding,
      }}>
        {children}
      </View>
    </View>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  action?: React.ReactNode;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
}> = ({ title, action, subtitle, style }) => {
  const { tokens } = useTheme();

  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, { color: tokens.textSecondary, marginTop: SPACING.xs }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? <View>{action}</View> : null}
    </View>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  onPress?: () => void;
  elevated?: boolean;
  border?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
  id?: string;
}> = ({ children, onPress, elevated = false, border = true, compact = false, style, className }) => {
  const { tokens } = useTheme();

  const cardStyle: ViewStyle = {
    backgroundColor: elevated ? tokens.surfaceElevated : tokens.surface,
    borderColor: border ? tokens.border : 'transparent',
    borderWidth: border ? 1 : 0,
    borderRadius: BORDER_RADIUS.lg,           // 16px — consistent everywhere
    padding: compact ? SPACING.md : SPACING.cardPadding,  // 12 compact / 16 standard
    // shadow removed
  };

  if (onPress) {
    return (
      <Pressable
        className={className}
        onPress={onPress}
        style={({ pressed }) => [cardStyle, { opacity: pressed ? 0.85 : 1 }, style]}
      >
        {children}
      </Pressable>
    );
  }

  return (
    <View className={className} style={[cardStyle, style]}>
      {children}
    </View>
  );
};

export const Button: React.FC<{
  children: React.ReactNode;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  className?: string;
  type?: string;
  textColor?: string;
}> = ({
  children,
  onPress,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  icon,
  style,
  textColor,
}) => {
  const { tokens } = useTheme();

  let bg = tokens.accent; // Now black (#000000)
  let color = tokens.onAccent; // White text
  let borderColor = 'transparent';

  if (variant === 'secondary') {
    bg = tokens.surface;
    color = tokens.textPrimary; // Black text on white
    borderColor = tokens.border; // Light gray border
  } else if (variant === 'ghost') {
    bg = 'transparent';
    color = tokens.textPrimary;
    borderColor = 'transparent';
  } else if (variant === 'destructive') {
    bg = tokens.destructive;
    color = '#FFFFFF';
    borderColor = 'transparent';
  }

  const height = size === 'sm' ? 36 : size === 'lg' ? 48 : 44;
  const paddingHorizontal = size === 'sm' ? SPACING.lg : size === 'lg' ? SPACING.xxl : SPACING.xl;
  const fontSize = size === 'sm' ? 12 : size === 'lg' ? 16 : 14;

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.button,
        {
          height,
          paddingHorizontal,
          backgroundColor: bg,
          borderColor,
          borderWidth: 1,
          width: fullWidth ? '100%' : undefined,
          opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {icon ? <View style={{ marginRight: 6 }}>{icon}</View> : null}
      <Text
        style={{
          color: textColor ?? color,
          fontSize,
          fontWeight: '600',
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
};

export const IconButton: React.FC<{
  icon: React.ReactNode;
  onPress?: () => void;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'ghost' | 'destructive';
  label: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
}> = ({
  icon,
  onPress,
  size = 'md',
  variant = 'ghost',
  label,
  disabled = false,
  style,
}) => {
  const { tokens } = useTheme();
  const dimension = size === 'sm' ? 32 : size === 'lg' ? 48 : 40;

  let bg = 'transparent';
  if (variant === 'default') {
    bg = tokens.surfaceElevated;
  }

  return (
    <Pressable
      accessibilityLabel={label}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.iconButton,
        {
          width: dimension,
          height: dimension,
          borderRadius: dimension / 2,
          backgroundColor: bg,
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {icon}
    </Pressable>
  );
};

export const Chip: React.FC<{
  label: string;
  selected?: boolean;
  onPress?: () => void;
  count?: number;
  className?: string;
}> = ({ label, selected = false, onPress, count }) => {
  const { tokens } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? tokens.accent : tokens.surfaceElevated,
          borderColor: selected ? tokens.accent : tokens.border,
        },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          { color: selected ? tokens.onAccent : tokens.textSecondary },
        ]}
      >
        {label}
      </Text>
      {typeof count === 'number' ? (
        <View
          style={[
            styles.chipBadge,
            { backgroundColor: selected ? tokens.onAccent : tokens.border },
          ]}
        >
          <Text
            style={[
              styles.chipBadgeText,
              { color: selected ? tokens.accent : tokens.textPrimary },
            ]}
          >
            {count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
};

export const Input: React.FC<{
  label?: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  secure?: boolean;
  error?: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
}> = ({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  secure = false,
  error,
  autoFocus = false,
  style,
}) => {
  const { tokens } = useTheme();

  return (
    <View style={[styles.inputContainer, style]}>
      {label ? (
        <Text style={[styles.inputLabel, { color: tokens.textSecondary }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={tokens.textDisabled}
        onChangeText={onChange}
        secureTextEntry={secure}
        autoCapitalize={secure ? 'none' : 'sentences'}
        keyboardType={type === 'number' ? 'numeric' : 'default'}
        style={[
          styles.textInput,
          {
            backgroundColor: tokens.surfaceElevated,
            color: tokens.textPrimary,
            borderColor: error ? tokens.destructive : tokens.border,
            borderRadius: BORDER_RADIUS.md,
            paddingVertical: SPACING.md,
            paddingHorizontal: SPACING.lg,
          },
        ]}
      />
      {error ? (
        <Text style={[styles.inputError, { color: tokens.destructive }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
};

export const NumberInput: React.FC<{
  label?: string;
  value: number;
  onChange: (val: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
}> = ({ label, value, onChange, step = 1, min = 0, max = 9999, unit, style }) => {
  const { tokens } = useTheme();

  const handleStep = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    onChange(Math.round(next * 100) / 100);
  };

  return (
    <View style={[styles.inputContainer, style]}>
      {label ? (
        <Text style={[styles.inputLabel, { color: tokens.textSecondary }]}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.numberInputRow,
          {
            backgroundColor: tokens.surfaceElevated,
            borderColor: tokens.border,
          },
        ]}
      >
        <Pressable
          onPress={() => handleStep(-step)}
          style={({ pressed }) => [
            styles.stepButton,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={[styles.stepButtonText, { color: tokens.textPrimary }]}>-</Text>
        </Pressable>

        <View style={styles.numberDisplay}>
          <Text style={[styles.numberDisplayText, { color: tokens.textPrimary }]}>
            {value}
          </Text>
          {unit ? (
            <Text style={[styles.numberDisplayUnit, { color: tokens.textSecondary }]}>
              {unit}
            </Text>
          ) : null}
        </View>

        <Pressable
          onPress={() => handleStep(step)}
          style={({ pressed }) => [
            styles.stepButton,
            { opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={[styles.stepButtonText, { color: tokens.textPrimary }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
};

export const SegmentedControl = <T extends string | number>({
  options,
  value,
  onChange,
  style,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
  style?: StyleProp<ViewStyle>;
  className?: string;
}) => {
  const { tokens } = useTheme();

  return (
    <View
      style={[
        styles.segmentedContainer,
        {
          backgroundColor: tokens.surfaceElevated,
          borderColor: tokens.border,
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => onChange(opt.value)}
            style={[
              styles.segmentedOption,
              {
                backgroundColor: isSelected ? tokens.accent : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.segmentedOptionText,
                {
                  color: isSelected ? tokens.onAccent : tokens.textSecondary,
                  fontWeight: isSelected ? '700' : '500',
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

export const ListRow: React.FC<{
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  borderBottom?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
}> = ({ title, subtitle, value, onPress, borderBottom = true, style }) => {
  const { tokens } = useTheme();

  const content = (
    <View
      style={[
        styles.listRow,
        {
          borderBottomWidth: borderBottom ? 1 : 0,
          borderBottomColor: tokens.border,
        },
        style,
      ]}
    >
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[styles.listRowTitle, { color: tokens.textPrimary }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.listRowSubtitle, { color: tokens.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[styles.listRowValue, { color: tokens.textSecondary }]}>
          {value}
        </Text>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        {content}
      </Pressable>
    );
  }

  return content;
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: '100%',
    width: '100%',
  },
  screenInner: {
    flex: 1,
    width: '100%',
    maxWidth: 512,
    marginHorizontal: 'auto',
    paddingHorizontal: SPACING.screenPadding,
    paddingTop: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,    // 12px — consistent
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: SPACING.xs,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BORDER_RADIUS.md,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    height: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.full,   // pill shape
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: SPACING.sm,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  chipBadge: {
    marginLeft: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS.full,
  },
  chipBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  inputContainer: {
    width: '100%',
    minWidth: 0,
    flexShrink: 1,
    marginBottom: SPACING.md,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: SPACING.sm,
  },
  textInput: {
    height: 48,
    width: '100%',
    minWidth: 0,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    fontSize: 16,
    // @ts-ignore - react-native-web only: include padding/border in width so the field never overflows its container
    boxSizing: 'border-box',
  },
  inputError: {
    fontSize: 11,
    marginTop: SPACING.xs,
  },
  numberInputRow: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.xs,
  },
  stepButton: {
    width: 38,
    height: 38,
    borderRadius: BORDER_RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButtonText: {
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 22,
  },
  numberDisplay: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  numberDisplayText: {
    fontSize: 16,
    fontWeight: '700',
  },
  numberDisplayUnit: {
    fontSize: 12,
    marginLeft: SPACING.xs,
  },
  segmentedContainer: {
    flexDirection: 'row',
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    padding: 3,
  },
  segmentedOption: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  segmentedOptionText: {
    fontSize: 12,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.lg,   // 16px — generous tap target
  },
  listRowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  listRowSubtitle: {
    fontSize: 12,
    marginTop: SPACING.xs,
  },
  listRowValue: {
    fontSize: 13,
    fontWeight: '500',
  },
});
