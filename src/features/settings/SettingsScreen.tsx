import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { ThemeMode } from '../../types';
import { localDb } from '../../db/localDb';
import { syncEngine } from '../../sync/syncEngine';
import {
  Card,
  Button,
  SegmentedControl,
  ListRow,
  SectionHeader,
  Input,
  NumberInput,
  Screen,
} from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { Dialog, BottomSheet } from '../../components/ui/Modals';
import {
  RefreshCw,
  Trash2,
  LogOut,
} from 'lucide-react-native';

interface SettingsScreenProps {
  onBack: () => void;
  onLogout: () => void;
  onOpenProfile: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onBack,
  onLogout,
  onOpenProfile,
}) => {
  const { mode, setMode, tokens } = useTheme();
  const [syncStatus, setSyncStatus] = useState(syncEngine.getStatus());
  const [isAirplane, setIsAirplane] = useState(syncEngine.getAirplaneMode());
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Modals
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [showLegalModal, setShowLegalModal] = useState<'disclaimer' | 'privacy' | 'terms' | 'licenses' | null>(null);
  const [showTargetsModal, setShowTargetsModal] = useState(false);

  // Targets state
  const [targetKcal, setTargetKcal] = useState(2400);
  const [targetProtein, setTargetProtein] = useState(160);
  const [targetCarbs, setTargetCarbs] = useState(240);
  const [targetFat, setTargetFat] = useState(65);

  useEffect(() => {
    const unsub = syncEngine.subscribe((status) => {
      setSyncStatus(status);
      setIsAirplane(syncEngine.getAirplaneMode());
    });
    const profile = localDb.getDietProfile();
    if (profile) {
      setTargetKcal(profile.calorieTarget);
      setTargetProtein(profile.proteinG);
      setTargetCarbs(profile.carbsG);
      setTargetFat(profile.fatG);
    }
    return unsub;
  }, []);

  const handleManualSync = async () => {
    setSyncMessage('Syncing data...');
    const result = await syncEngine.triggerSync('manual_settings');
    if (result.success) {
      setSyncMessage(`Sync complete (${result.syncedCount} changes pushed).`);
    } else {
      setSyncMessage(result.message || 'Sync failed.');
    }
    setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleToggleAirplane = () => {
    const next = !isAirplane;
    setIsAirplane(next);
    syncEngine.setAirplaneMode(next);
  };

  const handleExportCSV = () => {
    // In a real native app, we'd use expo-sharing
    setSyncMessage('CSV export logic ready for native filesystem integration.');
    console.log('CSV Export requested');
  };

  const handleDeleteAccount = () => {
    if (deleteConfirmText.toLowerCase() !== 'delete') return;
    localDb.wipe();
    setShowDeleteModal(false);
    onLogout();
  };

  const handleSaveTargets = () => {
    const current = localDb.getDietProfile();
    const now = new Date().toISOString();
    localDb.saveDietProfile({
      id: current?.id || 'dp_custom',
      userId: current?.userId || 'default_user',
      goal: current?.goal || 'maintenance',
      activityLevel: current?.activityLevel || 3,
      calorieTarget: targetKcal,
      proteinG: targetProtein,
      carbsG: targetCarbs,
      fatG: targetFat,
      isManualOverride: true,
      createdAt: current?.createdAt || now,
      updatedAt: now,
    });
    setShowTargetsModal(false);
  };

  return (
    <Screen hasFloatingNav={false} safeTop>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sectionGap, paddingBottom: 60, paddingTop: SPACING.md }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: SPACING.xs }}>
          <View>
            <Text style={{ fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: tokens.textPrimary }}>Settings</Text>
            <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }}>Preferences & synchronization</Text>
          </View>
          <Button size="sm" variant="secondary" onPress={onBack}>Done</Button>
        </View>

        {/* Appearance */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Appearance" subtitle="Theme selection" />
          <SegmentedControl
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={mode}
            onChange={(val) => setMode(val as ThemeMode)}
          />
        </Card>

        {/* Sync */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Sync" subtitle="Offline-first status" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
            <Text style={{ fontSize: 12, color: tokens.textSecondary }}>Connectivity</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: isAirplane ? tokens.destructive : tokens.textPrimary }}>
              {isAirplane ? 'Offline' : 'Online'}
            </Text>
          </View>
          {syncMessage && (
            <View style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1, padding: SPACING.elementGap, borderRadius: BORDER_RADIUS.md, alignItems: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: tokens.textPrimary }}>{syncMessage}</Text>
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            <Button size="sm" variant="secondary" fullWidth onPress={handleToggleAirplane}>
              {isAirplane ? 'Go Online' : 'Go Offline'}
            </Button>
            <Button size="sm" fullWidth onPress={handleManualSync} disabled={isAirplane || syncStatus.isSyncing}>
              <RefreshCw size={14} color="white" />
              <Text style={{ color: 'white', marginLeft: 8, fontWeight: '600', fontSize: 12 }}>Sync</Text>
            </Button>
          </View>
        </Card>

        {/* Account */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Account" />
          <ListRow title="Athlete Profile" onPress={onOpenProfile} />
          <ListRow title="Nutrition Targets" onPress={() => setShowTargetsModal(true)} />
          <ListRow title="Export Data" onPress={handleExportCSV} borderBottom={false} />
        </Card>

        {/* Legal */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Legal" />
          <ListRow title="Medical Disclaimer" onPress={() => setShowLegalModal('disclaimer')} />
          <ListRow title="Privacy Policy" onPress={() => setShowLegalModal('privacy')} />
          <ListRow title="Terms of Service" onPress={() => setShowLegalModal('terms')} borderBottom={false} />
        </Card>

        {/* Danger */}
        <Card style={{ gap: SPACING.elementGap }}>
          <Button variant="secondary" fullWidth onPress={onLogout}>
            <LogOut size={16} color={tokens.textPrimary} />
            <Text style={{ marginLeft: 8, fontWeight: '700', color: tokens.textPrimary }}>Sign Out</Text>
          </Button>
          <Button variant="destructive" fullWidth onPress={() => setShowDeleteModal(true)}>
            <Trash2 size={16} color="white" />
            <Text style={{ marginLeft: 8, fontWeight: '700', color: 'white' }}>Delete Account</Text>
          </Button>
        </Card>
      </ScrollView>

      {/* Delete Dialog */}
      <Dialog
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Account?"
        description="This action is irreversible. All data will be wiped."
        confirmText="Confirm"
        confirmVariant="destructive"
        onConfirm={handleDeleteAccount}
      >
        <View style={{ marginTop: SPACING.lg }}>
          <Input placeholder="Type DELETE to confirm" value={deleteConfirmText} onChange={setDeleteConfirmText} />
        </View>
      </Dialog>

      {/* Targets Modal */}
      {showTargetsModal && (
        <BottomSheet
          isOpen={showTargetsModal}
          onClose={() => setShowTargetsModal(false)}
          title="Edit Targets"
          size="md"
        >
          <View style={{ gap: SPACING.md }}>
            <NumberInput label="Energy (kcal)" value={targetKcal} onChange={setTargetKcal} step={50} min={1200} />
            <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
              <View style={{ flex: 1 }}>
                <NumberInput label="Protein (g)" value={targetProtein} onChange={setTargetProtein} step={5} />
              </View>
              <View style={{ flex: 1 }}>
                <NumberInput label="Carbs (g)" value={targetCarbs} onChange={setTargetCarbs} step={5} />
              </View>
              <View style={{ flex: 1 }}>
                <NumberInput label="Fat (g)" value={targetFat} onChange={setTargetFat} step={5} />
              </View>
            </View>
            <Button onPress={handleSaveTargets} fullWidth>Save</Button>
          </View>
        </BottomSheet>
      )}

      {/* Legal Modal */}
      {showLegalModal && (
        <BottomSheet
          isOpen={!!showLegalModal}
          onClose={() => setShowLegalModal(null)}
          title="Legal"
          size="sm"
        >
          <View style={{ gap: SPACING.md }}>
            <Text style={{ fontSize: 13, lineHeight: 20, color: tokens.textSecondary }}>
              {showLegalModal === 'disclaimer' && "Reploop is not a medical app. Consult a doctor before starting any exercise or diet program."}
              {showLegalModal === 'privacy' && "Your data is stored locally and synced only to your account. We do not sell your health data."}
              {showLegalModal === 'terms' && "By using the app, you agree to our terms of service and assume all responsibility for your physical training."}
            </Text>
            <Button onPress={() => setShowLegalModal(null)} variant="secondary" fullWidth>Dismiss</Button>
          </View>
        </BottomSheet>
      )}
    </Screen>
  );
};
