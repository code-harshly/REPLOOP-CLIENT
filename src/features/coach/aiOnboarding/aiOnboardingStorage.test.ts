import { safeStorage } from '../../../storage/storageAdapter';
import { claimAiOnboarding } from './aiOnboardingStorage';

describe('claimAiOnboarding', () => {
  afterEach(async () => {
    await safeStorage.removeItem('reploop_ai_onboarding_seen_v1:user-a');
    await safeStorage.removeItem('reploop_ai_onboarding_seen_v1:user-b');
  });

  it('shows the onboarding once per account', async () => {
    await expect(claimAiOnboarding('user-a')).resolves.toBe(true);
    await expect(claimAiOnboarding('user-a')).resolves.toBe(false);
    await expect(claimAiOnboarding('user-b')).resolves.toBe(true);
  });
});
