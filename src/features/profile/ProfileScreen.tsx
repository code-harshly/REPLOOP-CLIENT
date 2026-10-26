import React, { useState } from 'react';
import { Alert, View, Text, ScrollView, Pressable, Modal } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/tokens';
import { User, Sex, FitnessGoal, ActivityLevel } from '../../types';
import { localDb } from '../../db/localDb';
import { syncEngine } from '../../sync/syncEngine';
import { syncProfileToCloud } from '../auth/authService';
import { calculateAge, kgToLb, lbToKg, validateDob } from '../../lib/calc';
import {
  Screen,
  Card,
  Button,
  Input,
  NumberInput,
  SegmentedControl,
  SectionHeader,
  Chip,
  DobInput,
} from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { ChevronLeft, ChevronRight, CheckCircle2, Pencil, AlertCircle, Trash2, Crown } from 'lucide-react-native';
import { Dialog } from '../../components/ui/Modals';
import { premiumStatus } from '../../lib/premium';
import { PremiumSheet } from '../explore/PremiumSheet';
import { LeaderboardSetupScreen, type LeaderboardSetup } from '../leaderboard/LeaderboardSetupScreen';
import { saveLeaderboardSetup } from '../leaderboard/leaderboardService';
import {
  pickProfilePicture,
  uploadProfilePicture,
  saveProfilePictureUrl,
  removeProfilePicture,
} from './profilePictureService';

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
      <Screen style={{ paddingTop: 4 }}>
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
  // Danger zone lives here — deliberately tucked at the bottom of Profile
  // instead of Settings so it is never one tap away.
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [showPremium, setShowPremium] = useState(false);
  const [showLeaderboardSetup, setShowLeaderboardSetup] = useState(false);
  const [savingLeaderboardSetup, setSavingLeaderboardSetup] = useState(false);
  const [leaderboardSetupError, setLeaderboardSetupError] = useState<string | null>(null);
  const [pictureBusy, setPictureBusy] = useState(false);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const premium = premiumStatus(user);

  const saveGymSettings = async (setup: LeaderboardSetup) => {
    if (savingLeaderboardSetup) return;
    setSavingLeaderboardSetup(true);
    setLeaderboardSetupError(null);
    try {
      await saveLeaderboardSetup(setup);
      setShowLeaderboardSetup(false);
    } catch (e) {
      setLeaderboardSetupError(
        e instanceof Error ? e.message : 'Could not save leaderboard settings.'
      );
    } finally {
      setSavingLeaderboardSetup(false);
    }
  };

  const handleChangePicture = async () => {
    if (pictureBusy) return;
    setPictureBusy(true);
    setPictureError(null);
    try {
      const asset = await pickProfilePicture();
      if (!asset) return;
      const avatarUrl = await uploadProfilePicture(asset);
      await saveProfilePictureUrl(avatarUrl);
      persist({ ...user, avatarUrl, updatedAt: new Date().toISOString() }, 'profile_picture');
    } catch (e) {
      setPictureError(e instanceof Error ? e.message : 'Could not update your profile picture.');
    } finally {
      setPictureBusy(false);
    }
  };

  const handleRemovePicture = async () => {
    if (pictureBusy) return;
    setPictureBusy(true);
    setPictureError(null);
    try {
      await saveProfilePictureUrl(null);
      persist({ ...user, avatarUrl: null, updatedAt: new Date().toISOString() }, 'profile_picture_remove');
      await removeProfilePicture();
    } catch (e) {
      setPictureError(e instanceof Error ? e.message : 'Could not remove your profile picture.');
    } finally {
      setPictureBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.toLowerCase() !== 'delete') return;
    setIsDeleting(true);
    // Do not wipe local data or sign out unless the server confirms the
    // authenticated account and its cloud records were deleted.
    try {
      const { deleteCloudAccount } = await import('../../sync/supabaseBackend');
      const result = await deleteCloudAccount();
      if (!result.ok) {
        Alert.alert('Account not deleted', result.message);
        return;
      }
      const { signOut } = await import('../auth/authService');
      await signOut();
      await localDb.wipe();
      const { resetOnboardingForNewUser } = await import('../onboarding/onboardingService');
      if (user?.id) await resetOnboardingForNewUser(user.id);
      const { clearDirectorySnapshot, clearMyCoachSnapshot, clearThreadSnapshots } = await import(
        '../mycoach/myCoachService'
      );
      clearDirectorySnapshot();
      clearMyCoachSnapshot();
      await clearThreadSnapshots(user?.id);
    } catch (error) {
      Alert.alert(
        'Account deletion incomplete',
        error instanceof Error ? error.message : 'Please retry account deletion.'
      );
      return;
    } finally {
      setIsDeleting(false);
    }
    setShowDeleteModal(false);
    setDeleteConfirmText('');
  };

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
    <Screen style={{ paddingTop: 4 }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: SPACING.sectionGap, paddingBottom: 60, paddingTop: SPACING.md }}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: SPACING.xs }}>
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
        </View>

        {/* Identity hero */}
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Pressable
            onPress={() => void handleChangePicture()}
            disabled={pictureBusy}
            accessibilityRole="button"
            accessibilityLabel={user.avatarUrl ? 'Change profile picture' : 'Add profile picture'}
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tokens.accent,
              borderWidth: 2,
              borderColor: tokens.border,
              overflow: 'hidden',
            }}
          >
            {user.avatarUrl ? (
              <ExpoImage source={{ uri: user.avatarUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            ) : (
              <Text style={{ fontWeight: '800', fontSize: 22, color: tokens.onAccent }}>
                {initialsOf(user.name)}
              </Text>
            )}
          </Pressable>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.3, color: tokens.textPrimary }}>
                {firstNameOf(user.name)}
              </Text>
              {premium.state === 'active' ? (
                <Pressable
                  onPress={() => setShowPremium(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Premium active. View your plan."
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Crown size={14} color={tokens.premium ?? tokens.accent} />
                  <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: tokens.premium ?? tokens.accent }}>
                    PREMIUM
                  </Text>
                </Pressable>
              ) : premium.state === 'expired' ? (
                <Pressable
                  onPress={() => setShowPremium(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Premium expired. Renew your plan."
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: tokens.destructive,
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: tokens.destructive }}>
                    EXPIRED
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }} numberOfLines={1}>
              {user.email}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
              <Pressable onPress={() => void handleChangePicture()} disabled={pictureBusy}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.accent }}>
                  {pictureBusy ? 'Saving photo…' : user.avatarUrl ? 'Change photo' : 'Add photo'}
                </Text>
              </Pressable>
              {user.avatarUrl ? (
                <Pressable onPress={() => void handleRemovePicture()} disabled={pictureBusy}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.destructive }}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
            <View
              style={{
                alignSelf: 'flex-start',
                marginTop: 6,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: tokens.border,
                backgroundColor: tokens.surfaceElevated,
              }}
            >
              <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: tokens.textSecondary }}>
                {user.profileCompleted ? 'PROFILE COMPLETE' : `${done} OF ${checks.length} STEPS DONE`}
              </Text>
            </View>
          </View>
        </Card>
        {pictureError ? (
          <Text accessibilityRole="alert" style={{ fontSize: 12, color: tokens.destructive }}>
            {pictureError}
          </Text>
        ) : null}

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

        {/* Completeness hero */}
        <Card style={{ gap: SPACING.elementGap }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', letterSpacing: -0.3, color: tokens.textPrimary }}>
                {user.profileCompleted ? 'Profile complete' : 'Complete your profile'}
              </Text>
              <Text style={{ fontSize: 12, marginTop: 4, color: tokens.textSecondary }}>
                {user.profileCompleted
                  ? 'Add or update training details anytime.'
                  : 'Add your details for smarter targets & analysis.'}
              </Text>
            </View>
            <Text style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>
              {percent}%
            </Text>
          </View>
          <View
            style={{
              height: 12,
              borderRadius: 999,
              backgroundColor: tokens.surfaceElevated,
              borderWidth: 1,
              borderColor: tokens.border,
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
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            onPress={onEdit}
            icon={<ChevronRight size={16} color={tokens.textPrimary} />}
          >
            {user.profileCompleted ? 'Edit profile details' : 'Complete profile'}
          </Button>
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

        {/* Leaderboard gym */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader
            title="Leaderboard Gym"
            subtitle="Choose the gym group used for your leaderboard ranking."
          />
          <Text style={{ fontSize: 14, fontWeight: '700', color: user.leaderboardGymId ? tokens.textPrimary : tokens.textDisabled }}>
            {user.leaderboardGymId
              ? `${user.leaderboardGymName || 'Selected gym'}${user.leaderboardGymCity ? ` · ${user.leaderboardGymCity}` : ''}`
              : 'No gym selected'}
          </Text>
          <Button
            size="sm"
            variant="secondary"
            fullWidth
            onPress={() => {
              setLeaderboardSetupError(null);
              setShowLeaderboardSetup(true);
            }}
          >
            {user.leaderboardGymId ? 'Change gym' : 'Choose a gym'}
          </Button>
        </Card>

        {/* Weight unit */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Weight Display Unit" subtitle="Applies to every analysis screen" />
          <SegmentedControl
            options={[
              { value: 'kg', label: 'KG' },
              { value: 'lb', label: 'LB' },
            ]}
            value={weightUnit}
            onChange={(unit) => setWeightUnit(unit as 'kg' | 'lb')}
          />
        </Card>

        {/* Danger zone — tucked at the very bottom, low emphasis */}
        <Pressable
          onPress={() => {
            setDeleteConfirmText('');
            setShowDeleteModal(true);
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, alignItems: 'center', paddingVertical: 8 })}
        >
          <Text style={{ fontSize: 12, fontWeight: '500', color: tokens.textDisabled }}>
            Delete Account
          </Text>
        </Pressable>
      </ScrollView>

      <Dialog
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Account?"        description="This action is irreversible. Your cloud data and this device's copy are both erased."
        icon={
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: tokens.destructive,
            }}
          >
            <Trash2 size={20} color="#FFFFFF" />
          </View>
        }
        confirmText={isDeleting ? 'Deleting…' : 'Confirm'}
        confirmVariant="destructive"
        onConfirm={handleDeleteAccount}
      >
        <View style={{ marginTop: SPACING.lg }}>
          <Input
            placeholder="Type DELETE to confirm"
            value={deleteConfirmText}
            onChange={setDeleteConfirmText}
          />
        </View>
      </Dialog>

      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} />
      <Modal
        visible={showLeaderboardSetup}
        animationType="slide"
        onRequestClose={() => {
          if (!savingLeaderboardSetup) setShowLeaderboardSetup(false);
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bg }} edges={['top', 'bottom', 'left', 'right']}>
          <LeaderboardSetupScreen
            initialSetup={{
              cohort: 'gym',
              gymId: user.leaderboardGymId ?? null,
              gymName: user.leaderboardGymName ?? '',
              gymCity: user.leaderboardGymCity ?? '',
              optIn: user.leaderboardOptIn ?? false,
            }}
            submitError={leaderboardSetupError}
            isSaving={savingLeaderboardSetup}
            onBack={() => {
              if (!savingLeaderboardSetup) setShowLeaderboardSetup(false);
            }}
            onComplete={(setup) => void saveGymSettings(setup)}
          />
        </SafeAreaView>
      </Modal>
    </Screen>
  );
};

const StatRow: React.FC<{ label: string; value: string; last?: boolean }> = ({
  label,
  value,
  last,
}) => {
  const { tokens } = useTheme();
  const isUnset = value === 'Not set';
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: tokens.border,
      }}
    >
      <Text style={{ fontSize: 13, color: tokens.textSecondary }}>{label}</Text>
      <Text
        style={{
          fontSize: 13,
          fontWeight: isUnset ? '500' : '700',
          color: isUnset ? tokens.textDisabled : tokens.textPrimary,
        }}
      >
        {value}
      </Text>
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
    // Same validator as sign-up, so the age gate cannot be bypassed by editing
    // the profile instead. It also rejects dates that parse but do not exist
    // (e.g. 2020-02-31), which a bare regex would wave through.
    const dobCheck = validateDob(dob);
    if (!dobCheck.ok) {
      setError(dobCheck.error);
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
    <Screen style={{ paddingTop: 4 }}>
      <View style={{ flex: 1 }}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: SPACING.sectionGap, paddingBottom: 24, paddingTop: SPACING.md }}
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
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 14,
                borderRadius: BORDER_RADIUS.md,
                borderWidth: 1,
                backgroundColor: tokens.surfaceElevated,
                borderColor: tokens.destructive,
              }}
            >
              <AlertCircle size={18} color={tokens.destructive} />
              <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: tokens.destructive }}>{error}</Text>
            </View>
          )}

          {/* 01 Basics */}
          <Card style={{ gap: 4 }}>
            <SectionHeader title="01 · Basics" />
            <Input label="Display Name" value={name} onChange={setName} placeholder="Alex" />
            <DobInput value={dob} onChange={setDob} />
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

          {/* 02 Body */}
          <Card style={{ gap: 4 }}>
            <SectionHeader title="02 · Body" />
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

          {/* 03 Goal */}
          <Card style={{ gap: SPACING.elementGap }}>
            <SectionHeader title="03 · Training Goal" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {FITNESS_GOALS.map((g) => (
                <Chip key={g.value} label={g.label} selected={fitnessGoal === g.value} onPress={() => setFitnessGoal(g.value)} />
              ))}
            </View>
          </Card>

          {/* 04 Activity */}
          <Card style={{ gap: SPACING.elementGap }}>
            <SectionHeader title="04 · Activity Level" subtitle="Drives daily calorie targets" />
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
        </ScrollView>

        {/* Pinned save footer */}
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: tokens.border,
            backgroundColor: tokens.bg,
            paddingTop: 12,
            paddingBottom: 12,
          }}
        >
          <Button
            fullWidth
            size="lg"
            onPress={handleSave}
            icon={<CheckCircle2 size={16} color={tokens.onAccent} />}
          >
            Save Profile
          </Button>
        </View>
      </View>
    </Screen>
  );
};
