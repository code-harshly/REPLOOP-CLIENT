import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Svg, Circle, Line, Polyline, G, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../theme/tokens';

const GRAPH_LINE_COLOR = '#00B4D8';

export const ProgressRing: React.FC<{
  size?: number;
  strokeWidth?: number;
  progress: number; // 0 to 1+
  label?: string;
  sublabel?: string;
  color?: string;
  onPress?: () => void;
  /** Override for the center label font size (defaults to 22, scales down for small rings). */
  labelSize?: number;
}> = ({
  size = 140,
  strokeWidth = 10,
  progress,
  label,
  sublabel,
  color,
  onPress,
  labelSize,
}) => {
  const { tokens } = useTheme();

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(Math.max(progress, 0), 1);
  const strokeDashoffset = circumference - clamped * circumference;
  const ringColor = color || tokens.accent;

  const content = (
    <View style={[styles.ringContainer, { width: size, height: size }]}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        {/* Track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tokens.ringTrack}
          strokeWidth={strokeWidth}
        />
        {/* Fill */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </Svg>

      {/* Center content */}
      <View style={styles.ringCenter}>
        {label ? (
          <Text
            style={[styles.ringLabel, { color: tokens.textPrimary, fontSize: labelSize ?? 22 }]}
            numberOfLines={1}
          >
            {label}
          </Text>
        ) : null}
        {sublabel ? (
          <Text style={[styles.ringSublabel, { color: tokens.textSecondary }]}>
            {sublabel}
          </Text>
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        {content}
      </Pressable>
    );
  }

  return content;
};

export interface ChartPoint {
  date: string;
  value: number;
  label?: string;
}

export const PRLineChart: React.FC<{
  data: ChartPoint[];
  unit: string;
  height?: number;
  monochrome?: boolean;
}> = ({ data, unit, height = 160, monochrome = false }) => {
  const { tokens } = useTheme();
  const lineColor = monochrome ? '#FFFFFF' : GRAPH_LINE_COLOR;
  const gridColor = monochrome ? '#292929' : tokens.border;
  const labelColor = monochrome ? '#A0A0A0' : tokens.textSecondary;
  const backgroundColor = monochrome ? 'transparent' : tokens.surface;

  if (!data || data.length === 0) {
    return (
      <View
        style={[
          styles.chartEmpty,
          {
            height,
            backgroundColor,
          },
        ]}
      >
        <Text style={{ color: labelColor, fontSize: 12 }}>
          No PR history recorded yet.
        </Text>
      </View>
    );
  }

  const padding = { top: 20, right: 20, bottom: 30, left: 40 };
  const width = 360;

  const values = data.map((d) => d.value);
  const minVal = Math.floor(Math.min(...values) * 0.9);
  const maxVal = Math.ceil(Math.max(...values) * 1.05) || 100;
  const range = maxVal - minVal || 1;

  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const getX = (index: number) => {
    if (data.length <= 1) return padding.left + chartWidth / 2;
    return padding.left + (index / (data.length - 1)) * chartWidth;
  };

  const getY = (val: number) => {
    return padding.top + chartHeight - ((val - minVal) / range) * chartHeight;
  };

  const pointsString = data
    .map((d, i) => `${getX(i)},${getY(d.value)}`)
    .join(' ');

  return (
    <View style={{ width: '100%' }}>
      <Svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: height }}
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = padding.top + chartHeight * ratio;
          const valLabel = Math.round(maxVal - ratio * range);
          return (
            <G key={ratio}>
              <Line
                x1={padding.left}
                y1={y}
                x2={width - padding.right}
                y2={y}
                stroke={gridColor}
                strokeDasharray="3, 3"
                strokeWidth="1"
              />
              <SvgText
                x={padding.left - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill={labelColor}
              >
                {valLabel}
              </SvgText>
            </G>
          );
        })}

        {data.length > 1 && (
          <Polyline
            fill="none"
            stroke={lineColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={pointsString}
          />
        )}

        {data.map((d, i) => {
          const cx = getX(i);
          const cy = getY(d.value);
          const dateStr = d.date.slice(5);
          return (
            <G key={i}>
              <Circle
                cx={cx}
                cy={cy}
                r={4}
                fill={monochrome ? '#000000' : tokens.bg}
                stroke={lineColor}
                strokeWidth={2.5}
              />
              <SvgText
                x={cx}
                y={height - 8}
                textAnchor="middle"
                fontSize="9"
                fill={labelColor}
              >
                {dateStr}
              </SvgText>
            </G>
          );
        })}
      </Svg>
      <View style={styles.chartFooter}>
        <Text style={[styles.chartFooterText, { color: labelColor }]}>
          Unit: {unit}
        </Text>
        <Text style={[styles.chartFooterText, { color: labelColor }]}>
          {data.length} session{data.length === 1 ? '' : 's'}
        </Text>
      </View>
    </View>
  );
};

export const OfflineDot: React.FC<{
  isOffline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  onPress?: () => void;
}> = ({ isOffline, isSyncing, pendingCount, onPress }) => {
  const { tokens } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.offlineDotPill,
        {
          backgroundColor: tokens.surfaceElevated,
          borderColor: tokens.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.dotCircle,
          {
            backgroundColor: isOffline
              ? tokens.textDisabled
              : isSyncing
              ? tokens.textPrimary
              : tokens.accent,
          },
        ]}
      />
      <Text style={[styles.dotLabel, { color: tokens.textSecondary }]}>
        {isOffline
          ? 'Offline'
          : isSyncing
          ? 'Syncing'
          : pendingCount > 0
          ? `${pendingCount} pending`
          : 'Synced'}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  ringContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  ringSublabel: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  chartEmpty: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    padding: 16,
  },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: 6,
  },
  chartFooterText: {
    fontSize: 11,
  },
  offlineDotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  dotCircle: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
