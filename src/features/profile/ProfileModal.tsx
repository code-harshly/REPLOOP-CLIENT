import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { User } from '../../types';
import { localDb } from '../../db/localDb';
import { BottomSheet } from '../../components/ui/Modals';
import { Button, Input, NumberInput, Card } from '../../components/ui/BasicComponents';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, user }) => {
  const { tokens } = useTheme();

  const [name, setName] = useState(user?.name || '');
  const [heightCm, setHeightCm] = useState(user?.heightCm || 178);
  const [weightKg, setWeightKg] = useState(user?.weightKg || 80);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>(user?.unitPrefs?.weight || 'kg');

  if (!isOpen) return null;

  const handleSave = () => {
    if (!user) return;
    const now = new Date().toISOString();
    const updated: User = {
      ...user,
      name: name.trim() || user.name,
      heightCm,
      weightKg,
      unitPrefs: {
        ...user.unitPrefs,
        weight: weightUnit,
      },
      updatedAt: now,
    };
    localDb.setUser(updated);
    onClose();
  };

  const getInitials = () => {
    if (!user?.name) return 'RP';
    const parts = user.name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return user.name.slice(0, 2).toUpperCase();
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Athlete Profile">
      <View className="flex flex-col gap-4 py-2">
        {/* Avatar Display */}
        <View className="flex flex-row items-center gap-4 p-3 rounded-2xl" style={{ backgroundColor: tokens.surfaceElevated }}>
          <View
            className="w-14 h-14 rounded-full items-center justify-center"
            style={{ backgroundColor: tokens.accent }}
          >
            <Text className="font-bold text-lg" style={{ color: tokens.onAccent }}>
              {getInitials()}
            </Text>
          </View>
          <View>
            <Text className="text-base font-bold" style={{ color: tokens.textPrimary }}>
              {user?.name || 'Athlete'}
            </Text>
            <Text className="text-xs" style={{ color: tokens.textSecondary }}>
              {user?.email}
            </Text>
          </View>
        </View>

        {/* Read-only DOB notice */}
        <Card elevated className="p-3">
          <View className="flex-row justify-between items-center">
            <Text className="text-xs" style={{ color: tokens.textSecondary }}>Date of Birth:</Text>
            <Text className="text-xs font-semibold" style={{ color: tokens.textPrimary }}>
              {user?.dob || 'Not set'}
            </Text>
          </View>
          <Text className="text-[10px] mt-1" style={{ color: tokens.textDisabled }}>
            Read-only for metabolic calculations.
          </Text>
        </Card>

        <Input
          label="Display Name"
          value={name}
          onChange={setName}
        />

        <View className="flex-row gap-3">
          <View className="flex-1">
            <NumberInput
              label="Weight (kg)"
              value={weightKg}
              onChange={setWeightKg}
              step={0.5}
              min={30}
            />
          </View>
          <View className="flex-1">
            <NumberInput
              label="Height (cm)"
              value={heightCm}
              onChange={setHeightCm}
              step={1}
              min={100}
            />
          </View>
        </View>

        <View className="flex flex-col gap-1.5">
          <Text className="text-xs font-medium" style={{ color: tokens.textSecondary }}>
            Weight Display Unit
          </Text>
          <View
            className="flex-row rounded-xl p-1 gap-1 border"
            style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }}
          >
            {(['kg', 'lb'] as const).map((unit) => (
              <Pressable
                key={unit}
                onPress={() => setWeightUnit(unit)}
                className="flex-1 py-1.5 rounded-lg items-center justify-center"
                style={{
                  backgroundColor: weightUnit === unit ? tokens.accent : 'transparent',
                }}
              >
                <Text
                  className="text-xs font-semibold uppercase"
                  style={{
                    color: weightUnit === unit ? tokens.onAccent : tokens.textSecondary,
                  }}
                >
                  {unit}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Button onPress={handleSave} fullWidth className="mt-2">
          Save Changes
        </Button>
      </View>
    </BottomSheet>
  );
};
