import React, { useState, useEffect } from 'react';
import { Alert, Linking, Pressable, View, Text, ScrollView } from 'react-native';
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
  NumberInput,
  Screen,
  GlassSwitch,
} from '../../components/ui/BasicComponents';
import { SPACING, BORDER_RADIUS } from '../../theme/spacing';
import { BottomSheet } from '../../components/ui/Modals';
import { PremiumSheet } from '../explore/PremiumSheet';
import { ReportProblemCard } from './ReportProblemCard';
import { FREE_TEMPLATE_LIMIT, premiumStatus } from '../../lib/premium';
import {
  isAnalyticsConfigured,
  isAnalyticsEnabled,
  setAnalyticsEnabled,
} from '../../lib/analytics';
import { activeAiCoachConsent } from '../../lib/consents';
import {
  RefreshCw,
  LogOut,
  Wifi,
  WifiOff,
  User,
  Crown,
  Users,
  Target,
  Download,
  FileText,
  ShieldAlert,
  ScrollText,
  AlertTriangle,
  ExternalLink,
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
  const [analyticsEnabled, setAnalyticsEnabledState] = useState(isAnalyticsEnabled());
  const [analyticsBusy, setAnalyticsBusy] = useState(false);

  // Modals
  const [showPremium, setShowPremium] = useState(false);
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

  const handleToggleAnalytics = async (nextEnabled: boolean) => {
    if (analyticsBusy) return;
    setAnalyticsBusy(true);
    try {
      await setAnalyticsEnabled(nextEnabled);
      setAnalyticsEnabledState(nextEnabled);
    } catch (error) {
      Alert.alert(
        'Could not update analytics preference',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setAnalyticsBusy(false);
    }
  };

  const handleWithdrawAiCoachConsent = () => {
    const consent = activeAiCoachConsent(localDb.getConsents(), localDb.getUser()?.id);
    if (!consent) return;
    Alert.alert(
      'Withdraw AI Coach data sharing?',
      'New AI Coach messages and your relevant records will not be sent to Google Gemini unless you agree again. Your consent history will be retained.',
      [
        { text: 'Keep enabled', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: () => {
            localDb.withdrawConsent(consent.id);
            void syncEngine.triggerSync('ai_coach_consent_withdrawn').then((result) => {
              if (!result.success) {
                Alert.alert(
                  'Saved on this device',
                  'Your withdrawal will sync when the connection is available.',
                );
              }
            }).catch((error: unknown) => {
              Alert.alert(
                'Saved on this device',
                error instanceof Error
                  ? `Could not sync the withdrawal yet: ${error.message}`
                  : 'Could not sync the withdrawal yet. It will retry when the connection is available.',
              );
            });
          },
        },
      ],
    );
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
    // Diet-target edits must reach the cloud like every other path —
    // without this the settings edit drifts from other devices.
    syncEngine.triggerSync('settings_targets').catch(() => {});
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
          <SegmentedControl<ThemeMode>
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </Card>

        {/* Sync */}
        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Sync" subtitle="Offline-first status" />
          {/* Status hero */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: SPACING.md,
              borderRadius: BORDER_RADIUS.md,
              borderWidth: 1,
              borderColor: tokens.border,
              backgroundColor: tokens.surfaceElevated,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: isAirplane ? tokens.destructive : tokens.success,
              }}
            >
              {isAirplane
                ? <WifiOff size={20} color="#FFFFFF" />
                : <Wifi size={20} color="#FFFFFF" />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: tokens.textPrimary }}>
                {isAirplane ? 'Offline' : 'Online'}
              </Text>
              <Text style={{ fontSize: 12, marginTop: 2, color: tokens.textSecondary }}>
                {syncStatus.pendingCount > 0
                  ? `${syncStatus.pendingCount} change${syncStatus.pendingCount === 1 ? '' : 's'} waiting to upload`
                  : 'Everything is synced'}
              </Text>
            </View>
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
            <View style={{ flexDirection: 'row', gap: 10, backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive, borderWidth: 1, padding: SPACING.elementGap, borderRadius: BORDER_RADIUS.md }}>
              <AlertTriangle size={16} color={tokens.destructive} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: tokens.destructive }}>Sync error: {syncStatus.lastError}</Text>
                <Text style={{ fontSize: 11, marginTop: 4, color: tokens.textSecondary }}>Your data is safe on this device. Fix the error, then tap Sync — do not log out before pending changes reach 0.</Text>
              </View>
            </View>
          )}
          {syncMessage && (
            <View style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.border, borderWidth: 1, padding: SPACING.elementGap, borderRadius: BORDER_RADIUS.md, alignItems: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '500', color: tokens.textPrimary }}>{syncMessage}</Text>
            </View>
          )}
          <Button
            size="sm"
            fullWidth
            onPress={handleManualSync}
            disabled={isAirplane || syncStatus.isSyncing}
            icon={<RefreshCw size={14} color={tokens.onAccent} />}
          >
            {syncStatus.isSyncing ? 'Syncing…' : 'Sync Now'}
          </Button>
          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            <Button size="sm" variant="secondary" fullWidth onPress={handleToggleAirplane}>
              {isAirplane ? 'Go Online' : 'Go Offline'}
            </Button>
            <Button size="sm" variant="secondary" fullWidth onPress={handleTestCloud} disabled={isAirplane}>
              Test cloud
            </Button>
          </View>
        </Card>

        {/* Account */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Account" />
          <ListRow
            title="Athlete Profile"
            icon={<User size={18} color={tokens.textPrimary} />}
            onPress={onOpenProfile}
          />
          <ListRow
            title="Premium"
            subtitle={(() => {
              const status = premiumStatus(localDb.getUser());
              if (status.state === 'active') {
                return status.planLabel === 'Lifetime'
                  ? 'Lifetime · never expires'
                  : `${status.planLabel} · ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} left`;
              }
              if (status.state === 'expired') return `${status.planLabel} expired — tap to renew`;
              return `Up to ${FREE_TEMPLATE_LIMIT} templates free`;
            })()}
            icon={<Crown size={18} color={tokens.premium ?? tokens.accent} />}
            onPress={() => setShowPremium(true)}
          />
          <ListRow
            title="My Coach"
            subtitle="Pairing, sharing & messages"
            icon={<Users size={18} color={tokens.textPrimary} />}
            onPress={onOpenMyCoach}
          />
          <ListRow
            title="Nutrition Targets"
            icon={<Target size={18} color={tokens.textPrimary} />}
            onPress={() => setShowTargetsModal(true)}
          />
          <ListRow
            title={isExporting ? 'Preparing export…' : 'Export Data'}
            icon={<Download size={18} color={tokens.textPrimary} />}
            onPress={handleExportCSV}
            borderBottom={false}
          />
        </Card>

        {/* Legal */}
        <Card style={{ gap: SPACING.xs }}>
          <SectionHeader title="Legal" />
          <ListRow
            title="Medical Disclaimer"
            icon={<ShieldAlert size={18} color={tokens.textPrimary} />}
            onPress={() => setShowLegalModal('disclaimer')}
          />
          <ListRow
            title="Privacy Policy"
            icon={<FileText size={18} color={tokens.textPrimary} />}
            onPress={() => setShowLegalModal('privacy')}
          />
          <ListRow
            title="Terms of Service"
            icon={<ScrollText size={18} color={tokens.textPrimary} />}
            onPress={() => setShowLegalModal('terms')}
            borderBottom={false}
          />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Exercise data by RepDB, opens repdb.co"
            onPress={() => {
              void Linking.openURL('https://repdb.co').catch(() => {
                Alert.alert('Could not open link', 'Visit https://repdb.co to learn about RepDB exercise data.');
              });
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 12,
              borderTopWidth: 1,
              borderTopColor: tokens.border,
            }}
          >
            <Text style={{ color: tokens.textSecondary, fontSize: 12 }}>
              Exercise data by RepDB (repdb.co)
            </Text>
            <ExternalLink size={14} color={tokens.textSecondary} />
          </Pressable>
        </Card>

        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="AI Coach data sharing" subtitle="Optional sharing with Google Gemini" />
          <Text style={{ fontSize: 12, lineHeight: 18, color: tokens.textSecondary }}>
            {activeAiCoachConsent(localDb.getConsents(), localDb.getUser()?.id)
              ? 'Enabled. Relevant records are sent only when you ask the AI Coach about your own data.'
              : 'Off. The AI Coach will ask before sending messages or relevant records to Google Gemini.'}
          </Text>
          {activeAiCoachConsent(localDb.getConsents(), localDb.getUser()?.id) ? (
            <Button variant="secondary" fullWidth onPress={handleWithdrawAiCoachConsent}>
              Withdraw AI Coach data consent
            </Button>
          ) : null}
        </Card>

        <Card style={{ gap: SPACING.elementGap }}>
          <SectionHeader title="Analytics" subtitle="Optional product usage measurement" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md }}>
            <Text style={{ flex: 1, fontSize: 12, lineHeight: 18, color: tokens.textSecondary }}>
              {isAnalyticsConfigured()
                ? 'Account-linked funnel events include workout and diet metrics, AI feature use, paywall views, and subscription starts. PostHog receives your account ID and email, but not exercise or food names or chat messages.'
                : 'Analytics is unavailable until PostHog is configured.'}
            </Text>
            {isAnalyticsConfigured() ? (
              <GlassSwitch
                value={analyticsEnabled}
                onChange={handleToggleAnalytics}
                accessibilityLabel="Share account-linked product analytics"
              />
            ) : null}
          </View>
          {analyticsBusy ? (
            <Text style={{ fontSize: 11, color: tokens.textSecondary }}>
              Updating analytics preference…
            </Text>
          ) : null}
        </Card>

        <ReportProblemCard appName="REPLOOP" />

        {/* Sign out */}
        <Card style={{ gap: SPACING.elementGap }}>
          <Button
            variant="secondary"
            fullWidth
            onPress={onLogout}
            icon={<LogOut size={16} color={tokens.textPrimary} />}
          >
            Sign Out
          </Button>
        </Card>
      </ScrollView>

      <PremiumSheet isOpen={showPremium} onClose={() => setShowPremium(false)} source="settings" />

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
              {showLegalModal === 'privacy' && "Your data is stored locally and may sync to your account. If you use AI Coach, your messages and relevant profile, meal, workout, weight, and coach-plan data are sent to Google Gemini to generate replies. REPLOOP does not store AI prompts or context on its API server; Google's handling is subject to its applicable privacy policies. If configured and enabled, PostHog receives account-linked funnel events with your account ID and email, basic app/device/network information, workout unit/set-count/duration metrics, meal type/calories/input method, AI feature-use source, and subscription plan/price. We do not send exercise or food names or chat messages to PostHog. Analytics can be disabled in Settings → Analytics. We do not sell your health data."}
              {showLegalModal === 'terms' && "By using the app, you agree to our terms of service and assume all responsibility for your physical training."}
            </Text>
            <Button onPress={() => setShowLegalModal(null)} variant="secondary" fullWidth>Dismiss</Button>
          </View>
        </BottomSheet>
      )}
    </Screen>
  );
};
