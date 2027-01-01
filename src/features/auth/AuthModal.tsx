import React, { useState, useEffect, useRef } from 'react';
import { View, Text, Modal, ScrollView, Pressable, StyleSheet, Platform, KeyboardAvoidingView } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useTheme } from '../../theme/tokens';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { localDb, generateId } from '../../db/localDb';
import { User, ConsentRecord, type Sex } from '../../types';
import { Dialog } from '../../components/ui/Modals';
import { Button, Input, GlassSwitch } from '../../components/ui/BasicComponents';
import { GoogleLogo } from '../../components/ui/GoogleLogo';
import { validateDob, MINIMUM_APP_AGE } from '../../lib/calc';
import { ShieldAlert, Apple } from 'lucide-react-native';
import { signInWithEmail, signUpWithEmail, signInWithApple, signInWithGoogle, isAppleAuthAvailable, toLocalUser, syncProfileToCloud, AuthError, type AuthSession } from './authService';
import { prepareOnboardingForNewUser } from '../onboarding/onboardingService';
import { syncEngine } from '../../sync/syncEngine';
import { DateOfBirthField, EmailAuthScreen } from './EmailAuthScreen';
import { isValidEmail } from '../newExperience/utils/rhythm';
import { AtmosphericGlow } from '../newExperience/components/AtmosphericGlow';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
  initialMode?: 'login' | 'signup';
  startWithGoogleLogin?: boolean;
  startWithGoogleSignup?: boolean;
  initialSex?: Sex | null;
  appliedReferralCode?: string | null;
  appliedReferralBenefit?: string | null;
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

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'signup',
  startWithGoogleLogin = false,
  startWithGoogleSignup = false,
  initialSex = null,
  appliedReferralCode = null,
  appliedReferralBenefit = null,
}) => {
  const { tokens } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // DOB is collected during signup; sex comes from the preceding onboarding
  // flow or remains unset until the mandatory post-signup onboarding.
  const [dob, setDob] = useState('');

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
  const [socialLaunchAfterConsent, setSocialLaunchAfterConsent] = useState<null | 'apple' | 'google'>(null);
  const [directSocialAutoComplete, setDirectSocialAutoComplete] = useState(false);
  // A fresh social session whose owner has no profile yet (typically a new
  // account created from the login tab). The modal stays open on a compact
  // details step until DOB + consents are supplied, so the age gate
  // (13+) and explicit consent can never be bypassed via social signup.
  const [pendingSocial, setPendingSocial] = useState<{
    session: AuthSession;
    provider: 'apple' | 'google';
    isNewAccount: boolean;
  } | null>(null);
  const autoGoogleLoginStarted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (isOpen) {
      setPendingSocial(null);
      setSocialBusy(null);
      setError(null);
      setAppleChecked(false);
      setMode(startWithGoogleLogin ? 'login' : initialMode);
      void isAppleAuthAvailable().then((v) => {
        if (cancelled) return;
        setAppleAvailable(v);
        setAppleChecked(true);
      });
    } else {
      setSocialLaunchAfterConsent(null);
      setDirectSocialAutoComplete(false);
      setShowMedicalModal(false);
    }
    return () => { cancelled = true; };
  }, [initialSex, isOpen, initialMode, startWithGoogleLogin]);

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
  // User.sex is non-nullable; this placeholder stays unconfirmed until onboarding.
  const accountSex: Sex = initialSex ?? 'male';

  const handleSwitchMode = (nextMode: 'login' | 'signup') => {
    if (mode === nextMode) return;
    setMode(nextMode);
    setConfirmPassword('');
    setError(null);
  };

  const handleSubmit = async () => {
    setError(null);

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setError('Please enter your name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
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
          sex: accountSex,
          dobSet: true,
          sexSet: initialSex !== null,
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

  const handleSocial = async (
    provider: 'apple' | 'google',
    consentGranted = false,
    authMode: 'login' | 'signup' = mode
  ) => {
    if (socialBusy || submitting) return;
    setError(null);

    // Signup-tab gate: consent only. Name comes from the provider and DOB is
    // optional (resolved after auth) — email signup keeps its own gates.
    if (authMode === 'signup') {
      if (!consentsAccepted && !consentGranted) {
        setSocialLaunchAfterConsent(provider);
        setShowMedicalModal(true);
        return;
      }
    }
    setSocialLaunchAfterConsent(null);

    setSocialBusy(provider);
    try {
      const session = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      // Typed name wins; otherwise the provider-supplied name; email prefix
      // only as a last resort (e.g. Apple private relay on repeat grants).
      const socialName = name.trim() || session.displayName || session.email.split('@')[0];
      if (authMode === 'signup') {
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
          sex: initialSex ?? (existing?.sexSet ? existing.sex : accountSex),
          dobSet: dobResult.dobSet,
          sexSet: initialSex !== null || existing?.sexSet === true,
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
        // athletes (same ordering as email sign-in). New accounts started
        // from the welcome button only need consent; other login attempts use
        // the details step below.
        await localDb.switchUser(session.supabaseUserId);
        try {
          await syncEngine.triggerSync('post_auth_pull');
        } catch { /* fall through to the checks below */ }
        const existing = localDb.getUser();
        if (existing && existing.id === session.supabaseUserId && (existing.dobSet || existing.profileCompleted)) {
          finalizeSocialUser(existing);
        } else {
          setPendingSocial({
            session,
            provider,
            isNewAccount: !existing || existing.id !== session.supabaseUserId,
          });
          if (startWithGoogleLogin) {
            setDirectSocialAutoComplete(true);
            setShowMedicalModal(true);
          } else if (!name.trim()) {
            setName(session.displayName || session.email.split('@')[0]);
          }
        }
      }
    } catch (e: any) {
      showSocialError(e);
    } finally {
      setSocialBusy(null);
    }
  };

  const handleSocialRef = useRef(handleSocial);
  handleSocialRef.current = handleSocial;

  useEffect(() => {
    if (!isOpen) {
      autoGoogleLoginStarted.current = false;
      return;
    }
    if ((!startWithGoogleLogin && !startWithGoogleSignup) || autoGoogleLoginStarted.current) return;
    autoGoogleLoginStarted.current = true;
    void handleSocialRef.current(
      'google',
      false,
      startWithGoogleSignup ? 'signup' : 'login',
    );
  }, [isOpen, startWithGoogleLogin, startWithGoogleSignup]);

  /** Complete a new social account after consent, optionally collecting profile details. */
  const handlePendingSocialContinue = async (consentGranted = false) => {
    if (!pendingSocial) return;
    const session = pendingSocial.session;
    setError(null);
    const displayName = (startWithGoogleLogin ? '' : name.trim()) || session.displayName || session.email.split('@')[0];
    if (!displayName) {
      setError('Please enter your name.');
      return;
    }
    const dobResult = startWithGoogleLogin ? { dobSet: false } : resolveSocialDob();
    if ('error' in dobResult) {
      setError(dobResult.error);
      return;
    }
    if (!consentsAccepted && !consentGranted) {
      setShowMedicalModal(true);
      return;
    }
    setSocialBusy('google');
    try {
      const current = localDb.getUser();
      const user: User = toLocalUser(session, {
        name: displayName,
        dob: dobResult.dob,
        sex: initialSex ?? (current?.id === session.supabaseUserId && current.sexSet ? current.sex : accountSex),
        dobSet: dobResult.dobSet,
        sexSet: initialSex !== null || (current?.id === session.supabaseUserId && current.sexSet === true),
      });
      // Preserve the profile-fetched name when a pull restored one meanwhile.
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
    setDirectSocialAutoComplete(false);
    setError(null);
  };

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent={Platform.OS === 'android'}
      navigationBarTranslucent={Platform.OS === 'android'}
    >
      {/* Fully opaque and theme-coloured: solid black in dark mode, solid white
          in light. Nothing shows through from the screen underneath. */}
      <View style={[styles.backdrop, { backgroundColor: pendingSocial ? tokens.bg : '#000000' }]}>
        {!pendingSocial ? <AtmosphericGlow theme="cobalt" /> : null}
        {/* Explicit edges: the brand mark must clear the notch/status bar on
            every iOS device even if library edge defaults ever change. Top is
            handled manually via topPad (see above), so it is excluded here to
            avoid double padding when insets do measure correctly. */}
        <SafeAreaView
          edges={['left', 'right', 'bottom']}
          style={[
            styles.safe,
            !pendingSocial && styles.safeFullBleed,
            { paddingTop: topPad },
          ]}
        >
          {pendingSocial ? (
            <>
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
                {pendingSocial
                  ? startWithGoogleLogin ? 'Welcome Back' : 'Almost done'
                  : mode === 'signup' ? 'Create your account' : 'Welcome back'}
              </Text>

              {!pendingSocial ? (
                <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
                  {mode === 'signup'
                    ? 'Save your workouts, PRs, and nutrition targets across devices.'
                    : 'Sign in to pick up your workouts, PRs, and daily macros.'}
                </Text>
              ) : null}

              {pendingSocial ? (
                <Text style={[styles.hint, { color: tokens.textSecondary, marginBottom: 10 }]}>
                  {startWithGoogleLogin
                    ? 'Google is connected. Accept the consent prompt to continue. You can complete optional profile details later in Settings.'
                    : `Your ${pendingSocial.provider === 'apple' ? 'Apple' : 'Google'} account is connected. Add these details to finish creating your account.`}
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
              {!pendingSocial ? (
                <View style={styles.modeTabs} accessibilityRole="tablist">
                  {(['login', 'signup'] as const).map((nextMode) => {
                    const selected = mode === nextMode;
                    return (
                      <Pressable
                        key={nextMode}
                        onPress={() => handleSwitchMode(nextMode)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        accessibilityLabel={nextMode === 'login' ? 'Sign in' : 'Create account'}
                        style={styles.modeTab}
                      >
                        <Text
                          style={[
                            styles.modeTabText,
                            { color: selected ? tokens.textPrimary : tokens.textSecondary },
                          ]}
                        >
                          {nextMode === 'login' ? 'Sign in' : 'Create account'}
                        </Text>
                        <View
                          style={[
                            styles.modeIndicator,
                            selected && { backgroundColor: tokens.accent },
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              {pendingSocial && startWithGoogleLogin ? (
                <>
                  <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                    {`${MINIMUM_APP_AGE}+ only. Height and weight are collected during onboarding.`}
                  </Text>
                  <Button
                    onPress={() => setShowMedicalModal(true)}
                    fullWidth
                    size="md"
                    variant="secondary"
                    style={styles.whiteFormButton}
                    textColor="#111113"
                  >
                    {socialBusy ? 'Please wait…' : 'Accept terms to continue'}
                  </Button>
                  <Pressable onPress={handlePendingSocialBack} style={styles.toggle}>
                    <Text style={[styles.toggleText, { color: tokens.textSecondary }]}>
                      Back to sign in
                    </Text>
                  </Pressable>
                </>
              ) : pendingSocial ? (
                <>
                  <Input
                    label="Full Name"
                    value={name}
                    onChange={setName}
                    style={styles.field}
                  />
                  <DateOfBirthField
                    value={dob}
                    onChange={(value) => {
                      setDob(value);
                      setError(null);
                    }}
                    hasError={Boolean(error?.toLowerCase().includes('date of birth'))}
                    style={styles.field}
                  />

                  <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                    {`${MINIMUM_APP_AGE}+ only. Height, weight, and sex are collected in onboarding before your calorie and macro targets are calculated.`}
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

              <View style={styles.formStack}>
                <Input
                  label="Email"
                  value={email}
                  onChange={setEmail}
                  style={styles.field}
                />
                <Input
                  label="Password"
                  value={password}
                  onChange={setPassword}
                  placeholder="••••••••"
                  secure
                  style={styles.field}
                />
              </View>

              {mode === 'signup' ? (
                <>
                  <DateOfBirthField
                    value={dob}
                    onChange={(value) => {
                      setDob(value);
                      setError(null);
                    }}
                    hasError={Boolean(error?.toLowerCase().includes('date of birth'))}
                    style={styles.field}
                  />

                  <Text style={[styles.hint, { color: tokens.textSecondary }]}>
                    {`${MINIMUM_APP_AGE}+ only. Height, weight, and sex are collected in onboarding before your calorie and macro targets are calculated.`}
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
                  <GoogleLogo size={20} />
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
                </>
              )}
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
            </>
          ) : (
            <EmailAuthScreen
              mode={mode}
              name={name}
              email={email}
              password={password}
              confirmPassword={confirmPassword}
              dob={dob}
              consentsAccepted={consentsAccepted}
              error={error}
              submitting={submitting}
              socialBusy={socialBusy}
              appleAvailable={appleAvailable}
              appleChecked={appleChecked}
              onBack={onClose}
              onModeChange={handleSwitchMode}
              onNameChange={setName}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onConfirmPasswordChange={setConfirmPassword}
              onDobChange={setDob}
              onConsentToggle={() => setConsentsAccepted((accepted) => !accepted)}
              onClearError={() => setError(null)}
              onSubmit={() => void handleSubmit()}
              onSocialPress={(provider) => void handleSocial(provider)}
              appliedReferralCode={appliedReferralCode}
              appliedReferralBenefit={appliedReferralBenefit}
            />
          )}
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
          if (socialLaunchAfterConsent) {
            const provider = socialLaunchAfterConsent;
            setSocialLaunchAfterConsent(null);
            void handleSocial(provider, true);
          } else if (directSocialAutoComplete) {
            setDirectSocialAutoComplete(false);
            void handlePendingSocialContinue(true);
          }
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
  safeFullBleed: {
    paddingHorizontal: 0,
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
    backgroundColor: 'rgba(15,15,18,0.98)',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    overflow: 'hidden',
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    letterSpacing: -0.7,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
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
  formStack: {
    gap: 10,
  },
  modeTabs: {
    flexDirection: 'row',
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  modeIndicator: {
    width: '100%',
    height: 2,
    backgroundColor: 'transparent',
  },
  field: {
    marginBottom: 0,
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
    borderRadius: 8,
    borderColor: '#747775',
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
  },
  whiteFormButton: {
    marginTop: -8,
    backgroundColor: '#FFFFFF',
    borderColor: '#D4D4D8',
  },
  googleLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F1F1F',
  },
});
