import * as SQLite from 'expo-sqlite';
import { EXERCISE_LIBRARY } from '../data/exercises';
import { USDA_CACHED_FOODS } from '../data/usdaFoods';

const DATABASE_NAME = 'reploop_offline.db';
const SCHEMA_VERSION = 1;

/**
 * UUID generator using crypto.randomUUID() with compliant fallback
 */
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 compliant fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * SQL UUID expression for default primary keys in SQLite
 */
const SQL_UUID_DEFAULT = `(lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' || substr(lower(hex(randomblob(2))),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(lower(hex(randomblob(2))),2) || '-' || lower(hex(randomblob(6))))`;

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Initialize and migrate the SQLite database
 */
export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

      // Performance and integrity pragmas
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
      `);

      // Migration check
      const versionResult = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
      const currentVersion = versionResult?.user_version ?? 0;

      if (currentVersion < SCHEMA_VERSION) {
        await runMigrations(db, currentVersion, SCHEMA_VERSION);
      }

      // Check and seed initial data if needed
      await seedInitialData(db);

      dbInstance = db;
      return db;
    } catch (error) {
      console.error('[Database] Failed to initialize SQLite database:', error);
      initPromise = null;
      throw error;
    }
  })();

  return initPromise;
}

/**
 * Retrieve the active SQLite database instance
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  return initDatabase();
}

/**
 * Close database connection
 */
export async function closeDatabase(): Promise<void> {
  if (dbInstance) {
    try {
      await dbInstance.closeAsync();
    } catch (e) {
      console.warn('[Database] Error closing database:', e);
    } finally {
      dbInstance = null;
      initPromise = null;
    }
  }
}

/**
 * Auto-migration runner
 */
async function runMigrations(
  db: SQLite.SQLiteDatabase,
  fromVersion: number,
  targetVersion: number
): Promise<void> {
  console.log(`[Database] Running migrations from v${fromVersion} to v${targetVersion}...`);

  await db.withExclusiveTransactionAsync(async (txn) => {
    if (fromVersion < 1) {
      // Version 1: Initial schema & fast lookup indexes
      await txn.execAsync(`
        -- EXERCISES
        CREATE TABLE IF NOT EXISTS exercises (
          id TEXT PRIMARY KEY DEFAULT ${SQL_UUID_DEFAULT},
          name TEXT NOT NULL,
          target_muscle TEXT NOT NULL,
          equipment TEXT NOT NULL,
          instructions TEXT NOT NULL
        );

        -- FOODS
        CREATE TABLE IF NOT EXISTS foods (
          id TEXT PRIMARY KEY DEFAULT ${SQL_UUID_DEFAULT},
          name TEXT NOT NULL,
          serving_size TEXT NOT NULL,
          calories REAL NOT NULL DEFAULT 0.0,
          protein REAL NOT NULL DEFAULT 0.0,
          carbs REAL NOT NULL DEFAULT 0.0,
          fat REAL NOT NULL DEFAULT 0.0
        );

        -- WORKOUTS
        CREATE TABLE IF NOT EXISTS workouts (
          id TEXT PRIMARY KEY DEFAULT ${SQL_UUID_DEFAULT},
          date TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT ''
        );

        -- WORKOUT SETS
        CREATE TABLE IF NOT EXISTS workout_sets (
          id TEXT PRIMARY KEY DEFAULT ${SQL_UUID_DEFAULT},
          workout_id TEXT NOT NULL,
          exercise_id TEXT NOT NULL,
          set_number INTEGER NOT NULL,
          reps INTEGER NOT NULL DEFAULT 0,
          weight REAL NOT NULL DEFAULT 0.0,
          completed INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE,
          FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE RESTRICT
        );

        -- MEALS
        CREATE TABLE IF NOT EXISTS meals (
          id TEXT PRIMARY KEY DEFAULT ${SQL_UUID_DEFAULT},
          date TEXT NOT NULL,
          meal_type TEXT NOT NULL
        );

        -- MEAL ITEMS
        CREATE TABLE IF NOT EXISTS meal_items (
          id TEXT PRIMARY KEY DEFAULT ${SQL_UUID_DEFAULT},
          meal_id TEXT NOT NULL,
          food_id TEXT NOT NULL,
          quantity REAL NOT NULL DEFAULT 1.0,
          calories REAL NOT NULL DEFAULT 0.0,
          protein REAL NOT NULL DEFAULT 0.0,
          carbs REAL NOT NULL DEFAULT 0.0,
          fat REAL NOT NULL DEFAULT 0.0,
          FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE,
          FOREIGN KEY (food_id) REFERENCES foods(id) ON DELETE RESTRICT
        );

        -- REQUIRED FAST SEARCH INDEXES (Sub-10ms UI autocompletion)
        CREATE INDEX IF NOT EXISTS idx_exercises_name ON exercises(name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_foods_name ON foods(name COLLATE NOCASE);
        CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date);

        -- RELATIONAL FOREIGN KEY INDEXES
        CREATE INDEX IF NOT EXISTS idx_workout_sets_workout_id ON workout_sets(workout_id);
        CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise_id ON workout_sets(exercise_id);
        CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);
        CREATE INDEX IF NOT EXISTS idx_meal_items_meal_id ON meal_items(meal_id);
        CREATE INDEX IF NOT EXISTS idx_meal_items_food_id ON meal_items(food_id);

        PRAGMA user_version = 1;
      `);
    }
  });

  console.log(`[Database] Migration completed successfully to v${targetVersion}`);
}

/**
 * Seed initial exercise library and food database if empty
 */
async function seedInitialData(db: SQLite.SQLiteDatabase): Promise<void> {
  const exerciseCount = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM exercises;');
  if (!exerciseCount || exerciseCount.count === 0) {
    console.log('[Database] Seeding exercises table...');
    await db.withExclusiveTransactionAsync(async (txn) => {
      for (const ex of EXERCISE_LIBRARY) {
        await txn.runAsync(
          `INSERT OR IGNORE INTO exercises (id, name, target_muscle, equipment, instructions) VALUES (?, ?, ?, ?, ?);`,
          [
            ex.id || generateUUID(),
            ex.name,
            ex.primaryMuscle,
            ex.equipment,
            `Standard ${ex.name} execution targeting ${ex.primaryMuscle}.`
          ]
        );
      }
    });
  }

  const foodCount = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM foods;');
  if (!foodCount || foodCount.count === 0) {
    console.log('[Database] Seeding foods table...');
    await db.withExclusiveTransactionAsync(async (txn) => {
      for (const f of USDA_CACHED_FOODS) {
        await txn.runAsync(
          `INSERT OR IGNORE INTO foods (id, name, serving_size, calories, protein, carbs, fat) VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [
            `food_${f.fdcId}`,
            f.name,
            '100g',
            f.kcalPer100g,
            f.proteinPer100g,
            f.carbsPer100g,
            f.fatPer100g
          ]
        );
      }
    });
  }
}
