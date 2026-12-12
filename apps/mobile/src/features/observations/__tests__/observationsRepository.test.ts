import { ApiError, apiPost } from '@/core/api/httpClient';
import { uploadPhoto } from '@/core/photos/photos';

import { observationsRepository } from '../observationsRepository';

jest.mock('@/core/api/httpClient', () => ({
  apiPost: jest.fn(),
  // Camps explícits: amb paràmetres-propietat (`readonly status`), babel-plugin-jest-hoist hi veu
  // variables de fora del mock i la CI falla.
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(s: number, c: string, m: string) {
      super(m);
      this.status = s;
      this.code = c;
    }
  },
}));
jest.mock('@/core/photos/photos', () => ({ uploadPhoto: jest.fn() }));

const photo = { uri: 'file://1', tipus: 'image/jpeg' as const };
const upload = { fotoId: 'f-1', ordre: 0, path: 'perfil/obs-1/f-1.jpg', token: 't' };

let warn: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

it('puja el fitxer i després confirma la pujada a l’API (TG-205)', async () => {
  const ordre: string[] = [];
  jest.mocked(uploadPhoto).mockImplementation(async () => {
    ordre.push('storage');
  });
  jest.mocked(apiPost).mockImplementation(async () => {
    ordre.push('api');
  });

  await expect(observationsRepository.upload('obs-1', photo, upload)).resolves.toBe('confirmed');

  expect(uploadPhoto).toHaveBeenCalledWith('observacions', photo, upload);
  expect(apiPost).toHaveBeenCalledWith('/observacions/obs-1/fotos/f-1/pujada');
  expect(ordre).toEqual(['storage', 'api']);
});

it('si la pujada falla, no la confirma', async () => {
  jest.mocked(uploadPhoto).mockRejectedValue(new Error('xarxa'));
  await expect(observationsRepository.upload('obs-1', photo, upload)).rejects.toThrow('xarxa');
  expect(apiPost).not.toHaveBeenCalled();
});

it('si la confirmació falla, la pujada no falla: el fitxer ja hi és, i ho deixa al log', async () => {
  jest.mocked(uploadPhoto).mockResolvedValue();
  jest.mocked(apiPost).mockRejectedValue(new Error('xarxa'));
  await expect(observationsRepository.upload('obs-1', photo, upload)).resolves.toBe('unconfirmed');
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('confirmar la pujada'),
    upload.path,
    expect.any(Error),
  );
});

it('un 404 observation_not_found de la confirmació diu que l’observació s’ha esborrat', async () => {
  jest.mocked(uploadPhoto).mockResolvedValue();
  jest
    .mocked(apiPost)
    .mockRejectedValue(new ApiError(404, 'observation_not_found', 'No tens cap observació'));
  await expect(observationsRepository.upload('obs-1', photo, upload)).resolves.toBe(
    'observation_deleted',
  );
});

it.each([
  ['un 404 photo_not_found', new ApiError(404, 'photo_not_found', 'No hi ha la foto')],
  ['un 503', new ApiError(503, 'service_unavailable', 'No respon')],
])('%s de la confirmació no diu que l’observació s’hagi esborrat', async (_cas, error) => {
  jest.mocked(uploadPhoto).mockResolvedValue();
  jest.mocked(apiPost).mockRejectedValue(error);
  await expect(observationsRepository.upload('obs-1', photo, upload)).resolves.toBe('unconfirmed');
});
