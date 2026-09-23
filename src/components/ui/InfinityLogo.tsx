import React from 'react';
import { View, StyleSheet } from 'react-native';

export const InfinityLogo: React.FC<{ size?: number; color?: string }> = ({ size = 22, color = '#1A73E8' }) => {
  const loopWidth = Math.round(size * 0.44);
  const loopHeight = Math.round(size * 0.52);
  const borderWidth = Math.max(2, Math.round(size * 0.1));

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <View
        style={[
          styles.loop,
          {
            width: loopWidth,
            height: loopHeight,
            borderColor: color,
            borderWidth,
            transform: [{ rotate: '-25deg' }],
            marginRight: -Math.round(loopWidth * 0.25),
          },
        ]}
      />
      <View
        style={[
          styles.loop,
          {
            width: loopWidth,
            height: loopHeight,
            borderColor: color,
            borderWidth,
            transform: [{ rotate: '25deg' }],
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loop: {
    borderRadius: 999,
  },
});
