import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { User, Sex, FitnessGoal, ActivityLevel } from '../../types';
import { localDb } from '../../db/localDb';
import { syncEngine } from '../../sync/syncEngine';
import { syncProfileToCloud } from '../auth/authService';
import { calculateAge, kgToLb, lbToKg } from '../../lib/calc';
import {
  Screen,
  Card,
  Button,
  Input,
  NumberInput,
  SegmentedControl,
  SectionHeader,
  Chip,
} from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { ChevronLeft, ChevronRight, CheckCircle2, Pencil } from 'lucide-react-native';

interface ProfileScreenProps {
  onBack: () => void;
}

const FITNESS_GOALS: { value: FitnessGoal; label: string }[] = [
  { value: 'muscle_gain', label: 'Muscle Gain' },
  { value: 'fat_loss', label: 'Fat Loss' },
  { value: 'maintenance', label: 'Maintain' },
  { value: 'strength', label: 'Strength' },
];

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: 1, label: 'Sedentary' },
  { value: 2, label: 'Light' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Active' },
  { value: 5, label: 'Athlete' },
];

const firstNameOf = (name?: string) => name?.trim().split(' ')[0] || 'Athlete';

const initialsOf = (name?: string) => {
  const first = name?.trim().split(' ')[0] || '';
  if (!first) return 'RP';
  return first.slice(0, 2).toUpperCase();
};

const GOAL_LABELS: Record<FitnessGoal, string> = {
  muscle_gain: 'Muscle Gain',
  fat_loss: 'Fat Loss',
  maintenance: 'Maintain',
  strength: 'Strength',
};

const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  1: 'Sedentary',
  2: 'Light',
  3: 'Moderate',
  4: 'Active',
  5: 'Athlete',
};

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onBack }) => {
  const { tokens } = useTheme();
  const [user, setUser] = useState<User | null>(localDb.getUser());
  const [view, setView] = useState<'overview' | 'complete'>('overview');

  React.useEffect(() => {
    const unsub = localDb.subscribe(() => setUser(localDb.getUser()));
    return unsub;
  }, []);

  const persist = (updated: User, syncReason: string) => {
    localDb.setUser(updated);
    setUser(updated);
    syncProfileToCloud(updated).catch(() => {});
    syncEngine.triggerSync(syncReason).catch(() => {});
  };

  if (!user) {
    return (
      <Screen hasFloatingNav={false} style={{ paddingTop: 4 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <Text style={{ fontSize: 14, color: tokens.textSecondary }}>No profile found.</Text>
          <Button variant="secondary" onPress={onBack} style={{ marginTop: 16 }}>
            Back
          </Button>
        </View>
      </Screen>
    );
  }

  if (view === 'complete') {
    return (
      <CompleteProfileForm
        user={user}
        onBack={() => setView('overview')}
        onSave={(updated) => {
          persist(updated, 'profile_complete');
          setView('overview');
        }}
      />
    );
  }

  return <ProfileOverview user={user} onBack={onBack} onEdit={() => setView('complete')} persist={persist} />;
};

/* ── Overview page ─────────────────────────────────────────────── */

const ProfileOverview: React.FC<{
  user: User;
  onBack: () => void;
  onEdit: () => void;
  persist: (u: User, reason: string) => void;
}> = ({ user, onBack, onEdit, persist }) => {
  const { tokens } = useTheme();
  const weightUnit = user.unitPrefs?.weight || 'kg';
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(user.name);
  const [nameError, setNameError] = useState<string | null>(null);

  const checks = [
    user.name.trim().length > 0,
    !!user.dobSet,
    !!user.sexSet,
    !!user.profileCompleted,
    !!user.fitnessGoal,
    !!user.activityLevel,
  ];
  const done = checks.filter(Boolean).length;
  const percent = Math.round((done / checks.length) * 100);

  const age = user.dobSet ? calculateAge(user.dob) : null;
  const displayWeight =
    weightUnit === 'lb' ? `${Math.round(kgToLb(user.weightKg))} lb` : `${user.weightKg} kg`;

  const setWeightUnit = (unit: 'kg' | 'lb') => {
    if (unit === weightUnit) return;
    persist(
      { ...user, unitPrefs: { ...user.unitPrefs, weight: unit }, updatedAt: new Date().toISOString() },
      'profile_unit'
    );
  };

  return (
    <Screen hasFloatingNav={false} style={{ paddingTop: 4 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: SPACING.sectionGap, paddingBottom: 60, paddingTop: SPACING.md }}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: SPACING.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable
              onPress={onBack}
              accessibilityLabel="Back"
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: tokens.surfaceElevated,
                borderWidth: 1,
                borderColor: tokens.border,
              }}
            >
              <ChevronLeft size={20} color={tokens.textPrimary} />
            </Pressable>
            <View>
              <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>
                Profile
              </Text>
              <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }}>
                {percent}% complete
              </Text>
            </View>
          </View>
          <Button size="sm" variant="secondary" onPress={onBack}>
            Done
          </Button>
        </View>

        {/* Identity */}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tokens.accent,
            }}
          >
            <Text style={{ fontWeight: '800', fontSize: 18, color: tokens.onAccent }}>
              {initialsOf(user.name)}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: tokens.textPrimary }}>
              {firstNameOf(user.name)}
            </Text>
            <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }}>
              {user.email}
            </Text>
          </View>
        </Card>

        {/* Display name */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Display Name" subtitle="Shown across the app" />
          {editingName ? (
            <View style={{ gap: SPACING.elementGap }}>
              <Input
                label="Display Name"
                value={draftName}
                onChange={(v) => {
                  setDraftName(v);
                  setNameError(null);
                }}
                placeholder="Alex"
              />
              {nameError && (
                <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.destructive }}>
                  {nameError}
                </Text>
              )}
              <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                <View style={{ flex: 1 }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      setEditingName(false);
                      setDraftName(user.name);
                      setNameError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    size="sm"
                    onPress={() => {
                      if (!draftName.trim()) {
                        setNameError('Please enter a name.');
                        return;
                      }
                      persist(
                        { ...user, name: draftName.trim(), updatedAt: new Date().toISOString() },
                        'profile_name'
                      );
                      setEditingName(false);
                      setNameError(null);
                    }}
                  >
                    Save
                  </Button>
                </View>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => {
                setDraftName(user.name);
                setNameError(null);
                setEditingName(true);
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 8,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
                {firstNameOf(user.name)}
              </Text>
              <Pencil size={16} color={tokens.textSecondary} />
            </Pressable>
          )}
        </Card>

        {/* Completeness */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader
            title={user.profileCompleted ? 'Profile complete' : 'Complete your profile'}
            subtitle={
              user.profileCompleted
                ? 'Add or update training details anytime.'
                : 'Add your details for smarter targets & analysis.'
            }
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              style={{
                flex: 1,
                height: 8,
                borderRadius: 999,
                backgroundColor: tokens.border,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  height: '100%',
                  width: `${percent}%`,
                  borderRadius: 999,
                  backgroundColor: tokens.accent,
                }}
              />
            </View>
            <Text style={{ fontSize: 12, fontWeight: '800', color: tokens.textPrimary }}>
              {percent}%
            </Text>
          </View>
          <Pressable
            onPress={onEdit}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 12,
              paddingHorizontal: 4,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ fontSize: 14, fontWeight: '700', color: tokens.textPrimary }}>
              {user.profileCompleted ? 'Edit profile details' : 'Complete profile'}
            </Text>
            <ChevronRight size={18} color={tokens.textSecondary} />
          </Pressable>
        </Card>

        {/* Body stats */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Body" subtitle="Used for calorie & strength analysis" />
          <StatRow label="Weight" value={displayWeight} />
          <StatRow label="Height" value={`${user.heightCm} cm`} />
          <StatRow label="Age" value={age !== null ? `${age} yrs` : 'Not set'} />
          <StatRow
            label="Gender"
            value={user.sexSet ? (user.sex === 'male' ? 'Male' : 'Female') : 'Not set'}
            last
          />
        </Card>

        {/* Training */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Training" />
          <StatRow
            label="Goal"
            value={user.fitnessGoal ? GOAL_LABELS[user.fitnessGoal] : 'Not set'}
          />
          <StatRow
            label="Activity"
            value={user.activityLevel ? ACTIVITY_LABELS[user.activityLevel] : 'Not set'}
            last
          />
        </Card>

        {/* Weight unit */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Weight Display Unit" subtitle="Applies to every analysis screen" />
          <View
            style={{
              flexDirection: 'row',
              borderRadius: BORDER_RADIUS.md,
              padding: 4,
              gap: 4,
              borderWidth: 1,
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.border,
            }}
          >
            {(['kg', 'lb'] as const).map((unit) => (
              <Pressable
                key={unit}
                onPress={() => setWeightUnit(unit)}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 9,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: weightUnit === unit ? tokens.accent : 'transparent',
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    color: weightUnit === unit ? tokens.onAccent : tokens.textSecondary,
                  }}
                >
                  {unit}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
};

const StatRow: React.FC<{ label: string; value: string; last?: boolean }> = ({
  label,
  value,
  last,
}) => {
  const { tokens } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: tokens.border,
      }}
    >
      <Text style={{ fontSize: 13, color: tokens.textSecondary }}>{label}</Text>
      <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.textPrimary }}>{value}</Text>
    </View>
  );
};

/* ── Complete-profile form ─────────────────────────────────────── */

const CompleteProfileForm: React.FC<{
  user: User;
  onBack: () => void;
  onSave: (u: User) => void;
}> = ({ user, onBack, onSave }) => {
  const { tokens } = useTheme();
  const weightUnit = user.unitPrefs?.weight || 'kg';

  const [name, setName] = useState(firstNameOf(user.name) === 'Athlete' ? '' : user.name);
  const [dob, setDob] = useState(user.dobSet ? user.dob : '');
  const [sex, setSex] = useState<Sex>(user.sex);
  const [heightCm, setHeightCm] = useState(user.heightCm);
  const [weightKg, setWeightKg] = useState(user.weightKg);
  const [fitnessGoal, setFitnessGoal] = useState<FitnessGoal | undefined>(user.fitnessGoal);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel | undefined>(user.activityLevel);
  const [error, setError] = useState<string | null>(null);

  const displayWeight =
    weightUnit === 'lb' ? Math.round(kgToLb(weightKg) * 10) / 10 : weightKg;

  const handleWeightChange = (displayVal: number) => {
    setWeightKg(weightUnit === 'lb' ? Math.round(lbToKg(displayVal) * 10) / 10 : displayVal);
  };

  const handleSave = () => {
    setError(null);
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim()) || isNaN(new Date(dob.trim()).getTime())) {
      setError('Date of birth must be YYYY-MM-DD.');
      return;
    }
    const age = calculateAge(dob.trim());
    if (age < 13 || age > 120) {
      setError('Age must be between 13 and 120.');
      return;
    }
    if (!fitnessGoal) {
      setError('Please pick a training goal.');
      return;
    }
    if (!activityLevel) {
      setError('Please pick your activity level.');
      return;
    }
    onSave({
      ...user,
      name: name.trim(),
      dob: dob.trim(),
      sex,
      heightCm,
      weightKg,
      fitnessGoal,
      activityLevel,
      profileCompleted: true,
      dobSet: true,
      sexSet: true,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <Screen hasFloatingNav={false} style={{ paddingTop: 4 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: SPACING.sectionGap, paddingBottom: 60, paddingTop: SPACING.md }}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: SPACING.xs }}>
          <Pressable
            onPress={onBack}
            accessibilityLabel="Back to profile"
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tokens.surfaceElevated,
              borderWidth: 1,
              borderColor: tokens.border,
            }}
          >
            <ChevronLeft size={20} color={tokens.textPrimary} />
          </Pressable>
          <View>
            <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>
              Complete Profile
            </Text>
            <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }}>
              Powers calories, targets & analysis
            </Text>
          </View>
        </View>

        {error && (
          <View
            style={{
              padding: 12,
              borderRadius: BORDER_RADIUS.md,
              borderWidth: 1,
              backgroundColor: tokens.surfaceElevated,
              borderColor: tokens.destructive,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: tokens.destructive }}>{error}</Text>
          </View>
        )}

        {/* Basics */}
        <Card style={{ gap: 4 }}>
          <SectionHeader title="Basics" />
          <Input label="Display Name" value={name} onChange={setName} placeholder="Alex" />
          <Input label="Date of Birth" value={dob} onChange={setDob} placeholder="YYYY-MM-DD" />
          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 13, fontWeight: '500', marginBottom: 8, color: tokens.textSecondary }}>
              Gender
            </Text>
            <SegmentedControl
              options={[
                { value: 'male', label: 'Male' },
                { value: 'female', label: 'Female' },
              ]}
              value={sex}
              onChange={(v) => setSex(v as Sex)}
            />
          </View>
        </Card>

        {/* Body */}
        <Card style={{ gap: 4 }}>
          <SectionHeader title="Body" />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <NumberInput
                label={`Weight (${weightUnit})`}
                value={displayWeight}
                onChange={handleWeightChange}
                step={weightUnit === 'lb' ? 1 : 0.5}
                min={weightUnit === 'lb' ? 66 : 30}
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <NumberInput label="Height (cm)" value={heightCm} onChange={setHeightCm} step={1} min={100} />
            </View>
          </View>
        </Card>

        {/* Goal */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Training Goal" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {FITNESS_GOALS.map((g) => (
              <Chip key={g.value} label={g.label} selected={fitnessGoal === g.value} onPress={() => setFitnessGoal(g.value)} />
            ))}
          </View>
        </Card>

        {/* Activity */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Activity Level" subtitle="Drives daily calorie targets" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {ACTIVITY_LEVELS.map((a) => (
              <Chip
                key={a.value}
                label={a.label}
                selected={activityLevel === a.value}
                onPress={() => setActivityLevel(a.value)}
              />
            ))}
          </View>
        </Card>

        <Button fullWidth size="lg" onPress={handleSave}>
          <CheckCircle2 size={16} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', marginLeft: 8, fontWeight: '700', fontSize: 16 }}>
            Save Profile
          </Text>
        </Button>
      </ScrollView>
    </Screen>
  );
};
