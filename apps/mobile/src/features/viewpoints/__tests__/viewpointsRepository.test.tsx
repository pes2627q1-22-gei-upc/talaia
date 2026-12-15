import type { MiradorPersonal } from '@talaia/shared';
import { QueryClient } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';

import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '@/core/api/httpClient';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { useViewpointsQuery, viewpointsKey, viewpointsRepository } from '../viewpointsRepository';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPatch: jest.fn(),
  apiDelete: jest.fn(),
}));

const mirador: MiradorPersonal = {
  id: 'm 1',
  nom: 'La Collada',
  lat: 42.01,
  lon: 1.31,
  dataCreacio: '2026-12-09T18:00:00Z',
  dataActualitzacio: '2026-12-09T18:00:00Z',
};

describe('viewpointsRepository', () => {
  let client: QueryClient;
  beforeEach(() => {
    jest.mocked(apiGet).mockReset();
    jest.mocked(apiPost).mockReset();
    jest.mocked(apiPatch).mockReset();
    jest.mocked(apiDelete).mockReset();
    client = new QueryClient();
    jest.spyOn(client, 'invalidateQueries');
  });
  afterEach(() => client.clear());

  it('llista, crea, reanomena i esborra a /perfil/miradors', async () => {
    jest.mocked(apiGet).mockResolvedValue([mirador]);
    jest.mocked(apiPost).mockResolvedValue(mirador);
    jest.mocked(apiPatch).mockResolvedValue({ ...mirador, nom: 'Nou' });
    jest.mocked(apiDelete).mockResolvedValue(undefined);

    await expect(viewpointsRepository.list()).resolves.toEqual([mirador]);
    expect(apiGet).toHaveBeenCalledWith('/perfil/miradors', undefined, { signal: undefined });
    await viewpointsRepository.create({ nom: 'La Collada', lat: 42.01, lon: 1.31 });
    expect(apiPost).toHaveBeenCalledWith('/perfil/miradors', {
      nom: 'La Collada',
      lat: 42.01,
      lon: 1.31,
    });
    await expect(viewpointsRepository.rename(client, 'm 1', { nom: 'Nou' })).resolves.toMatchObject(
      {
        nom: 'Nou',
      },
    );
    expect(apiPatch).toHaveBeenCalledWith('/perfil/miradors/m%201', { nom: 'Nou' });
    await viewpointsRepository.remove(client, 'm 1');
    expect(apiDelete).toHaveBeenCalledWith('/perfil/miradors/m%201');
    expect(client.invalidateQueries).not.toHaveBeenCalled();
  });

  it('un 404 en reanomenar o esborrar vol dir que ja s’ha esborrat: torna a demanar la llista', async () => {
    const gone = new ApiError(404, 'viewpoint_not_found', 'No existeix');
    jest.mocked(apiPatch).mockRejectedValue(gone);
    jest.mocked(apiDelete).mockRejectedValue(gone);
    await expect(viewpointsRepository.rename(client, 'm1', { nom: 'Nou' })).resolves.toBeNull();
    await expect(viewpointsRepository.remove(client, 'm1')).resolves.toBeUndefined();
    expect(client.invalidateQueries).toHaveBeenCalledTimes(2);
    expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey: viewpointsKey });
  });

  it('els altres errors es propaguen', async () => {
    const taken = new ApiError(409, 'viewpoint_name_taken', 'Repetit');
    jest.mocked(apiPatch).mockRejectedValue(taken);
    await expect(viewpointsRepository.rename(client, 'm1', { nom: 'Nou' })).rejects.toBe(taken);
    const failure = new ApiError(500, 'server_error', 'Error');
    jest.mocked(apiDelete).mockRejectedValue(failure);
    await expect(viewpointsRepository.remove(client, 'm1')).rejects.toBe(failure);
    expect(client.invalidateQueries).not.toHaveBeenCalled();
  });

  it('sense sessió no demana res; amb sessió, la llista amb la clau [viewpoints]', async () => {
    jest.mocked(apiGet).mockResolvedValue([mirador]);
    const wrapper = createQueryWrapper();
    const signedOut = await renderHook(() => useViewpointsQuery(false), { wrapper });
    expect(signedOut.result.current.fetchStatus).toBe('idle');
    expect(apiGet).not.toHaveBeenCalled();
    const { result } = await renderHook(() => useViewpointsQuery(true), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([mirador]));
    expect(viewpointsKey).toEqual(['viewpoints']);
  });
});
