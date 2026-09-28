import React, { useState } from 'react';
import { View, Text, Modal, ScrollView, Pressable, StyleSheet, Platform, KeyboardAvoidingView } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/tokens';
import { localDb, generateId } from '../../db/localDb';
import { User, ConsentRecord } from '../../types';
import { Dialog } from '../../components/ui/Modals';
import { Button, Input, NumberInput, SegmentedControl } from '../../components/ui/BasicComponents';
import { validateBodyMetrics, validateDob, MINIMUM_APP_AGE } from '../../lib/calc';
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

  // Collected at signup rather than seeded with placeholders: the age gate
  // needs a real DOB, and Mifflin-St Jeor needs real height/weight/sex, or the
  // athlete's first macro targets are computed from someone else's body.
  const [dob, setDob] = useState('');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [heightCm, setHeightCm] = useState(178);
  const [weightKg, setWeightKg] = useState(80);

  // Consents
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);
  const [medicalAcknowledged, setMedicalAcknowledged] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [showMedicalModal, setShowMedicalModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Top clearance that does not depend on measured insets: inside an iOS
  // modal (especially under Expo Go), the safe-area top inset has been
  // observed arriving as 0 and never updating, which parks the brand under
  // the notch/Dynamic Island. Floor at 59pt (Dynamic Island height) so the
  // mark always clears it; when insets measure correctly they win via max().
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === 'ios' ? Math.max(insets.top, 59) : Math.max(insets.top, 8);

  // The sign-in form is short, so the brand can be large. Sign-up packs six
  // fields plus three consent rows, and the mark steps down so everything still
  // lands on one screen.
  const markSize = mode === 'signup' ? 88 : 120;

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
      // Age gate: REPLOOP is 13+, and the under-18 calorie protections depend
      // on a genuine date of birth.
      const dobCheck = validateDob(dob);
      if (!dobCheck.ok) {
        setError(dobCheck.error);
        return;
      }
      const metrics = validateBodyMetrics(heightCm, weightKg);
      if (!metrics.ok) {
        setError(metrics.error);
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
        const session = await signUpWithEmail(email, password, name, dob);
        const user: User = toLocalUser(session, {
          name: name.trim(),
          dob: dob.trim(),
          sex,
          heightCm,
          weightKg,
          dobSet: true,
          sexSet: true,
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
      {/* Fully opaque and theme-coloured: solid black in dark mode, solid white
          in light. Nothing shows through from the screen underneath. */}
      <View style={[styles.backdrop, { backgroundColor: tokens.bg }]}>
        {/* Explicit edges: the brand mark must clear the notch/status bar on
            every iOS device even if library edge defaults ever change. Top is
            handled manually via topPad (see above), so it is excluded here to
            avoid double padding when insets do measure correctly. */}
        <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.safe, { paddingTop: topPad }]}>
          {/* REPLOOP branding, on the page background above the form. */}
          <View style={styles.brand}>
            <View style={[styles.logoTile, { width: markSize, height: markSize, borderRadius: markSize * 0.29 }]}>
              <ExpoImage
                source={require('../../../assets/splash.png')}
                style={styles.logo}
                contentFit="contain"
                accessibilityLabel="REPLOOP logo"
              />
            </View>
            <Text style={[styles.wordmark, { color: tokens.textPrimary }]}>REPLOOP</Text>
          </View>

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.keyboardAvoider}
          >
            <View style={[styles.card, { borderColor: tokens.border }]}>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>
                {mode === 'signup' ? 'Create Account' : 'Welcome Back'}
              </Text>

              {error ? (
                <View
                  style={[
                    styles.errorBanner,
                    { backgroundColor: tokens.surfaceElevated, borderColor: tokens.destructive },
                  ]}
                >
                  <Text style={[styles.errorText, { color: tokens.destructive }]}>{error}</Text>
                </View>
              ) : null}

              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.scroll}
                contentContainerStyle={styles.form}
              >
              {mode === 'signup' ? (
                <Input
                  label="Full Name"
                  value={name}
                  onChange={setName}
                  placeholder="Alex Mercer"
                  style={styles.field}
                />
              ) : null}

              <View style={styles.row}>
                <View style={[styles.col, { flex: 1.4 }]}>
                  <Input
                    label="Email"
                    value={email}
                    onChange={setEmail}
                    placeholder="alex@example.com"
                    style={styles.field}
                  />
                </View>
                <View style={styles.col}>
                  <Input
                    label="Password"
                    value={password}
                    onChange={setPassword}
                    placeholder="••••••••"
                    secure
                    style={styles.field}
                  />
                </View>
              </View>

              {mode === 'signup' ? (
                <>
                  <View style={styles.row}>
                    <View style={styles.col}>
                      <Input
                        label="Date of Birth"
                        value={dob}
                        onChange={setDob}
                        placeholder="YYYY-MM-DD"
                        style={styles.field}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={[styles.fieldLabel, { color: tokens.textSecondary }]}>Sex</Text>
                      <View style={styles.segmentWrap}>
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
                  </View>

                  <View style={styles.row}>
                    <View style={styles.col}>
                      <NumberInput
                        label="Height (cm)"
                        value={heightCm}
                        onChange={setHeightCm}
                        step={1}
                        min={100}
                        max={250}
                        style={styles.field}
                      />
                    </View>
                    <View style={styles.col}>
                      <NumberInput
                        label="Weight (kg)"
                        value={weightKg}
                        onChange={setWeightKg}
                        step={0.5}
                        min={25}
                        max={300}
                        style={styles.field}
                      />
                    </View>
                  </View>

                  <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                    {`${MINIMUM_APP_AGE}+ only. These details set your calorie and macro targets.`}
                  </Text>

                  <View style={styles.consents}>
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
                </>
              ) : (
                <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                  Signing in needs an internet connection. After that the app works fully offline and syncs
                  when you are back online.
                </Text>
              )}

              <Button onPress={handleSubmit} fullWidth size="md">
                {submitting ? 'Please wait…' : mode === 'signup' ? 'Sign Up' : 'Sign In'}
              </Button>

              <Pressable
                onPress={() => setMode(mode === 'signup' ? 'login' : 'signup')}
                style={styles.toggle}
              >
                <Text style={[styles.toggleText, { color: tokens.textSecondary }]}>
                  {mode === 'signup' ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
                </Text>
              </Pressable>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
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
    <Pressable onPress={onToggle} style={styles.consentRow}>
      {checked ? <CheckSquare size={18} color={tokens.accent} /> : <Square size={18} color={tokens.border} />}
      <Text style={[styles.consentText, { color: tokens.textSecondary }]}>{label}</Text>
    </Pressable>
  );
};

/**
 * Height budget, measured from these values:
 *   sign-in  ~430pt — fits every phone, including a 667pt iPhone SE
 *   sign-up  ~705pt — fits iPhone 11 and newer, and typical Android
 *
 * The mark is sized from the mode: sign-in is sparse enough to carry it large,
 * sign-up packs 6 fields plus 3 consent rows so it steps down. Sign-up still
 * scrolls on SE-class devices, where the brand and the form cannot both fit in
 * 613pt. The ScrollView is also what keeps the form reachable with the keyboard
 * up.
 */
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  safe: {
    flex: 1,
    paddingHorizontal: 16,
  },
  brand: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 14,
  },
  // splash.png is an opaque black canvas with a white mark, so it is clipped to
  // a rounded tile. On a dark background the tile melts away; on white it reads
  // as an intentional black logo mark.
  logoTile: {
    overflow: 'hidden',
    marginBottom: 10,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  wordmark: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 5,
    marginLeft: 5, // optically recentre the tracked-out word
  },
  keyboardAvoider: {
    flex: 1,
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 448,
    alignSelf: 'center',
    maxHeight: '100%',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    overflow: 'hidden',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  errorBanner: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  scroll: {
    flexGrow: 0,
  },
  form: {
    // The gap owns vertical rhythm; each field opts out of Input's own
    // bottom margin so the rows do not drift out of alignment.
    gap: 10,
    paddingBottom: 4,
  },
  field: {
    marginBottom: 0,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  // SegmentedControl has no fixed height; centring it keeps the Sex control's
  // baseline aligned with the Date of Birth field beside it.
  segmentWrap: {
    height: 48,
    justifyContent: 'center',
  },
  hint: {
    fontSize: 11,
    lineHeight: 15,
  },
  consents: {
    gap: 6,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  toggle: {
    alignItems: 'center',
    paddingTop: 2,
  },
  toggleText: {
    fontSize: 12,
    textDecorationLine: 'underline',
    fontWeight: '600',
  },
});
