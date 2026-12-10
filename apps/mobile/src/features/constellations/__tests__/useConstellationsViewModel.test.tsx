import { act, renderHook } from '@testing-library/react-native';
import { useRouter } from 'expo-router';

import i18n from '@/core/i18n';
import { useOriginField } from '@/features/explore/useOriginField';
import { useVisibilityQuery } from '@/features/map/visibilityRepository';

import { useConstellationsQuery } from '../constellationsRepository';
import { useConstellationsViewModel } from '../useConstellationsViewModel';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/explore/useOriginField');
jest.mock('@/features/map/visibilityRepository');
jest.mock('../constellationsRepository');

test('utilitza la ubicació i mostra l’hora de màxima alçada', async () => {
  await i18n.changeLanguage('ca');
  const place = { name: 'Girona', lat: 41.98, lon: 2.82 };
  const push = jest.fn();
  jest
    .mocked(useRouter)
    .mockReturnValue({ back: jest.fn(), push } as unknown as ReturnType<typeof useRouter>);
  jest.mocked(useOriginField).mockReturnValue({
    origin: { state: 'ready', label: 'Girona', hint: '' },
    place,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useOriginField>);
  jest.mocked(useConstellationsQuery).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      foscor: { fi: '2026-12-07T06:30:00Z' },
      items: [
        {
          codi: 'Ori',
          name: 'Orió',
          nomLlati: 'Orion',
          azimut: 135,
          horaMaxima: '2026-12-06T22:30:00Z',
          visibleDes: '2026-12-06T20:00:00Z',
          visibleFins: '2026-12-07T01:00:00Z',
          franges: [
            { des: '2026-12-06T20:00:00Z', fins: '2026-12-07T01:00:00Z' },
            { des: '2026-12-07T03:00:00Z', fins: '2026-12-07T04:00:00Z' },
          ],
        },
      ],
    },
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useConstellationsQuery>);
  jest.mocked(useVisibilityQuery).mockReturnValue({
    data: { deDia: false, index: { hora: '2026-12-06T22:00:00Z', valor: 87, franja: 'ras' } },
  } as ReturnType<typeof useVisibilityQuery>);
  const { result, rerender } = await renderHook(() => useConstellationsViewModel());
  expect(useConstellationsQuery).toHaveBeenCalledWith(place, 'ca', expect.any(String));
  expect(result.current.status).toBe('ready');
  expect(result.current.licenseOpen).toBe(false);
  await act(() => result.current.toggleLicense());
  expect(result.current.licenseOpen).toBe(true);
  expect(result.current.licenseLabel).toBe('Amaga la llicència');
  expect(result.current.sky).toMatchObject({
    status: 'ready',
    label: 'Índex del cel ara · 23:00',
    index: { valor: 87 },
  });
  jest
    .mocked(useVisibilityQuery)
    .mockReturnValue({ data: { deDia: true } } as ReturnType<typeof useVisibilityQuery>);
  await rerender({});
  expect(result.current.sky).toBeNull();
  expect(result.current.items[0]?.maximum).toBe('Més alta a les 23:30 · sud-est');
  expect(result.current.items[0]?.interval).toBe('Visible de 21:00 a 02:00');
  result.current.items[0]?.open();
  expect(push).toHaveBeenCalledWith({
    pathname: '/constellacions/[codi]',
    params: { codi: 'Ori' },
  });
  await act(() => result.current.setSearch('orio'));
  expect(result.current.items).toHaveLength(1);
  await act(() => result.current.setSearch('cassiopea'));
  expect(result.current.items).toHaveLength(0);
  await act(() => result.current.setSearch(''));
  const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-06T22:00:00Z'));
  await act(() => result.current.toggleVisibleNow());
  expect(result.current.items).toHaveLength(1);
  expect(result.current.searchLabel).toBe('Cerca constel·lacions');
  expect(result.current.emptyHint).toBe('Desactiva el filtre per veure les d’aquesta nit.');
  clock.mockReturnValue(Date.parse('2026-12-07T03:30:00Z'));
  await act(() => result.current.toggleVisibleNow());
  await act(() => result.current.toggleVisibleNow());
  expect(result.current.items[0]?.interval).toBe('Visible de 04:00 a 05:00');
  clock.mockReturnValue(Date.parse('2026-12-07T04:30:00Z'));
  await act(() => result.current.toggleVisibleNow());
  await act(() => result.current.toggleVisibleNow());
  expect(result.current.items).toHaveLength(0);
  clock.mockRestore();
});

test('mostra la Lira fins al final de la foscor i després canvia de nit', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-16T06:05:00Z'));
  const previous = {
    isPending: false,
    isError: false,
    refetch: jest.fn(),
    data: {
      foscor: { fi: '2026-12-16T06:10:00Z' },
      items: [
        {
          codi: 'Lyr',
          name: 'Lira',
          nomLlati: 'Lyra',
          azimut: 45,
          horaMaxima: '2026-12-15T20:00:00Z',
          visibleDes: '2026-12-15T18:00:00Z',
          visibleFins: '2026-12-15T22:00:00Z',
          franges: [{ des: '2026-12-16T06:03:00Z', fins: '2026-12-16T06:10:00Z' }],
        },
      ],
    },
  };
  const next = { ...previous, data: { ...previous.data, items: [] } };
  jest
    .mocked(useConstellationsQuery)
    .mockImplementation(
      (_place, _language, night) =>
        (night === '2026-12-15' ? previous : next) as unknown as ReturnType<
          typeof useConstellationsQuery
        >,
    );
  try {
    const { result } = await renderHook(() => useConstellationsViewModel());
    await act(() => result.current.toggleVisibleNow());
    expect(result.current.items[0]?.name).toBe('Lira');
    expect(result.current.items[0]?.interval).toBe('Visible de 07:03 a 07:10');
    await act(() => jest.advanceTimersByTime(6 * 60_000));
    expect(result.current.items).toHaveLength(0);
  } finally {
    jest.useRealTimers();
  }
});

test('mostra la nit següent si falla la consulta de la nit anterior', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-16T09:00:00Z'));
  jest
    .mocked(useConstellationsQuery)
    .mockImplementation(
      (_place, _language, night) =>
        (night === '2026-12-15'
          ? { isPending: false, isError: true, error: new Error('Error') }
          : { isPending: false, isError: false, data: { foscor: {}, items: [] } }) as ReturnType<
          typeof useConstellationsQuery
        >,
    );
  try {
    const { result } = await renderHook(() => useConstellationsViewModel());
    expect(result.current.status).toBe('ready');
    expect(result.current.items).toEqual([]);
  } finally {
    jest.useRealTimers();
  }
});
