import type { ImagePickerAsset } from 'expo-image-picker';
import type { SupabaseSessionContext } from '../auth/authService';
import { ensureSupabaseSession } from '../auth/authService';
import {
  PROFILE_PICTURE_BUCKET,
  saveProfilePictureUrl,
  uploadProfilePicture,
} from './profilePictureService';

jest.mock('../auth/authService', () => ({
  ensureSupabaseSession: jest.fn(),
}));

const ensureSessionMock = jest.mocked(ensureSupabaseSession);

describe('profilePictureService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uploads to the authenticated user path and returns its public URL', async () => {
    const upload = jest.fn().mockResolvedValue({ error: null });
    const getPublicUrl = jest.fn().mockReturnValue({
      data: { publicUrl: 'https://project.supabase.co/storage/v1/object/public/profile-pictures/user-1/avatar' },
    });
    const from = jest.fn().mockReturnValue({ upload, getPublicUrl });
    ensureSessionMock.mockResolvedValue({
      client: { storage: { from } } as unknown as SupabaseSessionContext['client'],
      userId: 'user-1',
      accessToken: 'token',
    });

    const url = await uploadProfilePicture({
      base64: 'AQID',
      mimeType: 'image/jpeg',
    } as ImagePickerAsset);

    expect(from).toHaveBeenCalledWith(PROFILE_PICTURE_BUCKET);
    expect(upload).toHaveBeenCalledWith('user-1/avatar', expect.any(ArrayBuffer), expect.objectContaining({
      upsert: true,
      contentType: 'image/jpeg',
    }));
    expect(url).toMatch(/^https:\/\/project\.supabase\.co\/.*\?v=\d+$/);
  });

  it('identifies Storage policy errors as upload failures', async () => {
    const upload = jest.fn().mockResolvedValue({
      error: { message: 'new row violates row-level security policy' },
    });
    const from = jest.fn().mockReturnValue({ upload });
    ensureSessionMock.mockResolvedValue({
      client: { storage: { from } } as unknown as SupabaseSessionContext['client'],
      userId: 'user-1',
      accessToken: 'token',
    });

    await expect(uploadProfilePicture({ base64: 'AQID' } as ImagePickerAsset))
      .rejects.toThrow('Profile picture upload failed: new row violates row-level security policy');
  });

  it('identifies profile table policy errors as URL-save failures', async () => {
    const eq = jest.fn().mockResolvedValue({
      error: { message: 'new row violates row-level security policy' },
    });
    const update = jest.fn().mockReturnValue({ eq });
    const from = jest.fn().mockReturnValue({ update });
    ensureSessionMock.mockResolvedValue({
      client: { from } as unknown as SupabaseSessionContext['client'],
      userId: 'user-1',
      accessToken: 'token',
    });

    await expect(saveProfilePictureUrl('https://example.test/avatar'))
      .rejects.toThrow('Profile picture URL could not be saved: new row violates row-level security policy');
  });
});
