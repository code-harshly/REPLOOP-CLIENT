import {
  asksAboutLastWorkout,
  asksAboutPersonalData,
  buildCoachContext,
  formatLatestWorkoutReply,
  type CoachContextInput,
} from './coachContext';
import type {
  BodyMeasurement,
  DietProfile,
  FoodLog,
  LoggedSet,
  User,
  WorkoutSession,
  WorkoutTemplate,
} from '../../types';

const user: User = {
  id: 'user_1',
  email: 'athlete@example.com',
  name: 'Athlete',
  dob: '1990-01-01',
  sex: 'male',
  heightCm: 180,
  weightKg: 82,
  unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const diet: DietProfile = {
  id: 'diet_1',
  userId: 'user_1',
  goal: 'fat_loss',
  activityLevel: 3,
  calorieTarget: 2200,
  proteinG: 160,
  carbsG: 220,
  fatG: 70,
  isManualOverride: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function foodLog(overrides: Partial<FoodLog> = {}): FoodLog {
  return {
    id: 'food_1',
    userId: 'user_1',
    date: '2026-10-22',
    mealSlot: 'lunch',
    name: 'Rice bowl',
    sourceType: 'usda',
    kcal: 700,
    proteinG: 35,
    carbsG: 90,
    fatG: 20,
    loggedAt: '2026-10-22T12:00:00.000Z',
    createdAt: '2026-10-22T12:00:00.000Z',
    updatedAt: '2026-10-22T12:00:00.000Z',
    ...overrides,
  };
}

function session(id: string, date: string): WorkoutSession {
  return {
    id,
    userId: 'user_1',
    name: 'Upper body',
    startedAt: `${date}T12:00:00.000Z`,
    durationSeconds: 3600,
    status: 'completed',
    createdAt: `${date}T12:00:00.000Z`,
    updatedAt: `${date}T12:00:00.000Z`,
  };
}

function loggedSet(overrides: Partial<LoggedSet> = {}): LoggedSet {
  return {
    id: 'set_1',
    userId: 'user_1',
    sessionId: 'session_latest',
    exerciseId: 'ex_bb_bench',
    setIndex: 0,
    weightKg: 57.5,
    reps: 6,
    type: 'working',
    performedAt: '2026-10-22T12:00:00.000Z',
    createdAt: '2026-10-22T12:00:00.000Z',
    updatedAt: '2026-10-22T12:00:00.000Z',
    ...overrides,
  };
}

function template(overrides: Partial<WorkoutTemplate> = {}): WorkoutTemplate {
  return {
    id: 'coach_template',
    userId: 'user_1',
    assignedBy: 'coach_1',
    name: 'Coach Push Day',
    sortOrder: 0,
    notes: 'Focus on controlled reps',
    exercises: [{
      id: 'template_exercise_1',
      templateId: 'coach_template',
      exerciseId: 'ex_bb_bench',
      plannedSets: 4,
      plannedReps: 8,
      plannedWeightKg: 55,
      sortOrder: 0,
    }],
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    ...overrides,
  };
}

function input(overrides: Partial<CoachContextInput> = {}): CoachContextInput {
  return {
    today: '2026-10-23',
    user,
    diet,
    foodLogs: [],
    measurements: [],
    sessions: [],
    sets: [],
    templates: [],
    ...overrides,
  };
}

describe('buildCoachContext', () => {
  it('only treats explicit personal record questions as requests for private context', () => {
    expect(asksAboutPersonalData('Hey, how are you?')).toBe(false);
    expect(asksAboutPersonalData('Give me a chest workout')).toBe(false);
    expect(asksAboutPersonalData('What did I eat yesterday?')).toBe(true);
    expect(asksAboutPersonalData('How many workouts did I complete this week?')).toBe(true);
    expect(asksAboutPersonalData('What was my last workout?')).toBe(true);
    expect(asksAboutPersonalData('What was my last workout performed?')).toBe(true);
    expect(asksAboutLastWorkout('What was the last workout performed?')).toBe(true);
    expect(asksAboutLastWorkout('How is my training?')).toBe(false);
  });

  it('formats the latest completed workout from saved sets in the athlete’s preferred unit', () => {
    const workoutInput = input({
      sessions: [session('session_latest', '2026-10-22')],
      sets: [
        loggedSet({ id: 'latest_1', setIndex: 0, reps: 6 }),
        loggedSet({ id: 'latest_2', setIndex: 1, reps: 5 }),
      ],
    });

    expect(formatLatestWorkoutReply(workoutInput)).toContain('Upper body');
    expect(formatLatestWorkoutReply(workoutInput)).toContain('Bench Press (Barbell): 57.5 kg × 6, 57.5 kg × 5');
    expect(formatLatestWorkoutReply(input())).toContain("couldn't find a completed workout");
  });

  it('provides dated snack records and daily totals for weight and diet questions', () => {
    const context = buildCoachContext('Why did I gain weight?', input({
      foodLogs: [
        foodLog({ id: 'food_lunch', kcal: 1800 }),
        foodLog({
          id: 'food_snack',
          name: 'Protein bar',
          mealSlot: 'snack',
          kcal: 350,
          proteinG: 20,
        }),
      ],
      measurements: [{
        id: 'weight_1',
        userId: 'user_1',
        date: '2026-10-22',
        weightKg: 82.4,
        createdAt: '2026-10-22T08:00:00.000Z',
        updatedAt: '2026-10-22T08:00:00.000Z',
      }],
    }));

    expect(context.focus).toBe('nutrition');
    expect(context).not.toHaveProperty('workoutHistory');
    expect(context.nutritionHistory).toMatchObject({
      loggedDays: 1,
      loggingNote: expect.stringContaining('unlogged intake is unknown'),
      dailyIntake: [{
        date: '2026-10-22',
        loggedKcal: 2150,
        targetKcal: 2200,
        kcalVsTarget: -50,
        snackCount: 1,
        snackKcal: 350,
        snacks: [{ name: 'Protein bar', kcal: 350 }],
      }],
    });
    expect(context.weightHistory).toEqual([{ date: '2026-10-22', weightKg: 82.4 }]);
  });

  it('compares logged bench sets across sessions and excludes warmups and unrelated exercises', () => {
    const sessions = [
      session('session_latest', '2026-10-22'),
      session('session_previous', '2026-10-19'),
    ];
    const sets: LoggedSet[] = [
      loggedSet({ id: 'latest_bench_1', setIndex: 0, reps: 6 }),
      loggedSet({ id: 'latest_bench_2', setIndex: 1, reps: 5 }),
      loggedSet({ id: 'warmup', setIndex: 2, type: 'warmup', reps: 10, weightKg: 20 }),
      loggedSet({
        id: 'latest_row',
        exerciseId: 'ex_bb_bent_row',
        setIndex: 0,
        reps: 10,
      }),
      loggedSet({
        id: 'previous_bench',
        sessionId: 'session_previous',
        setIndex: 0,
        reps: 8,
        weightKg: 60,
      }),
    ];
    const context = buildCoachContext('Why did my bench press weight drop?', input({
      sessions,
      sets,
      templates: [template()],
    }));

    expect(context.focus).toBe('workout');
    expect(context).not.toHaveProperty('nutritionHistory');
    expect(context.workoutHistory).toEqual([
      {
        date: '2026-10-22',
        name: 'Upper body',
        exercises: [{
          exerciseId: 'ex_bb_bench',
          name: 'Bench Press (Barbell)',
          sets: [{ kg: 57.5, reps: 6 }, { kg: 57.5, reps: 5 }],
        }],
      },
      {
        date: '2026-10-19',
        name: 'Upper body',
        exercises: [{
          exerciseId: 'ex_bb_bench',
          name: 'Bench Press (Barbell)',
          sets: [{ kg: 60, reps: 8 }],
        }],
      },
    ]);
    expect(context.currentWorkoutPlans).toEqual([{
      name: 'Coach Push Day',
      source: 'coach-assigned',
      notes: 'Focus on controlled reps',
      exercises: [{
        name: 'Bench Press (Barbell)',
        sets: 4,
        targetReps: 8,
        targetKg: 55,
      }],
    }]);
    expect(context.latestWorkout).toMatchObject({
      date: '2026-10-22',
      name: 'Upper body',
      exercises: [
        {
          name: 'Barbell Bent-Over Row',
          sets: [{ kg: 57.5, reps: 10 }],
        },
        {
          name: 'Bench Press (Barbell)',
          sets: [{ kg: 57.5, reps: 6 }, { kg: 57.5, reps: 5 }],
        },
      ],
    });
    expect(context.athlete).toEqual({ name: 'Athlete' });
    expect(context).not.toHaveProperty('targets');
  });

  it('keeps the most recent completed workout available outside the recent evidence window', () => {
    const old = session('old_session', '2026-08-01');
    const inProgress = { ...session('in_progress', '2026-10-22'), status: 'in_progress' as const };
    const context = buildCoachContext('How is my training?', input({
      sessions: [old, inProgress],
      sets: [loggedSet({ sessionId: old.id })],
    }));

    expect(context.workoutHistory).toEqual([]);
    expect(context.latestWorkout).toMatchObject({
      date: '2026-08-01',
      name: 'Upper body',
      exercises: [{
        name: 'Bench Press (Barbell)',
        sets: [{ kg: 57.5, reps: 6 }],
      }],
    });
  });

  it('uses the athlete’s local calendar date for a workout started late in the day', () => {
    const localLateStart = new Date(2026, 9, 22, 23, 30).toISOString();
    const context = buildCoachContext('What was my last workout?', input({
      today: '2026-10-22',
      sessions: [{ ...session('local_late_session', '2026-10-22'), startedAt: localLateStart }],
      sets: [loggedSet({ sessionId: 'local_late_session' })],
    }));

    expect(context.latestWorkout).toMatchObject({ date: '2026-10-22' });
  });

  it('keeps a dense 14-day nutrition snapshot under the server context limit', () => {
    const foodLogs = Array.from({ length: 14 * 10 }, (_, index) => {
      const day = 22 - Math.floor(index / 10);
      const date = `2026-10-${String(day).padStart(2, '0')}`;
      return foodLog({
        id: `food_${index}`,
        date,
        mealSlot: index % 2 === 0 ? 'snack' : 'lunch',
        name: `Logged food item ${index}`,
      });
    });
    const context = buildCoachContext('Why did I gain weight?', input({
      foodLogs,
      measurements: Array.from({ length: 14 }, (_, index) => ({
        id: `weight_${index}`,
        userId: 'user_1',
        date: `2026-10-${String(index + 10).padStart(2, '0')}`,
        weightKg: 80 + index / 10,
        createdAt: '2026-10-23T00:00:00.000Z',
        updatedAt: '2026-10-23T00:00:00.000Z',
      } satisfies BodyMeasurement)),
    }));

    expect(JSON.stringify(context).length).toBeLessThan(6000);
    expect((context.nutritionHistory as { dailyIntake: { omittedSnackEntries?: number }[] })
      .dailyIntake.some((day) => (day.omittedSnackEntries ?? 0) > 0)).toBe(true);
  });
});
