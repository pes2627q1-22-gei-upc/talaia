import { act, renderHook } from '@testing-library/react-native';

import { ApiError } from '@/core/api/httpClient';
import { pickPhoto, UPLOAD_TOKEN_TTL_MS } from '@/core/photos/photos';
import { useAuthState } from '@/features/auth/AuthProvider';

import { pointPhotosRepository } from '../pointPhotosRepository';
import { useAddPointPhotoViewModel } from '../useAddPointPhotoViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}:${options.count}`,
  }),
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuthState: jest.fn() }));
jest.mock('@/core/photos/photos', () => ({
  ...jest.requireActual('@/core/photos/photos'),
  pickPhoto: jest.fn(),
}));
jest.mock('../pointPhotosRepository', () => ({
  pointPhotosRepository: { requestUpload: jest.fn(), upload: jest.fn() },
}));

const photo = { uri: 'content://media/1', tipus: 'image/jpeg' as const };
const upload = { fotoId: 'foto', ordre: 0, path: 'punt/foto.jpg', token: 't1', estat: 'PENDENT' };
const requestUpload = jest.mocked(pointPhotosRepository.requestUpload);
const uploadFile = jest.mocked(pointPhotosRepository.upload);

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(useAuthState)
    .mockReturnValue({ user: { id: 'u' } } as ReturnType<typeof useAuthState>);
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'ok', photo });
  requestUpload.mockResolvedValue(upload as never);
  uploadFile.mockResolvedValue();
});

async function addPhoto(now?: () => number) {
  const hook = await renderHook(() => useAddPointPhotoViewModel('punt', now));
  await act(() => hook.result.current.add(false));
  return hook.result;
}

test('demana la pujada amb el tipus de la foto, la puja i avisa que queda pendent', async () => {
  const result = await addPhoto();
  expect(pickPhoto).toHaveBeenCalledWith(false, ['image/jpeg', 'image/png', 'image/webp']);
  expect(requestUpload).toHaveBeenCalledWith('punt', 'image/jpeg');
  expect(uploadFile).toHaveBeenCalledWith(photo, upload);
  expect(result.current.sent).toBe(true);
  expect(result.current.error).toBe('');
});

test('si la pujada falla, el reintent reaprofita el token sense reservar una altra posició', async () => {
  uploadFile.mockRejectedValueOnce(new Error('xarxa'));
  const result = await addPhoto();
  expect(result.current.error).toBe('pointPhotos.uploadError');
  expect(result.current.canRetry).toBe(true);
  await act(() => result.current.retry());
  expect(requestUpload).toHaveBeenCalledTimes(1);
  expect(uploadFile).toHaveBeenCalledTimes(2);
  expect(result.current.sent).toBe(true);
});

test('si el token ha caducat, el reintent en demana un de nou', async () => {
  let clock = 0;
  uploadFile.mockRejectedValueOnce(new Error('xarxa'));
  const result = await addPhoto(() => clock);
  clock = UPLOAD_TOKEN_TTL_MS;
  requestUpload.mockResolvedValueOnce({ ...upload, token: 't2' } as never);
  await act(() => result.current.retry());
  expect(requestUpload).toHaveBeenCalledTimes(2);
  expect(uploadFile).toHaveBeenLastCalledWith(photo, expect.objectContaining({ token: 't2' }));
  expect(result.current.sent).toBe(true);
});

test.each([
  ['photo_limit_reached', 'pointPhotos.limitPoint:5'],
  ['pending_photo_limit_reached', 'pointPhotos.limitPending:20'],
  ['punt_not_found', 'pointPhotos.pointUnavailable'],
])('el %s de l’API es diu i no es reintenta', async (code, message) => {
  requestUpload.mockRejectedValueOnce(
    new ApiError(code === 'punt_not_found' ? 404 : 409, code, ''),
  );
  const result = await addPhoto();
  expect(result.current.error).toBe(message);
  expect(result.current.canRetry).toBe(false);
  expect(uploadFile).not.toHaveBeenCalled();
});

test('si l’API no respon, es pot tornar a provar', async () => {
  requestUpload.mockRejectedValueOnce(new ApiError(503, 'storage_unavailable', ''));
  const result = await addPhoto();
  expect(result.current.error).toBe('pointPhotos.sendError');
  expect(result.current.canRetry).toBe(true);
});

test('una sessió caducada demana iniciar la sessió', async () => {
  requestUpload.mockRejectedValueOnce(new ApiError(401, 'unauthorized', ''));
  const result = await addPhoto();
  expect(result.current.error).toBe('pointPhotos.login');
  expect(result.current.canRetry).toBe(false);
});

test('sense sessió, el botó està desactivat i explica per què', async () => {
  jest.mocked(useAuthState).mockReturnValue({ user: null } as ReturnType<typeof useAuthState>);
  const result = await addPhoto();
  expect(result.current.disabled).toBe(true);
  expect(result.current.hint).toBe('pointPhotos.login');
  expect(pickPhoto).not.toHaveBeenCalled();
});

test.each([
  ['permission', 'pointPhotos.permission'],
  ['type', 'pointPhotos.photoType'],
  ['tooLarge', 'pointPhotos.photoTooLarge'],
] as const)('una foto que no es pot fer servir (%s) no arriba a l’API', async (status, message) => {
  jest.mocked(pickPhoto).mockResolvedValueOnce({ status });
  const result = await addPhoto();
  expect(result.current.error).toBe(message);
  expect(requestUpload).not.toHaveBeenCalled();
});

test('cancel·lar el selector no canvia res', async () => {
  jest.mocked(pickPhoto).mockResolvedValueOnce({ status: 'canceled' });
  const result = await addPhoto();
  expect(result.current.error).toBe('');
  expect(result.current.sent).toBe(false);
  expect(requestUpload).not.toHaveBeenCalled();
});

test.each([
  [413, 'pointPhotos.photoTooLarge'],
  [415, 'pointPhotos.photoType'],
])('un %s de Storage es diu i no es reintenta', async (status, message) => {
  uploadFile.mockRejectedValueOnce({ message: 'Storage', status: 400, statusCode: String(status) });
  const result = await addPhoto();
  expect(result.current.error).toBe(message);
  expect(result.current.canRetry).toBe(false);
});

test('sense perfil a l’API, demana tornar a entrar sense oferir el reintent', async () => {
  requestUpload.mockRejectedValueOnce(new ApiError(404, 'profile_not_found', ''));
  const result = await addPhoto();
  expect(result.current.error).toBe('pointPhotos.login');
  expect(result.current.canRetry).toBe(false);
});

test('cancel·lar el selector després d’un error manté l’error i el reintent', async () => {
  uploadFile.mockRejectedValueOnce(new Error('xarxa'));
  const result = await addPhoto();
  jest.mocked(pickPhoto).mockResolvedValueOnce({ status: 'canceled' });
  await act(() => result.current.add(false));
  expect(result.current.error).toBe('pointPhotos.uploadError');
  expect(result.current.canRetry).toBe(true);
});
