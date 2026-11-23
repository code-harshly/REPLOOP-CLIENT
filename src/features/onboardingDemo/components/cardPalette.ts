export const ONBOARDING_CARD_PALETTES = {
  height: {
    gradient: ['#00B4D8', '#20C3D7', '#53D5E1'] as const,
    glow: '#00B4D8',
    accent: '#00B4D8',
    control: '#9AEAF4',
  },
  weight: {
    gradient: ['#6EE7B7', '#34D399', '#10B981'] as const,
    glow: '#10B981',
    accent: '#059669',
    control: '#A7F3D0',
  },
  activity: {
    gradient: ['#FDE68A', '#FBBF24', '#F59E0B'] as const,
    glow: '#F59E0B',
    accent: '#D97706',
    control: '#FDE68A',
  },
  goal: {
    gradient: ['#DDD6FE', '#C4B5FD', '#A78BFA'] as const,
    glow: '#8B5CF6',
    accent: '#6366F1',
    control: '#DDD6FE',
  },
  leaderboard: {
    gradient: ['#FECDD3', '#FDA4AF', '#FB7185'] as const,
    glow: '#F43F5E',
    accent: '#E11D48',
    control: '#FECDD3',
  },
} as const;

export type OnboardingCardId = keyof typeof ONBOARDING_CARD_PALETTES;
