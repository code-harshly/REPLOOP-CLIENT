import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { X } from 'lucide-react-native';
import { useTheme } from '../../theme/tokens';
import type { WorkoutDiagnostic } from './workoutDiagnostics';

interface WorkoutDiagnosticCardProps {
  diagnostic: WorkoutDiagnostic;
  onFix: () => void;
  onDismiss: () => void;
  accessibilityPrefix: string;
  monochrome?: boolean;
}

export const WorkoutDiagnosticCard: React.FC<WorkoutDiagnosticCardProps> = ({
  diagnostic,
  onFix,
  onDismiss,
  accessibilityPrefix,
  monochrome = false,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';
  const accentColor = monochrome ? '#FFFFFF' : '#00B4D8';
  const primaryTextColor = monochrome ? '#FFFFFF' : tokens.textPrimary;
  const secondaryTextColor = monochrome ? '#A0A0A0' : tokens.textSecondary;

  return (
    <View
      testID={`workout-diagnostic-${diagnostic.type}-${diagnostic.cooldownScopeId}`}
      style={{
        padding: monochrome ? 0 : 12,
        paddingVertical: monochrome ? 16 : 12,
        borderRadius: monochrome ? 0 : 16,
        borderWidth: monochrome ? 0 : 1,
        borderBottomWidth: 1,
        borderColor: monochrome ? 'transparent' : accentColor,
        borderBottomColor: monochrome ? '#292929' : accentColor,
        backgroundColor: monochrome ? 'transparent' : isDark ? '#0D1114' : tokens.surface,
        shadowColor: monochrome ? 'transparent' : accentColor,
        shadowOpacity: monochrome ? 0 : isDark ? 0.18 : 0.1,
        shadowRadius: monochrome ? 0 : 9,
        shadowOffset: { width: 0, height: 2 },
        elevation: monochrome ? 0 : 2,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: monochrome ? '#000000' : '#0D1114',
              borderWidth: monochrome ? 0 : 1,
              borderColor: accentColor,
            }}
          >
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 13, height: 13 }}
              contentFit="contain"
              accessibilityLabel="REPLOOP logo"
            />
          </View>
          <Text style={{ color: accentColor, fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>
            REPLOOP AI
          </Text>
          <Text style={{ color: secondaryTextColor, fontSize: 9, fontWeight: '700' }}>
            {diagnostic.title}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dismiss ${diagnostic.title.toLowerCase()} diagnostic for ${accessibilityPrefix}`}
          onPress={onDismiss}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 3, padding: 2 }}
        >
          <X size={15} color={secondaryTextColor} />
          <Text style={{ color: secondaryTextColor, fontSize: 10, fontWeight: '600' }}>Dismiss</Text>
        </Pressable>
      </View>

      <Text style={{ color: primaryTextColor, fontSize: 13, lineHeight: 18, fontWeight: '700', marginTop: 9 }}>
        {diagnostic.message}
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ask AI: ${diagnostic.title.toLowerCase()} for ${accessibilityPrefix}`}
        onPress={onFix}
        style={{
          alignSelf: 'flex-start',
          minHeight: 36,
          paddingHorizontal: 13,
          borderRadius: monochrome ? 8 : 12,
          backgroundColor: monochrome ? '#FFFFFF' : accentColor,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 11,
        }}
      >
        <Text style={{ color: monochrome ? '#000000' : '#001014', fontSize: 12, fontWeight: '900' }}>
          Ask AI
        </Text>
      </Pressable>
    </View>
  );
};
