import { StyleSheet, View } from 'react-native';

interface IconProps {
  color?: string;
  size?: number;
  opacity?: number;
}

export function MinusIcon({ color = '#091317', size = 18 }: IconProps) {
  return (
    <View style={[styles.centerBox, { width: size, height: size }]}>
      <View
        style={{
          width: size,
          height: 2.5,
          borderRadius: 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function PlusIcon({ color = '#091317', size = 18 }: IconProps) {
  return (
    <View style={[styles.centerBox, { width: size, height: size }]}>
      <View
        style={{
          position: 'absolute',
          width: size,
          height: 2.5,
          borderRadius: 2,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: 2.5,
          height: size,
          borderRadius: 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function ChevronIcon({
  direction = 'right',
  color = '#FFFFFF',
  size = 10,
  opacity = 1,
}: IconProps & { direction?: 'left' | 'right' }) {
  const rotation = direction === 'right' ? '45deg' : '-135deg';
  return (
    <View
      style={[
        styles.centerBox,
        { width: size + 4, height: size + 4, opacity },
      ]}
    >
      <View
        style={{
          width: size,
          height: size,
          borderTopWidth: 2,
          borderRightWidth: 2,
          borderColor: color,
          transform: [
            { translateX: direction === 'right' ? -2 : 2 },
            { rotate: rotation },
          ],
        }}
      />
    </View>
  );
}

export function ArrowIcon({
  direction = 'right',
  color = '#FFFFFF',
  size = 14,
}: IconProps & { direction?: 'left' | 'right' }) {
  const isRight = direction === 'right';
  return (
    <View
      style={[
        styles.centerBox,
        {
          width: size,
          height: size,
          flexDirection: 'row',
        },
      ]}
    >
      <View
        style={{
          width: size - 3,
          height: 1.8,
          borderRadius: 1,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: isRight ? 1 : undefined,
          left: isRight ? undefined : 1,
          width: 7,
          height: 7,
          borderTopWidth: 1.8,
          borderRightWidth: 1.8,
          borderColor: color,
          transform: [{ rotate: isRight ? '45deg' : '-135deg' }],
        }}
      />
    </View>
  );
}

export function PlayTriangleIcon({ color = '#091317', size = 14 }: IconProps) {
  const halfH = Math.round(size * 0.5);
  const width = Math.round(size * 0.85);
  return (
    <View
      style={{
        width: 0,
        height: 0,
        marginLeft: 3,
        borderTopWidth: halfH,
        borderBottomWidth: halfH,
        borderLeftWidth: width,
        borderTopColor: 'transparent',
        borderBottomColor: 'transparent',
        borderLeftColor: color,
      }}
    />
  );
}

export function CheckIcon({ color = '#091317', size = 14 }: IconProps) {
  return (
    <View style={[styles.centerBox, { width: size, height: size }]}>
      <View
        style={{
          width: size * 0.72,
          height: size * 0.42,
          borderLeftWidth: 2.4,
          borderBottomWidth: 2.4,
          borderColor: color,
          transform: [{ translateY: -1 }, { rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

export function ResetIcon({ color = '#FFFFFF', size = 14 }: IconProps) {
  return (
    <View style={[styles.centerBox, { width: size, height: size }]}>
      <View
        style={{
          width: size - 2,
          height: size - 2,
          borderRadius: size,
          borderWidth: 1.8,
          borderColor: color,
          borderTopColor: 'transparent',
          transform: [{ rotate: '-35deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: 1,
          left: 2,
          width: 4.5,
          height: 4.5,
          borderLeftWidth: 1.8,
          borderBottomWidth: 1.8,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function SearchIcon({ color = '#091317', size = 15 }: IconProps) {
  const ringSize = Math.round(size * 0.68);
  const handleLength = Math.round(size * 0.42);
  return (
    <View style={[styles.centerBox, { width: size, height: size }]}>
      <View
        style={{
          position: 'absolute',
          top: 1,
          left: 1,
          width: ringSize,
          height: ringSize,
          borderRadius: ringSize / 2,
          borderWidth: 1.9,
          borderColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 2.5,
          right: 1,
          width: handleLength,
          height: 2,
          borderRadius: 1,
          backgroundColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
