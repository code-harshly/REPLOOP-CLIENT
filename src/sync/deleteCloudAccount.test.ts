import { ensureSupabaseSession } from '../features/auth/authService';
import { apiUrl, authHeaders } from '../lib/apiConfig';
import { deleteCloudAccount } from './supabaseBackend';

jest.mock('../features/auth/authService', () => ({
  ensureSupabaseSession: jest.fn(),
}));

jest.mock('../lib/apiConfig', () => ({
  apiUrl: jest.fn((path: string) => `https://api.example${path}`),
  authHeaders: jest.fn((headers: Record<string, string>) => headers),
  isApiConfigured: jest.fn(() => true),
}));

const ensureSessionMock = jest.mocked(ensureSupabaseSession);
const fetchMock = jest.spyOn(globalThis, 'fetch');

describe('deleteCloudAccount', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('asks the authenticated server to delete the account', async () => {
    ensureSessionMock.mockResolvedValue({
      client: {} as never,
      userId: 'user-1',
      accessToken: 'session-token',
    });
    fetchMock.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ok: true }),
    } as Response);

    await expect(deleteCloudAccount()).resolves.toEqual({
      ok: true,
      message: 'Account and cloud data deleted.',
    });
    expect(apiUrl).toHaveBeenCalledWith('/v1/account');
    expect(authHeaders).toHaveBeenCalledWith({ Authorization: 'Bearer session-token' });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example/v1/account',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('does not delete local-facing state when there is no session', async () => {
    ensureSessionMock.mockResolvedValue(null);

    await expect(deleteCloudAccount()).resolves.toMatchObject({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns explicit server deletion failures', async () => {
    ensureSessionMock.mockResolvedValue({
      client: {} as never,
      userId: 'user-1',
      accessToken: 'session-token',
    });
    fetchMock.mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: { message: 'Secure deletion is not configured.' } }),
    } as Response);

    await expect(deleteCloudAccount()).resolves.toEqual({
      ok: false,
      message: 'Secure deletion is not configured.',
    });
  });
});
