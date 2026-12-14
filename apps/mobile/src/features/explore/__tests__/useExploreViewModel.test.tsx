import type { Esdeveniment, Favorit, ParametresRecomanacions, Recomanacio } from '@talaia/shared';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';

import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { addDays, nightOf } from '../exploreModel';
import type { Interest } from '../exploreModel';
import { getCurrentPlace } from '../locationRepository';
import { useExploreViewModel } from '../useExploreViewModel';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('../locationRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const { CURRENT_PLACE_KEY } = jest.requireActual('../locationKeys');
  const getCurrentPlace = jest.fn();
  return {
    getCurrentPlace,
    askForLocation: (refetch: () => Promise<unknown>) => refetch(),
    useCurrentPlaceQuery: () =>
      useQuery({ queryKey: CURRENT_PLACE_KEY, queryFn: getCurrentPlace, retry: false }),
  };
});

type QueryState = {
  data?: unknown;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: jest.Mock;
};
const loading = (): QueryState => ({
  isPending: true,
  isError: false,
  isFetching: true,
  refetch: jest.fn(),
});
const ready = (data: unknown): QueryState => ({
  data,
  isPending: false,
  isError: false,
  isFetching: false,
  refetch: jest.fn(),
});

let mockRecommendations: QueryState = loading();
const mockRecommendationQueries: (ParametresRecomanacions | null)[] = [];
jest.mock('../../recommendations/recommendationsRepository', () => ({
  useRecommendationsQuery: (query: ParametresRecomanacions | null) => {
    mockRecommendationQueries.push(query);
    return mockRecommendations;
  },
}));
let mockEvents: QueryState = ready({ data: [] });
jest.mock('../../calendar/calendarRepository', () => ({
  useUpcomingEventsQuery: () => mockEvents,
}));
let mockInterests: Interest[] = [];
jest.mock('../interestsRepository', () => ({
  useInterestsQuery: () => ({ data: mockInterests }),
}));
let mockFavorites: Favorit[] = [];
jest.mock('../../point/favoritesRepository', () => ({
  useFavoritesQuery: () => ({ data: mockFavorites }),
}));
jest.mock('../../auth/useAuthViewModel', () => ({
  useAuthViewModel: () => ({ user: { id: 'u1' } }),
}));

const push = jest.fn();
jest.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);
const mockedPlace = jest.mocked(getCurrentPlace);
const BARCELONA = {
  status: 'ready',
  place: { name: 'Barcelona', lat: 41.387412, lon: 2.168569 },
} as const;

const MONTSEC = {
  id: 'montsec',
  nom: 'Serra del Montsec',
  municipi: 'Àger',
  lat: 42.05,
  lon: 0.73,
  distanciaKm: 140,
  tempsEstimat: 135,
  millorHora: { hora: '2026-12-08T00:00:00Z', valor: 87, franja: 'ras' },
  mitjana: 80,
  horesAmbIndex: 8,
} as unknown as Recomanacio;

const event = (id: string, tipus: string, days: number) => {
  const maxim = `${addDays(nightOf(new Date()), days)}T21:00:00Z`;
  return {
    id,
    tipus,
    nom: id,
    inici: maxim,
    maxim,
    fi: '2099-01-01T00:00:00Z',
  } as unknown as Esdeveniment;
};

function renderViewModel() {
  return renderHook(() => useExploreViewModel(), { wrapper: createQueryWrapper() });
}

describe('useExploreViewModel (TG-316)', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    push.mockReset();
    mockedPlace.mockReset();
    mockRecommendations = loading();
    mockRecommendationQueries.length = 0;
    mockEvents = ready({ data: [] });
    mockInterests = [];
    mockFavorites = [];
    await i18n.changeLanguage('ca');
  });

  it('capçalera: «Explora», la pregunta, la nit i les alertes', async () => {
    mockedPlace.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    expect(result.current.title).toBe('Explora');
    expect(result.current.subtitle).toBe('On i quan mirar el cel');
    expect(result.current.ask.label).toBe('Què vols veure?');
    expect(result.current.ask.settings.summary).toBe('Aquesta nit · 2 h 30 min en cotxe');
    expect(result.current.ask.hint).toBe("Cel estrellat, Pluja d'estels, Via Làctia");
    expect(result.current.alerts.label).toBe('Alertes');
    await act(async () => result.current.alerts.onPress());
    expect(push).toHaveBeenCalledWith('/alertes');
  });

  it('mentre busca on ets, la targeta d’aquesta nit carrega', async () => {
    mockedPlace.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    expect(result.current.tonight.card.state).toBe('loading');
    expect(mockRecommendationQueries.at(-1)).toBeNull();
  });

  it('sense ubicació, «Digues d’on surts» obre «Ajusta la cerca»', async () => {
    mockedPlace.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.tonight.card.state).toBe('noOrigin'));
    const card = result.current.tonight.card;
    if (card.state !== 'noOrigin') throw new Error('state');
    expect(card.label).toBe("Digues d'on surts");
    await act(async () => card.onPress());
    expect(result.current.adjust.sheet.visible).toBe(true);
  });

  it('amb la ubicació, busca el cel estrellat d’aquesta nit amb els valors de sempre', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(mockRecommendationQueries.at(-1)).not.toBeNull());
    expect(mockRecommendationQueries.at(-1)).toEqual({
      objectiu: 'cel_estrellat',
      origen: { lat: 41.387, lon: 2.169 },
      data: nightOf(new Date()),
      desDe: 22,
      finsA: 6,
      tempsMaxim: 150,
    });
    expect(result.current.tonight.card.state).toBe('loading');
  });

  it('amb interessos, la targeta fa servir el primer que té rànquing', async () => {
    mockInterests = ['lluna', 'via_lactia'];
    mockedPlace.mockResolvedValue(BARCELONA);
    await renderViewModel();
    await waitFor(() =>
      expect(mockRecommendationQueries.at(-1)).toMatchObject({ objectiu: 'via_lactia' }),
    );
  });

  it('ensenya el millor punt i obre la fitxa amb la nit i la millor hora', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    mockRecommendations = ready({ data: '2026-12-07', punts: [MONTSEC] });
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.tonight.card.state).toBe('ready'));
    const card = result.current.tonight.card;
    if (card.state !== 'ready') throw new Error('state');
    expect(card).toMatchObject({
      name: 'Serra del Montsec',
      detail: 'Àger · 2 h 15 min en cotxe',
      index: MONTSEC.millorHora,
      bestMoment: 'Millor moment: 01:00',
      openLabel: 'Obre la fitxa',
    });
    await act(async () => card.onOpen());
    expect(push).toHaveBeenCalledWith({
      pathname: '/punt/[id]',
      params: {
        id: 'montsec',
        des: 'explora',
        data: '2026-12-07',
        inici: '2026-12-08T00:00:00Z',
        fi: '2026-12-08T01:00:00.000Z',
      },
    });
  });

  it('si falla, ho diu i es pot tornar a provar', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    const refetch = jest.fn();
    mockRecommendations = { isPending: false, isError: true, isFetching: false, refetch };
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.tonight.card.state).toBe('error'));
    const card = result.current.tonight.card;
    if (card.state !== 'error') throw new Error('state');
    expect(card.retryLabel).toBe('Torna-ho a provar');
    card.onRetry();
    expect(refetch).toHaveBeenCalled();
  });

  it('la setmana va primer amb els interessos i porta als resultats del fenomen', async () => {
    mockInterests = ['lluna'];
    mockEvents = ready({
      data: [event('geminides', 'pluja_estels', 2), event('lluna-nova', 'fase_llunar', 4)],
    });
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(mockRecommendationQueries.at(-1)).not.toBeNull());
    await waitFor(() =>
      expect(result.current.week.items.map((item) => item.id)).toEqual(['lluna-nova', 'geminides']),
    );
    const geminides = result.current.week.items[1]!;
    expect(geminides.detail).toMatch(/^Pluja d'estels · /);
    await act(async () => geminides.onPress());
    expect(push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: {
        esdevenimentId: 'geminides',
        eventName: 'geminides',
        eventWhen: geminides.when,
        lat: '41.387',
        lon: '2.169',
        lloc: 'Barcelona',
      },
    });
  });

  it('«Què vols veure?»: els objectius que funcionen, sense «Aviat», i els teus llocs', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    mockFavorites = ['a', 'b', 'c', 'd'].map(
      (id) => ({ id, nom: `Punt ${id}`, municipi: 'Prades' }) as unknown as Favorit,
    );
    const { result } = await renderViewModel();
    await act(async () => result.current.ask.onPress());
    const sheet = result.current.askSheet;
    expect(sheet.visible).toBe(true);
    expect(sheet.goals.map((goal) => goal.label)).toEqual([
      'Cel estrellat',
      "Pluja d'estels",
      'Posta de sol',
      'Sortida de sol',
      'Via Làctia',
    ]);
    expect(sheet.placesTitle).toBe('Els teus favorits');
    expect(sheet.places.map((place) => place.name)).toEqual(['Punt a', 'Punt b', 'Punt c']);
    await act(async () => sheet.places[0]!.onPress());
    expect(push).toHaveBeenCalledWith({
      pathname: '/punt/[id]',
      params: { id: 'a', des: 'explora' },
    });
  });

  it('amb un eclipsi al calendari, «Eclipsi» busca amb la seva finestra (TG-341)', async () => {
    mockEvents = ready({ data: [event('eclipsi-2027', 'eclipsi_solar', 30)] });
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(mockRecommendationQueries.at(-1)).not.toBeNull());
    await waitFor(() =>
      expect(result.current.askSheet.goals.map((goal) => goal.id)).toContain('eclipsi'),
    );
    const eclipse = result.current.askSheet.goals.at(-1)!;
    expect(eclipse.label).toBe('Eclipsi');
    await act(async () => eclipse.onPress());
    expect(push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: expect.objectContaining({
        esdevenimentId: 'eclipsi-2027',
        eventName: 'eclipsi-2027',
      }),
    });
  });

  it('«Constel·lacions» obre la llista sense cerca ni ubicació', async () => {
    mockedPlace.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const { result } = await renderViewModel();
    await act(async () => result.current.constellations.onPress());
    expect(push).toHaveBeenCalledWith('/constellacions');
  });

  it('sense ubicació, el full es queda obert i diu d’on surts en lloc de no fer res', async () => {
    mockedPlace.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.tonight.card.state).toBe('noOrigin'));
    await act(async () => result.current.ask.onPress());
    expect(result.current.askSheet.origin).toMatchObject({
      title: "Digues d'on surts",
      label: 'Activa la ubicació',
    });
    mockedPlace.mockResolvedValue(BARCELONA);
    await act(async () => result.current.askSheet.goals[0]!.onPress());
    // No ha tancat el full ni ha buscat: ha tornat a demanar la ubicació.
    expect(result.current.askSheet.visible).toBe(true);
    expect(push).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.askSheet.origin).toBeNull());
  });

  it('«Què vols veure?» ensenya com a molt tres fenòmens de la setmana', async () => {
    mockEvents = ready({
      data: [1, 2, 3, 4, 5].map((days) => event(`e${days}`, 'conjuncio', days)),
    });
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.week.items).toHaveLength(5));
    expect(result.current.askSheet.week.map((item) => item.id)).toEqual(['e1', 'e2', 'e3']);
  });

  it('un toc en un objectiu va directe als resultats amb els valors per defecte', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(mockRecommendationQueries.at(-1)).not.toBeNull());
    await act(async () => result.current.ask.onPress());
    await act(async () => result.current.askSheet.goals[1]!.onPress());
    expect(result.current.askSheet.visible).toBe(false);
    expect(push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: {
        objectiu: 'pluja_estels',
        lat: '41.387',
        lon: '2.169',
        data: nightOf(new Date()),
        desDe: '22',
        finsA: '6',
        tempsMaxim: '150',
        lloc: 'Barcelona',
      },
    });
  });

  it('el xip de la nit obre «Ajusta la cerca»; «Mostra els resultats» hi aplica els canvis', async () => {
    mockedPlace.mockResolvedValue(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.adjust.sheet.origin.state).toBe('ready'));
    await act(async () => result.current.ask.settings.onPress());
    expect(result.current.adjust.sheet.visible).toBe(true);
    await act(async () => result.current.adjust.sheet.night.onChange(1));
    await act(async () => result.current.adjust.sheet.travel.onChange(60));
    await act(async () => result.current.adjust.sheet.cta.onPress());

    const tomorrow = addDays(nightOf(new Date()), 1);
    expect(result.current.adjust.sheet.visible).toBe(false);
    expect(result.current.ask.settings.summary).toBe('Demà · 1 h en cotxe');
    expect(push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: expect.objectContaining({ data: tomorrow, tempsMaxim: '60' }),
    });
    // La targeta d'aquesta nit no canvia: és sempre la cerca per defecte.
    expect(mockRecommendationQueries.at(-1)).toMatchObject({ tempsMaxim: 150 });
  });

  it('si la pestanya ha passat la nit en segon pla, busca aquesta nit i no la d’ahir', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 7, 23), advanceTimers: true });
    try {
      mockedPlace.mockResolvedValue(BARCELONA);
      const { result } = await renderViewModel();
      await waitFor(() => expect(mockRecommendationQueries.at(-1)).not.toBeNull());
      jest.setSystemTime(new Date(2026, 11, 8, 21));
      await act(async () => result.current.askSheet.goals[0]!.onPress());
      expect(push).toHaveBeenCalledWith({
        pathname: '/recomanacions',
        params: expect.objectContaining({ data: '2026-12-08' }),
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('sense ubicació, «Mostra els resultats» deixa «Ajusta la cerca» obert', async () => {
    mockedPlace.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.tonight.card.state).toBe('noOrigin'));
    await act(async () => result.current.ask.settings.onPress());
    await act(async () => result.current.adjust.sheet.cta.onPress());
    expect(result.current.adjust.sheet.visible).toBe(true);
    expect(push).not.toHaveBeenCalled();
  });

  it('si no es poden carregar els fenòmens, ho diu i es pot tornar a provar', async () => {
    const refetch = jest.fn();
    mockEvents = { isPending: false, isError: true, isFetching: false, refetch };
    mockedPlace.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    expect(result.current.week).toMatchObject({
      state: 'error',
      errorLabel: 'No hem pogut carregar els fenòmens',
      retryLabel: 'Torna-ho a provar',
    });
    result.current.week.onRetry();
    expect(refetch).toHaveBeenCalled();
  });

  it('en tornar a l’app, si faltava la ubicació, la torna a buscar', async () => {
    let listener: ((state: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      listener = handler as (state: AppStateStatus) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    mockedPlace.mockResolvedValueOnce({ status: 'denied', canAskAgain: true });
    mockedPlace.mockResolvedValueOnce(BARCELONA);
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.tonight.card.state).toBe('noOrigin'));
    await act(async () => listener?.('active'));
    await waitFor(() => expect(mockRecommendationQueries.at(-1)).not.toBeNull());
  });
});
