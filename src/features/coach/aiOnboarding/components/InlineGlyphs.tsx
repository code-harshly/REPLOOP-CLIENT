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

export function DumbbellGlyph({ size = 32, color = '#FFFFFF' }: GlyphProps) {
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

export function BoltGlyph({ size = 26, color = '#FFFFFF' }: GlyphProps) {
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

export function WorkoutGlyph({ size = 29, color = '#FFFFFF' }: GlyphProps) {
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

export function MacrosGlyph({ size = 28, color = '#FFFFFF' }: GlyphProps) {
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

const styles = StyleSheet.create({
  inlineGlyphWrap: {
    marginRight: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
