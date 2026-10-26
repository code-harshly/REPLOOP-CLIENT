import React, { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  Animated,
  StyleProp,
  ViewStyle,
  type TextInputInstance,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { useFrostedSurface } from './FrostedOverlay';
import { tap } from '../../lib/feedback';

// Glass toggle metrics — mirrors GlassToggle/FloatingNav pill so every
// segmented toggle in the app shares one frosted-glass language.
const SEGMENTED_HEIGHT = 48;
const SEGMENTED_PADDING = 4;

// GlassSwitch metrics: 46x26 frosted track, 20px knob sliding 2px <-> 24px.
const SWITCH_TRACK_WIDTH = 46;
const SWITCH_TRACK_HEIGHT = 26;
const SWITCH_KNOB_SIZE = 20;
const SWITCH_OFF_X = 2;
const SWITCH_ON_X = SWITCH_TRACK_WIDTH - SWITCH_KNOB_SIZE - 2;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const usePressScale = (pressedScale: number) => {
  const scale = React.useRef(new Animated.Value(1)).current;
  const pressIn = () => {
    scale.stopAnimation();
    Animated.spring(scale, {
      toValue: pressedScale,
      useNativeDriver: true,
      speed: 35,
      bounciness: 7,
    }).start();
  };
  const pressOut = () => {
    scale.stopAnimation();
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 24,
      bounciness: 8,
    }).start();
  };

  return { scale, pressIn, pressOut };
};

export const Screen: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  safeTop?: boolean;
}> = ({ children, style, safeTop = false }) => {
  const { tokens } = useTheme();
  const insets = useSafeAreaInsets();
  // Inside a FrostedOverlay the blur is the background, so an opaque fill here
  // would hide it.
  const frosted = useFrostedSurface();

  return (
    <View
      style={[
        {
          flex: 1,
          width: '100%',
          backgroundColor: frosted ? 'transparent' : tokens.bg,
          paddingTop: safeTop ? insets.top : 0,
        },
        style,
      ]}
    >
      <View style={{
        flex: 1,
        width: '100%',
        maxWidth: 512,
        minWidth: 0,
        boxSizing: 'border-box',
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

/**
 * Mount fade (+ slight rise) for full-screen overlays and swapped content.
 * Entry-only by design: overlays unmount on close (mount-only-active), so an
 * exit animation would need delayed unmounts — the hard cut on close reads
 * as dismissal, the soft fade on open reads as arrival. Same tokens, no
 * visual change once settled.
 */
export const FadeIn: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  duration?: number;
  slide?: number;
}> = ({ children, style, duration = 160, slide = 10 }) => {
  const opacity = React.useRef(new Animated.Value(0)).current;
  const rise = React.useRef(new Animated.Value(slide)).current;
  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration, useNativeDriver: true }),
    ]).start();
  }, [opacity, rise, duration]);
  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY: rise }] }]}>
      {children}
    </Animated.View>
  );
};

/**
 * Token-driven shimmer placeholder. Compose rows of <SkeletonBlock> where a
 * spinner would otherwise flash (directory cold load, boot gate, detail
 * sync). Loops opacity 0.45 ↔ 0.85; no new deps.
 */
export const SkeletonBlock: React.FC<{
  width?: number | string;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ width = '100%', height = 14, radius = 7, style }) => {
  const { tokens } = useTheme();
  const shimmer = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 850, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 850, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);
  return (
    <Animated.View
      style={[
        {
          width: width as number,
          height,
          borderRadius: radius,
          backgroundColor: tokens.border,
          opacity: shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.85] }),
        },
        style,
      ]}
    />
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
  const { tokens, resolvedMode } = useTheme();
  const frosted = useFrostedSurface();

  // On a frosted overlay the page behind is a dark scrim, and an opaque card in
  // the same near-black would disappear into it. A translucent white lift keeps
  // the card reading as a separate, raised surface. In light mode the scrim is
  // already near-white, so cards keep their solid fill and rely on the border —
  // the same way they separate on a normal light screen.
  const frostedFill = resolvedMode === 'dark' ? 'rgba(255,255,255,0.07)' : undefined;

  // See the note on Button: a `style={({ pressed }) => ...}` function is
  // flattened to null by NativeWind whenever the element also carries a
  // className, which strips the card's background, border and padding.
  const [isPressed, setIsPressed] = useState(false);

  const cardStyle: ViewStyle = {
    backgroundColor: frosted
      ? (frostedFill ?? tokens.surface)
      : elevated
        ? tokens.surfaceElevated
        : tokens.surface,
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
        onPressIn={() => setIsPressed(true)}
        onPressOut={() => setIsPressed(false)}
        style={[cardStyle, { opacity: isPressed ? 0.85 : 1 }, style]}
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
  className,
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

  // Pressed state is tracked here rather than in a `style={({pressed}) => ...}`
  // function. NativeWind wraps any component given a `className`, and its
  // StyledComponent cannot read a function-form style — it flattens the result
  // to null, so the button loses its height, background and layout entirely and
  // disappears. An array style is merged correctly alongside className.
  const [isPressed, setIsPressed] = useState(false);
  const { scale, pressIn, pressOut } = usePressScale(0.975);

  return (
    <AnimatedPressable
      onPress={disabled ? undefined : onPress}
      onPressIn={disabled ? undefined : () => {
        setIsPressed(true);
        pressIn();
      }}
      onPressOut={disabled ? undefined : () => {
        setIsPressed(false);
        pressOut();
      }}
      className={className}
      style={[
        styles.button,
        {
          height,
          paddingHorizontal,
          backgroundColor: bg,
          borderColor,
          borderWidth: 1,
          width: fullWidth ? '100%' : undefined,
          boxSizing: fullWidth ? 'border-box' : undefined,
          opacity: disabled ? 0.4 : isPressed ? 0.85 : 1,
          transform: [{ scale }],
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
    </AnimatedPressable>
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
  const [isPressed, setIsPressed] = useState(false);
  const { scale, pressIn, pressOut } = usePressScale(0.9);

  let bg = 'transparent';
  if (variant === 'default') {
    bg = tokens.surfaceElevated;
  }

  return (
    <AnimatedPressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={disabled ? undefined : onPress}
      onPressIn={disabled ? undefined : () => {
        setIsPressed(true);
        pressIn();
      }}
      onPressOut={disabled ? undefined : () => {
        setIsPressed(false);
        pressOut();
      }}
      hitSlop={size === 'sm' ? 6 : size === 'md' ? 2 : undefined}
      style={[
        styles.iconButton,
        {
          width: dimension,
          height: dimension,
          borderRadius: dimension / 2,
          backgroundColor: bg,
          opacity: disabled ? 0.4 : isPressed ? 0.75 : 1,
          transform: [{ scale }],
        },
        style,
      ]}
    >
      {icon}
    </AnimatedPressable>
  );
};

export const Chip: React.FC<{
  label: string;
  selected?: boolean;
  onPress?: () => void;
  count?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ label, selected = false, onPress, count, style }) => {
  const { tokens } = useTheme();
  const [isPressed, setIsPressed] = useState(false);
  const { scale, pressIn, pressOut } = usePressScale(0.96);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        onPress={() => {
          tap();
          onPress?.();
        }}
        onPressIn={() => {
          setIsPressed(true);
          pressIn();
        }}
        onPressOut={() => {
          setIsPressed(false);
          pressOut();
        }}
        style={[
          styles.chip,
          {
            backgroundColor: selected ? tokens.accent : tokens.surfaceElevated,
            borderColor: selected ? tokens.accent : tokens.border,
            opacity: isPressed ? 0.75 : 1,
          },
          style,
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
    </Animated.View>
  );
};

/**
 * Shared back chevron: 40px circle, pressed fade + haptic. Replaces the
 * copy-pasted static chevron Pressables (which had zero press feedback).
 * Same size, shape and colors as the originals — feel only.
 */
export const BackButton: React.FC<{
  onPress: () => void;
  accessibilityLabel?: string;
}> = ({ onPress, accessibilityLabel = 'Back' }) => {
  const { tokens } = useTheme();
  const [isPressed, setIsPressed] = useState(false);

  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tokens.surfaceElevated,
        borderWidth: 1,
        borderColor: tokens.border,
        opacity: isPressed ? 0.7 : 1,
      }}
    >
      <ChevronLeft size={20} color={tokens.textPrimary} />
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
  multiline?: boolean;
  numberOfLines?: number;
  maxLength?: number;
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
  multiline = false,
  numberOfLines,
  maxLength,
  style,
  className,
}) => {
  const { tokens } = useTheme();

  return (
    <View className={className} style={[styles.inputContainer, style]}>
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
        multiline={multiline}
        numberOfLines={numberOfLines}
        maxLength={maxLength}
        textAlignVertical={multiline ? 'top' : 'auto'}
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
          multiline && styles.textInputMultiline,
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

/**
 * Date-of-birth entry in day → month → year order.
 *
 * Storage stays ISO `YYYY-MM-DD` (drives validateDob/calculateAge), so this
 * component speaks ISO on its value/onChange boundary and only presents the
 * three boxes in DD / MM / YYYY order. Emits '' until all three parts are
 * filled, so the validator reports "enter your date of birth" for partial
 * input instead of a confusing format error.
 */
const splitIsoDob = (iso: string): { day: string; month: string; year: string } => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? { year: m[1], month: m[2], day: m[3] } : { year: '', month: '', day: '' };
};

const composeIsoDob = (day: string, month: string, year: string): string => {
  if (!day || !month || !year) return '';
  return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export const DobInput: React.FC<{
  label?: string;
  value: string;
  onChange: (iso: string) => void;
  style?: StyleProp<ViewStyle>;
}> = ({ label = 'Date of Birth', value, onChange, style }) => {
  const { tokens } = useTheme();
  const [day, setDay] = React.useState(() => splitIsoDob(value).day);
  const [month, setMonth] = React.useState(() => splitIsoDob(value).month);
  const [year, setYear] = React.useState(() => splitIsoDob(value).year);
  const monthRef = React.useRef<TextInputInstance>(null);
  const yearRef = React.useRef<TextInputInstance>(null);

  // External value changed (e.g. profile loaded) — adopt it unless it is
  // just the echo of our own in-progress typing.
  React.useEffect(() => {
    if (value !== composeIsoDob(day, month, year)) {
      const p = splitIsoDob(value);
      setDay(p.day);
      setMonth(p.month);
      setYear(p.year);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const digitsOnly = (v: string, max: number) => v.replace(/[^0-9]/g, '').slice(0, max);

  const boxStyle = {
    backgroundColor: tokens.surfaceElevated,
    color: tokens.textPrimary,
    borderColor: tokens.border,
    borderRadius: BORDER_RADIUS.md,
  };

  const onDay = (v: string) => {
    const d = digitsOnly(v, 2);
    setDay(d);
    onChange(composeIsoDob(d, month, year));
    if (d.length === 2) monthRef.current?.focus();
  };
  const onMonth = (v: string) => {
    const m = digitsOnly(v, 2);
    setMonth(m);
    onChange(composeIsoDob(day, m, year));
    if (m.length === 2) yearRef.current?.focus();
  };
  const onYear = (v: string) => {
    const y = digitsOnly(v, 4);
    setYear(y);
    onChange(composeIsoDob(day, month, y));
  };

  return (
    <View style={[styles.inputContainer, style]}>
      <Text style={[styles.inputLabel, { color: tokens.textSecondary }]}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={day}
          onChangeText={onDay}
          placeholder="DD"
          placeholderTextColor={tokens.textDisabled}
          keyboardType="numeric"
          maxLength={2}
          returnKeyType="next"
          onSubmitEditing={() => monthRef.current?.focus()}
          style={[styles.textInput, boxStyle, { flex: 1, textAlign: 'center', paddingHorizontal: 8 }]}
        />
        <TextInput
          ref={monthRef}
          value={month}
          onChangeText={onMonth}
          placeholder="MM"
          placeholderTextColor={tokens.textDisabled}
          keyboardType="numeric"
          maxLength={2}
          returnKeyType="next"
          onSubmitEditing={() => yearRef.current?.focus()}
          style={[styles.textInput, boxStyle, { flex: 1, textAlign: 'center', paddingHorizontal: 8 }]}
        />
        <TextInput
          ref={yearRef}
          value={year}
          onChangeText={onYear}
          placeholder="YYYY"
          placeholderTextColor={tokens.textDisabled}
          keyboardType="numeric"
          maxLength={4}
          returnKeyType="done"
          style={[styles.textInput, boxStyle, { flex: 1.6, textAlign: 'center', paddingHorizontal: 8 }]}
        />
      </View>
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
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
  style?: StyleProp<ViewStyle>;
}) => {
  const { tokens, resolvedMode } = useTheme();
  const [trackWidth, setTrackWidth] = React.useState(0);
  const indicatorX = React.useRef(new Animated.Value(SEGMENTED_PADDING)).current;
  const isFirstRender = React.useRef(true);

  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const segWidth =
    trackWidth > 0 && options.length > 0
      ? (trackWidth - SEGMENTED_PADDING * 2) / options.length
      : 0;

  React.useEffect(() => {
    if (trackWidth <= 0 || segWidth <= 0) return;
    const targetX = SEGMENTED_PADDING + activeIndex * segWidth;
    if (isFirstRender.current) {
      indicatorX.setValue(targetX);
      isFirstRender.current = false;
    } else {
      Animated.spring(indicatorX, {
        toValue: targetX,
        damping: 22,
        stiffness: 260,
        mass: 0.6,
        useNativeDriver: true,
      }).start();
    }
  }, [activeIndex, trackWidth, segWidth, indicatorX]);

  return (
    <BlurView
      intensity={85}
      tint={resolvedMode === 'dark' ? 'dark' : 'light'}
      style={[
        styles.segmentedContainer,
        {
          backgroundColor:
            resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)',
          borderColor: tokens.border,
        },
        style,
      ]}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w !== trackWidth) setTrackWidth(w);
      }}
    >
      {/* Sliding active indicator */}
      {segWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentedIndicator,
            {
              width: segWidth,
              backgroundColor: tokens.accent,
              transform: [{ translateX: indicatorX }],
            },
          ]}
        />
      )}
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            onPress={() => onChange(opt.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [
              styles.segmentedOption,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text
              numberOfLines={1}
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
    </BlurView>
  );
};

/**
 * Frosted-glass on/off switch: blurred translucent track with a sliding
 * solid knob. On = accent knob, off = neutral knob. Matches the
 * SegmentedControl/GlassToggle/FloatingNav glass language.
 */
export const GlassSwitch: React.FC<{
  value: boolean;
  onChange: (val: boolean) => void;
  accessibilityLabel?: string;
}> = ({ value, onChange, accessibilityLabel }) => {
  const { tokens, resolvedMode } = useTheme();
  const knobX = React.useRef(new Animated.Value(value ? SWITCH_ON_X : SWITCH_OFF_X)).current;
  const isFirstRender = React.useRef(true);

  React.useEffect(() => {
    const targetX = value ? SWITCH_ON_X : SWITCH_OFF_X;
    if (isFirstRender.current) {
      knobX.setValue(targetX);
      isFirstRender.current = false;
    } else {
      Animated.spring(knobX, {
        toValue: targetX,
        damping: 22,
        stiffness: 300,
        mass: 0.6,
        useNativeDriver: true,
      }).start();
    }
  }, [value, knobX]);

  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}
    >
      <BlurView
        intensity={85}
        tint={resolvedMode === 'dark' ? 'dark' : 'light'}
        style={[
          styles.switchTrack,
          {
            backgroundColor:
              resolvedMode === 'dark' ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.7)',
            borderColor: value ? tokens.accent : tokens.border,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.switchKnob,
            {
              backgroundColor: value ? tokens.accent : tokens.textSecondary,
              transform: [{ translateX: knobX }],
            },
          ]}
        />
      </BlurView>
    </Pressable>
  );
};

export const ListRow: React.FC<{
  title: string;
  subtitle?: string;
  value?: string;
  /** Optional leading icon rendered in a tinted tile. */
  icon?: React.ReactNode;
  onPress?: () => void;
  borderBottom?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ title, subtitle, value, icon, onPress, borderBottom = true, style }) => {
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
      {icon ? (
        <View
          style={[
            styles.listRowIcon,
            { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border },
          ]}
        >
          {icon}
        </View>
      ) : null}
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
      {onPress ? (
        <ChevronRight size={16} color={tokens.textDisabled} />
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
    maxWidth: '100%',
    minWidth: 0,
    flexShrink: 1,
    marginBottom: SPACING.md,
    alignSelf: 'stretch',
    boxSizing: 'border-box',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: SPACING.sm,
  },
  textInput: {
    height: 48,
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderWidth: 1,
    fontSize: 16,
  },
  textInputMultiline: {
    height: undefined,
    minHeight: 80,
    paddingTop: SPACING.md,
    fontSize: 14,
    lineHeight: 20,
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
    height: SEGMENTED_HEIGHT,
    borderRadius: SEGMENTED_HEIGHT / 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: SEGMENTED_PADDING,
    overflow: 'hidden',
  },
  segmentedIndicator: {
    position: 'absolute',
    top: SEGMENTED_PADDING,
    left: 0,
    height: SEGMENTED_HEIGHT - SEGMENTED_PADDING * 2,
    borderRadius: (SEGMENTED_HEIGHT - SEGMENTED_PADDING * 2) / 2,
    zIndex: 0,
  },
  segmentedOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    paddingHorizontal: 4,
  },
  segmentedOptionText: {
    fontSize: 12,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  switchTrack: {
    width: SWITCH_TRACK_WIDTH,
    height: SWITCH_TRACK_HEIGHT,
    borderRadius: SWITCH_TRACK_HEIGHT / 2,
    borderWidth: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  switchKnob: {
    width: SWITCH_KNOB_SIZE,
    height: SWITCH_KNOB_SIZE,
    borderRadius: SWITCH_KNOB_SIZE / 2,
  },  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.lg,   // 16px — generous tap target
    gap: 12,
  },
  listRowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
