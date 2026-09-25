import React, { useState } from 'react';
import { View, Text, Modal, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { calculateAge } from '../../lib/calc';
import { localDb, generateId } from '../../db/localDb';
import { User, ConsentRecord } from '../../types';
import { Dialog } from '../../components/ui/Modals';
import { Button, Input, SegmentedControl } from '../../components/ui/BasicComponents';
import { ShieldAlert, CheckSquare, Square } from 'lucide-react-native';
import { signInWithEmail, signUpWithEmail, toLocalUser, syncProfileToCloud, AuthError } from './authService';
import { syncEngine } from '../../sync/syncEngine';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { tokens } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dob, setDob] = useState('2000-01-01');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [heightCm, setHeightCm] = useState('178');
  const [weightKg, setWeightKg] = useState('80');

  // Consents
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);
  const [medicalAcknowledged, setMedicalAcknowledged] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [showMedicalModal, setShowMedicalModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError(null);

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('Please enter your name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      const age = calculateAge(dob);
      if (age < 13) {
        setError('Minimum age is 13.');
        return;
      }
      if (!consentTerms || !consentDataProcessing) {
        setError('Please accept terms and data processing.');
        return;
      }
      if (!medicalAcknowledged) {
        setShowMedicalModal(true);
        return;
      }
    }

    // Fresh login / register requires internet. Offline use is allowed
    // only via the persisted session (handled in app/index).
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      if (mode === 'signup') {
        const session = await signUpWithEmail(email, password, name);
        const user: User = toLocalUser(session, {
          name: name.trim(),
          dob,
          sex,
          heightCm: parseFloat(heightCm) || 178,
          weightKg: parseFloat(weightKg) || 80,
        });
        await localDb.switchUser(user.id);
        const consents: ConsentRecord[] = [
          { id: generateId(), userId: user.id, type: 'terms', documentVersion: '1.0', acceptedAt: now },
          { id: generateId(), userId: user.id, type: 'privacy', documentVersion: '1.0', acceptedAt: now },
        ];
        consents.forEach(c => localDb.addConsent(c));
        localDb.setUser(user);
        // Mirror profile to cloud + push any pending local changes now that
        // we're online with a live session.
        syncProfileToCloud(user).catch(() => {});
        syncEngine.triggerSync('post_auth').catch(() => {});
        onSuccess(user);
        onClose();
      } else {
        const session = await signInWithEmail(email, password);
        await localDb.switchUser(session.supabaseUserId);
        const existing = localDb.getUser();
        const user: User = existing && existing.id === session.supabaseUserId
          ? existing
          : toLocalUser(session, { name: email.split('@')[0] });
        localDb.setUser(user);
        // Pull cloud history down (previous workouts/diet) right after login.
        syncProfileToCloud(user).catch(() => {});
        syncEngine.triggerSync('post_auth').catch(() => {});
        onSuccess(user);
        onClose();
      }
    } catch (e: any) {
      if (e instanceof AuthError && e.code === 'OFFLINE') {
        setError('Internet connection is required to sign in or create an account. Please go online and try again.');
      } else if (e instanceof AuthError && e.code === 'NOT_CONFIGURED') {
        setError(e.message);
      } else if (e instanceof AuthError) {
        setError(e.message);
      } else {
        setError(e?.message || 'Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={isOpen} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-center p-4">
        <Pressable className="absolute inset-0 bg-black/60" onPress={onClose} />
        <View className="bg-white rounded-[32px] p-6 max-h-[90%]" style={{ backgroundColor: tokens.surface }}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View className="items-center mb-6">
              <Text className="text-2xl font-black mb-1" style={{ color: tokens.textPrimary }}>
                {mode === 'signup' ? 'Create Account' : 'Welcome Back'}
              </Text>
              <Text className="text-xs text-center" style={{ color: tokens.textSecondary }}>
                {mode === 'signup' ? 'Start your elite training journey.' : 'Sign in to your dashboard.'}
              </Text>
            </View>

            {error && (
              <View className="p-3 rounded-xl mb-4 border" style={{ backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive }}>
                <Text className="text-xs font-bold" style={{ color: tokens.destructive }}>{error}</Text>
              </View>
            )}

            <View className="gap-4">
              {mode === 'signup' && (
                <View className="gap-4">
                  <Input label="Full Name" value={name} onChange={setName} placeholder="Alex Mercer" />
                  <View className="flex-row gap-2">
                    <View className="flex-1">
                      <Input label="Date of Birth" value={dob} onChange={setDob} placeholder="YYYY-MM-DD" />
                    </View>
                    <View className="flex-1">
                      <Text className="text-xs font-bold mb-2" style={{ color: tokens.textSecondary }}>Sex</Text>
                      <SegmentedControl
                        options={[{ value: 'male', label: 'M' }, { value: 'female', label: 'F' }]}
                        value={sex}
                        onChange={v => setSex(v as any)}
                      />
                    </View>
                  </View>
                </View>
              )}

              <Input label="Email" value={email} onChange={setEmail} placeholder="alex@example.com" />
              <Input label="Password" value={password} onChange={setPassword} placeholder="••••••••" />

              {mode === 'signup' && (
                <View className="gap-3 mt-2">
                  <ConsentRow
                    checked={consentTerms}
                    onToggle={() => setConsentTerms(!consentTerms)}
                    label="I accept the Terms and Privacy Policy"
                  />
                  <ConsentRow
                    checked={consentDataProcessing}
                    onToggle={() => setConsentDataProcessing(!consentDataProcessing)}
                    label="I consent to local & cloud data processing"
                  />
                  <ConsentRow
                    checked={medicalAcknowledged}
                    onToggle={() => setMedicalAcknowledged(!medicalAcknowledged)}
                    label="I acknowledge the medical disclaimer"
                  />
                </View>
              )}

              <Button onPress={handleSubmit} fullWidth className="mt-4">
                {submitting ? 'Please wait…' : mode === 'signup' ? 'Sign Up' : 'Sign In'}
              </Button>

              <Text className="text-[10px] text-center mt-2" style={{ color: tokens.textSecondary }}>
                Sign in and sign up require an internet connection. After that, the app works fully offline and syncs when you're back online.
              </Text>

              <Pressable onPress={() => setMode(mode === 'signup' ? 'login' : 'signup')} className="mt-4 items-center">
                <Text className="text-xs underline font-bold" style={{ color: tokens.textSecondary }}>
                  {mode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>

      <Dialog
        isOpen={showMedicalModal}
        onClose={() => setShowMedicalModal(false)}
        title="Disclaimer"
        confirmText="Agree"
        onConfirm={() => {
          setMedicalAcknowledged(true);
          setShowMedicalModal(false);
        }}
      >
        <View className="flex-row items-center mb-2">
          <ShieldAlert size={16} color={tokens.destructive} />
          <Text className="ml-2 font-bold" style={{ color: tokens.textPrimary }}>Medical Notice</Text>
        </View>
        <Text className="text-xs leading-relaxed" style={{ color: tokens.textSecondary }}>
          Reploop is not a medical provider. Consult a professional before training.
        </Text>
      </Dialog>
    </Modal>
  );
};

const ConsentRow: React.FC<{ checked: boolean; onToggle: () => void; label: string }> = ({ checked, onToggle, label }) => {
  const { tokens } = useTheme();
  return (
    <Pressable onPress={onToggle} className="flex-row items-start gap-2">
      {checked ? <CheckSquare size={16} color={tokens.accent} /> : <Square size={16} color={tokens.border} />}
      <Text className="text-[10px] flex-1" style={{ color: tokens.textSecondary }}>{label}</Text>
    </Pressable>
  );
};
