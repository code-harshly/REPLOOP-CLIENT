import { safeStorage } from '../../storage/storageAdapter';
import { localDb, generateId } from '../../db/localDb';
import { calculateAge, calculateDietTargets } from '../../lib/calc';
import { syncProfileToCloud } from '../auth/authService';
import { syncEngine } from '../../sync/syncEngine';
import type { ActivityLevel, DietProfile, User } from '../../types';
import {
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_FLAG_KEY,
  onboardingDraftKey,
  onboardingFlagKey,
  onboardingRequiredKey,
  PRIMARY_GOAL_TO_DIET_GOAL,
  PRIMARY_GOAL_TO_FITNESS_GOAL,
  type OnboardingDraft,
  type OnboardingPayload,
} from './types';

export async function hasCompletedOnboarding(userId?: string | null): Promise<boolean> {
  const uid = userId ?? localDb.getUser()?.id ?? null;
  try {
    // Per-account flag first: account B on a shared device must never
    // inherit account A's completion.
    if (uid) {
      if ((await safeStorage.getItem(onboardingFlagKey(uid))) === 'true') return true;
      // Legacy device-global 'true' belongs to whoever finished first — it
      // must NOT count for a different account (but keeps working for the
      // account that set it when we can't tell them apart).
      return !!localDb.getUser()?.profileCompleted && localDb.getUser()?.id === uid;
    }
    if ((await safeStorage.getItem(ONBOARDING_FLAG_KEY)) === 'true') return true;
    // Back-compat: a completed profile counts as onboarded.
    const user = localDb.getUser();
    return !!user?.profileCompleted;
  } catch {
    return !!localDb.getUser()?.profileCompleted;
  }
}

export async function shouldShowOnboarding(userId?: string | null): Promise<boolean> {
  const uid = userId ?? localDb.getUser()?.id ?? null;
  if (!uid) return false;

  try {
    if ((await safeStorage.getItem(onboardingRequiredKey(uid))) !== 'true') return false;
    return !(await hasCompletedOnboarding(uid));
  } catch {
    return false;
  }
}

export async function setOnboardingComplete(userId?: string | null): Promise<void> {
  const uid = userId ?? localDb.getUser()?.id ?? null;
  try {
    await safeStorage.setItem(uid ? onboardingFlagKey(uid) : ONBOARDING_FLAG_KEY, 'true');
    if (uid) await safeStorage.removeItem(onboardingRequiredKey(uid));
  } catch {
    // memory fallback already handled by safeStorage
  }
}

/** A fresh account starts incomplete: drop any completion flag + draft. */
export async function resetOnboardingForNewUser(userId: string): Promise<void> {
  try {
    await safeStorage.removeItem(onboardingFlagKey(userId));
    await safeStorage.removeItem(onboardingDraftKey(userId));
    await safeStorage.removeItem(onboardingRequiredKey(userId));
    // Legacy global keys must not leak a previous account's state either.
    await safeStorage.removeItem(ONBOARDING_FLAG_KEY);
    await safeStorage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    // ignore
  }
}

export async function prepareOnboardingForNewUser(userId: string): Promise<void> {
  await resetOnboardingForNewUser(userId);
  try {
    await safeStorage.setItem(onboardingRequiredKey(userId), 'true');
  } catch {
    // memory fallback already handled by safeStorage
  }
}

export async function loadOnboardingDraft(userId?: string | null): Promise<OnboardingDraft> {
  const uid = userId ?? localDb.getUser()?.id ?? null;
  try {
    const raw = await safeStorage.getItem(uid ? onboardingDraftKey(uid) : ONBOARDING_DRAFT_KEY);
    if (raw) return JSON.parse(raw) as OnboardingDraft;
  } catch {
    // ignore corrupt draft
  }
  return {};
}

export async function saveOnboardingDraft(draft: OnboardingDraft, userId?: string | null): Promise<void> {
  const uid = userId ?? localDb.getUser()?.id ?? null;
  try {
    await safeStorage.setItem(uid ? onboardingDraftKey(uid) : ONBOARDING_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export async function clearOnboardingDraft(userId?: string | null): Promise<void> {
  const uid = userId ?? localDb.getUser()?.id ?? null;
  try {
    await safeStorage.removeItem(uid ? onboardingDraftKey(uid) : ONBOARDING_DRAFT_KEY);
  } catch {
    // ignore
  }
}

/**
 * Single macro factory: onboarding payload + user body → DietProfile.
 * Uses the existing Mifflin-St Jeor calculator so diet math never drifts.
 */
export function buildDietProfileFromOnboarding(
  user: User,
  input: {
    primaryGoal: OnboardingPayload['primaryGoal'];
    activityLevel: ActivityLevel;
    heightCm?: number;
    weightKg?: number;
  },
  currentProfile: DietProfile | null = localDb.getDietProfile(),
): DietProfile {
  const now = new Date().toISOString();
  const heightCm = input.heightCm ?? user.heightCm;
  const weightKg = input.weightKg ?? user.weightKg;
  const age = user.dob ? calculateAge(user.dob) : 25;
  const goal = PRIMARY_GOAL_TO_DIET_GOAL[input.primaryGoal];
  const calculated = calculateDietTargets({
    weightKg,
    heightCm,
    age,
    sex: user.sex,
    activityLevel: input.activityLevel,
    goal,
  });
  return {
    id: currentProfile?.id || generateId(),
    userId: user.id,
    goal,
    activityLevel: input.activityLevel,
    calorieTarget: calculated.targetKcal,
    proteinG: calculated.proteinG,
    carbsG: calculated.carbsG,
    fatG: calculated.fatG,
    isManualOverride: false,
    createdAt: currentProfile?.createdAt || now,
    updatedAt: now,
  };
}

/**
 * Silent backfill for users with no DietProfile (fresh installs, legacy
 * accounts). Derives targets from User row — never shows a popup.
 */
export function ensureDietProfile(user: User | null = localDb.getUser()): DietProfile | null {
  if (!user) return null;
  const existing = localDb.getDietProfile();
  if (existing) return existing;
  const goalMap: Record<string, OnboardingPayload['primaryGoal']> = {
    fat_loss: 'weight_loss',
    muscle_gain: 'muscle_gain',
    maintenance: 'maintenance',
    strength: 'muscle_gain',
  };
  const rawGoal = (user.fitnessGoal as string) || 'maintenance';
  const profile = buildDietProfileFromOnboarding(
    user,
    {
      primaryGoal: goalMap[rawGoal] || 'maintenance',
      activityLevel: user.activityLevel || 3,
      heightCm: user.heightCm,
      weightKg: user.weightKg,
    },
    null,
  );
  localDb.saveDietProfile(profile);
  return profile;
}

/**
 * Final submission: bundles Screen 1 + Screen 2, updates User + DietProfile +
 * starter templates, persists the one-time flag, and syncs to backend.
 * Future logins route to the dashboard because profileCompleted=true and the
 * flag is stored per device.
 */
export async function submitOnboarding(payload: OnboardingPayload): Promise<User | null> {
  const user = localDb.getUser();
  if (!user) return null;

  const now = new Date().toISOString();
  const updated: User = {
    ...user,
    heightCm: Math.round(payload.heightCm),
    weightKg: Math.round(payload.weightKg * 10) / 10,
    unitPrefs: {
      ...user.unitPrefs,
      height: payload.heightUnit === 'ft-in' ? 'ft' : 'cm',
      weight: payload.weightUnit === 'lbs' ? 'lb' : 'kg',
    },
    fitnessLevel: payload.fitnessLevel,
    fitnessGoal: PRIMARY_GOAL_TO_FITNESS_GOAL[payload.primaryGoal],
    activityLevel: payload.activityLevel,
    leaderboardCohort: payload.leaderboardCohort,
    leaderboardGymId: payload.leaderboardGymId,
    leaderboardGymName: payload.leaderboardGymName ?? '',
    leaderboardGymCity: payload.leaderboardGymCity ?? '',
    leaderboardOptIn: payload.leaderboardOptIn,
    ...(payload.planDetails ? { onboardingPlan: payload.planDetails } : {}),
    profileCompleted: true,
    updatedAt: now,
  };
  localDb.setUser(updated);

  const calculatedDietProfile = buildDietProfileFromOnboarding(updated, {
    primaryGoal: payload.primaryGoal,
    activityLevel: payload.activityLevel,
    heightCm: payload.heightCm,
    weightKg: payload.weightKg,
  });
  const dietProfile = payload.dietTargets
    ? { ...calculatedDietProfile, ...payload.dietTargets }
    : calculatedDietProfile;
  localDb.saveDietProfile(dietProfile);

  // Beginners get the simple full-body template instead of PPL.
  try {
    localDb.seedTemplatesForLevel(updated.id, payload.fitnessLevel);
  } catch {
    // non-fatal: templates stay as-is
  }

  await setOnboardingComplete();
  await clearOnboardingDraft();

  // Backend sync: profile mirror + outbox push (routed to dashboard next login).
  syncProfileToCloud(updated).catch(() => {});
  syncEngine.triggerSync('onboarding_complete').catch(() => {});
  return updated;
}
