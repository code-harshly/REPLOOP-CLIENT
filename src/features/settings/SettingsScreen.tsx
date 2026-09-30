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
import { PremiumSheet } from '../explore/PremiumSheet';
import { FREE_TEMPLATE_LIMIT, isPremiumUser } from '../../lib/premium';
import {
  RefreshCw,
  Trash2,
  LogOut,
} from 'lucide-react-native';

interface SettingsScreenProps {
  onBack: () => void;
  onLogout: () => void;
  onOpenProfile: () => void;
  onOpenMyCoach: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onBack,
  onLogout,
  onOpenProfile,
  onOpenMyCoach,
}) => {
  const { mode, setMode, tokens } = useTheme();
  const [syncStatus, setSyncStatus] = useState(syncEngine.getStatus());
  const [isAirplane, setIsAirplane] = useState(syncEngine.getAirplaneMode());
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Modals
  const [showPremium, setShowPremium] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState<'disclaimer' | 'privacy' | 'terms' | 'licenses' | null>(null);
  const [showTargetsModal, setShowTargetsModal] = useState(false);
  // Rerender when the store changes (e.g. premium activated in the sheet).
  const [, setStoreTick] = useState(0);
  useEffect(() => localDb.subscribe(() => setStoreTick((t) => t + 1)), []);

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
    setTimeout(() => setSyncMessage(null), 8000);
  };

  const handleTestCloud = async () => {
    setSyncMessage('Testing cloud connection...');
    try {
      const { testCloudConnection } = await import('../../sync/supabaseBackend');
      const res = await testCloudConnection();
      setSyncMessage(res.message);
    } catch (e: any) {
      setSyncMessage(e?.message || 'Cloud test failed.');
    }
    setTimeout(() => setSyncMessage(null), 8000);
  };

  const handleToggleAirplane = () => {
    const next = !isAirplane;
    setIsAirplane(next);
    syncEngine.setAirplaneMode(next);
  };

  const handleExportCSV = async () => {
    // GDPR / CCPA portability. Built and shared entirely on-device so it works
    // offline and the data never transits a server we control.
    setIsExporting(true);
    try {
      const sessions = localDb.getSessions();
      const sets = localDb.getSets();
      const foods = localDb.getFoodLogs();
      const water = localDb.getWaterLogs();
      const templates = localDb.getTemplates();
      const customFoods = localDb.getCustomFoods();
      const recipes = localDb.getRecipes();

      const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines: string[] = ['type,id,date,detail'];

      sessions.forEach((s) =>
        lines.push(['session', cell(s.id), cell(s.startedAt), cell(`${s.name} (${s.status})`)].join(','))
      );
      sets.forEach((st) =>
        lines.push(['set', cell(st.id), cell(st.performedAt), cell(`${st.exerciseId} ${st.weightKg}kg x ${st.reps} (${st.type})`)].join(','))
      );
      templates.forEach((t) =>
        lines.push(['template', cell(t.id), cell(t.updatedAt), cell(`${t.name} — ${t.exercises.length} exercises`)].join(','))
      );
      foods.forEach((f) =>
        lines.push(['foodLog', cell(f.id), cell(f.date), cell(`${f.name} ${f.grams}g ${f.kcal}kcal P${f.proteinG} C${f.carbsG} F${f.fatG} (${f.mealSlot})`)].join(','))
      );
      water.forEach((w) => lines.push(['waterLog', cell(w.id), cell(w.date), cell(`${w.amountMl} ml`)].join(',')));
      customFoods.forEach((f) =>
        lines.push(['customFood', cell(f.id), cell(f.updatedAt), cell(`${f.name} ${f.kcalPer100g}kcal/100g`)].join(','))
      );
      recipes.forEach((r) =>
        lines.push(['recipe', cell(r.id), cell(r.updatedAt), cell(`${r.name} — ${r.totalKcal}kcal, ${r.items.length} items`)].join(','))
      );

      const csv = lines.join('\n');
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `reploop-export-${stamp}.csv`;

      const FS = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy');
      const uri = `${FS.cacheDirectory}${filename}`;
      await FS.writeAsStringAsync(uri, csv, { encoding: 'utf8' });

      const Sharing = require('expo-sharing') as typeof import('expo-sharing');
      if (!(await Sharing.isAvailableAsync())) {
        setSyncMessage(`Export ready (${lines.length - 1} rows), but sharing is unavailable on this device.`);
      } else {
        await Sharing.shareAsync(uri, {
          mimeType: 'text/csv',
          dialogTitle: 'Export REPLOOP data',
          UTI: 'public.comma-separated-values-text',
        });
        setSyncMessage(`Exported ${lines.length - 1} rows.`);
      }
    } catch (e: any) {
      setSyncMessage(`Export failed: ${e?.message || 'unknown error'}`);
    } finally {
      setIsExporting(false);
      setTimeout(() => setSyncMessage(null), 5000);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.toLowerCase() !== 'delete') return;
    setIsDeleting(true);
    // Erase cloud data first (RLS scopes it to the signed-in athlete), then
    // wipe the device. Both are best-effort so a flaky connection can never
    // strand the local copy.
    let cloudMessage = '';
    try {
      const { deleteCloudAccount } = await import('../../sync/supabaseBackend');
      const result = await deleteCloudAccount();
      if (!result.ok) cloudMessage = ` Cloud deletion incomplete: ${result.message}`;
    } catch (e: any) {
      cloudMessage = ' Cloud deletion failed (you appear to be offline).';
    }
    try {
      const { signOut } = await import('../auth/authService');
      await signOut();
    } catch { /* ignore */ }
    await localDb.wipe();
    setIsDeleting(false);
    setShowDeleteModal(false);
    setDeleteConfirmText('');
    setSyncMessage(`Account deleted.${cloudMessage}`);
    setTimeout(() => setSyncMessage(null), 6000);
  };

  const handleSaveTargets = () => {
    const current = localDb.getDietProfile();
    const now = new Date().toISOString();
    localDb.saveDietProfile({
      id: current?.id || 'dp_custom',
      userId: current?.userId || localDb.getUser()?.id || 'default_user',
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
    <Screen style={{ paddingTop: 4 }}>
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
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
            <Text style={{ fontSize: 12, color: tokens.textSecondary }}>Pending upload</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: syncStatus.pendingCount > 0 ? tokens.destructive : tokens.textPrimary }}>
              {syncStatus.pendingCount} change{syncStatus.pendingCount === 1 ? '' : 's'}
            </Text>
          </View>
          {syncStatus.lastSyncAt && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
              <Text style={{ fontSize: 12, color: tokens.textSecondary }}>Last synced</Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: tokens.textPrimary }}>
                {new Date(syncStatus.lastSyncAt).toLocaleString()}
              </Text>
            </View>
          )}
          {syncStatus.lastError && (
            <View style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive, borderWidth: 1, padding: SPACING.elementGap, borderRadius: BORDER_RADIUS.md }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.destructive }}>Sync error: {syncStatus.lastError}</Text>
              <Text style={{ fontSize: 11, marginTop: 4, color: tokens.textSecondary }}>Your data is safe on this device. Fix the error, then tap Sync — do not log out before pending changes reach 0.</Text>
            </View>
          )}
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
          <Button size="sm" variant="secondary" fullWidth onPress={handleTestCloud} disabled={isAirplane}>
            Test cloud connection
          </Button>
        </Card>

        {/* Account */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Account" />
          <ListRow title="Athlete Profile" onPress={onOpenProfile} />
          <ListRow
            title="Premium"
            subtitle={
              isPremiumUser(localDb.getUser())
                ? 'Active — unlimited templates'
                : `Up to ${FREE_TEMPLATE_LIMIT} templates free`
            }
            onPress={() => setShowPremium(true)}
          />
          <ListRow title="My Coach" subtitle="Pairing, sharing & messages" onPress={onOpenMyCoach} />
          <ListRow title="Nutrition Targets" onPress={() => setShowTargetsModal(true)} />
          <ListRow
            title={isExporting ? 'Preparing export…' : 'Export Data'}
            onPress={handleExportCSV}
            borderBottom={false}
          />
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

      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} />

      {/* Delete Dialog */}
      <Dialog
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Account?"
        description="This action is irreversible. Your cloud data and this device's copy are both erased."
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
