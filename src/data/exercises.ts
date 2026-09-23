import { Exercise } from '../types';

export const EXERCISE_LIBRARY: Exercise[] = [
  // CHEST
  { id: 'ex_bb_bench', slug: 'barbell-bench-press', name: 'Bench Press (Barbell)', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_db_bench', slug: 'dumbbell-bench-press', name: 'Dumbbell Bench Press', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_incline_bb_bench', slug: 'incline-barbell-bench-press', name: 'Incline Barbell Bench Press', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_incline_db_bench', slug: 'incline-dumbbell-bench-press', name: 'Incline Dumbbell Bench Press', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_decline_bb_bench', slug: 'decline-barbell-bench-press', name: 'Decline Barbell Bench Press', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_chest_dips', slug: 'chest-dips', name: 'Chest Dips', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_weighted_dips', slug: 'weighted-chest-dips', name: 'Weighted Dips', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps'], equipment: 'Other', category: 'other', libraryVersion: 1 },
  { id: 'ex_pushups', slug: 'push-ups', name: 'Push-Ups', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Core'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_cable_crossover', slug: 'cable-crossover', name: 'Cable Crossover', primaryMuscle: 'Chest', secondaryMuscles: ['Front Delts'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_cable_fly_low_high', slug: 'low-to-high-cable-fly', name: 'Low to High Cable Fly', primaryMuscle: 'Chest', secondaryMuscles: ['Front Delts'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_pec_deck', slug: 'pec-deck-machine-fly', name: 'Chest Fly (Machine)', primaryMuscle: 'Chest', secondaryMuscles: ['Front Delts'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_chest_press_machine', slug: 'chest-press-machine', name: 'Chest Press Machine', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_db_fly', slug: 'dumbbell-fly', name: 'Flat Dumbbell Fly', primaryMuscle: 'Chest', secondaryMuscles: ['Front Delts'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_incline_db_fly', slug: 'incline-dumbbell-fly', name: 'Incline Dumbbell Fly', primaryMuscle: 'Chest', secondaryMuscles: ['Front Delts'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },

  // BACK
  { id: 'ex_bb_deadlift', slug: 'conventional-deadlift', name: 'Barbell Deadlift', primaryMuscle: 'Back', secondaryMuscles: ['Hamstrings', 'Glutes', 'Forearms'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_sumo_deadlift', slug: 'sumo-deadlift', name: 'Sumo Deadlift', primaryMuscle: 'Back', secondaryMuscles: ['Glutes', 'Quads', 'Hamstrings'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_bb_bent_row', slug: 'barbell-bent-over-row', name: 'Barbell Bent-Over Row', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rear Delts'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_pendlay_row', slug: 'pendlay-row', name: 'Pendlay Row', primaryMuscle: 'Back', secondaryMuscles: ['Lats', 'Biceps'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_db_row', slug: 'single-arm-dumbbell-row', name: 'Single-Arm Dumbbell Row', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rear Delts'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_pull_up', slug: 'pull-up', name: 'Pull-Up', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rear Delts'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_weighted_pullup', slug: 'weighted-pull-up', name: 'Weighted Pull-Up', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Lats'], equipment: 'Other', category: 'other', libraryVersion: 1 },
  { id: 'ex_chin_up', slug: 'chin-up', name: 'Chin-Up', primaryMuscle: 'Back', secondaryMuscles: ['Biceps'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_lat_pulldown', slug: 'lat-pulldown', name: 'Lat Pulldown (Cable)', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rear Delts'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_close_grip_pulldown', slug: 'close-grip-pulldown', name: 'Close-Grip Lat Pulldown', primaryMuscle: 'Back', secondaryMuscles: ['Biceps'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_seated_cable_row', slug: 'seated-cable-row', name: 'Seated Cable Row', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rhomboids'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_t_bar_row', slug: 't-bar-row', name: 'T-Bar Row', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Traps'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_chest_supported_row', slug: 'chest-supported-t-bar-row', name: 'Chest-Supported Row', primaryMuscle: 'Back', secondaryMuscles: ['Rear Delts', 'Rhomboids'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_straight_arm_pulldown', slug: 'straight-arm-cable-pulldown', name: 'Straight-Arm Cable Pulldown', primaryMuscle: 'Back', secondaryMuscles: ['Triceps'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_face_pull', slug: 'face-pull', name: 'Cable Face Pull', primaryMuscle: 'Back', secondaryMuscles: ['Rear Delts', 'Rotator Cuff'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_hyperextensions', slug: 'back-hyperextensions', name: 'Back Hyperextensions', primaryMuscle: 'Back', secondaryMuscles: ['Hamstrings', 'Glutes'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },

  // SHOULDERS
  { id: 'ex_overhead_press', slug: 'barbell-overhead-press', name: 'Barbell Overhead Press (OHP)', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps', 'Upper Chest', 'Core'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_seated_db_press', slug: 'seated-dumbbell-shoulder-press', name: 'Seated Dumbbell Shoulder Press', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_arnold_press', slug: 'arnold-press', name: 'Arnold Press', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_db_lateral_raise', slug: 'dumbbell-lateral-raise', name: 'Dumbbell Lateral Raise', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_cable_lateral_raise', slug: 'cable-lateral-raise', name: 'Cable Lateral Raise', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_machine_lateral_raise', slug: 'machine-lateral-raise', name: 'Machine Lateral Raise', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_db_front_raise', slug: 'dumbbell-front-raise', name: 'Dumbbell Front Raise', primaryMuscle: 'Shoulders', secondaryMuscles: ['Upper Chest'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_reverse_pec_deck', slug: 'reverse-pec-deck-fly', name: 'Reverse Pec Deck (Rear Delt)', primaryMuscle: 'Shoulders', secondaryMuscles: ['Rhomboids', 'Traps'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_db_rear_delt_fly', slug: 'bent-over-rear-delt-fly', name: 'Bent-Over Dumbbell Rear Delt Fly', primaryMuscle: 'Shoulders', secondaryMuscles: ['Rhomboids'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_bb_shrugs', slug: 'barbell-shrug', name: 'Barbell Shrug', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps', 'Forearms'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_db_shrugs', slug: 'dumbbell-shrug', name: 'Dumbbell Shrug', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },

  // QUADS / LEGS
  { id: 'ex_bb_squat', slug: 'barbell-back-squat', name: 'Barbell Back Squat', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes', 'Hamstrings', 'Core'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_front_squat', slug: 'barbell-front-squat', name: 'Barbell Front Squat', primaryMuscle: 'Quads', secondaryMuscles: ['Core', 'Upper Back'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_leg_press', slug: 'leg-press', name: '45-Degree Leg Press', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_hack_squat', slug: 'hack-squat-machine', name: 'Hack Squat Machine', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_bulgarian_split_squat', slug: 'bulgarian-split-squat', name: 'Bulgarian Split Squat', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes', 'Hamstrings'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_goblet_squat', slug: 'goblet-squat', name: 'Dumbbell Goblet Squat', primaryMuscle: 'Quads', secondaryMuscles: ['Core'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_walking_lunges', slug: 'walking-lunges', name: 'Dumbbell Walking Lunges', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes', 'Calves'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_leg_extension', slug: 'leg-extension-machine', name: 'Leg Extension Machine', primaryMuscle: 'Quads', secondaryMuscles: [], equipment: 'Machine', category: 'machine', libraryVersion: 1 },

  // HAMSTRINGS & GLUTES
  { id: 'ex_rdl', slug: 'romanian-deadlift', name: 'Barbell Romanian Deadlift (RDL)', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes', 'Lower Back'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_db_rdl', slug: 'dumbbell-romanian-deadlift', name: 'Dumbbell Romanian Deadlift', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_lying_leg_curl', slug: 'lying-leg-curl-machine', name: 'Lying Leg Curl Machine', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Calves'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_seated_leg_curl', slug: 'seated-leg-curl-machine', name: 'Seated Leg Curl Machine', primaryMuscle: 'Hamstrings', secondaryMuscles: [], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_barbell_hip_thrust', slug: 'barbell-hip-thrust', name: 'Barbell Hip Thrust', primaryMuscle: 'Glutes', secondaryMuscles: ['Hamstrings'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_glute_kickback', slug: 'cable-glute-kickback', name: 'Cable Glute Kickback', primaryMuscle: 'Glutes', secondaryMuscles: ['Hamstrings'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_standing_calf_raise', slug: 'standing-calf-raise', name: 'Standing Calf Raise', primaryMuscle: 'Calves', secondaryMuscles: [], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_seated_calf_raise', slug: 'seated-calf-raise', name: 'Seated Calf Raise', primaryMuscle: 'Calves', secondaryMuscles: [], equipment: 'Machine', category: 'machine', libraryVersion: 1 },

  // ARMS - TRICEPS
  { id: 'ex_close_grip_bench', slug: 'close-grip-barbell-bench-press', name: 'Close-Grip Bench Press', primaryMuscle: 'Triceps', secondaryMuscles: ['Chest', 'Front Delts'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_skull_crushers', slug: 'ez-bar-skull-crushers', name: 'EZ-Bar Skull Crushers', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_tricep_rope_pushdown', slug: 'cable-tricep-rope-pushdown', name: 'Cable Tricep Rope Pushdown', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_straight_bar_pushdown', slug: 'cable-straight-bar-pushdown', name: 'Straight-Bar Tricep Pushdown', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_overhead_db_tricep_ext', slug: 'overhead-dumbbell-tricep-extension', name: 'Overhead Dumbbell Extension', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_overhead_cable_tricep_ext', slug: 'overhead-cable-tricep-extension', name: 'Overhead Cable Tricep Extension', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 },

  // ARMS - BICEPS & FOREARMS
  { id: 'ex_bb_bicep_curl', slug: 'barbell-bicep-curl', name: 'Barbell Bicep Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_ez_bar_curl', slug: 'ez-bar-bicep-curl', name: 'EZ-Bar Bicep Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_db_bicep_curl', slug: 'standing-dumbbell-bicep-curl', name: 'Dumbbell Bicep Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_db_hammer_curl', slug: 'dumbbell-hammer-curl', name: 'Dumbbell Hammer Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms', 'Brachialis'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_incline_db_curl', slug: 'incline-dumbbell-curl', name: 'Incline Dumbbell Curl', primaryMuscle: 'Biceps', secondaryMuscles: [], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_preacher_curl', slug: 'preacher-curl-bench', name: 'EZ-Bar Preacher Curl', primaryMuscle: 'Biceps', secondaryMuscles: [], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_cable_bicep_curl', slug: 'cable-bicep-curl', name: 'Cable Bicep Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },

  // CORE
  { id: 'ex_hanging_leg_raise', slug: 'hanging-leg-raise', name: 'Hanging Leg Raise', primaryMuscle: 'Core', secondaryMuscles: ['Hip Flexors', 'Grip'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_cable_woodchopper', slug: 'cable-woodchopper', name: 'Cable Woodchopper', primaryMuscle: 'Core', secondaryMuscles: ['Obliques'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_ab_wheel_rollout', slug: 'ab-wheel-rollout', name: 'Ab Wheel Rollout', primaryMuscle: 'Core', secondaryMuscles: ['Lats', 'Shoulders'], equipment: 'Other', category: 'other', libraryVersion: 1 },
  { id: 'ex_plank', slug: 'standard-plank', name: 'Plank Hold', primaryMuscle: 'Core', secondaryMuscles: ['Shoulders', 'Glutes'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_cable_crunch', slug: 'kneeling-cable-crunch', name: 'Kneeling Cable Crunch', primaryMuscle: 'Core', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 }
];
