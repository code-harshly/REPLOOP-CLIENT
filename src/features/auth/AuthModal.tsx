import React, { useState } from 'react';
import { View, Text, Modal, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/tokens';
import { calculateAge } from '../../lib/calc';
import { localDb, generateId } from '../../db/localDb';
import { User, ConsentRecord } from '../../types';
import { Dialog } from '../../components/ui/Modals';
import { Button, Input, SegmentedControl } from '../../components/ui/BasicComponents';
import { ShieldAlert, CheckSquare, Square } from 'lucide-react-native';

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

  const handleSubmit = () => {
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
      if (password.length < 10) {
        setError('Password must be at least 10 characters.');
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

    const now = new Date().toISOString();
    const newUser: User = {
      id: generateId(),
      email: email.trim().toLowerCase(),
      name: name.trim() || email.split('@')[0],
      dob,
      sex,
      heightCm: parseFloat(heightCm) || 178,
      weightKg: parseFloat(weightKg) || 80,
      unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
      createdAt: now,
      updatedAt: now,
    };

    const consents: ConsentRecord[] = [
      { id: generateId(), userId: newUser.id, type: 'terms', documentVersion: '1.0', acceptedAt: now },
      { id: generateId(), userId: newUser.id, type: 'privacy', documentVersion: '1.0', acceptedAt: now },
    ];

    consents.forEach(c => localDb.addConsent(c));
    localDb.setUser(newUser);
    onSuccess(newUser);
    onClose();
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
                <>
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
                </>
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
                {mode === 'signup' ? 'Sign Up' : 'Sign In'}
              </Button>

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
