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
    () => useConstellationsQuery({ lat: 41.98, lon: 2.82, name: 'Girona' }, 'ca'),
    { wrapper: createQueryWrapper() },
  );
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(result.current.data?.[0]?.name).toBe('Orió');
  expect(apiGet).toHaveBeenCalledWith(
    '/constellacions/visibles',
    { lat: 41.98, lon: 2.82 },
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(apiGet).toHaveBeenCalledWith(
    '/constellacions',
    undefined,
    expect.objectContaining({ headers: { 'Accept-Language': 'ca' } }),
  );
});
