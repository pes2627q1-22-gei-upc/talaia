import type { Alerta } from '@talaia/shared';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { getCurrentPlace, placeName } from '@/features/explore/locationRepository';
import { camera } from '@/features/map/useMapViewModel';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';
import type { PushRegistrationState } from '@/features/notifications/usePushRegistration';
import { fetchRecommendations } from '@/features/recommendations/recommendationsRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { alertsRepository } from '../alertsRepository';
import { useNewAlertViewModel } from '../useNewAlertViewModel';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/notifications/PushRegistrationProvider', () => ({
  usePushPermission: jest.fn(),
}));
jest.mock('@/features/explore/locationRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const { CURRENT_PLACE_KEY } = jest.requireActual('@/features/explore/locationKeys');
  const getCurrentPlace = jest.fn();
  return {
    getCurrentPlace,
    placeName: jest.fn(),
    useCurrentPlaceQuery: () =>
      useQuery({ queryKey: CURRENT_PLACE_KEY, queryFn: getCurrentPlace, retry: false }),
  };
});
jest.mock('@/features/recommendations/recommendationsRepository', () => {
  const { skipToken, useQuery } = jest.requireActual('@tanstack/react-query');
  const fetchRecommendations = jest.fn();
  return {
    fetchRecommendations,
    useRecommendationsQuery: (query: unknown) =>
      useQuery({
        queryKey: ['recommendations', query],
        queryFn: query ? () => fetchRecommendations(query) : skipToken,
        retry: false,
      }),
  };
});
jest.mock('../alertsRepository', () => ({
  ...jest.requireActual('../alertsRepository'),
  alertsRepository: { create: jest.fn(), list: jest.fn(), update: jest.fn() },
}));

const back = jest.fn();
jest.mocked(useRouter).mockReturnValue({ back } as unknown as ReturnType<typeof useRouter>);
const mockedPlace = jest.mocked(getCurrentPlace);
const mockedName = jest.mocked(placeName);
const mockedCreate = jest.mocked(alertsRepository.create);
const mockedUpdate = jest.mocked(alertsRepository.update);
const requestPermission = jest.fn();
const withPermission = (permission: PushRegistrationState['permission']) =>
  jest.mocked(usePushPermission).mockReturnValue({
    permission,
    registered: permission === 'granted',
    requestPermission,
  });
const mockedReach = jest.mocked(fetchRecommendations);
/** El rànquing de `/recomanacions`: només el que en llegeix el full (HU48). */
type RankedPoint = { nom: string; millorHora: { valor: number } | null; distanciaKm?: number };
function ranking(...punts: RankedPoint[]) {
  // Per defecte, a prop: dins del radi de qualsevol alerta.
  return {
    punts: punts.map((punt) => ({ distanciaKm: 10, ...punt })),
  } as unknown as Awaited<ReturnType<typeof fetchRecommendations>>;
}
const BARCELONA = {
  status: 'ready',
  place: { name: 'Barcelona', lat: 41.387412, lon: 2.168569 },
} as const;

type ViewModel = ReturnType<typeof useNewAlertViewModel>;
/** El buit `field` de la frase. */
function chip(vm: ViewModel, field: string) {
  const part = vm.sentence.find((item) => item.kind === 'chip' && item.field === field);
  if (part?.kind !== 'chip') throw new Error(`no hi ha el buit ${field}`);
  return part;
}

function renderViewModel() {
  return renderHook(() => useNewAlertViewModel(), { wrapper: createQueryWrapper() });
}

async function readyViewModel() {
  mockedPlace.mockResolvedValue(BARCELONA);
  const rendered = await renderViewModel();
  await waitFor(() => expect(rendered.result.current.cta.disabled).toBe(false));
  return rendered;
}

describe('useNewAlertViewModel', () => {
  beforeEach(async () => {
    back.mockReset();
    mockedPlace.mockReset();
    mockedName.mockReset();
    mockedCreate.mockReset();
    mockedUpdate.mockReset();
    mockedReach.mockReset();
    requestPermission.mockReset();
    withPermission('granted');
    await i18n.changeLanguage('ca');
  });

  it('arrenca com el 21A: una frase amb cel estrellat, 75 o més, 60 km i la meva ubicació', async () => {
    mockedPlace.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    const vm = result.current;

    expect(vm.title).toBe('Nova alerta');
    expect(vm.intro).toBe('Completa la frase. Toca cada part per canviar-la.');
    expect(vm.sentence.map((part) => part.text)).toEqual([
      "Avisa'm de",
      'cel estrellat',
      "quan l'índex sigui de",
      '75 o més',
      ', a menys de',
      '60 km',
      'de',
      // Mentre busca on ets, el buit ho diu.
      'Buscant on ets…',
      '.',
    ]);
    expect(vm.goalSheet.goals.find((goal) => goal.selected)?.id).toBe('cel_estrellat');
    expect(vm.placeSheet.modes.options).toEqual(['La meva ubicació', 'Una zona concreta']);
    expect(vm.placeSheet.modes.selectedIndex).toBe(0);
    expect(vm.placeSheet.current.state).toBe('loading');
    expect(vm.indexSheet).toMatchObject({ label: '75, cel ras', color: 'ras' });
    expect(vm.notifyOptions.map((option) => [option.label, option.hint, option.selected])).toEqual([
      ['A una hora concreta', 'Cada nit a les 18:00', true],
      ["En arribar a l'índex", "Quan l'índex arribi a 75", false],
    ]);
    expect(vm.notifyHour?.label).toBe("Avisa'm a les 18:00");
    expect(vm.notifyHour?.note).toMatch(/aquella nit no t'avisem/);
    expect(vm.sample).toEqual({
      title: 'Així et sortirà',
      app: 'Talaia',
      now: 'ara',
      heading: 'Bona nit per observar a un punt a menys de 60 km',
      body: 'Índex de visibilitat 75 a les 23:00. Toca per veure el punt.',
    });
    expect(vm.cta).toMatchObject({ label: "Crea l'alerta", disabled: true });
    expect(vm.error).toBeNull();
  });

  it('amb la ubicació, el darrer buit és «la meva ubicació»', async () => {
    const { result } = await readyViewModel();
    expect(chip(result.current, 'place').text).toBe('la meva ubicació');
  });

  it('cada buit obre el seu full i l’ajuda explica el que s’ha tocat', async () => {
    const { result } = await readyViewModel();
    // De primer, l'índex: el que menys s'entén.
    expect(chip(result.current, 'index').selected).toBe(true);
    expect(result.current.help.text).toBe(
      '70 o més és cel ras: les estrelles es veuen bé. De 40 a 69 és justet, i per sota de 40, tapat.',
    );
    expect(chip(result.current, 'index').accessibilityLabel).toBe('Índex mínim: 75 o més');

    await act(() => chip(result.current, 'distance').onPress());
    expect(result.current.distanceSheet.visible).toBe(true);
    expect(chip(result.current, 'distance').selected).toBe(true);
    expect(chip(result.current, 'index').selected).toBe(false);
    expect(result.current.help.text).toBe("Comptat des d'on surts.");
    await act(() => result.current.distanceSheet.onChange(120));
    expect(chip(result.current, 'distance').text).toBe('120 km');
    expect(result.current.sample.heading).toMatch(/a menys de 120 km$/);
    await act(() => result.current.distanceSheet.onClose());
    expect(result.current.distanceSheet.visible).toBe(false);
    // L'ajuda es queda amb l'últim buit tocat.
    expect(result.current.help.text).toBe("Comptat des d'on surts.");

    await act(() => chip(result.current, 'goal').onPress());
    expect(result.current.goalSheet.visible).toBe(true);
    // Triar un fenomen omple el buit i tanca el full.
    await act(() =>
      result.current.goalSheet.goals.find((goal) => goal.id === 'pluja_estels')?.onPress(),
    );
    expect(result.current.goalSheet.visible).toBe(false);
    expect(chip(result.current, 'goal').text).toBe("pluja d'estels");

    await act(() => chip(result.current, 'place').onPress());
    expect(result.current.placeSheet.visible).toBe(true);
    expect(result.current.help.text).toMatch(/^D'on surts/);
  });

  it('el paràmetre objectiu de la ruta omple el primer buit, si es pot triar', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderHook(() => useNewAlertViewModel(undefined, 'pluja_estels'), {
      wrapper: createQueryWrapper(),
    });
    expect(chip(result.current, 'goal').text).toBe("pluja d'estels");
    const soon = await renderHook(() => useNewAlertViewModel(undefined, 'posta_sol'), {
      wrapper: createQueryWrapper(),
    });
    expect(chip(soon.result.current, 'goal').text).toBe('cel estrellat');
  });

  it('el valor de l’índex porta el nom i el color de la franja', async () => {
    const { result } = await readyViewModel();
    await act(() => result.current.indexSheet.onChange(40));
    expect(result.current.indexSheet).toMatchObject({ label: '40, justet', color: 'jus' });
    await act(() => result.current.indexSheet.onChange(35));
    expect(result.current.indexSheet).toMatchObject({ label: '35, tapat', color: 'tap' });
  });

  it('no deixa triar els fenòmens que encara no tenen índex', async () => {
    const { result } = await readyViewModel();
    const posta = result.current.goalSheet.goals.find((goal) => goal.id === 'posta_sol');
    expect(posta).toMatchObject({ disabled: true, badge: 'Aviat' });
    await act(() => posta?.onPress());
    expect(result.current.goalSheet.goals.find((goal) => goal.selected)?.id).toBe('cel_estrellat');
  });

  it('crea l’alerta amb la distància en km i els avisos, i diu quants punts ja hi arriben', async () => {
    mockedCreate.mockResolvedValue({} as never);
    mockedReach.mockResolvedValue(
      ranking(
        { nom: 'Montsec', millorHora: { valor: 92 } },
        { nom: 'Cadí', millorHora: { valor: 85 } },
        { nom: 'Garraf', millorHora: { valor: 60 } },
      ),
    );
    const { result } = await readyViewModel();

    await act(() =>
      result.current.goalSheet.goals.find((goal) => goal.id === 'via_lactia')?.onPress(),
    );
    await act(() => result.current.distanceSheet.onChange(185));
    await act(() => result.current.indexSheet.onChange(85));
    await act(() => result.current.hourSheet.onChange(21));
    expect(result.current.notifyOptions[0]?.hint).toBe('Cada nit a les 21:00');
    await act(() => result.current.cta.onPress());

    // No torna a la llista fins que es tanca el full.
    await waitFor(() =>
      expect(result.current.reachSheet.message).toBe(
        'Ara mateix 2 punts ja hi arriben. El millor: Montsec, amb índex 92.',
      ),
    );
    expect(result.current.reachSheet).toMatchObject({
      visible: true,
      title: 'Alerta creada',
      note: 'Ho comprovem cada hora.',
    });
    expect(result.current.cta.disabled).toBe(true);
    // Les mateixes condicions que l'alerta; la nit la tria l'API. Els 185 km desats, en minuts
    // (185 × 1,3 = 240,5 → 241) i un de més: el radi de l'API sempre els cobreix.
    expect(mockedReach).toHaveBeenCalledWith({
      objectiu: 'via_lactia',
      origen: { lat: 41.387, lon: 2.169 },
      tempsMaxim: 242,
      limit: 100,
    });
    expect(back).not.toHaveBeenCalled();
    await act(() => result.current.reachSheet.onClose());
    expect(back).toHaveBeenCalledTimes(1);
    expect(mockedCreate.mock.calls[0]?.[0]).toEqual({
      objectiu: 'via_lactia',
      origen: { lat: 41.387, lon: 2.169 },
      distanciaMaxKm: 185,
      indexMinim: 85,
      avisaEnArribar: false,
      horaAvis: 21,
    });
  });

  describe('permís de notificacions (TG-152)', () => {
    it('si encara no s’ha demanat, el demana en crear l’alerta', async () => {
      withPermission('undetermined');
      mockedCreate.mockResolvedValue({} as never);
      const { result } = await readyViewModel();
      expect(requestPermission).not.toHaveBeenCalled();

      await act(() => result.current.cta.onPress());

      // Desada: surt el full de HU48.
      await waitFor(() => expect(result.current.reachSheet.visible).toBe(true));
      expect(requestPermission).toHaveBeenCalledTimes(1);
    });

    it.each(['granted', 'denied', 'unavailable'] as const)(
      'amb el permís %s, no el torna a demanar',
      async (permission) => {
        withPermission(permission);
        mockedCreate.mockResolvedValue({} as never);
        const { result } = await readyViewModel();

        await act(() => result.current.cta.onPress());

        // Desada: surt el full de HU48.
        await waitFor(() => expect(result.current.reachSheet.visible).toBe(true));
        expect(requestPermission).not.toHaveBeenCalled();
      },
    );

    it('si crear falla, no el demana', async () => {
      withPermission('undetermined');
      mockedCreate.mockRejectedValue(new Error('network'));
      const { result } = await readyViewModel();

      await act(() => result.current.cta.onPress());

      await waitFor(() => expect(result.current.error).not.toBeNull());
      expect(requestPermission).not.toHaveBeenCalled();
    });
  });

  it('en arribar a l’índex: un sol tipus, sense hora, i l’avís diu l’índex triat', async () => {
    mockedCreate.mockResolvedValue({} as never);
    const { result } = await readyViewModel();

    await act(() => result.current.notifyOptions[1]?.onPress());
    expect(result.current.notifyOptions.map((option) => option.selected)).toEqual([false, true]);
    expect(result.current.notifyHour).toBeNull();
    // Tornar a prémer el triat no el treu: sempre n'hi ha un.
    await act(() => result.current.notifyOptions[1]?.onPress());
    expect(result.current.notifyOptions.map((option) => option.selected)).toEqual([false, true]);
    await act(() => result.current.indexSheet.onChange(90));
    expect(result.current.notifyOptions[1]?.hint).toBe("Quan l'índex arribi a 90");

    await act(() => result.current.cta.onPress());
    await waitFor(() => expect(mockedCreate).toHaveBeenCalledTimes(1));
    expect(mockedCreate.mock.calls[0]?.[0]).toMatchObject({
      avisaEnArribar: true,
      horaAvis: null,
    });
  });

  it('una zona concreta: obre el mapa, en pren el centre i el nom, i hi crea l’alerta', async () => {
    mockedName.mockResolvedValue('Berga');
    mockedCreate.mockResolvedValue({} as never);
    const { result } = await readyViewModel();

    await act(() => result.current.placeSheet.modes.onChange(1));
    expect(result.current.placeSheet.visible).toBe(true);
    // El mapa comença on és l'usuari.
    expect(result.current.placeSheet.center).toEqual({ lat: 41.387412, lon: 2.168569 });
    expect(result.current.cta.disabled).toBe(true);

    await act(() => result.current.placeSheet.onCenterChange({ lat: 42.1034, lon: 1.8456 }));
    await act(() => result.current.placeSheet.confirm.onPress());
    await waitFor(() => expect(result.current.placeSheet.visible).toBe(false));
    expect(mockedName).toHaveBeenCalledWith(42.1034, 1.8456);
    expect(chip(result.current, 'place').text).toBe('Berga');

    await act(() => result.current.cta.onPress());
    await waitFor(() => expect(mockedCreate).toHaveBeenCalledTimes(1));
    expect(mockedCreate.mock.calls[0]?.[0].origen).toEqual({ lat: 42.103, lon: 1.846 });
  });

  it('moure el mapa, tancar-lo sense triar i reobrir-lo desa el centre que es veu', async () => {
    mockedName.mockResolvedValue('Barcelona');
    const { result } = await readyViewModel();
    await act(() => result.current.placeSheet.modes.onChange(1));
    await act(() => result.current.placeSheet.onCenterChange({ lat: 42.1034, lon: 1.8456 }));
    await act(() => result.current.placeSheet.onClose());

    await act(() => chip(result.current, 'place').onPress());
    expect(result.current.placeSheet.center).toEqual({ lat: 41.387412, lon: 2.168569 });
    await act(() => result.current.placeSheet.confirm.onPress());
    await waitFor(() => expect(result.current.placeSheet.visible).toBe(false));
    expect(mockedName).toHaveBeenCalledWith(41.387412, 2.168569);
  });

  it('si la ubicació arriba amb el mapa obert, confirmar sense moure’l desa el centre que es veu', async () => {
    let locate: (value: typeof BARCELONA) => void = () => undefined;
    mockedPlace.mockReturnValue(new Promise((resolve) => (locate = resolve)));
    mockedName.mockResolvedValue('');
    const { result } = await renderViewModel();
    await act(() => result.current.placeSheet.modes.onChange(1));
    const shown = { lat: camera.center[1], lon: camera.center[0] };
    expect(result.current.placeSheet.center).toEqual(shown);

    await act(async () => locate(BARCELONA));
    await waitFor(() => expect(result.current.placeSheet.zoom).toBe(10));
    await act(() => result.current.placeSheet.confirm.onPress());
    await waitFor(() => expect(result.current.placeSheet.visible).toBe(false));
    expect(mockedName).toHaveBeenCalledWith(shown.lat, shown.lon);
  });

  it('el nom d’una zona confirmada i tancada no desa res ni tanca el mapa reobert', async () => {
    let name: (value: string) => void = () => undefined;
    mockedName.mockReturnValueOnce(new Promise((resolve) => (name = resolve)));
    const { result } = await readyViewModel();
    await act(() => result.current.placeSheet.modes.onChange(1));
    await act(() => result.current.placeSheet.onCenterChange({ lat: 42.1034, lon: 1.8456 }));
    await act(() => result.current.placeSheet.confirm.onPress());
    await act(() => result.current.placeSheet.onClose());
    await act(() => chip(result.current, 'place').onPress());

    await act(async () => name('Berga'));
    expect(result.current.placeSheet.visible).toBe(true);
    expect(result.current.placeSheet.confirm.disabled).toBe(false);
    expect(chip(result.current, 'place').text).toBe('tria un lloc');
  });

  it('si es tanca el mapa sense triar, no hi ha zona i no es pot crear', async () => {
    const { result } = await readyViewModel();
    await act(() => result.current.placeSheet.modes.onChange(1));
    await act(() => result.current.placeSheet.onClose());
    expect(chip(result.current, 'place').text).toBe('tria un lloc');
    expect(result.current.cta.disabled).toBe(true);

    await act(() => result.current.placeSheet.modes.onChange(0));
    expect(result.current.cta.disabled).toBe(false);
  });

  it('mentre desa, el botó diu «Creant…» i no es pot tornar a prémer', async () => {
    mockedCreate.mockReturnValue(new Promise(() => undefined));
    const { result } = await readyViewModel();

    await act(() => result.current.cta.onPress());
    await waitFor(() => expect(result.current.cta.label).toBe("Creant l'alerta…"));
    expect(result.current.cta.disabled).toBe(true);
    await act(() => result.current.cta.onPress());
    expect(mockedCreate).toHaveBeenCalledTimes(1);
  });

  it('si ja té el màxim d’alertes, ho diu i es queda a la pantalla', async () => {
    mockedCreate.mockRejectedValue(new ApiError(409, 'alert_limit_reached', 'Massa alertes'));
    const { result } = await readyViewModel();

    await act(() => result.current.cta.onPress());
    await waitFor(() => expect(result.current.error).toMatch(/màxim d'alertes/));
    expect(back).not.toHaveBeenCalled();
    expect(result.current.cta.disabled).toBe(false);
  });

  it.each([
    [
      'un sol punt',
      ranking({ nom: 'Cadí', millorHora: { valor: 75 } }),
      'Ara mateix 1 punt ja hi arriba: Cadí, amb índex 75.',
    ],
    [
      'cap punt hi arriba',
      ranking({ nom: 'Garraf', millorHora: { valor: 74 } }, { nom: 'Cadí', millorHora: null }),
      "Ara mateix encara cap punt hi arriba. T'avisarem quan n'hi hagi.",
    ],
    [
      'cap punt té previsió',
      ranking({ nom: 'Cadí', millorHora: null }),
      "Encara no hi ha previsió per a aquesta nit. T'avisarem quan n'hi hagi.",
    ],
    [
      'cap punt dins del radi',
      ranking(),
      "No hi ha cap punt d'observació dins d'aquesta distància. Prova d'allargar-la perquè l'alerta pugui avisar.",
    ],
    [
      'un punt al límit del radi (60 km) i un de just a fora',
      ranking(
        { nom: 'Cadí', millorHora: { valor: 95 }, distanciaKm: 60.1 },
        { nom: 'Prades', millorHora: { valor: 80 }, distanciaKm: 60 },
      ),
      'Ara mateix 1 punt ja hi arriba: Prades, amb índex 80.',
    ],
    [
      'només punts més enllà del radi',
      ranking({ nom: 'Cadí', millorHora: { valor: 95 }, distanciaKm: 60.1 }),
      "No hi ha cap punt d'observació dins d'aquesta distància. Prova d'allargar-la perquè l'alerta pugui avisar.",
    ],
  ])('en crear-la, el full ho diu quan hi ha %s', async (_case, response, message) => {
    mockedCreate.mockResolvedValue({} as never);
    mockedReach.mockResolvedValue(response);
    const { result } = await readyViewModel();
    await act(() => result.current.cta.onPress());
    await waitFor(() => expect(result.current.reachSheet.message).toBe(message));
  });

  it('si no es pot mirar, el full diu que l’alerta està desada igualment', async () => {
    mockedCreate.mockResolvedValue({} as never);
    let fail: (error: Error) => void = () => undefined;
    mockedReach.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));
    const { result } = await readyViewModel();
    await act(() => result.current.cta.onPress());

    // Mentre es consulta, sense missatge: la vista hi posa un esquelet.
    await waitFor(() => expect(result.current.reachSheet.visible).toBe(true));
    expect(result.current.reachSheet.message).toBeNull();
    await act(() => fail(new Error('network')));
    await waitFor(() =>
      expect(result.current.reachSheet.message).toBe(
        "No hem pogut mirar si ja es compleix, però l'alerta està desada.",
      ),
    );
  });

  it('qualsevol altre error demana tornar-ho a provar', async () => {
    mockedCreate.mockRejectedValue(new Error('network'));
    const { result } = await readyViewModel();

    await act(() => result.current.cta.onPress());
    await waitFor(() =>
      expect(result.current.error).toBe("No hem pogut crear l'alerta. Torna-ho a provar."),
    );
  });

  it('sense ubicació no es pot crear', async () => {
    mockedPlace.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.placeSheet.current.state).toBe('denied'));
    expect(result.current.cta.disabled).toBe(true);
    await act(() => result.current.cta.onPress());
    expect(mockedCreate).not.toHaveBeenCalled();
  });

  describe('editar una alerta (HU18)', () => {
    const SAVED: Alerta = {
      id: 'a1',
      objectiu: 'pluja_estels',
      origen: { lat: 42.1, lon: 1.845 },
      distanciaMaxKm: 115,
      indexMinim: 60,
      avisaEnArribar: true,
      horaAvis: null,
      activa: true,
      dataCreacio: '2026-11-12T19:00:00Z',
      dataActualitzacio: '2026-11-12T19:00:00Z',
    };

    async function editViewModel(saved = SAVED) {
      mockedPlace.mockResolvedValue(BARCELONA);
      mockedName.mockResolvedValue('Berga');
      const rendered = await renderHook(() => useNewAlertViewModel(saved), {
        wrapper: createQueryWrapper(),
      });
      await waitFor(() => expect(chip(rendered.result.current, 'place').text).toBe('Berga'));
      return rendered;
    }

    it('una alerta desactivada no avisa: en desar-la, torna sense el full', async () => {
      mockedUpdate.mockResolvedValue({} as never);
      const { result } = await editViewModel({ ...SAVED, activa: false });
      await act(() => result.current.indexSheet.onChange(80));
      await act(() => result.current.cta.onPress());

      await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
      expect(result.current.reachSheet.visible).toBe(false);
      expect(mockedReach).not.toHaveBeenCalled();
    });

    it('arrenca amb els valors desats i l’origen com a zona amb el seu nom', async () => {
      const { result } = await editViewModel();
      const vm = result.current;

      expect(vm.title).toBe("Edita l'alerta");
      expect(vm.goalSheet.goals.find((goal) => goal.selected)?.id).toBe('pluja_estels');
      expect(vm.placeSheet.modes.selectedIndex).toBe(1);
      expect(mockedName).toHaveBeenCalledWith(42.1, 1.845);
      expect(vm.placeSheet.center).toEqual({ lat: 42.1, lon: 1.845 });
      expect(chip(vm, 'distance').text).toBe('115 km');
      expect(chip(vm, 'goal').text).toBe("pluja d'estels");
      expect(chip(vm, 'index').text).toBe('60 o més');
      expect(vm.indexSheet.label).toBe('60, justet');
      expect(vm.notifyOptions.map((option) => option.selected)).toEqual([false, true]);
      expect(vm.notifyHour).toBeNull();
      // Sense cap canvi no hi ha res a desar.
      expect(vm.cta).toMatchObject({ label: 'Desa els canvis', disabled: true });
    });

    it('desa només el que canvia amb PATCH, invalida la llista, diu si ja es compleix i torna enrere', async () => {
      const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
      mockedUpdate.mockResolvedValue({} as never);
      mockedReach.mockResolvedValue(ranking({ nom: 'Cadí', millorHora: { valor: 79 } }));
      const { result } = await editViewModel();

      await act(() =>
        result.current.goalSheet.goals.find((goal) => goal.id === 'via_lactia')?.onPress(),
      );
      await act(() => result.current.indexSheet.onChange(80));
      expect(result.current.cta.disabled).toBe(false);
      await act(() => result.current.cta.onPress());

      // L'alerta és activa: el full ho comprova amb les condicions noves (HU48).
      await waitFor(() =>
        expect(result.current.reachSheet.message).toBe(
          "Ara mateix encara cap punt hi arriba. T'avisarem quan n'hi hagi.",
        ),
      );
      expect(result.current.reachSheet.title).toBe('Alerta desada');
      expect(mockedReach).toHaveBeenCalledWith({
        objectiu: 'via_lactia',
        origen: { lat: 42.1, lon: 1.845 },
        tempsMaxim: 151,
        limit: 100,
      });
      expect(back).not.toHaveBeenCalled();
      await act(() => result.current.reachSheet.onClose());
      expect(back).toHaveBeenCalledTimes(1);
      expect(mockedCreate).not.toHaveBeenCalled();
      expect(mockedUpdate).toHaveBeenCalledWith('a1', { objectiu: 'via_lactia', indexMinim: 80 });
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['alertes'] });
      invalidate.mockRestore();
    });

    it('en desar una alerta editada, no demana el permís', async () => {
      withPermission('undetermined');
      mockedUpdate.mockResolvedValue({} as never);
      const { result } = await editViewModel();

      await act(() => result.current.indexSheet.onChange(80));
      await act(() => result.current.cta.onPress());

      // Desada: surt el full de HU48.
      await waitFor(() => expect(result.current.reachSheet.visible).toBe(true));
      expect(requestPermission).not.toHaveBeenCalled();
    });

    it('canviar a la meva ubicació i a una hora també es desa', async () => {
      mockedUpdate.mockResolvedValue({} as never);
      const { result } = await editViewModel();

      await act(() => result.current.placeSheet.modes.onChange(0));
      await act(() => result.current.notifyOptions[0]?.onPress());
      await act(() => result.current.distanceSheet.onChange(185));
      await act(() => result.current.cta.onPress());

      await waitFor(() => expect(mockedUpdate).toHaveBeenCalledTimes(1));
      expect(mockedUpdate).toHaveBeenCalledWith('a1', {
        origen: { lat: 41.387, lon: 2.169 },
        distanciaMaxKm: 185,
        avisaEnArribar: false,
        horaAvis: 18,
      });
    });

    it('una alerta d’abans amb tots dos avisos surt com «en arribar» i no es toca si no es canvia', async () => {
      mockedUpdate.mockResolvedValue({} as never);
      mockedPlace.mockResolvedValue(BARCELONA);
      mockedName.mockResolvedValue('Berga');
      const { result } = await renderHook(
        () => useNewAlertViewModel({ ...SAVED, avisaEnArribar: true, horaAvis: 21 }),
        { wrapper: createQueryWrapper() },
      );
      await waitFor(() => expect(chip(result.current, 'place').text).toBe('Berga'));
      expect(result.current.notifyOptions.map((option) => option.selected)).toEqual([false, true]);
      expect(result.current.cta.disabled).toBe(true);

      await act(() => result.current.indexSheet.onChange(80));
      await act(() => result.current.cta.onPress());
      await waitFor(() => expect(mockedUpdate).toHaveBeenCalledWith('a1', { indexMinim: 80 }));
    });

    it('tornar al valor desat deixa el botó desactivat', async () => {
      const { result } = await editViewModel();
      await act(() => result.current.indexSheet.onChange(80));
      expect(result.current.cta.disabled).toBe(false);
      await act(() => result.current.indexSheet.onChange(60));
      expect(result.current.cta.disabled).toBe(true);
    });

    it('si el PATCH falla, ho diu i es queda a la pantalla', async () => {
      mockedUpdate.mockRejectedValue(new Error('network'));
      const { result } = await editViewModel();

      await act(() => result.current.indexSheet.onChange(80));
      await act(() => result.current.cta.onPress());

      await waitFor(() =>
        expect(result.current.error).toBe('No hem pogut desar els canvis. Torna-ho a provar.'),
      );
      expect(back).not.toHaveBeenCalled();
    });
  });
});
