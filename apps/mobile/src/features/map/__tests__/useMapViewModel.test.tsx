import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo, AppState, type AppStateStatus, Linking, Platform } from 'react-native';

import i18n from '@/core/i18n';

import type { CurrentPlace } from '../../explore/locationRepository';
import type { RecommendationParams } from '../../recommendations/recommendationsModel';

import { proposalConfirmation } from '../../proposals/proposalConfirmation';
import { nightStyle } from '../style/nightStyle';
import { CONFIRMATION_MS, useMapViewModel } from '../useMapViewModel';

let mockLocation: {
  data?: CurrentPlace;
  isError: boolean;
  isStale?: boolean;
  refetch?: jest.Mock;
};
let mockParams: RecommendationParams = {};
/** Torna a donar el focus a la pantalla muntada, com en tornar d'una altra: perd i recupera el focus. */
const mockRefocus = new Set<() => void>();
const refocus = () => [...mockRefocus].forEach((focus) => focus());
// Miradors i favorits (TG-311): sense sessió per defecte; cada test que en necessita en posa.
let mockUser: { id: string } | null = null;
let mockViewpoints: import('@talaia/shared').MiradorPersonal[] | undefined;
let mockFavorites: import('@talaia/shared').Favorit[] | undefined;
const mockQueriesEnabled: boolean[] = [];
const mockOpenSave = jest.fn();
jest.mock('@/features/auth/AuthProvider', () => ({ useAuthState: () => ({ user: mockUser }) }));
jest.mock('@/features/viewpoints/viewpointsRepository', () => ({
  useViewpointsQuery: (enabled: boolean) => {
    mockQueriesEnabled.push(enabled);
    return { data: enabled ? mockViewpoints : undefined };
  },
}));
jest.mock('@/features/point/favoritesRepository', () => ({
  useFavoritesQuery: (enabled: boolean) => {
    mockQueriesEnabled.push(enabled);
    return { data: enabled ? mockFavorites : undefined };
  },
}));
jest.mock('@/features/viewpoints/useSaveViewpointViewModel', () => ({
  useSaveViewpointViewModel: () =>
    jest.requireActual('@/test-utils/viewpointsMocks').fakeSaveViewpoint(mockOpenSave),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  // Com un efecte, i `refocus()` el torna a córrer sense desmuntar la pantalla.
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(() => {
      let cleanup = effect();
      const focus = () => {
        cleanup?.();
        cleanup = effect();
      };
      mockRefocus.add(focus);
      return () => {
        mockRefocus.delete(focus);
        cleanup?.();
      };
    }, [effect]),
}));
jest.mock('../useDeviceHeading', () => ({
  useDeviceHeading: () => ({ heading: null, active: true }),
}));

jest.mock('../../explore/locationRepository', () => ({
  useCurrentPlaceQuery: () => mockLocation,
}));

// L'índex d'un lloc triat (HU05) es prova a useMapSpot i a MapScreen.
jest.mock('../visibilityRepository', () => ({
  useVisibilityQuery: () => ({ data: undefined, isError: false, error: null, refetch: jest.fn() }),
}));

// Sense cerca a la ruta («Mostra el mapa»): el rànquing es prova a MapScreen i al seu ViewModel.
jest.mock('../../recommendations/useRecommendationsViewModel', () => ({
  useRecommendationsViewModel: () => null,
}));

let mockPoints: import('../pointMarkers').MapPoints['features'];
jest.mock('../mapRepository', () => ({
  useMapPointsQuery: () => ({
    data: { type: 'FeatureCollection', features: mockPoints },
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: jest.fn(),
  }),
}));

const mirador: import('@talaia/shared').MiradorPersonal = {
  id: 'm1',
  nom: 'La Collada',
  lat: 42.0112,
  lon: 1.3089,
  dataCreacio: '2026-12-09T18:00:00Z',
  dataActualitzacio: '2026-12-09T18:00:00Z',
};
const favorit: import('@talaia/shared').Favorit = {
  id: 'montsec',
  nom: 'Serra del Montsec',
  municipi: 'Àger',
  lat: 42.05,
  lon: 0.75,
  index: null,
  dataCreacio: '2026-12-01T18:00:00Z',
};

describe('miradors i favorits al mapa (TG-311, HU51)', () => {
  beforeEach(async () => {
    mockLocation = { data: undefined, isError: false };
    mockParams = {};
    mockPoints = [];
    mockUser = null;
    mockViewpoints = [mirador];
    mockFavorites = [favorit];
    mockQueriesEnabled.length = 0;
    await i18n.changeLanguage('ca');
  });

  it('sense sessió no demana cap capa ni en dibuixa', async () => {
    const { result } = await renderHook(() => useMapViewModel());
    expect(mockQueriesEnabled.length).toBeGreaterThan(0);
    expect(mockQueriesEnabled.every((enabled) => !enabled)).toBe(true);
    expect(result.current.personal).toEqual({ viewpoints: [], favorites: [] });
  });

  it('amb sessió, passa els miradors i els favorits (només on són) al mapa', async () => {
    mockUser = { id: 'u1' };
    const { result } = await renderHook(() => useMapViewModel());
    expect(mockQueriesEnabled.at(-1)).toBe(true);
    expect(result.current.personal).toEqual({
      viewpoints: [mirador],
      favorites: [{ id: 'montsec', lat: 42.05, lon: 0.75 }],
    });
  });

  it('tocar un mirador obre el full del lloc amb el seu nom, sense desar-lo de nou', async () => {
    mockUser = { id: 'u1' };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.onViewpointPress?.('m1'));
    expect(result.current.spot).toMatchObject({
      title: 'La Collada',
      notCatalog: 'El teu mirador',
      save: null,
    });
    expect(result.current.origin).toMatchObject({ lat: 42.0112, lon: 1.3089, kind: 'spot' });
  });

  it('«Desa com a mirador» obre el full de desar amb el lloc tocat', async () => {
    mockUser = { id: 'u1' };
    mockOpenSave.mockClear();
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.onMapPress?.(42.2, 1.9));
    expect(result.current.spot?.save).toMatchObject({
      label: 'Desa com a mirador',
      primary: false,
    });
    result.current.spot?.save?.onPress();
    expect(mockOpenSave).toHaveBeenCalledWith({ lat: 42.2, lon: 1.9 });
    expect(result.current.saveViewpoint.visible).toBe(false);
  });
});

describe('useMapViewModel', () => {
  beforeEach(async () => {
    mockLocation = { data: undefined, isError: false };
    mockParams = {};
    mockPoints = [];
    jest.mocked(router.push).mockClear();
    await i18n.changeLanguage('ca');
  });

  it('passa la ubicació disponible al mapa sense una etiqueta visible', async () => {
    mockLocation = {
      data: { status: 'ready', place: { lat: 41.39, lon: 2.17, name: 'Barcelona' } },
      isError: false,
    };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.userLocation).toEqual({ lat: 41.39, lon: 2.17 });
    expect(result.current.userLocationLabel).toBe('La teva ubicació');
  });

  it('manté el mapa disponible sense ubicació si es denega el permís', async () => {
    mockLocation = { data: { status: 'denied', canAskAgain: false }, isError: false };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.userLocation).toBeNull();
    expect(result.current.mapStyle).toBe(nightStyle);
  });

  it('no mostra una ubicació antiga quan falla la consulta', async () => {
    mockLocation = {
      data: { status: 'ready', place: { lat: 41, lon: 2, name: '' } },
      isError: true,
    };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.userLocation).toBeNull();
  });

  it("dona l'estil nocturn i una càmera dins dels límits de Catalunya", async () => {
    const { result } = await renderHook(() => useMapViewModel());
    const { center, zoom, minZoom, maxZoom, maxBounds } = result.current.camera;
    const [west, south, east, north] = maxBounds;
    const [lng, lat] = center;

    expect(result.current.mapStyle).toBe(nightStyle);
    expect(lng).toBeGreaterThan(west);
    expect(lng).toBeLessThan(east);
    expect(lat).toBeGreaterThan(south);
    expect(lat).toBeLessThan(north);
    expect(zoom).toBeGreaterThanOrEqual(minZoom);
    expect(zoom).toBeLessThanOrEqual(maxZoom);
    expect(result.current.accessibilityLabel).toBe('Mapa nocturn de Catalunya amb el relleu');
    expect(result.current.notice?.title).toBe('Encara no hi ha llocs disponibles');
  });

  it('de dia avisa que l’índex comença a la posta', async () => {
    mockPoints = [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [0.75, 42.05] },
        properties: {
          id: 'montsec',
          nom: 'Serra del Montsec',
          municipi: 'Àger',
          index: { valor: 0, franja: 'tap', deDia: true },
        },
      },
    ];
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.notice).toMatchObject({ kind: 'daytime', title: 'És de dia' });
  });
});

describe('«A prop meu» des del mapa (HU02)', () => {
  const ready: CurrentPlace = {
    status: 'ready',
    place: { lat: 41.38712, lon: 2.16994, name: 'Barcelona' },
  };
  const denied = (canAskAgain: boolean): CurrentPlace => ({ status: 'denied', canAskAgain });
  /** El que torna `refetch`: la ubicació que s'acaba de saber, o un error. */
  const resolves = (data?: CurrentPlace, isError = false) =>
    jest.fn(async () => ({ data, isError }));

  beforeEach(async () => {
    mockParams = {};
    mockPoints = [];
    jest.mocked(router.push).mockClear();
    await i18n.changeLanguage('ca');
  });

  it('amb la ubicació, obre el rànquing des d’on és l’usuari', async () => {
    mockLocation = { data: ready, isError: false, refetch: resolves(ready) };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.nearby).toMatchObject({
      label: 'A prop meu',
      hint: 'Mostra els millors punts a prop teu',
      loading: false,
    });
    expect(result.current.picker).toBeNull();
    await act(async () => result.current.nearby?.onPress());
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { aprop: 'aqui', lat: '41.387', lon: '2.17', lloc: 'Barcelona' },
    });
    expect(mockLocation.refetch).not.toHaveBeenCalled();
  });

  it('si encara la busca, espera i després l’obre', async () => {
    let arrive!: (value: { data: CurrentPlace; isError: boolean }) => void;
    const refetch = jest.fn(() => new Promise((resolve) => (arrive = resolve)));
    mockLocation = { data: undefined, isError: false, refetch };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    expect(refetch).toHaveBeenCalledWith({ cancelRefetch: false });
    expect(result.current.nearby?.loading).toBe(true);
    // Un segon toc mentre busca no en llança un altre.
    await act(async () => result.current.nearby?.onPress());
    expect(refetch).toHaveBeenCalledTimes(1);
    await act(async () =>
      arrive({ data: { ...ready, place: { ...ready.place, name: '' } }, isError: false }),
    );
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { aprop: 'aqui', lat: '41.387', lon: '2.17' },
    });
    expect(result.current.nearby?.loading).toBe(false);
  });

  it('sense permís, demana triar al mapa i el lloc tocat fa d’origen', async () => {
    mockLocation = { data: denied(false), isError: false, refetch: resolves(denied(false)) };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    expect(result.current.nearby).toBeNull();
    expect(result.current.picker).toMatchObject({
      title: "Toca el mapa per triar d'on surts",
      description: 'No tenim la teva ubicació. Toca un lloc i confirma que vols sortir-ne.',
      action: { label: 'Obre la configuració' },
      closeLabel: 'Tanca',
    });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    result.current.picker?.action.onPress();
    expect(openSettings).toHaveBeenCalled();
    await act(async () => result.current.onMapPress?.(41.98123, 2.82456));
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => result.current.picker?.confirm?.onPress());
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { aprop: 'triat', lat: '41.981', lon: '2.825' },
    });
    expect(result.current.picker).toBeNull();
    // Ja no tria l'origen: un altre toc tria un lloc per veure'n l'índex (HU05).
    await act(async () => result.current.onMapPress?.(41.5, 2));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(result.current.spot).not.toBeNull();
  });

  it('si el sistema encara ho deixa, torna a demanar el permís; i es pot tancar', async () => {
    const refetch = resolves(denied(true));
    mockLocation = { data: denied(true), isError: false, refetch };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    expect(result.current.picker?.action.label).toBe('Permet la ubicació');
    refetch.mockImplementationOnce(async () => ({ data: ready, isError: false }));
    await act(async () => result.current.picker?.action.onPress());
    expect(router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ aprop: 'aqui' }) }),
    );
    await act(async () => result.current.nearby?.onPress());
    expect(result.current.picker).not.toBeNull();
    await act(async () => result.current.picker?.onClose());
    expect(result.current.picker).toBeNull();
    expect(result.current.nearby?.label).toBe('A prop meu');
  });

  it('si el GPS falla, ho diu i deixa tornar-ho a provar', async () => {
    mockLocation = { data: undefined, isError: true, refetch: resolves(undefined, true) };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    expect(result.current.picker).toMatchObject({
      description: 'No hem trobat on ets. Toca un lloc i confirma que vols sortir-ne.',
      action: { label: 'Torna-ho a provar' },
    });
  });

  it('amb una ubicació antiga, la torna a llegir abans d’obrir el rànquing', async () => {
    const girona: CurrentPlace = {
      status: 'ready',
      place: { lat: 41.98123, lon: 2.82456, name: 'Girona' },
    };
    mockLocation = { data: ready, isError: false, isStale: true, refetch: resolves(girona) };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    expect(mockLocation.refetch).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { aprop: 'aqui', lat: '41.981', lon: '2.825', lloc: 'Girona' },
    });
  });

  it('si surt del mapa mentre busca, no obre el rànquing', async () => {
    let arrive!: (value: { data: CurrentPlace; isError: boolean }) => void;
    const refetch = jest.fn(() => new Promise((resolve) => (arrive = resolve)));
    mockLocation = { data: undefined, isError: false, refetch };
    const { result, unmount } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    await act(async () => unmount());
    await act(async () => arrive({ data: ready, isError: false }));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('tornant de la configuració mentre tria, torna a llegir la ubicació', async () => {
    let change: ((state: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      change = handler as (state: AppStateStatus) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    const refetch = resolves(denied(false));
    mockLocation = { data: denied(false), isError: false, refetch };
    const { result } = await renderHook(() => useMapViewModel());
    expect(change).toBeUndefined();
    await act(async () => result.current.nearby?.onPress());
    expect(result.current.picker).not.toBeNull();
    refetch.mockClear();
    await act(async () => change?.('active'));
    expect(refetch).toHaveBeenCalledTimes(1);
    jest.mocked(AppState.addEventListener).mockRestore();
  });

  it('amb un rànquing triat al mapa, el mapa marca el punt de sortida', async () => {
    mockParams = { aprop: 'triat', lat: '41.981', lon: '2.825' };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.origin).toEqual({
      lat: 41.981,
      lon: 2.825,
      label: "D'on surts",
      kind: 'origin',
    });
    mockParams = { aprop: 'aqui', lat: '41.981', lon: '2.825' };
    const { result: here } = await renderHook(() => useMapViewModel());
    expect(here.current.origin).toBeNull();
  });
});

describe('punt triat al mapa (HU05, mockup 04)', () => {
  const ready: CurrentPlace = {
    status: 'ready',
    place: { lat: 41.38712, lon: 2.16994, name: 'Barcelona' },
  };

  beforeEach(async () => {
    mockParams = {};
    mockPoints = [];
    jest.mocked(router.push).mockClear();
    await i18n.changeLanguage('ca');
  });

  it('sense cerca, un toc al mapa tria el lloc: el marca i la targeta substitueix «A prop meu»', async () => {
    mockLocation = { data: ready, isError: false, refetch: jest.fn() };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.hint).toEqual({
      title: 'Toca el mapa per consultar qualsevol lloc',
      subtitle: "Toca on vulguis per veure'n l'índex",
    });
    expect(result.current.spot).toBeNull();
    await act(async () => result.current.onMapPress?.(42.01, 1.31));
    expect(result.current.spot).toMatchObject({ title: 'Lloc triat' });
    expect(result.current.nearby).toBeNull();
    expect(result.current.origin).toEqual({
      lat: 42.01,
      lon: 1.31,
      label: 'Lloc triat',
      kind: 'spot',
    });
    expect(router.push).not.toHaveBeenCalled();
    await act(async () => result.current.spot?.onClose());
    expect(result.current.spot).toBeNull();
    expect(result.current.origin).toBeNull();
    expect(result.current.nearby?.label).toBe('A prop meu');
  });

  it('un toc mentre «A prop meu» busca la ubicació la deixa córrer', async () => {
    let arrive!: (value: { data: CurrentPlace; isError: boolean }) => void;
    const refetch = jest.fn(() => new Promise((resolve) => (arrive = resolve)));
    mockLocation = { data: undefined, isError: false, refetch };
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.nearby?.onPress());
    await act(async () => result.current.onMapPress?.(42.01, 1.31));
    await act(async () => arrive({ data: ready, isError: false }));
    expect(router.push).not.toHaveBeenCalled();
    expect(result.current.spot).not.toBeNull();
  });
});

describe('confirmació d’una proposta enviada (TG-215)', () => {
  const daytime: import('../pointMarkers').MapPoints['features'] = [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0.75, 42.05] },
      properties: {
        id: 'montsec',
        nom: 'Serra del Montsec',
        municipi: 'Àger',
        index: { valor: 0, franja: 'tap', deDia: true },
      },
    },
  ];

  beforeEach(async () => {
    mockLocation = { data: undefined, isError: false };
    mockParams = {};
    mockPoints = daytime;
    await i18n.changeLanguage('ca');
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    proposalConfirmation.reset();
  });

  it('no torna a sortir quan el mapa recupera el focus una altra vegada', async () => {
    proposalConfirmation.notify();
    const first = await renderHook(() => useMapViewModel());
    expect(first.result.current.notice?.kind).toBe('confirmation');
    await first.unmount();
    // Amb el `useFocusEffect` dels tests (un efecte), un focus nou és tornar-lo a muntar.
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.notice?.kind).toBe('daytime');
  });

  it('en recuperar el focus: confirmació, sense targeta i, al cap de 5 s, l’avís d’abans', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const os = Platform.OS;
    Platform.OS = 'ios';
    const { result } = await renderHook(() => useMapViewModel());
    // La targeta del lloc tocat és oberta quan l'usuari prem «Proposa'l com a punt».
    await act(async () => result.current.onMapPress?.(42.01, 1.31));
    expect(result.current.spot).toMatchObject({ title: 'Lloc triat' });

    // El formulari envia la proposta i el mapa, que no s'ha desmuntat, recupera el focus.
    proposalConfirmation.notify();
    await act(async () => refocus());

    expect(result.current.notice).toEqual({
      kind: 'confirmation',
      title: 'Proposta enviada',
      description: "Quan un moderador l'aprovi, sortirà al mapa.",
    });
    expect(result.current.spot).toBeNull();
    expect(announce).toHaveBeenCalledWith(
      "Proposta enviada. Quan un moderador l'aprovi, sortirà al mapa.",
    );
    // Només es llegeix una vegada.
    expect(proposalConfirmation.consume()).toBe(false);

    await act(async () => jest.advanceTimersByTime(CONFIRMATION_MS - 1));
    expect(result.current.notice?.kind).toBe('confirmation');
    await act(async () => jest.advanceTimersByTime(1));
    expect(result.current.notice).toMatchObject({ kind: 'daytime', title: 'És de dia' });
    Platform.OS = os;
    announce.mockRestore();
  });

  it('sense cap proposta enviada, el mapa no confirma res', async () => {
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.notice?.kind).toBe('daytime');
  });
});
