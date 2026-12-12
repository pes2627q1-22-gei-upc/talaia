import { QueryClient } from '@tanstack/react-query';
import { ApiError, apiDelete, apiPatch } from '@/core/api/httpClient';
import { viewpointsKey, viewpointsRepository } from '../viewpointsRepository';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiDelete: jest.fn(),
  apiPatch: jest.fn(),
}));

beforeEach(() => jest.clearAllMocks());

it('actualitza la llista si el mirador que es vol reanomenar ja no existeix', async () => {
  const client = new QueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  jest.mocked(apiPatch).mockRejectedValue(new ApiError(404, 'not_found', 'No existeix'));

  await expect(viewpointsRepository.rename(client, 'a/b', { nom: 'Nou' })).resolves.toBeNull();
  expect(apiPatch).toHaveBeenCalledWith('/perfil/miradors/a%2Fb', { nom: 'Nou' });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: viewpointsKey });
});

it('propaga els errors diferents de 404 en eliminar un mirador', async () => {
  const client = new QueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const error = new ApiError(500, 'server_error', 'Error');
  jest.mocked(apiDelete).mockRejectedValue(error);

  await expect(viewpointsRepository.remove(client, 'a')).rejects.toBe(error);
  expect(invalidate).not.toHaveBeenCalled();
});

it('considera eliminat un mirador que ja no existeix i actualitza la llista', async () => {
  const client = new QueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  jest.mocked(apiDelete).mockRejectedValue(new ApiError(404, 'not_found', 'No existeix'));

  await expect(viewpointsRepository.remove(client, 'a')).resolves.toBeUndefined();
  expect(invalidate).toHaveBeenCalledWith({ queryKey: viewpointsKey });
});
