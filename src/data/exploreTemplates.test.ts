import { EXPLORE_PACKS, EXPLORE_TEMPLATES } from './exploreTemplates';
import { EXERCISE_LIBRARY } from './exercises';

const libraryIds = new Set(EXERCISE_LIBRARY.map((e) => e.id));
const packIds = new Set(EXPLORE_PACKS.map((p) => p.id));

describe('exploreTemplates', () => {
  it('resolves every exercise to the library (no dead links)', () => {
    for (const t of EXPLORE_TEMPLATES) {
      for (const it of t.exercises) {
        expect(libraryIds.has(it.exerciseId)).toBe(true);
      }
    }
  });

  it('references only known packs', () => {
    for (const t of EXPLORE_TEMPLATES) {
      expect(packIds.has(t.pack)).toBe(true);
    }
  });

  it('keeps premium flag in step with the premium pack', () => {
    for (const t of EXPLORE_TEMPLATES) {
      expect(t.premium).toBe(t.pack === 'premium');
    }
  });

  it('uses unique template ids', () => {
    const ids = EXPLORE_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every template at least 3 exercises', () => {
    for (const t of EXPLORE_TEMPLATES) {
      expect(t.exercises.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('ships level, duration and goal metadata for cards', () => {
    for (const t of EXPLORE_TEMPLATES) {
      expect(['Beginner', 'Intermediate', 'Advanced']).toContain(t.level);
      expect(t.minutes).toBeGreaterThan(0);
      expect(t.goal?.trim().length).toBeGreaterThan(0);
    }
  });

  it('ships the Golden Era Arnold Split on the premium shelf', () => {
    const names = EXPLORE_TEMPLATES.filter((t) => t.premium).map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'Golden Era: Chest & Back',
        'Golden Era: Shoulders & Arms',
        'Golden Era: Legs & Lower Back',
      ])
    );
  });
});
