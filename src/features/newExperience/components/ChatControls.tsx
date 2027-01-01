import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MinusGlyph, PlusGlyph, SparkGlyph } from './InlineGlyphs';

const FONT_FAMILY = Platform.select({
  web: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, sans-serif',
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

interface UnitToggleOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedToggleProps<T extends string> {
  options: readonly UnitToggleOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedToggleProps<T>) {
  return (
    <View style={styles.toggleTrack} accessibilityLabel={accessibilityLabel}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            hitSlop={4}
            android_ripple={{
              color: selected ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)',
              borderless: false,
            }}
            style={({ pressed }) => [
              styles.toggleOption,
              selected && styles.toggleOptionSelected,
              pressed && styles.pressedScale,
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
              style={[
                styles.toggleLabel,
                selected && styles.toggleLabelSelected,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface OptionChipProps {
  label: string;
  sublabel?: string;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
  tight?: boolean;
  accessibilityLabel?: string;
}

export function OptionChip({
  label,
  sublabel,
  selected,
  onPress,
  compact = false,
  tight = false,
  accessibilityLabel,
}: OptionChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      android_ripple={{
        color: selected ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)',
        borderless: false,
      }}
      style={({ pressed, hovered }) => [
        styles.chip,
        compact && styles.chipCompact,
        tight && styles.chipTight,
        selected && styles.chipSelected,
        hovered && !selected && styles.chipHovered,
        pressed && styles.pressedScale,
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        style={[
          styles.chipLabel,
          tight && styles.chipLabelTight,
          selected && styles.chipLabelSelected,
        ]}
      >
        {label}
      </Text>
      {sublabel ? (
        <Text
          maxFontSizeMultiplier={1.15}
          numberOfLines={1}
          style={[
            styles.chipSublabel,
            selected && styles.chipSublabelSelected,
          ]}
        >
          {sublabel}
        </Text>
      ) : null}
    </Pressable>
  );
}

interface HistoryBubbleProps {
  question: string;
  answer: string;
  onPressEdit: () => void;
}

export function ChatHistoryRow({
  question,
  answer,
  onPressEdit,
}: HistoryBubbleProps) {
  return (
    <Pressable
      onPress={onPressEdit}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${question}: ${answer}`}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      android_ripple={{ color: 'rgba(255,255,255,0.1)', borderless: false }}
      style={({ pressed, hovered }) => [
        styles.historyRow,
        (hovered || pressed) && styles.historyRowHovered,
      ]}
    >
      <View style={styles.historyQuestionWrap}>
        <SparkGlyph size={10} color="rgba(255,255,255,0.42)" />
        <Text
          style={styles.historyQuestion}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {question}
        </Text>
      </View>
      <View style={styles.historyAnswerBubble}>
        <Text
          style={styles.historyAnswerText}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {answer}
        </Text>
      </View>
    </Pressable>
  );
}

export function ChatHistoryChip({
  question,
  answer,
  onPressEdit,
}: HistoryBubbleProps) {
  return (
    <Pressable
      onPress={onPressEdit}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${question}: ${answer}`}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      android_ripple={{ color: 'rgba(255,255,255,0.12)', borderless: false }}
      style={({ pressed, hovered }) => [
        styles.historyChip,
        (hovered || pressed) && styles.historyRowHovered,
      ]}
    >
      <Text
        style={styles.historyChipText}
        numberOfLines={1}
        maxFontSizeMultiplier={1.15}
      >
        {answer}
      </Text>
    </Pressable>
  );
}

interface UserReplyStepperProps {
  valueLabel: string;
  trailingTag?: string;
  inline?: boolean;
  compact?: boolean;
  onDecrement?: () => void;
  onIncrement?: () => void;
  decrementLabel?: string;
  incrementLabel?: string;
  editableValue?: number;
  unitSuffix?: string;
  onDirectSubmit?: (parsedValue: number) => void;
}

export function UserReplyBubble({
  valueLabel,
  trailingTag,
  inline = false,
  compact = false,
  onDecrement,
  onIncrement,
  decrementLabel = 'Decrease',
  incrementLabel = 'Increase',
  editableValue,
  unitSuffix,
  onDirectSubmit,
}: UserReplyStepperProps) {
  const hasStepper = Boolean(onDecrement && onIncrement);
  const canEdit = typeof editableValue === 'number' && Boolean(onDirectSubmit);

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>('');

  const holdTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<React.ElementRef<typeof TextInput> | null>(null);
  const openedAtRef = useRef<number>(0);
  const onDecRef = useRef(onDecrement);
  const onIncRef = useRef(onIncrement);
  onDecRef.current = onDecrement;
  onIncRef.current = onIncrement;

  const stopHold = () => {
    if (holdTimeoutRef.current) {
      clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  useEffect(() => {
    if (!isEditing) {
      return;
    }
    const timer = setTimeout(() => {
      inputRef.current?.focus?.();
    }, 16);
    return () => clearTimeout(timer);
  }, [isEditing]);

  const startHold = (direction: 'dec' | 'inc') => {
    stopHold();
    const fire = () => {
      if (direction === 'dec') {
        onDecRef.current?.();
      } else {
        onIncRef.current?.();
      }
    };
    holdTimeoutRef.current = setTimeout(() => {
      holdIntervalRef.current = setInterval(fire, 65);
    }, 300);
  };

  const openEditor = () => {
    if (!canEdit || editableValue === undefined) {
      return;
    }
    openedAtRef.current = Date.now();
    setDraft(String(editableValue));
    setIsEditing(true);
  };

  const commitEditor = (force = false) => {
    if (!force && Date.now() - openedAtRef.current < 160) {
      return;
    }
    setIsEditing(false);
    const parsed = Number.parseFloat(draft.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(parsed) && onDirectSubmit) {
      onDirectSubmit(parsed);
    }
  };

  const bubble = (
    <View style={styles.userReplyBubble}>
      {hasStepper ? (
        <Pressable
          onPress={onDecrement}
          onPressIn={() => startHold('dec')}
          onPressOut={stopHold}
          accessibilityRole="button"
          accessibilityLabel={decrementLabel}
          hitSlop={6}
          android_ripple={{ color: 'rgba(255,255,255,0.22)', borderless: true, radius: 22 }}
          style={({ pressed }) => [
            styles.stepperBtn,
            pressed && styles.stepperBtnPressed,
          ]}
        >
          <MinusGlyph size={14} color="#FFFFFF" />
        </Pressable>
      ) : null}

      {isEditing ? (
        <View style={styles.inlineEditWrap}>
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={setDraft}
            onBlur={() => commitEditor(false)}
            onSubmitEditing={() => commitEditor(true)}
            autoFocus={true}
            selectTextOnFocus={true}
            keyboardType="number-pad"
            keyboardAppearance="dark"
            returnKeyType="done"
            underlineColorAndroid="transparent"
            maxFontSizeMultiplier={1.2}
            maxLength={4}
            selectionColor="#FFFFFF"
            accessibilityLabel="Type exact value"
            style={styles.inlineEditInput}
          />
          {unitSuffix ? (
            <Text style={styles.inlineEditSuffix} maxFontSizeMultiplier={1.2}>
              {unitSuffix}
            </Text>
          ) : null}
        </View>
      ) : canEdit ? (
        <Pressable
          onPress={openEditor}
          accessibilityRole="button"
          accessibilityLabel={`Edit value ${valueLabel}`}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          style={({ pressed }) => [
            styles.editableValueBtn,
            pressed && styles.stepperBtnPressed,
          ]}
        >
          <Text style={styles.userReplyText} maxFontSizeMultiplier={1.2}>
            {valueLabel}
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.userReplyText} maxFontSizeMultiplier={1.2}>
          {valueLabel}
        </Text>
      )}

      {hasStepper ? (
        <Pressable
          onPress={onIncrement}
          onPressIn={() => startHold('inc')}
          onPressOut={stopHold}
          accessibilityRole="button"
          accessibilityLabel={incrementLabel}
          hitSlop={6}
          android_ripple={{ color: 'rgba(255,255,255,0.22)', borderless: true, radius: 22 }}
          style={({ pressed }) => [
            styles.stepperBtn,
            pressed && styles.stepperBtnPressed,
          ]}
        >
          <PlusGlyph size={14} color="#FFFFFF" />
        </Pressable>
      ) : null}

      {trailingTag ? (
        <View style={styles.trailingTagWrap}>
          <Text style={styles.trailingTagText} maxFontSizeMultiplier={1.2}>
            {trailingTag}
          </Text>
        </View>
      ) : null}
    </View>
  );
  if (inline) {
    return bubble;
  }
  return (
    <View style={[styles.userReplyRow, compact && styles.userReplyRowCompact]}>
      {bubble}
    </View>
  );
}

const styles = StyleSheet.create({
  toggleTrack: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    gap: 2,
  },
  toggleOption: {
    minHeight: 38,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOptionSelected: {
    backgroundColor: '#FFFFFF',
  },
  toggleLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.68)',
    letterSpacing: -0.1,
    includeFontPadding: false,
  },
  toggleLabelSelected: {
    color: '#0A0A0A',
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.11)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCompact: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 13,
  },
  chipTight: {
    minHeight: 44,
    paddingHorizontal: 5,
    paddingVertical: 8,
    borderRadius: 12,
  },
  chipHovered: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.2)',
  },
  chipSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  chipLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  chipLabelTight: {
    fontSize: 13,
    letterSpacing: -0.25,
  },
  chipLabelSelected: {
    color: '#0A0A0A',
  },
  chipSublabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.45)',
    marginTop: 1,
    includeFontPadding: false,
  },
  chipSublabelSelected: {
    color: 'rgba(10,10,10,0.62)',
  },
  pressedScale: {
    transform: [{ scale: 0.97 }],
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 38,
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
  historyRowHovered: {
    opacity: 0.85,
  },
  historyQuestionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  historyQuestion: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.42)',
    includeFontPadding: false,
  },
  historyAnswerBubble: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
    borderBottomRightRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  historyAnswerText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.82)',
    letterSpacing: -0.1,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  historyChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyChipText: {
    fontFamily: FONT_FAMILY,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: -0.1,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  userReplyRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    width: '100%',
    marginBottom: 14,
  },
  userReplyRowCompact: {
    marginBottom: 10,
  },
  userReplyBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minHeight: 46,
    borderRadius: 18,
    borderBottomRightRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  userReplyText: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: -0.25,
    paddingHorizontal: 4,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: {
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  stepperBtnPressed: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    transform: [{ scale: 0.94 }],
  },
  trailingTagWrap: {
    borderLeftWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingLeft: 10,
    marginLeft: 2,
    justifyContent: 'center',
  },
  trailingTagText: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.72)',
    letterSpacing: -0.1,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  editableValueBtn: {
    borderRadius: 8,
    paddingVertical: 2,
    ...Platform.select({
      web: {
        cursor: 'text',
      },
      default: {},
    }),
  },
  inlineEditWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 3,
  },
  inlineEditInput: {
    fontFamily: FONT_FAMILY,
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    minWidth: 48,
    textAlign: 'center',
    textAlignVertical: 'center',
    paddingVertical: 0,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  inlineEditSuffix: {
    fontFamily: FONT_FAMILY,
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.72)',
    includeFontPadding: false,
  },
});
