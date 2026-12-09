import { renderHook, waitFor } from '@testing-library/react-native';

import { apiGet } from '@/core/api/httpClient';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { useConstellationsQuery } from '../constellationsRepository';

jest.mock('@/core/api/httpClient', () => ({ apiGet: jest.fn() }));

test('uneix visibilitat i catàleg per codi i demana els noms en l’idioma triat', async () => {
  jest.mocked(apiGet).mockImplementation(async (path) => {
    if (path === '/constellacions/visibles')
      return { constellacions: [{ codi: 'Ori', nomLlati: 'Orion' }] } as never;
    return [{ codi: 'Ori', nom: 'Orió' }] as never;
  });
  const { result } = await renderHook(
    () => useConstellationsQuery({ lat: 41.98, lon: 2.82, name: 'Girona' }, 'ca', '2026-12-06'),
    { wrapper: createQueryWrapper() },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data?.items[0]?.name).toBe('Orió');
  expect(apiGet).toHaveBeenCalledWith(
    '/constellacions/visibles',
    { lat: 41.98, lon: 2.82, nit: '2026-12-06' },
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(apiGet).toHaveBeenCalledWith(
    '/constellacions',
    undefined,
    expect.objectContaining({ headers: { 'Accept-Language': 'ca' } }),
  );
});

test('en canviar la nit torna a consultar les dades', async () => {
  jest.mocked(apiGet).mockClear();
  const place = { lat: 41.98, lon: 2.82, name: 'Girona' };
  let night = '2026-12-06';
  const { result, rerender } = await renderHook(() => useConstellationsQuery(place, 'ca', night), {
    wrapper: createQueryWrapper(),
  });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  night = '2026-12-07';
  await rerender({});
  await waitFor(() =>
    expect(apiGet).toHaveBeenCalledWith(
      '/constellacions/visibles',
      { lat: 41.98, lon: 2.82, nit: '2026-12-07' },
      expect.anything(),
    ),
  );
});
