import type { User } from '../../types';
import {
  calculateFitnessPlan,
  DEFAULT_ONBOARDING_PROFILE,
} from './utils/fitness';
import type { OnboardingProfile } from './utils/fitness';
import {
  getInitialOnboardingProfile,
  toOnboardingPayload,
} from './onboardingPersistence';

jest.mock('../onboarding/onboardingService', () => ({
  submitOnboarding: jest.fn(),
}));

jest.mock('../../db/localDb', () => ({
  localDb: { getUser: jest.fn() },
}));

const user: User = {
  id: 'user-1',
  email: 'athlete@example.com',
  name: 'Athlete',
  dob: '1990-01-01',
  sex: 'male',
  heightCm: 180,
  weightKg: 82,
  unitPrefs: { height: 'ft', weight: 'lb', water: 'ml' },
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
};

describe('new onboarding persistence mapping', () => {
  it('maps card values to the existing profile and leaderboard fields', () => {
    const profile: OnboardingProfile = {
      ...DEFAULT_ONBOARDING_PROFILE,
      heightCm: 172,
      heightUnit: 'ft',
      weightKg: 76,
      weightUnit: 'lbs',
      activityLevel: 'athlete',
      goalType: 'recomp',
      targetWeightKg: 75,
      leaderboardMode: 'gym',
      gymId: '00000000-0000-4000-8000-000000000001',
      gymName: 'City Gym',
      gymLocation: 'Toronto',
      leaderboardOptIn: true,
    };

    const payload = toOnboardingPayload(profile, user);
    const plan = calculateFitnessPlan(profile);
    expect(payload).toMatchObject({
      fitnessLevel: 'beginner',
      heightCm: 172,
      weightKg: 76,
      heightUnit: 'ft-in',
      weightUnit: 'lbs',
      primaryGoal: 'maintenance',
      activityLevel: 5,
      leaderboardCohort: 'gym',
      leaderboardGymId: '00000000-0000-4000-8000-000000000001',
      leaderboardGymName: 'City Gym',
      leaderboardGymCity: 'Toronto',
      leaderboardOptIn: true,
      planDetails: {
        goalType: 'recomp',
        targetWeightKg: 75,
      },
      dietTargets: {
        calorieTarget: plan.dailyCalories,
        proteinG: plan.proteinGrams,
        carbsG: plan.carbsGrams,
        fatG: plan.fatGrams,
      },
    });
  });

  it('pre-fills saved profile and plan values when onboarding is reopened', () => {
    const existingUser: User = {
      ...user,
      fitnessGoal: 'fat_loss',
      activityLevel: 4,
      leaderboardCohort: 'gym',
      leaderboardGymId: 'gym-uuid',
      leaderboardGymName: 'City Gym',
      leaderboardGymCity: 'Toronto',
      leaderboardOptIn: true,
      onboardingPlan: {
        goalType: 'cut',
        targetWeightKg: 70,
        lossPace: 'focused',
        autoAdjustCalories: false,
      },
    };

    expect(getInitialOnboardingProfile(existingUser)).toMatchObject({
      heightCm: 180,
      heightUnit: 'ft',
      weightKg: 82,
      weightUnit: 'lbs',
      activityLevel: 'very_active',
      goalType: 'cut',
      targetWeightKg: 70,
      lossPace: 'focused',
      autoAdjustCalories: false,
      leaderboardMode: 'gym',
      gymId: 'gym-uuid',
      gymName: 'City Gym',
      gymLocation: 'Toronto',
      leaderboardOptIn: true,
    });
  });
});
