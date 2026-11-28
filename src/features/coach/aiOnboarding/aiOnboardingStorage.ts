import { safeStorage } from '../../../storage/storageAdapter';

const AI_ONBOARDING_SEEN_KEY = 'reploop_ai_onboarding_seen_v1';

const keyForUser = (userId: string) => `${AI_ONBOARDING_SEEN_KEY}:${userId}`;

export async function claimAiOnboarding(userId: string): Promise<boolean> {
  const key = keyForUser(userId);
  if ((await safeStorage.getItem(key)) === 'true') return false;
  await safeStorage.setItem(key, 'true');
  return true;
}
