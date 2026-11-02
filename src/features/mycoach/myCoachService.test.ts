jest.mock('../auth/authService', () => ({
  ensureSupabaseSession: jest.fn(() => Promise.resolve(null)),
}));

import { describeCloudError, readDirectorySnapshot, writeDirectorySnapshot, clearDirectorySnapshot, readMyCoachSnapshot, writeMyCoachSnapshot, clearMyCoachSnapshot, readThreadSnapshot, writeThreadSnapshot, hydrateThreadSnapshot, clearThreadSnapshots, fetchCoachUnreadCount, fetchHasUnreadCoachMessages, fetchCoachDirectory, buildPairingPayload, validatePairingFields, mergeThreadMessages, upsertThreadMessage, updateAiDataProcessingConsent } from './myCoachService';
import { ensureSupabaseSession } from '../auth/authService';
import { localDb } from '../../db/localDb';
import { safeStorage } from '../../storage/storageAdapter';
import type { User, ChatMessage } from '../../types';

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
    expect(describeCloudError(new Error('relation "public.coach_clients" does not exist'), 'X'))
      .toMatch(/coach_schema\.sql.*coach_schema_v2\.sql/);
    expect(describeCloudError(new Error('relation "public.coach_clients" does not exist'), 'X'))
      .toMatch(/coach_schema_v5\.sql/);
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

describe('fetchCoachDirectory', () => {
  it('selects and maps public coach avatar URLs', async () => {
    const query = {
      select: jest.fn(),
      order: jest.fn(),
    };
    query.select.mockReturnValue(query);
    query.order.mockResolvedValue({
      data: [{
        id: 'coach-1',
        name: 'Alex Morgan',
        avatar_url: 'https://example.com/coach-avatar.jpg',
        gym: 'Iron Works',
        specialties: ['Strength'],
        bio: '',
        description: '',
        invite_code: 'ABC123',
      }],
      error: null,
    });
    jest.mocked(ensureSupabaseSession).mockResolvedValueOnce({
      client: { from: jest.fn(() => query) } as never,
      userId: 'client-1',
      accessToken: 'test-token',
    });

    const coaches = await fetchCoachDirectory();

    expect(query.select).toHaveBeenCalledWith(
      'id,name,avatar_url,gym,specialties,bio,description,invite_code'
    );
    expect(coaches[0].avatarUrl).toBe('https://example.com/coach-avatar.jpg');
  });
});

describe('updateAiDataProcessingConsent', () => {
  it('records an explicit opt-in for one coach link', async () => {
    const query = {
      update: jest.fn(),
      eq: jest.fn(),
    };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValueOnce(query).mockResolvedValueOnce({ error: null });
    const from = jest.fn(() => query);
    jest.mocked(ensureSupabaseSession).mockResolvedValueOnce({
      client: { from } as never,
      userId: 'client-1',
      accessToken: 'test-token',
    });

    await updateAiDataProcessingConsent('coach-1', true);

    const update = query.update.mock.calls[0][0];
    expect(update.ai_data_processing_consent_at).toEqual(expect.any(String));
    expect(Date.parse(update.ai_data_processing_consent_at)).not.toBeNaN();
    expect(query.eq).toHaveBeenNthCalledWith(1, 'coach_id', 'coach-1');
    expect(query.eq).toHaveBeenNthCalledWith(2, 'client_id', 'client-1');
  });

  it('clears consent when the client opts out', async () => {
    const query = { update: jest.fn(), eq: jest.fn() };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValueOnce(query).mockResolvedValueOnce({ error: null });
    jest.mocked(ensureSupabaseSession).mockResolvedValueOnce({
      client: { from: jest.fn(() => query) } as never,
      userId: 'client-1',
      accessToken: 'test-token',
    });

    await updateAiDataProcessingConsent('coach-1', false);

    expect(query.update.mock.calls[0][0].ai_data_processing_consent_at).toBeNull();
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

describe('threadSnapshot', () => {
  const chatMsg = (id: string, body: string): ChatMessage => ({
    id,
    coachId: 'coach_A',
    clientId: 'u1',
    senderId: 'coach_A',
    body,
    createdAt: '2026-09-27T10:00:00.000Z',
    readAt: null,
    kind: 'text',
    meta: null,
  });

  beforeEach(() => {
    clearThreadSnapshots();
    localDb.setUser(null);
  });

  it('returns null when empty and ignores writes with no user', () => {
    expect(readThreadSnapshot('coach_A')).toBeNull();
    writeThreadSnapshot('coach_A', [chatMsg('m1', 'hi')], 'u1');
    expect(readThreadSnapshot('coach_A')).toBeNull();
  });

  it('round-trips per coach and isolates coaches', async () => {
    localDb.setUser(makeUser('u1'));
    writeThreadSnapshot('coach_A', [chatMsg('m1', 'hi')], 'u1');
    expect(readThreadSnapshot('coach_A')?.messages.map((m) => m.id)).toEqual(['m1']);
    expect(readThreadSnapshot('coach_B')).toBeNull();
    // Cold start: memory cleared, disk refills.
    clearThreadSnapshots();
    expect(readThreadSnapshot('coach_A')).toBeNull();
    const snap = await hydrateThreadSnapshot('coach_A');
    expect(snap?.messages.map((m) => m.id)).toEqual(['m1']);
    expect(readThreadSnapshot('coach_A')?.myId).toBe('u1');
  });

  it('never leaks across accounts', () => {
    localDb.setUser(makeUser('u1'));
    writeThreadSnapshot('coach_A', [chatMsg('m1', 'hi')], 'u1');
    localDb.setUser(makeUser('u2'));
    expect(readThreadSnapshot('coach_A')).toBeNull();
  });

  it('rejects corrupt payloads and caps stored messages', async () => {
    localDb.setUser(makeUser('u9'));
    await safeStorage.setItem('reploop_client_chat:u9:coach_Z', 'not-json{{{');
    expect(await hydrateThreadSnapshot('coach_Z')).toBeNull();
    const many = Array.from({ length: 250 }, (_, i) => chatMsg(`m${i}`, `msg ${i}`));
    writeThreadSnapshot('coach_Y', many, 'u9');
    expect(readThreadSnapshot('coach_Y')?.messages).toHaveLength(200);
    expect(readThreadSnapshot('coach_Y')?.messages[0].id).toBe('m50');
  });
});

describe('thread message reconciliation', () => {
  const optimistic = (id: string, body: string, createdAt: string): ChatMessage => ({
    id,
    coachId: 'coach_A',
    clientId: 'u1',
    senderId: 'u1',
    body,
    createdAt,
    readAt: null,
    kind: 'text',
    meta: null,
  });

  it('replaces the optimistic bubble when realtime supplies its saved row', () => {
    const pending = optimistic('temp_1', 'hello', '2026-09-27T10:00:00.000Z');
    const saved = optimistic('server_1', 'hello', '2026-09-27T10:00:01.000Z');
    expect(upsertThreadMessage([pending], saved)).toEqual([saved]);
  });

  it('keeps an in-flight optimistic message through a stale refresh and reconciles later', () => {
    const pending = optimistic('temp_1', 'hello', '2026-09-27T10:00:00.000Z');
    const fetched = optimistic('server_1', 'hello', '2026-09-27T10:00:01.000Z');
    expect(mergeThreadMessages([pending], [])).toEqual([pending]);
    expect(mergeThreadMessages([pending], [fetched])).toEqual([fetched]);
  });

  it('does not collapse a different message with the same sender', () => {
    const pending = optimistic('temp_1', 'hello', '2026-09-27T10:00:00.000Z');
    const other = optimistic('server_1', 'hello again', '2026-09-27T10:00:01.000Z');
    expect(upsertThreadMessage([pending], other)).toHaveLength(2);
  });
});

describe('myCoachSnapshot', () => {
  beforeEach(() => {
    clearMyCoachSnapshot();
    localDb.setUser(null);
  });

  it('returns null when empty and ignores writes with no user', () => {
    expect(readMyCoachSnapshot()).toBeNull();
    writeMyCoachSnapshot({ links: [], cards: {}, unreadByCoach: {} });
    expect(readMyCoachSnapshot()).toBeNull();
  });

  it('round-trips for the owning user only', () => {
    localDb.setUser(makeUser('u1'));
    writeMyCoachSnapshot({ links: [], cards: {}, unreadByCoach: { c1: 2 } });
    expect(readMyCoachSnapshot()?.unreadByCoach).toEqual({ c1: 2 });
    localDb.setUser(makeUser('u2'));
    expect(readMyCoachSnapshot()).toBeNull();
    localDb.setUser(makeUser('u1'));
    expect(readMyCoachSnapshot()?.unreadByCoach).toEqual({ c1: 2 });
    clearMyCoachSnapshot();
    expect(readMyCoachSnapshot()).toBeNull();
  });
});

describe('fetchCoachUnreadCount', () => {  it('returns 0 without a session instead of throwing', async () => {    await expect(fetchCoachUnreadCount('coach_1')).resolves.toBe(0);
  });
});

describe('fetchHasUnreadCoachMessages', () => {
  it('reports no unread without a session instead of throwing', async () => {
    await expect(fetchHasUnreadCoachMessages()).resolves.toBe(false);
  });
});

describe('buildPairingPayload', () => {
  it('trims fields to column limits and nulls blanks', () => {
    const p = buildPairingPayload('coach_1', 'client_1', {
      name: '  Alex  ',
      contact: '+91 98765 43210',
      goals: 'x'.repeat(600),
      message: '   ',
    });
    expect(p).toMatchObject({
      coach_id: 'coach_1',
      client_id: 'client_1',
      status: 'pending',
      invited_by: 'client',
      request_name: 'Alex',
      request_contact: '+91 98765 43210',
      request_message: null,
    });
    expect((p.request_goals as string).length).toBe(500);
    expect(p.sharing_scope).toEqual(['workouts', 'nutrition', 'body']);
  });

  it('defaults to all-null details', () => {
    const p = buildPairingPayload('coach_1', 'client_1');
    expect(p).toMatchObject({
      request_name: null,
      request_contact: null,
      request_goals: null,
      request_message: null,
    });
  });
});

describe('validatePairingFields', () => {
  it('accepts a valid number and goals', () => {
    expect(validatePairingFields('+91 98765 43210', 'Lose 8 kg')).toBeNull();
  });

  it('rejects short numbers', () => {
    expect(validatePairingFields('123', 'Lose 8 kg')).toBe('Enter a valid WhatsApp number.');
    expect(validatePairingFields('', 'Lose 8 kg')).toBe('Enter a valid WhatsApp number.');
  });

  it('rejects blank goals', () => {
    expect(validatePairingFields('+91 98765 43210', '   ')).toBe('Tell your coach your goals.');
  });
});
