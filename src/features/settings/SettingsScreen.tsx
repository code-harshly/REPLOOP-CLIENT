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
} from '../../components/ui/BasicComponents';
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
    <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
      <View className="flex flex-col gap-6 py-2 pb-32">
        {/* Header */}
        <View className="flex flex-row items-center justify-between pt-2">
          <View>
            <Text className="text-2xl font-bold" style={{ color: tokens.textPrimary }}>Settings</Text>
            <Text className="text-xs" style={{ color: tokens.textSecondary }}>Preferences & synchronization</Text>
          </View>
          <Button size="sm" variant="secondary" onPress={onBack}>Done</Button>
        </View>

        {/* Appearance */}
        <Card className="p-4 flex flex-col gap-3">
          <SectionHeader title="Appearance" subtitle="Theme selection" className="mb-1" />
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
        <Card className="p-4 flex flex-col gap-3">
          <SectionHeader title="Sync" subtitle="Offline-first status" className="mb-1" />
          <View className="flex-row justify-between py-1">
            <Text className="text-xs" style={{ color: tokens.textSecondary }}>Connectivity</Text>
            <Text className="text-xs font-bold" style={{ color: isAirplane ? tokens.destructive : tokens.textPrimary }}>
              {isAirplane ? 'Offline' : 'Online'}
            </Text>
          </View>
          {syncMessage && (
            <View className="p-3 rounded-xl bg-blue-500/10 items-center">
              <Text className="text-xs font-medium" style={{ color: tokens.textPrimary }}>{syncMessage}</Text>
            </View>
          )}
          <View className="flex flex-row gap-2">
            <Button size="sm" variant="secondary" fullWidth onPress={handleToggleAirplane}>
              {isAirplane ? 'Go Online' : 'Go Offline'}
            </Button>
            <Button size="sm" fullWidth onPress={handleManualSync} disabled={isAirplane || syncStatus.isSyncing}>
              <RefreshCw size={14} color="white" />
              <Text className="text-white ml-2">Sync</Text>
            </Button>
          </View>
        </Card>

        {/* Account */}
        <Card className="p-4 flex flex-col gap-1">
          <SectionHeader title="Account" className="mb-1" />
          <ListRow title="Athlete Profile" onPress={onOpenProfile} />
          <ListRow title="Nutrition Targets" onPress={() => setShowTargetsModal(true)} />
          <ListRow title="Export Data" onPress={handleExportCSV} borderBottom={false} />
        </Card>

        {/* Legal */}
        <Card className="p-4 flex flex-col gap-1">
          <SectionHeader title="Legal" className="mb-1" />
          <ListRow title="Medical Disclaimer" onPress={() => setShowLegalModal('disclaimer')} />
          <ListRow title="Privacy Policy" onPress={() => setShowLegalModal('privacy')} />
          <ListRow title="Terms of Service" onPress={() => setShowLegalModal('terms')} borderBottom={false} />
        </Card>

        {/* Danger */}
        <Card className="p-4 flex flex-col gap-3">
          <Button variant="secondary" fullWidth onPress={onLogout}>
            <LogOut size={16} color={tokens.textPrimary} />
            <Text className="ml-2 font-bold" style={{ color: tokens.textPrimary }}>Sign Out</Text>
          </Button>
          <Button variant="destructive" fullWidth onPress={() => setShowDeleteModal(true)}>
            <Trash2 size={16} color="white" />
            <Text className="ml-2 font-bold text-white">Delete Account</Text>
          </Button>
        </Card>
      </View>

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
        <View className="mt-4">
          <Input placeholder="Type DELETE to confirm" value={deleteConfirmText} onChange={setDeleteConfirmText} />
        </View>
      </Dialog>

      {/* Targets Modal */}
      {showTargetsModal && (
        <BottomSheet isOpen={showTargetsModal} onClose={() => setShowTargetsModal(false)} title="Edit Targets">
          <View className="p-4 gap-4">
            <NumberInput label="Energy (kcal)" value={targetKcal} onChange={setTargetKcal} step={50} min={1200} />
            <View className="flex-row gap-2">
              <View className="flex-1">
                <NumberInput label="Protein (g)" value={targetProtein} onChange={setTargetProtein} step={5} />
              </View>
              <View className="flex-1">
                <NumberInput label="Carbs (g)" value={targetCarbs} onChange={setTargetCarbs} step={5} />
              </View>
              <View className="flex-1">
                <NumberInput label="Fat (g)" value={targetFat} onChange={setTargetFat} step={5} />
              </View>
            </View>
            <Button onPress={handleSaveTargets} fullWidth>Save</Button>
          </View>
        </BottomSheet>
      )}

      {/* Legal Modal */}
      {showLegalModal && (
        <BottomSheet isOpen={!!showLegalModal} onClose={() => setShowLegalModal(null)} title="Legal">
          <View className="p-4 gap-4">
            <Text className="text-xs leading-relaxed" style={{ color: tokens.textSecondary }}>
              {showLegalModal === 'disclaimer' && "Reploop is not a medical app. Consult a doctor before starting any exercise or diet program."}
              {showLegalModal === 'privacy' && "Your data is stored locally and synced only to your account. We do not sell your health data."}
              {showLegalModal === 'terms' && "By using the app, you agree to our terms of service and assume all responsibility for your physical training."}
            </Text>
            <Button onPress={() => setShowLegalModal(null)} variant="secondary" fullWidth>Dismiss</Button>
          </View>
        </BottomSheet>
      )}
    </ScrollView>
  );
};
