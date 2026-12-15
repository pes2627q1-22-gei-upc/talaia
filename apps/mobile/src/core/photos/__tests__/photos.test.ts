import * as ImagePicker from 'expo-image-picker';

import { getAuthClient } from '@/core/auth/supabase';

import { isImage, MAX_PHOTO_BYTES, pickPhoto, uploadPhoto } from '../photos';

jest.mock('@/core/auth/supabase', () => ({ getAuthClient: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
/** El fitxer que «llegeix» expo-file-system en cada test. */
let mockFile = { bytes: new Uint8Array(), size: 0 };
jest.mock('expo-file-system', () => ({
  File: class {
    get size() {
      return mockFile.size;
    }
    arrayBuffer() {
      return Promise.resolve(mockFile.bytes.buffer);
    }
  },
}));

const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1);
const bytesOf = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

const uploadToSignedUrl = jest.fn();

beforeEach(() => {
  jest.mocked(getAuthClient).mockReturnValue({
    storage: { from: () => ({ uploadToSignedUrl }) },
  } as never);
  mockFile = { bytes: JPEG, size: JPEG.byteLength };
});

const photo = { uri: 'content://media/1', tipus: 'image/jpeg' };
const target = { path: 'punt/foto.jpg', token: 'token' };

test('puja els bytes de la foto amb el seu tipus', async () => {
  uploadToSignedUrl.mockResolvedValueOnce({ error: null });
  await uploadPhoto('fotos-punts', photo, target);
  const [path, token, data, options] = uploadToSignedUrl.mock.lastCall!;
  expect([path, token, options]).toEqual([
    target.path,
    target.token,
    { contentType: 'image/jpeg' },
  ]);
  expect(new Uint8Array(data)).toEqual(JPEG);
});

test('el «File not found» que dona Android en lloc de la foto no es puja', async () => {
  mockFile = { bytes: bytesOf('File not found'), size: 14 };
  uploadToSignedUrl.mockClear();
  await expect(uploadPhoto('fotos-punts', photo, target)).rejects.toThrow('Photo unavailable');
  expect(uploadToSignedUrl).not.toHaveBeenCalled();
});

test('un fitxer buit no es puja', async () => {
  mockFile = { bytes: new Uint8Array(), size: 0 };
  await expect(uploadPhoto('fotos-punts', photo, target)).rejects.toThrow('Photo unavailable');
});

test('una foto que ja és a Storage compta com a pujada', async () => {
  uploadToSignedUrl.mockResolvedValueOnce({
    error: { message: 'The resource already exists', status: 400, statusCode: '409' },
  });
  await expect(uploadPhoto('fotos-punts', photo, target)).resolves.toBeUndefined();
});

test('qualsevol altre error de Storage es propaga', async () => {
  const error = { message: 'jwt expired', status: 400, statusCode: '400' };
  uploadToSignedUrl.mockResolvedValueOnce({ error });
  await expect(uploadPhoto('fotos-punts', photo, target)).rejects.toBe(error);
});

test.each([
  ['JPEG', JPEG],
  ['PNG', Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
  ['WebP', bytesOf('RIFF\0\0\0\0WEBPVP8 ')],
  ['HEIC', bytesOf('\0\0\0\x18ftypheic')],
])('reconeix una imatge %s pels primers bytes', (_format, bytes) => {
  expect(isImage(bytes)).toBe(true);
});

test('sense fileSize (content:// a Android), mesura la foto abans d’acceptar-la', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'content://media/2', mimeType: 'image/jpeg' }],
  } as never);
  mockFile = { bytes: JPEG, size: MAX_PHOTO_BYTES + 1 };
  await expect(pickPhoto(false, ['image/jpeg'])).resolves.toEqual({ status: 'tooLarge' });
});

test('a iOS demana la foto de la galeria en un format compatible (JPEG, no HEIC)', async () => {
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: true, assets: null });
  await pickPhoto(false, ['image/jpeg']);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenLastCalledWith(
    expect.objectContaining({ preferredAssetRepresentationMode: 'compatible' }),
  );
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
