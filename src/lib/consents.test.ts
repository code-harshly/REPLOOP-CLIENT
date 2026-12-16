import { activeAiCoachConsent, AI_COACH_CONSENT_VERSION } from './consents';
import type { ConsentRecord } from '../types';

const consent: ConsentRecord = {
  id: 'coach-consent',
  userId: 'athlete-1',
  type: 'data_processing',
  documentVersion: AI_COACH_CONSENT_VERSION,
  acceptedAt: '2026-01-01T00:00:00.000Z',
};

describe('activeAiCoachConsent', () => {
  it('returns an accepted consent for its account', () => {
    expect(activeAiCoachConsent([consent], 'athlete-1')).toEqual(consent);
  });

  it('does not treat a withdrawn or another account’s consent as active', () => {
    expect(
      activeAiCoachConsent([{ ...consent, withdrawnAt: '2026-02-01T00:00:00.000Z' }], 'athlete-1'),
    ).toBeNull();
    expect(activeAiCoachConsent([consent], 'athlete-2')).toBeNull();
  });
});
