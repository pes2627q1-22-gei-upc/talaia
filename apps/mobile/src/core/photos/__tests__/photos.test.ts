import * as ImagePicker from 'expo-image-picker';

import { getAuthClient } from '@/core/auth/supabase';

import { MAX_PHOTO_BYTES, pickPhoto, uploadPhoto } from '../photos';

jest.mock('@/core/auth/supabase', () => ({ getAuthClient: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const uploadToSignedUrl = jest.fn();

beforeEach(() => {
  jest.mocked(getAuthClient).mockReturnValue({
    storage: { from: () => ({ uploadToSignedUrl }) },
  } as never);
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  }) as never;
});

const photo = { uri: 'content://media/1', tipus: 'image/jpeg' };
const target = { path: 'punt/foto.jpg', token: 'token' };

test('una foto que ja és a Storage compta com a pujada', async () => {
  uploadToSignedUrl.mockResolvedValueOnce({
    error: { message: 'The resource already exists', status: 400, statusCode: '409' },
  });
  await expect(uploadPhoto('fotos-punts', photo, target)).resolves.toBeUndefined();
});

test('a Android, un fitxer local amb status 0 es llegeix igualment', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 0,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  }) as never;
  uploadToSignedUrl.mockResolvedValueOnce({ error: null });
  await uploadPhoto('fotos-punts', photo, target);
  expect(uploadToSignedUrl).toHaveBeenLastCalledWith(
    target.path,
    target.token,
    expect.any(ArrayBuffer),
    {
      contentType: 'image/jpeg',
    },
  );
});

test('un fitxer buit no es puja', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 0,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
  }) as never;
  await expect(uploadPhoto('fotos-punts', photo, target)).rejects.toThrow('Photo unavailable');
});

test('qualsevol altre error de Storage es propaga', async () => {
  const error = { message: 'jwt expired', status: 400, statusCode: '400' };
  uploadToSignedUrl.mockResolvedValueOnce({ error });
  await expect(uploadPhoto('fotos-punts', photo, target)).rejects.toBe(error);
});

test('sense fileSize (content:// a Android), mesura la foto abans d’acceptar-la', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'content://media/2', mimeType: 'image/jpeg' }],
  } as never);
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: true,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(MAX_PHOTO_BYTES + 1)),
  }) as never;
  await expect(pickPhoto(false, ['image/jpeg'])).resolves.toEqual({ status: 'tooLarge' });
});

test('rebutja un format que el bucket no accepta', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'file://foto.heic', mimeType: 'image/heic', fileSize: 10 }],
  } as never);
  await expect(pickPhoto(false, ['image/jpeg'])).resolves.toEqual({ status: 'type' });
});

test('sense permís de càmera no obre la càmera', async () => {
  jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValueOnce({
    granted: false,
  } as never);
  await expect(pickPhoto(true, ['image/jpeg'])).resolves.toEqual({ status: 'permission' });
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
});
