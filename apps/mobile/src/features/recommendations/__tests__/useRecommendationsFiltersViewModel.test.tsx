import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { getCurrentPlace } from '../../explore/locationRepository';
import { useRecommendationsFiltersViewModel } from '../useRecommendationsFiltersViewModel';

const mockParams = {
  objectiu: 'pluja_estels',
  lat: '41.387',
  lon: '2.169',
  data: '2099-12-13',
  desDe: '23',
  finsA: '4',
  tempsMaxim: '90',
};
jest.mock('expo-router', () => ({
  router: { setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../explore/locationRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const { CURRENT_PLACE_KEY } = jest.requireActual('../../explore/locationKeys');
  const getCurrentPlace = jest.fn();
  return {
    getCurrentPlace,
    useCurrentPlaceQuery: () =>
      useQuery({ queryKey: CURRENT_PLACE_KEY, queryFn: getCurrentPlace, retry: false }),
  };
});

function renderViewModel() {
  return renderHook(() => useRecommendationsFiltersViewModel(), {
    wrapper: createQueryWrapper(),
  });
}

describe('useRecommendationsFiltersViewModel (TG-316, pantalla 07B)', () => {
  beforeEach(async () => {
    jest.mocked(router.setParams).mockClear();
    await i18n.changeLanguage('ca');
  });

  it('obre «Ajusta la cerca» amb els valors de la ruta', async () => {
    jest.mocked(getCurrentPlace).mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    expect(result.current.label).toBe('Ajusta la cerca');
    await act(async () => result.current.onPress());
    const { sheet } = result.current.adjust;
    expect(sheet.visible).toBe(true);
    // Sempre tres: aquesta nit, demà i, al lloc d'«Un altre dia», la data de la ruta, triada.
    expect(sheet.night.options).toHaveLength(3);
    expect(sheet.night.options[2]).toMatch(/^(dg|dl|dt|dc|dj|dv|ds)\. 13 des\.$/);
    expect(sheet.night.selectedIndex).toBe(2);
    expect(sheet.hours.label).toBe('De 23:00 a 04:00');
    expect(sheet.travel.label).toBe('1 h 30 min en cotxe');
  });

  it('canviar un valor i «Mostra els resultats» actualitza la ruta', async () => {
    jest.mocked(getCurrentPlace).mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    await act(async () => result.current.onPress());
    await act(async () => result.current.adjust.sheet.travel.onChange(180));
    await act(async () => result.current.adjust.sheet.cta.onPress());
    // Sense ubicació, l'origen es queda el de la cerca: la ruta no en canvia.
    expect(router.setParams).toHaveBeenCalledWith({
      data: '2099-12-13',
      desDe: '23',
      finsA: '4',
      tempsMaxim: '180',
    });
    expect(result.current.adjust.sheet.visible).toBe(false);
  });

  it('«Restableix» torna als valors de sempre; amb la ubicació, l’origen és on ets', async () => {
    jest
      .mocked(getCurrentPlace)
      .mockResolvedValue({ status: 'ready', place: { name: 'Girona', lat: 41.98, lon: 2.82 } });
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.adjust.sheet.origin.state).toBe('ready'));
    await act(async () => result.current.onPress());
    await act(async () => result.current.adjust.sheet.reset.onPress());
    expect(result.current.adjust.sheet.hours.label).toBe('Tota la nit');
    await act(async () => result.current.adjust.sheet.cta.onPress());
    expect(router.setParams).toHaveBeenCalledWith(
      expect.objectContaining({
        desDe: '22',
        finsA: '6',
        tempsMaxim: '150',
        lat: '41.98',
        lon: '2.82',
        lloc: 'Girona',
      }),
    );
  });
});
