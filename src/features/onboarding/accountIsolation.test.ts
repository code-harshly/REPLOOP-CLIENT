import { localDb } from '../../db/localDb';
import { safeStorage } from '../../storage/storageAdapter';import {
  hasCompletedOnboarding,
  shouldShowOnboarding,
  setOnboardingComplete,
  prepareOnboardingForNewUser,
  resetOnboardingForNewUser,
  loadOnboardingDraft,
  saveOnboardingDraft,
} from './onboardingService';
import {
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_FLAG_KEY,
  onboardingRequiredKey,
  onboardingDraftKey,
  onboardingFlagKey,
} from './types';
import type { User } from '../../types';

// syncEngine pulls in NetInfo, whose native module crashes bare Jest workers.
jest.mock('../../sync/syncEngine', () => ({
  syncEngine: { triggerSync: jest.fn(() => Promise.resolve({ success: true, syncedCount: 0 })) },
}));

const makeUser = (id: string, completed = false): User => {
  const now = new Date().toISOString();
  return {
    id, email: `${id}@e.com`, name: 'A', dob: '1995-04-01', sex: 'male',
    heightCm: 178, weightKg: 80,
    unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
    profileCompleted: completed,
    createdAt: now, updatedAt: now,
  };
};

beforeEach(async () => {
  await safeStorage.removeItem(ONBOARDING_FLAG_KEY);
  await safeStorage.removeItem(ONBOARDING_DRAFT_KEY);
  await safeStorage.removeItem(onboardingFlagKey('uA'));
  await safeStorage.removeItem(onboardingFlagKey('uB'));
  await safeStorage.removeItem(onboardingRequiredKey('uA'));
  await safeStorage.removeItem(onboardingRequiredKey('uB'));
  await safeStorage.removeItem(onboardingDraftKey('uA'));
  await safeStorage.removeItem(onboardingDraftKey('uB'));
  localDb.setUser(null);
});

describe('onboarding account isolation', () => {
  it('a stale device-global flag does not complete a different account', async () => {
    // Account A finished onboarding on this phone (legacy global key era).
    await safeStorage.setItem(ONBOARDING_FLAG_KEY, 'true');
    localDb.setUser(makeUser('uB'));
    await expect(hasCompletedOnboarding()).resolves.toBe(false);
    await expect(hasCompletedOnboarding('uB')).resolves.toBe(false);
  });

  it('completion is per account', async () => {
    localDb.setUser(makeUser('uA'));
    await setOnboardingComplete();
    await expect(hasCompletedOnboarding()).resolves.toBe(true);
    localDb.setUser(makeUser('uB'));
    await expect(hasCompletedOnboarding()).resolves.toBe(false);
    localDb.setUser(makeUser('uA'));
    await expect(hasCompletedOnboarding()).resolves.toBe(true);
  });

  it('only shows onboarding to an account explicitly prepared at signup', async () => {
    localDb.setUser(makeUser('existing'));
    await expect(shouldShowOnboarding()).resolves.toBe(false);

    await prepareOnboardingForNewUser('new');
    localDb.setUser(makeUser('new'));
    await expect(shouldShowOnboarding()).resolves.toBe(true);

    await setOnboardingComplete();
    await expect(shouldShowOnboarding()).resolves.toBe(false);
    await expect(safeStorage.getItem(onboardingRequiredKey('new'))).resolves.toBeNull();
  });

  it('drafts never leak across accounts', async () => {
    localDb.setUser(makeUser('uA'));
    await saveOnboardingDraft({ fitnessLevel: 'advanced', weightKg: 95 });
    localDb.setUser(makeUser('uB'));
    await expect(loadOnboardingDraft()).resolves.toEqual({});
    localDb.setUser(makeUser('uA'));
    await expect(loadOnboardingDraft()).resolves.toMatchObject({ fitnessLevel: 'advanced', weightKg: 95 });
  });

  it('resetOnboardingForNewUser clears per-user and legacy keys', async () => {
    localDb.setUser(makeUser('uA'));
    await setOnboardingComplete();
    await saveOnboardingDraft({ fitnessLevel: 'beginner' });
    await safeStorage.setItem(ONBOARDING_FLAG_KEY, 'true');
    await resetOnboardingForNewUser('uA');
    await expect(hasCompletedOnboarding('uA')).resolves.toBe(false);
    await expect(shouldShowOnboarding('uA')).resolves.toBe(false);
    await expect(loadOnboardingDraft('uA')).resolves.toEqual({});
    await expect(safeStorage.getItem(ONBOARDING_FLAG_KEY)).resolves.toBeNull();
    await expect(safeStorage.getItem(ONBOARDING_DRAFT_KEY)).resolves.toBeNull();
  });

  it('legacy global flag still works when no account is known', async () => {
    await safeStorage.setItem(ONBOARDING_FLAG_KEY, 'true');
    await expect(hasCompletedOnboarding()).resolves.toBe(true);
  });

  it('a completed profile still counts when its flag is missing', async () => {
    localDb.setUser(makeUser('uA', true));
    await expect(hasCompletedOnboarding()).resolves.toBe(true);
  });
});
