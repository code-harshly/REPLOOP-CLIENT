import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

interface GlyphProps {
  size?: number;
  color?: string;
}

export function ChevronLeftGlyph({ size = 16, color = 'rgba(255,255,255,0.65)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 18L9 12L15 6"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SparkGlyph({ size = 15, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5L14.4 9.6L21.5 12L14.4 14.4L12 21.5L9.6 14.4L2.5 12L9.6 9.6L12 2.5Z"
        fill={color}
      />
    </Svg>
  );
}

export function MinusGlyph({ size = 15, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 12H18"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PlusGlyph({ size = 15, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 6V18M6 12H18"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function CheckGlyph({ size = 14, color = '#000000' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 12.5L9.6 17.1L19 7.5"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function DumbbellGlyph({ size = 30, color = '#FFFFFF' }: GlyphProps) {
  const height = Math.round(size * 0.88);
  return (
    <View style={styles.inlineGlyphWrap}>
      <Svg width={size} height={height} viewBox="0 0 28 24" fill="none">
        <Path
          d="M10.5 3.6C12.4 2.2 15.6 2.2 17.5 3.6"
          stroke={color}
          strokeWidth={1.9}
          strokeLinecap="round"
        />
        <Rect x={1.5} y={7.2} width={3.2} height={11} rx={1.4} fill={color} />
        <Rect x={5.6} y={4.7} width={3.8} height={16} rx={1.6} fill={color} />
        <Rect x={9.8} y={11.1} width={8.4} height={3.2} rx={1} fill={color} />
        <Rect x={18.6} y={4.7} width={3.8} height={16} rx={1.6} fill={color} />
        <Rect x={23.3} y={7.2} width={3.2} height={11} rx={1.4} fill={color} />
      </Svg>
    </View>
  );
}

export function BoltGlyph({ size = 24, color = '#FFFFFF' }: GlyphProps) {
  const height = Math.round(size * 1.1);
  return (
    <View style={styles.inlineGlyphWrap}>
      <Svg width={size} height={height} viewBox="0 0 20 24" fill="none">
        <Path
          d="M11.8 1.4L2.6 12.9C2.1 13.5 2.5 14.4 3.3 14.4H9.4L8.1 22.6C8 23.4 9 23.8 9.5 23.1L18.4 11.4C18.9 10.8 18.4 9.9 17.6 9.9H11.6L13.1 2C13.2 1.2 12.2 0.8 11.8 1.4Z"
          fill={color}
        />
      </Svg>
    </View>
  );
}

export function WorkoutGlyph({ size = 27, color = '#FFFFFF' }: GlyphProps) {
  const height = Math.round(size * 0.96);
  return (
    <View style={styles.inlineGlyphWrap}>
      <Svg width={size} height={height} viewBox="0 0 24 24" fill="none">
        <Path
          d="M7.2 18.8C5 18.8 3.5 17 3.5 14.5C3.5 11.3 5.7 8.4 8.3 6.2C9.1 5.5 10.4 5.7 10.9 6.6L11.7 8.1C12.1 8.8 11.9 9.7 11.2 10.2C10.5 10.7 10.2 11.4 10.4 12.1C11.9 11.3 14.2 11.3 16.1 12.3C18.4 13.5 20.5 15.8 19.6 18.1C18.9 19.8 16.5 20.4 13.7 20.1C11.7 19.9 9.5 18.8 7.2 18.8Z"
          fill={color}
        />
      </Svg>
    </View>
  );
}

export function MacrosGlyph({ size = 26, color = '#FFFFFF' }: GlyphProps) {
  const height = Math.round(size * 0.95);
  return (
    <View style={styles.inlineGlyphWrap}>
      <Svg width={size} height={height} viewBox="0 0 24 24" fill="none">
        <Circle cx={9.2} cy={8.2} r={2.8} fill={color} />
        <Circle cx={14.9} cy={7.6} r={3.1} fill={color} />
        <Path
          d="M3.2 11.8C3.2 11.2 3.7 10.7 4.3 10.7H19.7C20.3 10.7 20.8 11.2 20.8 11.8C20.8 16.4 17 20 12 20C7 20 3.2 16.4 3.2 11.8Z"
          fill={color}
        />
      </Svg>
    </View>
  );
}

export function UnlockGlyph({ size = 17, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9.5 10.5V7.3C9.5 4.92 7.58 3 5.2 3C3.15 3 1.44 4.42 1.02 6.35"
        stroke={color}
        strokeWidth={2.1}
        strokeLinecap="round"
      />
      <Rect x={6.5} y={10.5} width={14} height={10.5} rx={3} fill={color} />
    </Svg>
  );
}

export function LockGlyph({ size = 16, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7.5 10.5V7.5C7.5 5.01 9.51 3 12 3C14.49 3 16.5 5.01 16.5 7.5V10.5"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <Rect x={5} y={10.5} width={14} height={10.5} rx={3} fill={color} />
    </Svg>
  );
}

export function GoogleGlyph({ size = 18 }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21.8 12.23c0-.72-.06-1.42-.19-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.52Z"
        fill="#4285F4"
      />
      <Path
        d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.66 0-4.91-1.79-5.71-4.2H2.88v2.64A10 10 0 0 0 12 22Z"
        fill="#34A853"
      />
      <Path
        d="M6.29 13.75a5.98 5.98 0 0 1 0-3.5V7.61H2.88a10 10 0 0 0 0 8.78l3.41-2.64Z"
        fill="#FBBC05"
      />
      <Path
        d="M12 6.05c1.5 0 2.84.51 3.9 1.52l2.92-2.92C17.05 2.99 14.75 2 12 2a10 10 0 0 0-9.12 5.61l3.41 2.64c.8-2.41 3.05-4.2 5.71-4.2Z"
        fill="#EA4335"
      />
    </Svg>
  );
}

export function MailGlyph({ size = 18, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3}
        y={5.5}
        width={18}
        height={13}
        rx={2.5}
        stroke={color}
        strokeWidth={1.9}
      />
      <Path
        d="M3.8 7L12 13.2L20.2 7"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChevronRightGlyph({ size = 16, color = 'rgba(255,255,255,0.45)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 6L15 12L9 18"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CloseGlyph({ size = 18, color = 'rgba(255,255,255,0.72)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5"
        stroke={color}
        strokeWidth={2.1}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function GiftGlyph({ size = 18, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3.5}
        y={10.5}
        width={17}
        height={10}
        rx={2.2}
        stroke={color}
        strokeWidth={1.85}
      />
      <Path
        d="M12 10.5V20.5M3.5 10.5H20.5M12 10.5C12 10.5 12 6.8 9.2 5.4C7.3 4.5 5.6 5.9 6.2 7.8C6.7 9.4 9 10.5 12 10.5ZM12 10.5C12 10.5 12 6.8 14.8 5.4C16.7 4.5 18.4 5.9 17.8 7.8C17.3 9.4 15 10.5 12 10.5Z"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChatGlyph({ size = 18, color = '#FFFFFF' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 6.5C4.5 5.12 5.62 4 7 4H17C18.38 4 19.5 5.12 19.5 6.5V13.8C19.5 15.18 18.38 16.3 17 16.3H10.5L6.2 19.8C5.55 20.32 4.5 19.86 4.5 19V6.5Z"
        stroke={color}
        strokeWidth={1.85}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SendGlyph({ size = 16, color = '#0A0A0A' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 19V5.5M6.5 11L12 5.5L17.5 11"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function HistoryGlyph({ size = 15, color = 'rgba(255,255,255,0.85)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 12A8.5 8.5 0 1 0 6 5.95L3.5 8.5M3.5 3.5V8.5H8.5"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M12 7.5V12L15 14"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function TrashGlyph({ size = 14, color = 'rgba(255,255,255,0.45)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4.5 7H19.5M9.5 4.5H14.5M7 7L7.8 18.5C7.86 19.35 8.56 20 9.41 20H14.59C15.44 20 16.14 19.35 16.2 18.5L17 7"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function EyeGlyph({ size = 17, color = 'rgba(255,255,255,0.58)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2.5 12C4.6 7.8 8 5.5 12 5.5C16 5.5 19.4 7.8 21.5 12C19.4 16.2 16 18.5 12 18.5C8 18.5 4.6 16.2 2.5 12Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

export function EyeOffGlyph({ size = 17, color = 'rgba(255,255,255,0.58)' }: GlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 4L20 20M9.9 5.9C10.58 5.64 11.28 5.5 12 5.5C16 5.5 19.4 7.8 21.5 12C20.73 13.55 19.72 14.87 18.52 15.88M6.55 6.8C4.92 8 3.54 9.76 2.5 12C4.6 16.2 8 18.5 12 18.5C13.68 18.5 15.24 18.1 16.62 17.35"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M9.88 9.88A3 3 0 0 0 14.12 14.12"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  inlineGlyphWrap: {
    marginRight: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
