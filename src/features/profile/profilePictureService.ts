import * as ImagePicker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { ensureSupabaseSession } from '../auth/authService';

export const PROFILE_PICTURE_BUCKET = 'profile-pictures';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function pickProfilePicture(): Promise<ImagePickerAsset | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Allow photo library access to choose a profile picture.');

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
    base64: true,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  if (!asset?.base64) throw new Error('Could not read the selected image. Please choose another photo.');
  const mimeType = asset.mimeType ?? 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }
  if (Math.floor(asset.base64.length * 3 / 4) > MAX_IMAGE_BYTES) {
    throw new Error('Choose an image smaller than 5 MB.');
  }
  return asset;
}

function decodeBase64(value: string): ArrayBuffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = new Uint8Array(Math.floor(value.length * 3 / 4) - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0));
  let byteIndex = 0;
  for (let index = 0; index < value.length; index += 4) {
    const a = alphabet.indexOf(value[index]);
    const b = alphabet.indexOf(value[index + 1]);
    const c = value[index + 2] === '=' ? 0 : alphabet.indexOf(value[index + 2]);
    const d = value[index + 3] === '=' ? 0 : alphabet.indexOf(value[index + 3]);
    const chunk = (a << 18) | (b << 12) | (c << 6) | d;
    if (byteIndex < bytes.length) bytes[byteIndex++] = (chunk >> 16) & 255;
    if (byteIndex < bytes.length) bytes[byteIndex++] = (chunk >> 8) & 255;
    if (byteIndex < bytes.length) bytes[byteIndex++] = chunk & 255;
  }
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export async function uploadProfilePicture(asset: ImagePickerAsset): Promise<string> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('Sign in and connect to the internet to upload a profile picture.');
  const mimeType = asset.mimeType ?? 'image/jpeg';
  const { error: uploadError } = await ctx.client.storage
    .from(PROFILE_PICTURE_BUCKET)
    .upload(`${ctx.userId}/avatar`, decodeBase64(asset.base64 ?? ''), {
      contentType: mimeType,
      cacheControl: '3600',
      upsert: true,
    });
  if (uploadError) {
    throw new Error(
      `Profile picture upload failed: ${uploadError.message}. Verify that supabase/profile_pictures.sql has been applied to this Supabase project.`
    );
  }

  const { data } = ctx.client.storage.from(PROFILE_PICTURE_BUCKET).getPublicUrl(`${ctx.userId}/avatar`);
  return `${data.publicUrl}?v=${Date.now()}`;
}

export async function saveProfilePictureUrl(avatarUrl: string | null): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('Sign in and connect to the internet to update your profile picture.');
  const { error } = await ctx.client
    .from('profiles')
    .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq('id', ctx.userId);
  if (error) {
    throw new Error(
      `Profile picture URL could not be saved: ${error.message}. Verify the profiles RLS policies in supabase/profile_pictures.sql.`
    );
  }
}

export async function removeProfilePicture(): Promise<void> {
  const ctx = await ensureSupabaseSession();
  if (!ctx) throw new Error('Sign in and connect to the internet to remove your profile picture.');
  const { error: storageError } = await ctx.client.storage
    .from(PROFILE_PICTURE_BUCKET)
    .remove([`${ctx.userId}/avatar`]);
  if (storageError) throw new Error(storageError.message);
}
