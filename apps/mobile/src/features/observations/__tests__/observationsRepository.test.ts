import { apiPost } from '@/core/api/httpClient';
import { uploadPhoto } from '@/core/photos/photos';

import { observationsRepository } from '../observationsRepository';

jest.mock('@/core/api/httpClient', () => ({ apiPost: jest.fn() }));
jest.mock('@/core/photos/photos', () => ({ uploadPhoto: jest.fn() }));

const photo = { uri: 'file://1', tipus: 'image/jpeg' as const };
const upload = { fotoId: 'f-1', ordre: 0, path: 'perfil/obs-1/f-1.jpg', token: 't' };

beforeEach(() => jest.clearAllMocks());

it('puja el fitxer i després confirma la pujada a l’API (TG-205)', async () => {
  const ordre: string[] = [];
  jest.mocked(uploadPhoto).mockImplementation(async () => {
    ordre.push('storage');
  });
  jest.mocked(apiPost).mockImplementation(async () => {
    ordre.push('api');
  });

  await observationsRepository.upload('obs-1', photo, upload);

  expect(uploadPhoto).toHaveBeenCalledWith('observacions', photo, upload);
  expect(apiPost).toHaveBeenCalledWith('/observacions/obs-1/fotos/f-1/pujada');
  expect(ordre).toEqual(['storage', 'api']);
});

it('si la pujada falla, no la confirma', async () => {
  jest.mocked(uploadPhoto).mockRejectedValue(new Error('xarxa'));
  await expect(observationsRepository.upload('obs-1', photo, upload)).rejects.toThrow('xarxa');
  expect(apiPost).not.toHaveBeenCalled();
});

it('un 404 de la confirmació (observació esborrada) es propaga', async () => {
  jest.mocked(uploadPhoto).mockResolvedValue();
  jest.mocked(apiPost).mockRejectedValue(new Error('observation_not_found'));
  await expect(observationsRepository.upload('obs-1', photo, upload)).rejects.toThrow(
    'observation_not_found',
  );
});
