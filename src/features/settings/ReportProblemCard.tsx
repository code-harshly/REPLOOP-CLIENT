import { useState } from 'react';
import { Modal, Platform, Share, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { Button, Card, SectionHeader } from '../../components/ui/BasicComponents';
import { useTheme } from '../../theme/tokens';

export function ReportProblemCard({ appName }: { appName: string }) {
  const { tokens } = useTheme();
  const [visible, setVisible] = useState(false);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const appVersion = Constants.expoConfig?.version || 'unknown';

  const shareReport = async () => {
    const details = description.trim();
    if (!details) {
      setError('Describe the problem before continuing.');
      return;
    }
    setSharing(true);
    setError(null);
    try {
      await Share.share({
        title: `${appName} problem report`,
        message: [
          `Problem report - ${appName}`,
          '',
          details,
          '',
          `App version: ${appVersion}`,
          `Platform: ${Platform.OS}`,
          `OS version: ${Platform.Version}`,
        ].join('\n'),
      });
      setVisible(false);
      setDescription('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not open the share sheet. Please try again.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <Card style={{ gap: 12 }}>
        <SectionHeader title="Help" subtitle="Tell us about a problem" />
        <Button variant="secondary" fullWidth onPress={() => setVisible(true)}>
          Report a problem
        </Button>
      </Card>
      <Modal
        visible={visible}
        animationType="slide"
        transparent
        onRequestClose={() => setVisible(false)}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
          <View
            style={{
              padding: 20,
              paddingBottom: 36,
              gap: 14,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              backgroundColor: tokens.surface,
            }}
          >
            <Text style={{ color: tokens.textPrimary, fontSize: 20, fontWeight: '800' }}>
              Report a problem
            </Text>
            <Text style={{ color: tokens.textSecondary, fontSize: 13, lineHeight: 19 }}>
              Describe what happened. Only your description and basic app/device version details are shared; no health, workout, or chat data is included.
            </Text>
            <TextInput
              accessibilityLabel="Problem description"
              value={description}
              onChangeText={setDescription}
              placeholder="What happened, and what did you expect?"
              placeholderTextColor={tokens.textSecondary}
              multiline
              textAlignVertical="top"
              maxLength={2000}
              style={{
                minHeight: 130,
                padding: 12,
                borderWidth: 1,
                borderColor: tokens.border,
                borderRadius: 12,
                color: tokens.textPrimary,
                backgroundColor: tokens.surfaceElevated,
              }}
            />
            {error && <Text style={{ color: tokens.destructive, fontSize: 13 }}>{error}</Text>}
            <Button fullWidth onPress={() => void shareReport()} disabled={sharing}>
              {sharing ? 'Opening share options…' : 'Share report'}
            </Button>
            <Button variant="secondary" fullWidth onPress={() => setVisible(false)} disabled={sharing}>
              Cancel
            </Button>
          </View>
        </View>
      </Modal>
    </>
  );
}
