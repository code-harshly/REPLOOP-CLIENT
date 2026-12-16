import React, { useState, useEffect } from 'react';
import { View, Text, Modal, ScrollView, Pressable, StyleSheet, Platform, KeyboardAvoidingView } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useTheme } from '../../theme/tokens';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { localDb, generateId } from '../../db/localDb';
import { User, ConsentRecord } from '../../types';
import { Dialog } from '../../components/ui/Modals';
import { Button, Input, SegmentedControl, GlassSwitch, DobInput } from '../../components/ui/BasicComponents';
import { validateDob, MINIMUM_APP_AGE } from '../../lib/calc';
import { ShieldAlert, Apple } from 'lucide-react-native';
import { signInWithEmail, signUpWithEmail, signInWithApple, signInWithGoogle, isAppleAuthAvailable, toLocalUser, syncProfileToCloud, AuthError, type AuthSession } from './authService';
import { prepareOnboardingForNewUser } from '../onboarding/onboardingService';
import { syncEngine } from '../../sync/syncEngine';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

/**
 * Write the debounced local store out immediately. Called before leaving a
 * successful sign-in/sign-up so the account survives a reload that happens
 * inside the store's 300ms debounce window — the failure looked exactly like
 * "signed in, then bounced back to the login screen". Never throws: a failed
 * flush must not turn a successful auth into an error banner.
 */
async function flushLocalStore(): Promise<void> {
  try {
    await localDb.flush();
  } catch (e: any) {
    console.warn('[auth] could not persist profile after sign-in:', e?.message || e);
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { tokens } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Collected at signup rather than seeded with placeholders: the age gate
  // needs a real DOB. Height/weight stay in the onboarding metrics step —
  // toLocalUser defaults (178cm/80kg) cover the gap until onboarding saves
  // the real values and rebuilds macro targets.
  const [dob, setDob] = useState('');
  const [sex, setSex] = useState<'male' | 'female'>('male');

  // Single consent switch covering the Terms + Privacy Policy, local &
  // cloud data processing, and the medical disclaimer (compliance §1/§6).
  const [consentsAccepted, setConsentsAccepted] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [showMedicalModal, setShowMedicalModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Social auth: Apple is iOS-only (also an App Store requirement whenever a
  // third-party login exists on iOS); Google is offered on both platforms.
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [appleChecked, setAppleChecked] = useState(false);
  const [socialBusy, setSocialBusy] = useState<null | 'apple' | 'google'>(null);
  // A fresh social session whose owner has no profile yet (typically a new
  // account created from the login tab). The modal stays open on a compact
  // details step until DOB + consents are supplied, so the age gate
  // (13+) and explicit consent can never be bypassed via social signup.
  const [pendingSocial, setPendingSocial] = useState<{
    session: AuthSession;
    provider: 'apple' | 'google';
    isNewAccount: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (isOpen) {
      setPendingSocial(null);
      setSocialBusy(null);
      setError(null);
      setAppleChecked(false);
      void isAppleAuthAvailable().then((v) => {
        if (cancelled) return;
        setAppleAvailable(v);
        setAppleChecked(true);
      });
    }
    return () => { cancelled = true; };
  }, [isOpen]);

  // Top clearance that does not depend on measured insets: inside an iOS
  // modal (especially under Expo Go), the safe-area top inset has been
  // observed arriving as 0 and never updating, which parks the brand under
  // the notch/Dynamic Island. Floor at 59pt (Dynamic Island height) so the
  // mark always clears it; when insets measure correctly they win via max().
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === 'ios' ? Math.max(insets.top, 59) : Math.max(insets.top, 8);

  // The sign-in form is short, so the brand can be large. Sign-up packs four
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
      if (!consentsAccepted) {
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
        // Persist the new account NOW, not on the 300ms store debounce: a
        // reload in that window (dev fast-refresh, OS relaunch right after
        // signing in) left the store empty, so boot found a session with no
        // local user and dropped straight back to the login screen.
        await flushLocalStore();
        // Fresh account: it must enter onboarding even if a previous account
        // on this device completed it (device-global keys are cleared too).
        await prepareOnboardingForNewUser(user.id);
        // Mirror profile to cloud + push any pending local changes now that
        // we're online with a live session.
        syncProfileToCloud(user).catch(() => {});
        syncEngine.triggerSync('post_auth').catch(() => {});
        onSuccess(user);
        onClose();
      } else {
        const session = await signInWithEmail(email, password);
        await localDb.switchUser(session.supabaseUserId);
        // Logout wipes the device store, so a returning athlete often has no
        // local user here. Pull FIRST so the cloud profile (adopted into the
        // empty store by applyPullRows) wins — fabricating 80/178 defaults
        // before the pull would both show the wrong weight and poison the
        // cloud mirror via the syncProfileToCloud call below.
        // Best-effort: a failed pull falls through to the placeholder path.
        try {
          await syncEngine.triggerSync('post_auth_pull');
        } catch { /* fall through to placeholder defaults */ }
        const existing = localDb.getUser();
        let user: User;
        if (existing && existing.id === session.supabaseUserId) {
          user = existing;
        } else {
          user = toLocalUser(session, { name: email.split('@')[0] });
          localDb.setUser(user);
        }
        // Same durability guarantee as sign-up: the account must be on disk
        // before we hand control back, or a quick reload signs the user out.
        await flushLocalStore();
        // Mirror profile to cloud + push any pending local changes now that
        // we're online with a live session.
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

  const showSocialError = (e: any) => {
    // Dismissing the provider sheet is not a failure — stay silent.
    if (e instanceof AuthError && /cancel/i.test(e.message)) return;
    if (e instanceof AuthError && e.code === 'OFFLINE') {
      setError('Internet connection is required to sign in or create an account. Please go online and try again.');
    } else if (e instanceof AuthError) {
      setError(e.message);
    } else {
      setError(e?.message || 'Authentication failed. Please try again.');
    }
  };

  /** Shared finish: mirror profile + push pending changes, then enter the app. */
  const finalizeSocialUser = (user: User) => {
    syncProfileToCloud(user).catch(() => {});
    syncEngine.triggerSync('post_auth').catch(() => {});
    onSuccess(user);
    onClose();
  };

  const buildConsents = (userId: string): ConsentRecord[] => {
    const now = new Date().toISOString();
    return [
      { id: generateId(), userId, type: 'terms', documentVersion: '1.0', acceptedAt: now },
      { id: generateId(), userId, type: 'privacy', documentVersion: '1.0', acceptedAt: now },
    ];
  };

  /** DOB is optional for social signup: a filled value must still be valid
   * (and then counts as set); an empty field defers to the Profile screen,
   * which handles dobSet=false. Email signup still requires it. */
  const resolveSocialDob = (): { dob?: string; dobSet: boolean } | { error: string } => {
    if (!dob.trim()) return { dobSet: false };
    const check = validateDob(dob);
    if (!check.ok) return { error: check.error };
    return { dob: dob.trim(), dobSet: true };
  };

  const handleSocial = async (provider: 'apple' | 'google') => {
    if (socialBusy || submitting) return;
    setError(null);

    // Signup-tab gate: consent only. Name comes from the provider and DOB is
    // optional (resolved after auth) — email signup keeps its own gates.
    if (mode === 'signup') {
      if (!consentsAccepted) {
        setShowMedicalModal(true);
        return;
      }
    }

    setSocialBusy(provider);
    try {
      const session = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      // Typed name wins; otherwise the provider-supplied name; email prefix
      // only as a last resort (e.g. Apple private relay on repeat grants).
      const socialName = name.trim() || session.displayName || session.email.split('@')[0];
      if (mode === 'signup') {
        const dobResult = resolveSocialDob();
        if ('error' in dobResult) {
          setError(dobResult.error);
          return;
        }
        await localDb.switchUser(session.supabaseUserId);
        try {
          await syncEngine.triggerSync('post_auth_pull');
        } catch { /* continue with the local profile */ }
        const existing = localDb.getUser();
        if (existing && existing.id === session.supabaseUserId && (existing.dobSet || existing.profileCompleted)) {
          finalizeSocialUser(existing);
          return;
        }
        const isNewAccount = !existing || existing.id !== session.supabaseUserId;
        const user: User = toLocalUser(session, {
          name: socialName,
          dob: dobResult.dob,
          sex,
          dobSet: dobResult.dobSet,
          sexSet: true,
        });
        if (isNewAccount) buildConsents(user.id).forEach(c => localDb.addConsent(c));
        localDb.setUser(user);
        await flushLocalStore();
        if (isNewAccount) {
          await prepareOnboardingForNewUser(user.id);
          captureAnalyticsEvent('signup_completed', { provider });
        }
        finalizeSocialUser(user);
      } else {
        // Login tab: pull FIRST so the cloud profile wins for returning
        // athletes (same ordering as email sign-in). A genuinely new account
        // has nothing to pull — it falls into the details step below for
        // consents (DOB optional) instead of placeholder defaults.
        await localDb.switchUser(session.supabaseUserId);
        try {
          await syncEngine.triggerSync('post_auth_pull');
        } catch { /* fall through to the checks below */ }
        const existing = localDb.getUser();
        if (existing && existing.id === session.supabaseUserId && (existing.dobSet || existing.profileCompleted)) {
          finalizeSocialUser(existing);
        } else {
          if (!name.trim()) setName(session.displayName || session.email.split('@')[0]);
          setPendingSocial({
            session,
            provider,
            isNewAccount: !existing || existing.id !== session.supabaseUserId,
          });
        }
      }
    } catch (e: any) {
      showSocialError(e);
    } finally {
      setSocialBusy(null);
    }
  };

  /** Complete a fresh social account with the consent details (DOB optional). */
  const handlePendingSocialContinue = async () => {
    if (!pendingSocial) return;
    const session = pendingSocial.session;
    setError(null);
    const displayName = name.trim() || session.displayName || session.email.split('@')[0];
    if (!displayName) {
      setError('Please enter your name.');
      return;
    }
    const dobResult = resolveSocialDob();
    if ('error' in dobResult) {
      setError(dobResult.error);
      return;
    }
    if (!consentsAccepted) {
      setShowMedicalModal(true);
      return;
    }
    setSocialBusy('google');
    try {
      const user: User = toLocalUser(session, {
        name: displayName,
        dob: dobResult.dob,
        sex,
        dobSet: dobResult.dobSet,
        sexSet: true,
      });
      // Preserve the profile-fetched name when a pull restored one meanwhile.
      const current = localDb.getUser();
      const merged: User =
        current && current.id === user.id && current.name && current.name !== session.email.split('@')[0]
          ? { ...user, name: current.name }
          : user;
      localDb.setUser(merged);
      buildConsents(merged.id).forEach(c => localDb.addConsent(c));
      await flushLocalStore();
      if (pendingSocial.isNewAccount) {
        await prepareOnboardingForNewUser(merged.id);
        captureAnalyticsEvent('signup_completed', { provider: pendingSocial.provider });
      }
      setPendingSocial(null);
      finalizeSocialUser(merged);
    } catch (e: any) {
      showSocialError(e);
    } finally {
      setSocialBusy(null);
    }
  };

  /** Back out of the details step: drop the half-created session entirely. */
  const handlePendingSocialBack = async () => {
    try {
      const { signOut } = await import('./authService');
      await signOut();
    } catch { /* ignore */ }
    try {
      await localDb.wipe();
    } catch { /* ignore */ }
    setPendingSocial(null);
    setError(null);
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
                {pendingSocial ? 'Almost done' : mode === 'signup' ? 'Create Account' : 'Welcome Back'}
              </Text>

                {pendingSocial ? (
                <Text style={[styles.hint, { color: tokens.textSecondary, marginBottom: 10 }]}>
                  Your {pendingSocial.provider === 'apple' ? 'Apple' : 'Google'} account is connected. Add these details to finish creating your account.
                </Text>
              ) : null}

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
              {pendingSocial ? (
                <>
                  <Input
                    label="Full Name"
                    value={name}
                    onChange={setName}
                    style={styles.field}
                  />
                  <View style={styles.row}>
                    <View style={styles.col}>
                      <DobInput
                        value={dob}
                        onChange={setDob}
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

                  <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                    {`${MINIMUM_APP_AGE}+ only. Height and weight are collected next, during onboarding, to set your calorie and macro targets.`}
                  </Text>

                  <View style={styles.consents}>
                    <ConsentRow
                      checked={consentsAccepted}
                      onToggle={() => setConsentsAccepted(!consentsAccepted)}
                      label="I accept the Terms and Privacy Policy, data processing, and medical disclaimer"
                    />
                  </View>

                  <Button
                    onPress={() => void handlePendingSocialContinue()}
                    fullWidth
                    size="md"
                    variant="secondary"
                    style={styles.whiteFormButton}
                    textColor="#111113"
                  >
                    {socialBusy ? 'Please wait…' : 'Continue'}
                  </Button>

                  <Pressable
                    onPress={handlePendingSocialBack}
                    style={styles.toggle}
                  >
                    <Text style={[styles.toggleText, { color: tokens.textSecondary }]}>
                      Back to sign in
                    </Text>
                  </Pressable>
                </>
              ) : (
                <>
              {mode === 'signup' ? (
                <Input
                  label="Full Name"
                  value={name}
                  onChange={setName}
                  style={styles.field}
                />
              ) : null}

              <View style={styles.row}>
                <View style={[styles.col, { flex: 1.4 }]}>
                    <Input
                      label="Email"
                      value={email}
                      onChange={setEmail}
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
                      <DobInput
                        value={dob}
                        onChange={setDob}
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

                  <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                    {`${MINIMUM_APP_AGE}+ only. Height and weight are collected next, during onboarding, to set your calorie and macro targets.`}
                  </Text>

                  <View style={styles.consents}>
                    <ConsentRow
                      checked={consentsAccepted}
                      onToggle={() => setConsentsAccepted(!consentsAccepted)}
                      label="I accept the Terms and Privacy Policy, data processing, and medical disclaimer"
                    />
                  </View>
                </>
              ) : (
                <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                  Signing in needs an internet connection. After that the app works fully offline and syncs
                  when you are back online.
                </Text>
              )}

              <Button
                onPress={handleSubmit}
                fullWidth
                size="md"
                variant="secondary"
                style={styles.whiteFormButton}
                textColor="#111113"
              >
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

              {Platform.OS !== 'android' || mode !== 'signup' ? (
                <>
                  <View style={styles.dividerRow}>
                    <View style={[styles.dividerLine, { backgroundColor: tokens.border }]} />
                    <Text style={[styles.dividerText, { color: tokens.textSecondary }]}>or</Text>
                    <View style={[styles.dividerLine, { backgroundColor: tokens.border }]} />
                  </View>

                  {appleAvailable && Platform.OS === 'ios' ? (
                    <AppleAuthentication.AppleAuthenticationButton
                      buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                      cornerRadius={12}
                      style={styles.appleButton}
                      onPress={() => void handleSocial('apple')}
                    />
                  ) : null}
                  {appleAvailable && Platform.OS === 'ios' && socialBusy === 'apple' ? (
                    <Text style={[styles.hint, { color: tokens.textSecondary, textAlign: 'center' }]}>
                      Waiting for Apple…
                    </Text>
                  ) : null}

                  <Pressable
                    onPress={() => void handleSocial('google')}
                    disabled={socialBusy !== null || submitting}
                    style={[
                      styles.googleButton,
                      { opacity: socialBusy !== null || submitting ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={styles.googleG}>G</Text>
                    <Text style={styles.googleLabel}>
                      {socialBusy === 'google'
                        ? 'Please wait…'
                        : mode === 'signup'
                          ? 'Sign up with Google'
                          : 'Continue with Google'}
                    </Text>
                  </Pressable>
                  {Platform.OS === 'ios' && appleChecked && !appleAvailable ? (
                    <Pressable
                      onPress={() => void handleSocial('apple')}
                      disabled={socialBusy !== null || submitting}
                      style={[
                        styles.appleFallbackButton,
                        {
                          backgroundColor: '#FFFFFF',
                          borderColor: tokens.border,
                          opacity: socialBusy !== null || submitting ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Apple size={18} color="#111113" />
                      <Text style={[styles.appleFallbackLabel, { color: '#111113' }]}>
                        {socialBusy === 'apple'
                          ? 'Please wait…'
                          : mode === 'signup'
                            ? 'Sign up with Apple'
                            : 'Continue with Apple'}
                      </Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
                </>
              )}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>

      <Dialog
        isOpen={showMedicalModal}
        onClose={() => setShowMedicalModal(false)}
        title="Terms & Disclaimer"
        confirmText="Accept All"
        onConfirm={() => {
          setConsentsAccepted(true);
          setShowMedicalModal(false);
        }}
      >
        <View className="flex-row items-center mb-2">
          <ShieldAlert size={16} color={tokens.destructive} />
          <Text className="ml-2 font-bold" style={{ color: tokens.textPrimary }}>Please review</Text>
        </View>
        <Text className="text-xs leading-relaxed" style={{ color: tokens.textSecondary }}>
          By continuing you accept the Terms of Service and Privacy Policy, consent to your data being
          processed locally and in the cloud for sync, and acknowledge that Reploop is not a medical
          provider — consult a professional before training.
        </Text>
      </Dialog>
    </Modal>
  );
};

const ConsentRow: React.FC<{ checked: boolean; onToggle: () => void; label: string }> = ({ checked, onToggle, label }) => {
  const { tokens } = useTheme();
  return (
    <Pressable onPress={onToggle} style={styles.consentRow}>
      <Text style={[styles.consentText, { color: tokens.textSecondary }]}>{label}</Text>
      <GlassSwitch value={checked} onChange={onToggle} accessibilityLabel={label} />
    </Pressable>
  );
};

/**
 * Height budget, measured from these values:
 *   sign-in  ~430pt — fits every phone, including a 667pt iPhone SE
 *   sign-up  ~640pt — fits iPhone 11 and newer, and typical Android
 *
 * The mark is sized from the mode: sign-in is sparse enough to carry it large,
 * sign-up packs 4 fields plus 3 consent rows so it steps down. Sign-up still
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
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    opacity: 0.6,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  // Official black Sign in with Apple button (iOS only).
  appleButton: {
    width: '100%',
    height: 48,
  },
  // Fallback when the native Apple button cannot render: dark row with mark.
  appleFallbackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
  },
  appleFallbackLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  // Google button follows the brand row: white surface, coloured G.
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  whiteFormButton: {
    marginTop: -8,
    backgroundColor: '#FFFFFF',
    borderColor: '#D4D4D8',
  },
  googleG: {
    fontSize: 18,
    fontWeight: '900',
    color: '#00b4d8',
  },
  googleLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F1F1F',
  },
});
