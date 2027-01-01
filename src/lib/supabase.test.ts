import { createClient } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({})),
}));

describe('Supabase client configuration', () => {
  const previousUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const previousAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    jest.mocked(createClient).mockReset();
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://auth-test.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
  });

  afterAll(() => {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousAnonKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = previousAnonKey;
  });

  it('uses PKCE for OAuth code exchange', () => {
    getSupabase();

    expect(createClient).toHaveBeenCalledWith(
      'https://auth-test.supabase.co',
      'test-anon-key',
      expect.objectContaining({
        auth: expect.objectContaining({
          flowType: 'pkce',
          persistSession: false,
        }),
      })
    );
  });
});
