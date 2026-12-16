import type { ConsentRecord } from '../types';

export const AI_COACH_CONSENT_VERSION = 'ai-coach-gemini-1.0';

export function activeAiCoachConsent(
  consents: ConsentRecord[],
  userId: string | null | undefined,
): ConsentRecord | null {
  if (!userId) return null;
  return (
    consents.find(
      (consent) =>
        consent.userId === userId &&
        consent.type === 'data_processing' &&
        consent.documentVersion === AI_COACH_CONSENT_VERSION &&
        !consent.withdrawnAt,
    ) ?? null
  );
}
