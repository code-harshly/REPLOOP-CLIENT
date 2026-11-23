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
}

export const WorkoutDiagnosticCard: React.FC<WorkoutDiagnosticCardProps> = ({
  diagnostic,
  onFix,
  onDismiss,
  accessibilityPrefix,
}) => {
  const { tokens, resolvedMode } = useTheme();
  const isDark = resolvedMode === 'dark';

  return (
    <View
      testID={`workout-diagnostic-${diagnostic.type}-${diagnostic.cooldownScopeId}`}
      style={{
        padding: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#00B4D8',
        backgroundColor: isDark ? '#0D1114' : tokens.surface,
        shadowColor: '#00B4D8',
        shadowOpacity: isDark ? 0.18 : 0.1,
        shadowRadius: 9,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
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
              backgroundColor: '#0D1114',
              borderWidth: 1,
              borderColor: '#00B4D8',
            }}
          >
            <ExpoImage
              source={require('../../../assets/splash.png')}
              style={{ width: 13, height: 13 }}
              contentFit="contain"
              accessibilityLabel="REPLOOP logo"
            />
          </View>
          <Text style={{ color: '#00B4D8', fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>
            REPLOOP AI
          </Text>
          <Text style={{ color: tokens.textSecondary, fontSize: 9, fontWeight: '700' }}>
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
          <X size={15} color={tokens.textSecondary} />
          <Text style={{ color: tokens.textSecondary, fontSize: 10, fontWeight: '600' }}>Dismiss</Text>
        </Pressable>
      </View>

      <Text style={{ color: tokens.textPrimary, fontSize: 13, lineHeight: 18, fontWeight: '700', marginTop: 9 }}>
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
          borderRadius: 12,
          backgroundColor: '#00B4D8',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 11,
        }}
      >
        <Text style={{ color: '#001014', fontSize: 12, fontWeight: '900' }}>Ask AI</Text>
      </Pressable>
    </View>
  );
};
