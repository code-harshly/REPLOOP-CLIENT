jest.mock('../onboarding/onboardingService', () => ({
  submitOnboarding: jest.fn(),
}));

jest.mock('../../db/localDb', () => ({
  localDb: {
    getUser: jest.fn(),
    setUser: jest.fn(),
  },
  generateId: jest.fn(),
}));

import { calculateAge, calculateDietTargets } from '../../lib/calc';
import { localDb } from '../../db/localDb';
import type { User } from '../../types';
import { submitOnboarding } from '../onboarding/onboardingService';
import { DEFAULT_ANSWERS } from './utils/rhythm';
import {
  submitWelcomeOnboarding,
  toOnboardingProfile,
} from './onboardingPersistence';

const user: User = {
  id: 'onboarding-user',
  email: 'athlete@example.com',
  name: 'Athlete',
  dob: '1990-04-15',
  sex: 'male',
  heightCm: 175,
  weightKg: 72,
  unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(localDb.getUser).mockReturnValue(user);
  jest.mocked(submitOnboarding).mockResolvedValue({
    ...user,
    sex: 'female',
    sexSet: true,
  });
});

describe('welcome onboarding profile mapping', () => {
  it('maps prototype answers into the app profile without opting into leaderboard sharing', () => {
    const profile = toOnboardingProfile({
      ...DEFAULT_ANSWERS,
      goal: 'lose-fat',
      frequency: '6+',
      weightUnit: 'lbs',
      heightUnit: 'ft',
    });

    expect(profile).toMatchObject({
      goalType: 'cut',
      activityLevel: 'very_active',
      weightUnit: 'lbs',
      heightUnit: 'ft',
      leaderboardOptIn: false,
      gymId: null,
    });
    expect(profile.targetWeightKg).toBeLessThan(profile.weightKg);
  });

  it('keeps strength goals at maintenance and turns build-muscle into a bulk plan', () => {
    const stronger = toOnboardingProfile({
      ...DEFAULT_ANSWERS,
      goal: 'get-stronger',
    });
    const muscle = toOnboardingProfile({
      ...DEFAULT_ANSWERS,
      goal: 'build-muscle',
    });

    expect(stronger.goalType).toBe('maintain');
    expect(stronger.targetWeightKg).toBe(stronger.weightKg);
    expect(muscle.goalType).toBe('bulk');
    expect(muscle.targetWeightKg).toBeGreaterThan(muscle.weightKg);
  });

  it('saves selected sex before calculating calorie targets', async () => {
    await submitWelcomeOnboarding({ ...DEFAULT_ANSWERS, sex: 'female' });

    expect(localDb.setUser).toHaveBeenCalledWith(
      expect.objectContaining({ sex: 'female', sexSet: true }),
    );
    const payload = jest.mocked(submitOnboarding).mock.calls[0][0];
    const expected = calculateDietTargets({
      weightKg: DEFAULT_ANSWERS.weightKg,
      heightCm: DEFAULT_ANSWERS.heightCm,
      age: calculateAge(user.dob),
      sex: 'female',
      activityLevel: 3,
      goal: 'muscle_gain',
    });
    expect(payload.dietTargets?.calorieTarget).toBe(expected.targetKcal);
  });

  it('uses the default Male sex when calculating calorie targets', async () => {
    await submitWelcomeOnboarding(DEFAULT_ANSWERS);

    expect(localDb.setUser).toHaveBeenCalledWith(
      expect.objectContaining({ sex: 'male', sexSet: true }),
    );
    const payload = jest.mocked(submitOnboarding).mock.calls[0][0];
    const expected = calculateDietTargets({
      weightKg: DEFAULT_ANSWERS.weightKg,
      heightCm: DEFAULT_ANSWERS.heightCm,
      age: calculateAge(user.dob),
      sex: 'male',
      activityLevel: 3,
      goal: 'muscle_gain',
    });
    expect(payload.dietTargets?.calorieTarget).toBe(expected.targetKcal);
  });

  it('does not calculate targets when sex is explicitly unset', async () => {
    await expect(
      submitWelcomeOnboarding({ ...DEFAULT_ANSWERS, sex: null }),
    ).rejects.toThrow(
      'Choose Male or Female before calculating your targets.',
    );
    expect(submitOnboarding).not.toHaveBeenCalled();
  });
});
