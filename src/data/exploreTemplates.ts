/**
 * Explore-page workout blueprints. Packs: home (bodyweight), dumbbell-only,
 * gym (full equipment) and premium (locked shelf — Golden Era included,
 * more to come). Every exerciseId must exist in EXERCISE_LIBRARY
 * (enforced by exploreTemplates.test.ts).
 */

export type ExplorePack = 'home' | 'dumbbell' | 'gym' | 'premium';

export interface ExplorePackMeta {
  id: ExplorePack | 'all';
  label: string;
  locked?: boolean;
}

export const EXPLORE_PACKS: ExplorePackMeta[] = [
  { id: 'all', label: 'All' },
  { id: 'home', label: 'Home' },
  { id: 'dumbbell', label: 'Dumbbell' },
  { id: 'gym', label: 'Gym' },
  { id: 'premium', label: 'Premium', locked: true },
];

export interface ExploreExercise {
  exerciseId: string;
  plannedSets: number;
  plannedReps?: number | null;
  note?: string | null;
}

export type ExploreLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface ExploreTemplate {
  id: string;
  pack: ExplorePack;
  premium: boolean;
  name: string;
  notes?: string;
  exercises: ExploreExercise[];
  level?: ExploreLevel;
  /** Estimated duration in minutes. */
  minutes?: number;
  /** Training goal shown as a chip (Strength / Hypertrophy / Conditioning). */
  goal?: string;
}

const ex = (
  exerciseId: string,
  plannedSets: number,
  plannedReps?: number | null,
  note?: string | null
): ExploreExercise => ({ exerciseId, plannedSets, plannedReps: plannedReps ?? null, note: note ?? null });

export const EXPLORE_TEMPLATES: ExploreTemplate[] = [
  // ── PREMIUM: The Golden Era · Arnold Split ──────────────────────────
  {
    id: 'explore_premium_golden_chest_back',
    pack: 'premium',
    premium: true,
    name: 'Golden Era: Chest & Back',
    notes: 'Arnold Split · Day 1. Supersets rest 60–90s between rounds.',
    level: 'Advanced',
    minutes: 65,
    goal: 'Hypertrophy',
    exercises: [
      ex('ex_bb_bench', 4, 9, 'Superset 1A · Target 8–10'),
      ex('ex_wide_grip_pullup', 4, null, 'Superset 1B · To failure'),
      ex('ex_incline_bb_bench', 4, 9, 'Superset 2A · Target 8–10'),
      ex('ex_t_bar_row', 4, 9, 'Superset 2B · Target 8–10'),
      ex('ex_db_pullover', 4, 11, 'Target 10–12'),
    ],
  },
  {
    id: 'explore_premium_golden_shoulders_arms',
    pack: 'premium',
    premium: true,
    name: 'Golden Era: Shoulders & Arms',
    notes: 'Arnold Split · Day 2. Strict form on laterals and curls.',
    level: 'Advanced',
    minutes: 60,
    goal: 'Hypertrophy',
    exercises: [
      ex('ex_arnold_press', 4, 9, 'Target 8–10'),
      ex('ex_bb_upright_row', 4, 9, 'Target 8–10'),
      ex('ex_bb_bicep_curl', 4, 9, 'Superset 3A · Target 8–10'),
      ex('ex_skull_crushers', 4, 9, 'Superset 3B · Target 8–10 (lying triceps extension)'),
      ex('ex_db_lateral_raise', 4, 11, 'Target 10–12'),
    ],
  },
  {
    id: 'explore_premium_golden_legs',
    pack: 'premium',
    premium: true,
    name: 'Golden Era: Legs & Lower Back',
    notes: 'Arnold Split · Day 3. Heavy compounds first.',
    level: 'Advanced',
    minutes: 70,
    goal: 'Strength',
    exercises: [
      ex('ex_bb_squat', 4, 10, 'Target 8–12'),
      ex('ex_front_squat', 4, 9, 'Target 8–10'),
      ex('ex_leg_extension', 4, 13, 'Target 12–15'),
      ex('ex_rdl', 4, 10, 'Performed as stiff-legged'),
      ex('ex_standing_calf_raise', 5, 15),
    ],
  },

  // ── HOME (bodyweight only) ──────────────────────────────────────────
  {
    id: 'explore_home_push_power',
    pack: 'home',
    premium: false,
    name: 'Home Push-Up Power',
    notes: 'No equipment. Short rests, clean reps.',
    level: 'Beginner',
    minutes: 25,
    goal: 'Conditioning',
    exercises: [
      ex('ex_pushups', 4, 12),
      ex('ex_diamond_pushup', 3, 10),
      ex('ex_bench_dips', 3, 12),
      ex('ex_plank', 3, 60, '60-second hold'),
    ],
  },
  {
    id: 'explore_home_pull_core',
    pack: 'home',
    premium: false,
    name: 'Home Pull & Core',
    notes: 'Needs a pull-up bar. Scale reps to failure.',
    level: 'Beginner',
    minutes: 25,
    goal: 'Strength',
    exercises: [
      ex('ex_pull_up', 4, null, 'To failure'),
      ex('ex_chin_up', 3, null, 'To failure'),
      ex('ex_inverted_row', 3, 12),
      ex('ex_hanging_knee_raise', 3, 12),
    ],
  },
  {
    id: 'explore_home_legs_blast',
    pack: 'home',
    premium: false,
    name: 'Home Legs Blast',
    notes: 'Single-leg focus. Slow eccentrics.',
    level: 'Beginner',
    minutes: 30,
    goal: 'Strength',
    exercises: [
      ex('ex_bulgarian_split_squat', 3, 10, 'Bodyweight · 10 per leg'),
      ex('ex_pistol_squat', 3, 6, 'Assisted if needed'),
      ex('ex_nordic_curl', 3, 6),
      ex('ex_glute_bridge', 3, 15),
      ex('ex_single_leg_calf_raise', 3, 15, 'Per leg'),
    ],
  },
  {
    id: 'explore_home_full_body',
    pack: 'home',
    premium: false,
    name: 'Home Full Body Circuit',
    notes: 'Run 3 rounds, minimal rest between moves.',
    level: 'Beginner',
    minutes: 30,
    goal: 'Conditioning',
    exercises: [
      ex('ex_pushups', 3, 15),
      ex('ex_inverted_row', 3, 12),
      ex('ex_goblet_squat', 3, 15, 'Bodyweight squat if no dumbbell'),
      ex('ex_plank', 3, 45, '45-second hold'),
      ex('ex_dead_bug', 3, 10, 'Per side'),
    ],
  },

  // ── DUMBBELL ONLY ───────────────────────────────────────────────────
  {
    id: 'explore_db_upper',
    pack: 'dumbbell',
    premium: false,
    name: 'Dumbbell Upper Body',
    notes: 'One pair of dumbbells is enough.',
    level: 'Intermediate',
    minutes: 40,
    goal: 'Hypertrophy',
    exercises: [
      ex('ex_db_bench', 4, 10),
      ex('ex_db_row', 4, 10, 'Per arm'),
      ex('ex_seated_db_press', 3, 10),
      ex('ex_db_lateral_raise', 3, 12),
    ],
  },
  {
    id: 'explore_db_arms',
    pack: 'dumbbell',
    premium: false,
    name: 'Dumbbell Arm Day',
    notes: 'Superset-friendly pairings.',
    level: 'Intermediate',
    minutes: 35,
    goal: 'Hypertrophy',
    exercises: [
      ex('ex_db_bicep_curl', 4, 10),
      ex('ex_db_hammer_curl', 3, 10),
      ex('ex_incline_db_curl', 3, 10),
      ex('ex_db_lateral_raise', 3, 12),
    ],
  },
  {
    id: 'explore_db_lower',
    pack: 'dumbbell',
    premium: false,
    name: 'Dumbbell Lower Body',
    notes: 'Go heavy on goblets and RDLs.',
    level: 'Intermediate',
    minutes: 40,
    goal: 'Strength',
    exercises: [
      ex('ex_goblet_squat', 4, 12),
      ex('ex_db_rdl', 4, 10),
      ex('ex_walking_lunges', 3, 12, 'Per leg'),
      ex('ex_db_step_up', 3, 10, 'Per leg'),
    ],
  },
  {
    id: 'explore_db_full_body',
    pack: 'dumbbell',
    premium: false,
    name: 'Dumbbell Full Body',
    notes: 'Push, pull, hinge, squat in one session.',
    level: 'Intermediate',
    minutes: 45,
    goal: 'Full Body',
    exercises: [
      ex('ex_db_bench', 3, 10),
      ex('ex_db_row', 3, 10, 'Per arm'),
      ex('ex_goblet_squat', 3, 12),
      ex('ex_db_rdl', 3, 10),
      ex('ex_seated_db_press', 3, 10),
    ],
  },

  // ── GYM (full equipment) ────────────────────────────────────────────
  {
    id: 'explore_gym_upper_power',
    pack: 'gym',
    premium: false,
    name: 'Gym Upper Power',
    notes: 'Heavy compounds, full rest between sets.',
    level: 'Intermediate',
    minutes: 50,
    goal: 'Strength',
    exercises: [
      ex('ex_bb_bench', 5, 5),
      ex('ex_overhead_press', 4, 6),
      ex('ex_lat_pulldown', 4, 10),
      ex('ex_close_grip_bench', 3, 8),
    ],
  },
  {
    id: 'explore_gym_arm_day',
    pack: 'gym',
    premium: false,
    name: 'Gym Arm Day',
    notes: 'Cables + EZ-bar pump work.',
    level: 'Intermediate',
    minutes: 45,
    goal: 'Hypertrophy',
    exercises: [
      ex('ex_preacher_curl', 4, 10),
      ex('ex_skull_crushers', 4, 10),
      ex('ex_cable_bicep_curl', 3, 12),
      ex('ex_straight_bar_pushdown', 3, 12),
    ],
  },
  {
    id: 'explore_gym_legs_strength',
    pack: 'gym',
    premium: false,
    name: 'Gym Legs Strength',
    notes: 'Squat and press heavy, finish with calves.',
    level: 'Intermediate',
    minutes: 55,
    goal: 'Strength',
    exercises: [
      ex('ex_bb_squat', 5, 5),
      ex('ex_leg_press', 4, 10),
      ex('ex_lying_leg_curl', 3, 12),
      ex('ex_seated_calf_raise', 4, 15),
    ],
  },
];
