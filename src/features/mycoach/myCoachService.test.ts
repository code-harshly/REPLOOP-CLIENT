import { describeCloudError, readDirectorySnapshot, writeDirectorySnapshot, clearDirectorySnapshot } from './myCoachService';
import { localDb } from '../../db/localDb';
import type { User } from '../../types';

const makeUser = (id: string): User => {
  const now = new Date().toISOString();
  return {
    id, email: `${id}@e.com`, name: 'A', dob: '1995-04-01', sex: 'male',
    heightCm: 180, weightKg: 80,
    unitPrefs: { weight: 'kg', height: 'cm', water: 'ml' },
    createdAt: now, updatedAt: now,
  };
};

describe('describeCloudError', () => {
  it('maps dead sessions to sign-in guidance', () => {
    expect(describeCloudError(new Error('NO_SESSION'), 'X')).toMatch(/sign .* back in/i);
    expect(describeCloudError(new Error('SESSION_EXPIRED'), 'X')).toMatch(/sign .* back in/i);
    expect(describeCloudError(new Error('invalid JWT: expired'), 'X')).toMatch(/sign .* back in/i);
  });

  it('maps missing tables/columns to the migration', () => {
    expect(describeCloudError(new Error('relation "public.coach_profiles" does not exist'), 'X'))
      .toMatch(/coach_schema\.sql.*coach_schema_v2\.sql/);
    expect(
      describeCloudError(new Error("Could not find the 'request_message' column of 'coach_clients' in the schema cache"), 'X')
    ).toMatch(/coach_schema_v2\.sql/);
  });

  it('maps policy denials to RLS guidance', () => {
    expect(describeCloudError(new Error('new row violates row-level security policy'), 'X'))
      .toMatch(/RLS/);
  });

  it('maps network failures to connectivity guidance', () => {
    expect(describeCloudError(new Error('Network request failed'), 'X')).toMatch(/connection/i);
  });

  it('flags contradictory empty results distinctly', () => {
    expect(describeCloudError(new Error('DIRECTORY_INCONSISTENT'), 'X')).toMatch(/retry/i);
  });

  it('falls back to the raw message for unknown errors', () => {
    expect(describeCloudError(new Error('weird-thing'), 'Loading coaches'))
      .toBe('Loading coaches failed (weird-thing). Retry when online.');
  });
});

describe('directorySnapshot', () => {
  beforeEach(() => {
    clearDirectorySnapshot();
    localDb.setUser(null);
  });

  const snap = () => ({ directory: [], links: [], follows: [], statsMap: {} });

  it('returns null when empty and ignores writes with no user', () => {
    expect(readDirectorySnapshot()).toBeNull();
    writeDirectorySnapshot(snap());
    expect(readDirectorySnapshot()).toBeNull();
  });

  it('round-trips for the owning user only', () => {
    localDb.setUser(makeUser('u1'));
    writeDirectorySnapshot({ ...snap(), follows: ['c9'] });
    expect(readDirectorySnapshot()?.follows).toEqual(['c9']);
    localDb.setUser(makeUser('u2'));
    expect(readDirectorySnapshot()).toBeNull();
    localDb.setUser(makeUser('u1'));
    expect(readDirectorySnapshot()?.follows).toEqual(['c9']);
    clearDirectorySnapshot();
    expect(readDirectorySnapshot()).toBeNull();
  });
});
