import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { DietProfile, DietGoal, ActivityLevel, User } from '../../types';
import { generateId } from '../../db/localDb';
import { calculateDietTargets, calculateAge } from '../../lib/calc';
import {
  Button,
  Card,
  NumberInput,
  SegmentedControl,
} from '../../components/ui/BasicComponents';
import { BottomSheet } from '../../components/ui/Modals';

interface DietOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  currentProfile: DietProfile | null;
  onSaveProfile: (p: DietProfile) => void;
}

export const DietOnboardingModal: React.FC<DietOnboardingModalProps> = ({ isOpen, onClose, user, currentProfile, onSaveProfile }) => {
  const { tokens } = useTheme();

  const [goal, setGoal] = useState<DietGoal>(currentProfile?.goal || 'fat_loss');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(currentProfile?.activityLevel || 3);
  const [heightCm, setHeightCm] = useState(user?.heightCm || 178);
  const [weightKg, setWeightKg] = useState(user?.weightKg || 80);
  const [sex, setSex] = useState<'male' | 'female'>(user?.sex || 'male');
  const [age, setAge] = useState(() => (user?.dob ? calculateAge(user.dob) : 25));
  // Manual override: edit kcal/P/C/F directly (around the Custom button entry).
  const [manualMode, setManualMode] = useState(currentProfile?.isManualOverride || false);
  const [manualKcal, setManualKcal] = useState(currentProfile?.calorieTarget || 2400);
  const [manualProtein, setManualProtein] = useState(currentProfile?.proteinG || 160);
  const [manualCarbs, setManualCarbs] = useState(currentProfile?.carbsG || 240);
  const [manualFat, setManualFat] = useState(currentProfile?.fatG || 65);

  const calculated = useMemo(() => {
    return calculateDietTargets({
      weightKg,
      heightCm,
      age,
      sex,
      activityLevel,
      goal,
    });
  }, [weightKg, heightCm, age, sex, activityLevel, goal]);

  const handleSave = () => {
    const now = new Date().toISOString();
    const profile: DietProfile = {
      id: currentProfile?.id || generateId(),
      userId: user?.id || 'default_user',
      goal,
      activityLevel,
      calorieTarget: manualMode ? Math.max(1, Math.round(manualKcal)) : calculated.targetKcal,
      proteinG: manualMode ? Math.max(0, Math.round(manualProtein)) : calculated.proteinG,
      carbsG: manualMode ? Math.max(0, Math.round(manualCarbs)) : calculated.carbsG,
      fatG: manualMode ? Math.max(0, Math.round(manualFat)) : calculated.fatG,
      isManualOverride: manualMode,
      createdAt: currentProfile?.createdAt || now,
      updatedAt: now,
    };
    onSaveProfile(profile);
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Edit Nutrition Targets">
      <View style={styles.container}>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          {manualMode
            ? 'Manual mode: your values are used as-is and auto-calc is paused.'
            : 'Calculated using standard metabolic clinical formulas. Adjust anytime.'}
        </Text>
        <SegmentedControl
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'manual', label: 'Manual' },
          ]}
          value={manualMode ? 'manual' : 'auto'}
          onChange={(v) => setManualMode(v === 'manual')}
        />

        {manualMode ? (
          <View style={styles.section}>
            <View style={styles.grid}>
              <View style={styles.gridItem}>
                <NumberInput label="Calories (kcal)" value={manualKcal} onChange={setManualKcal} step={50} min={800} max={8000} />
              </View>
              <View style={styles.gridItem}>
                <NumberInput label="Protein (g)" value={manualProtein} onChange={setManualProtein} step={5} min={0} max={500} />
              </View>
            </View>
            <View style={styles.grid}>
              <View style={styles.gridItem}>
                <NumberInput label="Carbs (g)" value={manualCarbs} onChange={setManualCarbs} step={5} min={0} max={800} />
              </View>
              <View style={styles.gridItem}>
                <NumberInput label="Fat (g)" value={manualFat} onChange={setManualFat} step={2} min={0} max={400} />
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Primary Goal</Text>
          <SegmentedControl
            options={[
              { value: 'fat_loss', label: 'Fat Loss (-20%)' },
              { value: 'maintenance', label: 'Maintenance' },
              { value: 'muscle_gain', label: 'Surplus (+10%)' },
            ]}
            value={goal}
            onChange={setGoal}
          />
        </View>

        <View style={styles.grid}>
          <View style={styles.gridItem}>
            <NumberInput
              label="Weight (kg)"
              value={weightKg}
              onChange={setWeightKg}
              step={0.5}
              min={30}
            />
          </View>
          <View style={styles.gridItem}>
            <NumberInput
              label="Height (cm)"
              value={heightCm}
              onChange={setHeightCm}
              step={1}
              min={100}
            />
          </View>
        </View>

        {/* Sex and age both feed the Mifflin-St Jeor BMR term, so they have to
            be adjustable here — otherwise the targets are always computed from
            whatever the profile happened to default to. */}
        <View style={styles.grid}>
          <View style={styles.gridItem}>
            <NumberInput
              label="Age"
              value={age}
              onChange={setAge}
              step={1}
              min={13}
              max={100}
            />
          </View>
          <View style={styles.gridItem}>
            <Text style={[styles.label, { color: tokens.textSecondary }]}>Sex</Text>
            <SegmentedControl
              options={[
                { value: 'male', label: 'Male' },
                { value: 'female', label: 'Female' },
              ]}
              value={sex}
              onChange={setSex}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Activity Level</Text>
          <SegmentedControl
            options={[
              { value: 1, label: 'Sedentary' },
              { value: 3, label: 'Moderate' },
              { value: 5, label: 'Active' },
            ]}
            value={activityLevel}
            onChange={setActivityLevel as any}
          />
          <Text style={[styles.infoText, { color: tokens.textSecondary }]}>
            Determines your TDEE multiplier based on training frequency.
          </Text>
        </View>

        {calculated.note ? (
          <View style={[styles.noteCard, { backgroundColor: tokens.surfaceElevated, borderColor: tokens.border }]}>
            <Text style={[styles.noteText, { color: tokens.textPrimary }]}>{calculated.note}</Text>
          </View>
        ) : null}

        <Card elevated style={styles.resultsCard}>
          <View style={styles.resultsHeader}>
            <Text style={[styles.resultsTitle, { color: tokens.textSecondary }]}>Target Energy:</Text>
            <Text style={[styles.resultsValue, { color: tokens.textPrimary }]}>{manualMode ? Math.round(manualKcal) : calculated.targetKcal} kcal / day</Text>
          </View>
          <View style={[styles.macroRow, { borderTopColor: tokens.border }]}>
            <View style={styles.macroCol}>
              <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Protein</Text>
              <Text style={[styles.macroVal, { color: tokens.textPrimary }]}>{manualMode ? Math.round(manualProtein) : calculated.proteinG}g</Text>
            </View>
            <View style={styles.macroCol}>
              <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Carbs</Text>
              <Text style={[styles.macroVal, { color: tokens.textPrimary }]}>{manualMode ? Math.round(manualCarbs) : calculated.carbsG}g</Text>
            </View>
            <View style={styles.macroCol}>
              <Text style={[styles.macroLabel, { color: tokens.textSecondary }]}>Fat</Text>
              <Text style={[styles.macroVal, { color: tokens.textPrimary }]}>{manualMode ? Math.round(manualFat) : calculated.fatG}g</Text>
            </View>
          </View>
        </Card>

        <Button onPress={handleSave} fullWidth style={styles.saveButton}>
          Apply Daily Targets
        </Button>
      </View>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 20,
    gap: 16,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 18,
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    gap: 12,
  },
  gridItem: {
    flex: 1,
  },
  infoText: {
    fontSize: 10,
    fontStyle: 'italic',
  },
  noteCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  noteText: {
    fontSize: 11,
    lineHeight: 16,
  },
  resultsCard: {
    padding: 16,
    gap: 12,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultsTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  resultsValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  macroRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 12,
    justifyContent: 'space-around',
  },
  macroCol: {
    alignItems: 'center',
  },
  macroLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  macroVal: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  saveButton: {
    marginTop: 8,
  },
});
