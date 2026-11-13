import { Exercise } from '../types';
import REPDB_EXERCISES from './repdbExercises.json';

const EXISTING_EXERCISE_LIBRARY: Exercise[] = [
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
  { id: 'ex_cable_crunch', slug: 'kneeling-cable-crunch', name: 'Kneeling Cable Crunch', primaryMuscle: 'Core', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 },

  // CHEST — additions
  { id: 'ex_diamond_pushup', slug: 'diamond-push-up', name: 'Diamond Push-Ups', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_weighted_pushup', slug: 'weighted-push-up', name: 'Weighted Push-Up', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Other', category: 'other', libraryVersion: 1 },
  { id: 'ex_incline_machine_press', slug: 'incline-machine-chest-press', name: 'Incline Chest Press (Machine)', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Front Delts'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_landmine_press', slug: 'landmine-press', name: 'Landmine Press', primaryMuscle: 'Chest', secondaryMuscles: ['Shoulders', 'Triceps'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_single_arm_db_bench', slug: 'single-arm-dumbbell-bench-press', name: 'Single-Arm Dumbbell Bench Press', primaryMuscle: 'Chest', secondaryMuscles: ['Triceps', 'Core'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },

  // BACK — additions
  { id: 'ex_rack_pull', slug: 'rack-pull', name: 'Rack Pull', primaryMuscle: 'Back', secondaryMuscles: ['Traps', 'Glutes'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_inverted_row', slug: 'inverted-row', name: 'Inverted Row', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rear Delts'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_wide_grip_pullup', slug: 'wide-grip-pull-up', name: 'Wide-Grip Pull-Up', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Lats'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_single_arm_pulldown', slug: 'single-arm-lat-pulldown', name: 'Single-Arm Lat Pulldown', primaryMuscle: 'Back', secondaryMuscles: ['Biceps'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_iso_row_machine', slug: 'iso-lateral-machine-row', name: 'Iso-Lateral Machine Row', primaryMuscle: 'Back', secondaryMuscles: ['Biceps', 'Rear Delts'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_db_pullover', slug: 'dumbbell-pullover', name: 'Dumbbell Pullover', primaryMuscle: 'Back', secondaryMuscles: ['Chest', 'Triceps'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_power_clean', slug: 'power-clean', name: 'Power Clean', primaryMuscle: 'Back', secondaryMuscles: ['Traps', 'Hamstrings'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },

  // SHOULDERS — additions
  { id: 'ex_push_press', slug: 'push-press', name: 'Barbell Push Press', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_bb_upright_row', slug: 'barbell-upright-row', name: 'Barbell Upright Row', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps', 'Biceps'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_machine_shoulder_press', slug: 'machine-shoulder-press', name: 'Shoulder Press (Machine)', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_z_press', slug: 'z-press', name: 'Z-Press', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps', 'Core'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_cable_front_raise', slug: 'cable-front-raise', name: 'Cable Front Raise', primaryMuscle: 'Shoulders', secondaryMuscles: ['Traps'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_cable_rear_delt_fly', slug: 'cable-rear-delt-fly', name: 'Cable Rear Delt Fly', primaryMuscle: 'Shoulders', secondaryMuscles: ['Rhomboids', 'Traps'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_push_jerk', slug: 'push-jerk', name: 'Push Jerk', primaryMuscle: 'Shoulders', secondaryMuscles: ['Triceps', 'Quads'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },

  // QUADS — additions
  { id: 'ex_box_squat', slug: 'box-squat', name: 'Box Squat', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes', 'Hamstrings'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_belt_squat', slug: 'belt-squat-machine', name: 'Belt Squat (Machine)', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_db_step_up', slug: 'dumbbell-step-up', name: 'Dumbbell Step-Up', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes', 'Calves'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_sissy_squat', slug: 'sissy-squat', name: 'Sissy Squat', primaryMuscle: 'Quads', secondaryMuscles: [], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_pistol_squat', slug: 'pistol-squat', name: 'Pistol Squat', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes', 'Core'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_single_leg_press', slug: 'single-leg-press', name: 'Single-Leg Press (Machine)', primaryMuscle: 'Quads', secondaryMuscles: ['Glutes'], equipment: 'Machine', category: 'machine', libraryVersion: 1 },

  // HAMSTRINGS — additions
  { id: 'ex_good_morning', slug: 'good-morning', name: 'Good Morning', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes', 'Lower Back'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_nordic_curl', slug: 'nordic-hamstring-curl', name: 'Nordic Hamstring Curl', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Calves'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_cable_pullthrough', slug: 'cable-pull-through', name: 'Cable Pull-Through', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_single_leg_rdl', slug: 'single-leg-dumbbell-rdl', name: 'Single-Leg Dumbbell RDL', primaryMuscle: 'Hamstrings', secondaryMuscles: ['Glutes', 'Core'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },

  // GLUTES — additions
  { id: 'ex_glute_bridge', slug: 'glute-bridge', name: 'Glute Bridge', primaryMuscle: 'Glutes', secondaryMuscles: ['Hamstrings', 'Core'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_hip_abduction_machine', slug: 'hip-abduction-machine', name: 'Hip Abduction (Machine)', primaryMuscle: 'Glutes', secondaryMuscles: [], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_db_sumo_squat', slug: 'dumbbell-sumo-squat', name: 'Dumbbell Sumo Squat', primaryMuscle: 'Glutes', secondaryMuscles: ['Quads', 'Hamstrings'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_curtsy_lunge', slug: 'curtsy-lunge', name: 'Curtsy Lunge', primaryMuscle: 'Glutes', secondaryMuscles: ['Quads'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_donkey_kick', slug: 'donkey-kick', name: 'Donkey Kick', primaryMuscle: 'Glutes', secondaryMuscles: ['Hamstrings'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },

  // CALVES — additions
  { id: 'ex_leg_press_calf_raise', slug: 'leg-press-calf-raise', name: 'Leg Press Calf Raise', primaryMuscle: 'Calves', secondaryMuscles: [], equipment: 'Machine', category: 'machine', libraryVersion: 1 },
  { id: 'ex_tibialis_raise', slug: 'tibialis-raise', name: 'Tibialis Raise', primaryMuscle: 'Calves', secondaryMuscles: [], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_single_leg_calf_raise', slug: 'single-leg-calf-raise', name: 'Single-Leg Calf Raise', primaryMuscle: 'Calves', secondaryMuscles: [], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },

  // TRICEPS — additions
  { id: 'ex_bench_dips', slug: 'bench-dips', name: 'Bench Dips', primaryMuscle: 'Triceps', secondaryMuscles: ['Shoulders', 'Chest'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_cable_kickback', slug: 'cable-tricep-kickback', name: 'Cable Tricep Kickback', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_jm_press', slug: 'jm-press', name: 'JM Press', primaryMuscle: 'Triceps', secondaryMuscles: ['Chest', 'Front Delts'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_tate_press', slug: 'tate-press', name: 'Tate Press', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_single_arm_pushdown', slug: 'single-arm-cable-pushdown', name: 'Single-Arm Cable Pushdown', primaryMuscle: 'Triceps', secondaryMuscles: [], equipment: 'Cable', category: 'cable', libraryVersion: 1 },

  // BICEPS — additions
  { id: 'ex_concentration_curl', slug: 'concentration-curl', name: 'Concentration Curl', primaryMuscle: 'Biceps', secondaryMuscles: [], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },
  { id: 'ex_spider_curl', slug: 'spider-curl', name: 'Spider Curl (EZ-Bar)', primaryMuscle: 'Biceps', secondaryMuscles: [], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_reverse_curl', slug: 'reverse-barbell-curl', name: 'Reverse Barbell Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Barbell', category: 'barbell', libraryVersion: 1 },
  { id: 'ex_rope_hammer_curl', slug: 'cable-rope-hammer-curl', name: 'Cable Rope Hammer Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_zottman_curl', slug: 'zottman-curl', name: 'Zottman Curl', primaryMuscle: 'Biceps', secondaryMuscles: ['Forearms'], equipment: 'Dumbbell', category: 'dumbbell', libraryVersion: 1 },

  // CORE — additions
  { id: 'ex_hanging_knee_raise', slug: 'hanging-knee-raise', name: 'Hanging Knee Raise', primaryMuscle: 'Core', secondaryMuscles: ['Hip Flexors'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_toes_to_bar', slug: 'toes-to-bar', name: 'Toes-to-Bar', primaryMuscle: 'Core', secondaryMuscles: ['Lats', 'Grip'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_russian_twist', slug: 'russian-twist', name: 'Russian Twist', primaryMuscle: 'Core', secondaryMuscles: ['Obliques'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_decline_situp', slug: 'decline-sit-up', name: 'Decline Sit-Up', primaryMuscle: 'Core', secondaryMuscles: ['Hip Flexors'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_pallof_press', slug: 'pallof-press', name: 'Pallof Press', primaryMuscle: 'Core', secondaryMuscles: ['Obliques', 'Shoulders'], equipment: 'Cable', category: 'cable', libraryVersion: 1 },
  { id: 'ex_dead_bug', slug: 'dead-bug', name: 'Dead Bug', primaryMuscle: 'Core', secondaryMuscles: [], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
  { id: 'ex_side_plank', slug: 'side-plank', name: 'Side Plank', primaryMuscle: 'Core', secondaryMuscles: ['Obliques', 'Shoulders'], equipment: 'Bodyweight', category: 'bodyweight', libraryVersion: 1 },
];

interface RepDBExerciseRecord {
  sourceId: string;
  legacyId: string | null;
  name: string;
  description: string;
  bodyPart: string;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  equipment: string | null;
  isBodyweight: boolean;
  category: string;
  difficulty: string;
  instructions: string[];
  tips: string[];
  met: number | null;
  imageMain?: string | null;
  imageStart?: string | null;
  imagePeak?: string | null;
}

const repdbRecords = REPDB_EXERCISES as RepDBExerciseRecord[];

const legacyRepdbAliases: Record<string, string> = {
  'bench-press': 'ex_bb_bench',
  'incline-db-press': 'ex_incline_db_bench',
  'machine-chest-fly': 'ex_pec_deck',
  'barbell-row': 'ex_bb_bent_row',
  'back-extension': 'ex_hyperextensions',
  'plate-loaded-lateral-raise': 'ex_machine_lateral_raise',
  'rear-delt-fly': 'ex_db_rear_delt_fly',
  'front-squat': 'ex_front_squat',
  'hack-squat': 'ex_hack_squat',
  'walking-lunge': 'ex_walking_lunges',
  'leg-extension': 'ex_leg_extension',
  'leg-curl': 'ex_lying_leg_curl',
  'seated-leg-curl': 'ex_seated_leg_curl',
  'skull-crusher': 'ex_skull_crushers',
  'cable-overhead-tricep-extension': 'ex_overhead_cable_tricep_ext',
  'barbell-curl': 'ex_bb_bicep_curl',
  'ez-bar-curl': 'ex_ez_bar_curl',
  'preacher-curl': 'ex_preacher_curl',
  'cable-curl': 'ex_cable_bicep_curl',
  plank: 'ex_plank',
  'cable-crunch': 'ex_cable_crunch',
  'cable-pallof-press': 'ex_pallof_press',
  'hip-abduction': 'ex_hip_abduction_machine',
  'reverse-curl': 'ex_reverse_curl',
};

const legacyExerciseImageFallbacks: Record<string, string> = {
  ex_cable_crossover: 'images/flat/cable-fly-start.webp',
  ex_cable_fly_low_high: 'images/flat/cable-fly-start.webp',
  ex_chest_supported_row: 'images/flat/chest-supported-machine-row-start.webp',
  ex_reverse_pec_deck: 'images/flat/rear-delt-fly-start.webp',
  ex_straight_bar_pushdown: 'images/flat/tricep-pushdown-start.webp',
  ex_overhead_db_tricep_ext: 'images/flat/single-arm-dumbbell-overhead-tricep-extension-start.webp',
  ex_weighted_pushup: 'images/flat/push-up-start.webp',
  ex_incline_machine_press: 'images/flat/chest-press-machine-start.webp',
  ex_iso_row_machine: 'images/flat/chest-supported-machine-row-start.webp',
  ex_power_clean: 'images/flat/hang-power-clean-start.webp',
  ex_cable_rear_delt_fly: 'images/flat/rear-delt-fly-start.webp',
  ex_db_step_up: 'images/flat/step-ups-start.webp',
  ex_single_leg_rdl: 'images/flat/single-leg-rdl-hold-main.webp',
  ex_tibialis_raise: 'images/flat/kettlebell-tibialis-raise-start.webp',
  ex_decline_situp: 'images/flat/decline-crunch-start.webp',
};

const exercisesWithLegacyMatches = repdbRecords.map((record) => ({
  ...record,
  legacyId: record.legacyId ?? legacyRepdbAliases[record.sourceId] ?? null,
}));

const muscleLabels: Record<string, string> = {
  pectoralis_major: 'Chest',
  pectoralis_minor: 'Chest',
  latissimus_dorsi: 'Back',
  trapezius: 'Back',
  erector_spinae: 'Back',
  deltoid_anterior: 'Shoulders',
  deltoid_lateral: 'Shoulders',
  deltoid_posterior: 'Shoulders',
  biceps_brachii: 'Biceps',
  brachialis: 'Biceps',
  triceps_brachii: 'Triceps',
  quadriceps: 'Quads',
  rectus_femoris: 'Quads',
  vastus_lateralis: 'Quads',
  vastus_medialis: 'Quads',
  hamstrings: 'Hamstrings',
  biceps_femoris: 'Hamstrings',
  semitendinosus: 'Hamstrings',
  semimembranosus: 'Hamstrings',
  gluteus_maximus: 'Glutes',
  gluteus_medius: 'Glutes',
  gluteus_minimus: 'Glutes',
  gastrocnemius: 'Calves',
  soleus: 'Calves',
  rectus_abdominis: 'Core',
  obliques: 'Core',
  transverse_abdominis: 'Core',
  hip_flexors: 'Core',
  forearms: 'Forearms',
  brachioradialis: 'Forearms',
};

function toMuscleLabel(muscle: string): string {
  const normalized = muscle.toLowerCase().replace(/-/g, '_').trim();
  return muscleLabels[normalized] ??
    normalized.split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

function toEquipmentLabel(equipment: string | null, isBodyweight: boolean): string {
  if (!equipment) return isBodyweight ? 'Bodyweight' : 'Other';
  return equipment
    .replace(/[-_]/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function toExerciseCategory(equipment: string): Exercise['category'] {
  const normalized = equipment.toLowerCase();
  if (normalized === 'barbell') return 'barbell';
  if (normalized === 'dumbbell') return 'dumbbell';
  if (normalized === 'machine') return 'machine';
  if (normalized === 'cable') return 'cable';
  if (normalized === 'bodyweight') return 'bodyweight';
  return 'other';
}

function repdbDetails(record: RepDBExerciseRecord): Pick<
  Exercise,
  'repdbId' | 'description' | 'difficulty' | 'instructions' | 'tips' | 'met' | 'images'
> {
  return {
    repdbId: record.sourceId,
    description: record.description,
    difficulty: record.difficulty,
    instructions: record.instructions,
    tips: record.tips,
    met: record.met,
    images: {
      ...(record.imageMain ? { main: record.imageMain } : {}),
      ...(record.imageStart ? { start: record.imageStart } : {}),
      ...(record.imagePeak ? { peak: record.imagePeak } : {}),
    },
  };
}

const detailsByLegacyId = new Map(
  exercisesWithLegacyMatches
    .filter((record) => record.legacyId)
    .map((record) => [record.legacyId!, repdbDetails(record)])
);

const legacyExercises = EXISTING_EXERCISE_LIBRARY.map((exercise) => {
  const details = detailsByLegacyId.get(exercise.id);
  const hasRepdbImage = details?.images &&
    Object.values(details.images).some((image) => Boolean(image));
  const fallbackImage = legacyExerciseImageFallbacks[exercise.id];
  return {
    ...exercise,
    ...(details ?? {}),
    ...(!hasRepdbImage && fallbackImage ? { images: { start: fallbackImage } } : {}),
  };
});

const repdbExercises: Exercise[] = exercisesWithLegacyMatches
  .filter((record) => !record.legacyId)
  .map((record) => {
    const equipment = toEquipmentLabel(record.equipment, record.isBodyweight);
    const primaryMuscle = record.primaryMuscles[0]
      ? toMuscleLabel(record.primaryMuscles[0])
      : toMuscleLabel(record.bodyPart);
    return {
      id: `repdb_${record.sourceId}`,
      slug: record.sourceId,
      name: record.name,
      primaryMuscle,
      secondaryMuscles: record.secondaryMuscles
        .map(toMuscleLabel)
        .filter((muscle) => muscle !== primaryMuscle),
      equipment,
      category: toExerciseCategory(equipment),
      libraryVersion: 2,
      ...repdbDetails(record),
    };
  });

export const EXERCISE_LIBRARY: Exercise[] = [...legacyExercises, ...repdbExercises];
