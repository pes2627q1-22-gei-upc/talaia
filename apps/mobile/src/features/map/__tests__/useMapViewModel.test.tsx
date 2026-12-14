import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AccessibilityInfo, AppState, type AppStateStatus, Linking, Platform } from 'react-native';

import i18n from '@/core/i18n';

import type { CurrentPlace } from '../../explore/locationRepository';
import type { RecommendationParams } from '../../recommendations/recommendationsModel';

import { proposalConfirmation } from '../../proposals/proposalConfirmation';
import { nightStyle } from '../style/nightStyle';
import { markerData } from '../pointMarkers';
import { CONFIRMATION_MS, useMapViewModel } from '../useMapViewModel';
import { openViewpoint } from '../openViewpoint';

let mockLocation: {
  data?: CurrentPlace;
  isError: boolean;
  isStale?: boolean;
  refetch?: jest.Mock;
};
let mockParams: RecommendationParams & {
  idMirador?: string;
  latMirador?: string;
  lonMirador?: string;
  nomMirador?: string;
} = {};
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
  askForLocation: (refetch: () => Promise<unknown>) => refetch(),
  useCurrentPlaceQuery: () => mockLocation,
}));

// L'índex d'un lloc triat (HU05) es prova a useMapSpot i a MapScreen.
jest.mock('../visibilityRepository', () => ({
  useVisibilityQuery: () => ({ data: undefined, isError: false, error: null, refetch: jest.fn() }),
}));

// La pista del tutorial (TG-300) depèn de l'emmagatzematge: aquí, només si surt o no.
const mockTutorialHint = { visible: false, dismiss: jest.fn() };
jest.mock('../../onboarding/useMapHint', () => ({ useMapHint: () => mockTutorialHint }));

// Per defecte, sense cerca a la ruta («Mostra el mapa»): el rànquing es prova a MapScreen i al seu
// ViewModel. Una cerca de «Què vols veure?» només hi posa els punts.
let mockRecommendations: {
  points: import('../pointMarkers').MapPoints;
  openPoint: jest.Mock;
  phenomenon?: 'posta_sol' | 'sortida_sol' | 'via_lactia';
  pointTime?: (id: string) => string | undefined;
} | null = null;
jest.mock('../../recommendations/useRecommendationsViewModel', () => ({
  useRecommendationsViewModel: () => mockRecommendations,
}));

let mockPoints: import('../pointMarkers').MapPoints['features'];
let mockPositionsOnly = false;
const mockPointsQuery = jest.fn();
jest.mock('../mapRepository', () => ({
  useMapPointsQuery: (...args: unknown[]) => (
    mockPointsQuery(...args),
    {
      data: mockPositionsOnly ? undefined : { type: 'FeatureCollection', features: mockPoints },
      positions: mockPositionsOnly
        ? { type: 'FeatureCollection', features: mockPoints }
        : undefined,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    }
  ),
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
    mockRecommendations = null;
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

  it('en una cerca només mostra els cors dels punts del rànquing', async () => {
    mockUser = { id: 'u1' };
    mockRecommendations = {
      points: {
        type: 'FeatureCollection',
        features: [point({ valor: 80, franja: 'ras' }, 'altre')],
      },
      openPoint: jest.fn(),
    };
    const { result, rerender } = await renderHook(() => useMapViewModel());
    expect(result.current.personal.favorites).toEqual([]);
    mockRecommendations = {
      ...mockRecommendations,
      points: { type: 'FeatureCollection', features: [point({ valor: 80, franja: 'ras' })] },
    };
    await rerender(undefined);
    expect(result.current.personal.favorites).toEqual([{ id: 'montsec', lat: 42.05, lon: 0.75 }]);
  });

  it('les capes es veuen igual amb «Condicions» i amb un fenomen (#262)', async () => {
    mockUser = { id: 'u1' };
    const { result } = await renderHook(() => useMapViewModel());
    const expected = {
      viewpoints: [mirador],
      favorites: [{ id: 'montsec', lat: 42.05, lon: 0.75 }],
    };
    expect(result.current.markers).toBe('conditions');
    expect(result.current.personal).toEqual(expected);
    const eclipse = result.current.phenomenonSheet.options.find((o) => o.id === 'eclipsi')!;
    await act(async () => eclipse.onPress());
    expect(result.current.markers).toBe('index');
    expect(result.current.personal).toEqual(expected);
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

  it('canvia de la targeta del punt al full del mirador', async () => {
    mockUser = { id: 'u1' };
    mockPoints = [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [0.75, 42.05] },
        properties: { id: 'montsec', nom: 'Montsec', municipi: 'Àger' },
      },
    ];
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.openPoint('montsec'));
    expect(result.current.selectedPoint).not.toBeNull();
    await act(async () => result.current.onViewpointPress?.('m1'));
    expect(result.current.selectedPoint).toBeNull();
    expect(result.current.spot?.title).toBe('La Collada');
  });

  it('un mirador obert des d’«Els meus miradors» és el seu: amb el nom i sense desar-lo de nou', async () => {
    mockUser = { id: 'u1' };
    mockParams = {
      idMirador: 'm1',
      latMirador: '42.0112',
      lonMirador: '1.3089',
      nomMirador: 'La Collada',
    };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.spot).toMatchObject({
      title: 'La Collada',
      notCatalog: 'El teu mirador',
      save: null,
    });
    expect(result.current.origin).toEqual({
      lat: 42.0112,
      lon: 1.3089,
      label: 'La Collada',
      kind: 'spot',
    });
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

const point = (
  index: NonNullable<
    import('../pointMarkers').MapPoints['features'][number]['properties']['index']
  >,
  id = 'montsec',
): import('../pointMarkers').MapPoints['features'][number] => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0.75, 42.05] },
  properties: { id, nom: id, municipi: 'Àger', index },
});

describe('useMapViewModel', () => {
  beforeEach(async () => {
    mockLocation = { data: undefined, isError: false };
    mockParams = {};
    mockPoints = [];
    mockPositionsOnly = false;
    mockRecommendations = null;
    jest.mocked(router.push).mockClear();
    await i18n.changeLanguage('ca');
  });

  it('obre al mapa el mirador triat a la llista sense calcular la previsió', async () => {
    const { result } = await renderHook(() => useMapViewModel());
    openViewpoint.set({ lat: 41.5, lon: 2, name: 'Turó' });
    await act(async () => refocus());
    expect(result.current.viewpointLocation).toEqual({ lat: 41.5, lon: 2 });
    expect(result.current.back).toEqual({ to: 'Llista', fallback: '/mapa' });
    expect(result.current.spot).toMatchObject({ title: 'Turó', state: { kind: 'idle' } });
    expect(openViewpoint.consume()).toBeNull();
  });

  it('canvia el punt seleccionat, tanca el full i distingeix un lloc qualsevol', async () => {
    mockPoints = [
      point({ valor: 80, franja: 'ras' }, 'a'),
      point({ valor: 60, franja: 'jus' }, 'b'),
    ];
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.openPoint('a'));
    expect(result.current.selectedPoint?.point.properties.id).toBe('a');
    await act(async () => result.current.openPoint('b'));
    expect(result.current.selectedPoint?.point.properties.id).toBe('b');
    await act(async () => result.current.selectedPoint?.close());
    expect(result.current.selectedPoint).toBeNull();
    await act(async () => result.current.openPoint('a'));
    await act(async () => result.current.onMapPress?.(41.5, 2));
    expect(result.current.selectedPoint).toBeNull();
    expect(result.current.spot).not.toBeNull();
  });

  it('manté el punt seleccionat sense atribuir-li valors antics quan la consulta falla', async () => {
    mockPoints = [point({ valor: 80, franja: 'ras' }, 'a')];
    const { result, rerender } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.openPoint('a'));
    mockPoints = [
      {
        ...mockPoints[0]!,
        properties: { ...mockPoints[0]!.properties, index: null, condicions: null },
      },
    ];
    mockPositionsOnly = true;
    await rerender(undefined);
    expect(result.current.points.features).toHaveLength(1);
    expect(result.current.selectedPoint?.point.properties.id).toBe('a');
    expect(result.current.selectedPoint?.data).toBeNull();
    expect(markerData(result.current.points, 'index').features[0]?.properties).toMatchObject({
      label: '—',
      band: 'unknown',
    });
  });

  it('una cerca de «Què vols veure?» manté la xifra i la franja del rànquing (TG-319)', async () => {
    // Com `toMapPoints`: l'índex de la millor hora, sense `condicions` ni `actiu`.
    mockRecommendations = {
      points: {
        type: 'FeatureCollection',
        features: [point({ valor: 82, franja: 'ras' })],
      },
      openPoint: jest.fn(),
    };
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.markers).toBe('index');
    const [marker] = markerData(result.current.points, result.current.markers).features;
    expect(marker!.properties).toMatchObject({ label: '82', band: 'ras' });
  });

  it.each(['posta_sol', 'sortida_sol', 'via_lactia'] as const)(
    'obre el resum de %s al mapa i només navega amb Obre la fitxa',
    async (objectiu) => {
      mockParams = { objectiu };
      mockRecommendations = {
        points: { type: 'FeatureCollection', features: [point({ valor: 82, franja: 'ras' })] },
        openPoint: jest.fn(),
        phenomenon: objectiu,
        pointTime: () => '17:00',
      };
      const { result } = await renderHook(() => useMapViewModel());
      await act(async () => result.current.openPoint('montsec'));
      expect(mockRecommendations.openPoint).not.toHaveBeenCalled();
      expect(result.current.selectedPoint).toMatchObject({
        phenomenon: objectiu,
        time: '17:00',
        loading: false,
        data: { index: { valor: 82, franja: 'ras' } },
      });
      await act(async () => result.current.selectedPoint?.close());
      expect(result.current.selectedPoint).toBeNull();
      await act(async () => result.current.openPoint('montsec'));
      await act(async () => result.current.selectedPoint?.open());
      expect(mockRecommendations.openPoint).toHaveBeenCalledWith('montsec');
      expect(result.current.selectedPoint).toBeNull();
    },
  );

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

  it('sense fenomen, no avisa que és de dia i demana les condicions (TG-319)', async () => {
    mockPoints = [point({ valor: 0, franja: 'tap', deDia: true })];
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.notice).toBeNull();
    expect(result.current.markers).toBe('conditions');
    expect(result.current.phenomenonLabel).toBe('Condicions');
    expect(mockPointsQuery).toHaveBeenLastCalledWith(true, null);
    expect(result.current.legend.map((item) => item.label)).toEqual([
      'Cel ras',
      'Alguns núvols',
      'Tapat',
    ]);
  });

  it('triar un fenomen demana el seu índex i tanca el full (TG-274)', async () => {
    const { result } = await renderHook(() => useMapViewModel());
    await act(async () => result.current.phenomenonSheet.onOpen());
    expect(result.current.phenomenonSheet.open).toBe(true);
    const options = result.current.phenomenonSheet.options;
    expect(options.map((option) => option.id)).toEqual([
      'condicions',
      'pluja_estels',
      'eclipsi',
      'via_lactia',
      'posta_sol',
      'sortida_sol',
      'cel_estrellat',
      'constellacions',
    ]);
    expect(options[0]).toMatchObject({ selected: true, label: 'Condicions' });
    await act(async () => options.find((o) => o.id === 'via_lactia')!.onPress());
    expect(result.current.phenomenonSheet.open).toBe(false);
    expect(result.current.phenomenonLabel).toBe('Via Làctia');
    expect(result.current.markers).toBe('index');
    expect(mockPointsQuery).toHaveBeenLastCalledWith(true, 'via_lactia');
    expect(result.current.legend[0]!.label).toBe('70–100 · Cel ras');
    result.current.openList();
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { catalog: '1', fenomen: 'via_lactia' },
    });
  });

  it('amb un fenomen que ara no passa enlloc, «No hi ha res a veure ara»', async () => {
    mockPoints = [
      point({ valor: 0, franja: 'tap', deDia: true, actiu: false }),
      point({ valor: 0, franja: 'tap', deDia: true, actiu: false }, 'pedraforca'),
    ];
    const { result } = await renderHook(() => useMapViewModel());
    // Sense fenomen, res.
    expect(result.current.notice).toBeNull();
    const eclipse = result.current.phenomenonSheet.options.find((o) => o.id === 'eclipsi')!;
    await act(async () => eclipse.onPress());
    expect(result.current.notice).toMatchObject({
      kind: 'inactive',
      title: 'No hi ha res a veure ara',
    });
  });

  it('un sol punt amb el fenomen actiu ja treu l’avís; sense índex calculat, tampoc avisa', async () => {
    mockPoints = [
      point({ valor: 0, franja: 'tap', deDia: true, actiu: false }),
      point({ valor: 80, franja: 'ras', deDia: true, actiu: true }, 'mar'),
    ];
    const { result } = await renderHook(() => useMapViewModel());
    const sunset = result.current.phenomenonSheet.options.find((o) => o.id === 'posta_sol')!;
    await act(async () => sunset.onPress());
    expect(result.current.notice).toBeNull();
    mockPoints = [];
    const empty = await renderHook(() => useMapViewModel());
    const sunset2 = empty.result.current.phenomenonSheet.options.find((o) => o.id === 'posta_sol')!;
    await act(async () => sunset2.onPress());
    expect(empty.result.current.notice?.kind).not.toBe('inactive');
  });

  it('la llista llegeix el fenomen de la ruta i ordena per índex; sense, per nom', async () => {
    mockParams = { catalog: '1', fenomen: 'posta_sol' };
    mockPoints = [
      point({ valor: 40, franja: 'jus', deDia: true, actiu: true }, 'b'),
      point({ valor: 0, franja: 'tap', deDia: false, actiu: false }, 'a'),
      point({ valor: 90, franja: 'ras', deDia: true, actiu: true }, 'c'),
    ];
    const { result } = await renderHook(() => useMapViewModel());
    expect(mockPointsQuery).toHaveBeenLastCalledWith(true, 'posta_sol');
    expect(result.current.listOrder).toBe('Ordenats per índex');
    expect(result.current.catalogEntries.map((e) => [e.properties.id, e.index?.valor])).toEqual([
      ['c', 90],
      ['b', 40],
      ['a', undefined],
    ]);

    mockParams = { catalog: '1' };
    const plain = await renderHook(() => useMapViewModel());
    expect(mockPointsQuery).toHaveBeenLastCalledWith(true, null);
    expect(plain.result.current.listOrder).toBe('Ordenats alfabèticament');
    expect(plain.result.current.catalogEntries.map((e) => e.properties.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    // Amb les condicions no hi ha índex ni núvols si el worker no n'ha calculat.
    expect(plain.result.current.catalogEntries.map((e) => [e.index, e.clouds])).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);

    // Sense fenomen, cada fila diu com està el cel, amb els mateixos llindars que el marcador.
    const conditions = (id: string, nuvols: number) => {
      const p = point({ valor: 0, franja: 'tap', deDia: true }, id);
      return {
        ...p,
        properties: {
          ...p.properties,
          condicions: {
            nuvols,
            lluna: 1,
            foscor: 1,
            humitat: 1,
            deDia: true,
            foscorEstimada: false,
            humitatCorregida: false,
          },
        },
      };
    };
    mockPoints = [conditions('a', 0.9), conditions('b', 0.5), conditions('c', 0.1)];
    const clouds = await renderHook(() => useMapViewModel());
    expect(clouds.result.current.catalogEntries.map((e) => [e.properties.id, e.clouds])).toEqual([
      ['a', 'Cel ras'],
      ['b', 'Alguns núvols'],
      ['c', 'Tapat'],
    ]);
    mockParams = { catalog: '1', fenomen: 'posta_sol' };
    const withPhenomenon = await renderHook(() => useMapViewModel());
    expect(withPhenomenon.result.current.catalogEntries.every((e) => e.clouds === null)).toBe(true);

    // Un fenomen desconegut a la ruta és com no triar-ne cap.
    mockParams = { catalog: '1', fenomen: 'lluna' };
    await renderHook(() => useMapViewModel());
    expect(mockPointsQuery).toHaveBeenLastCalledWith(true, null);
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

describe('la pista del tutorial (TG-300)', () => {
  beforeEach(async () => {
    mockLocation = { data: undefined, isError: false, refetch: jest.fn() };
    mockParams = {};
    mockPoints = [];
    mockTutorialHint.dismiss.mockClear();
    await i18n.changeLanguage('ca');
  });
  afterEach(() => {
    mockTutorialHint.visible = false;
  });

  it('el primer cop, «D’acord» la tanca, i tocar el mapa també', async () => {
    mockTutorialHint.visible = true;
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.tutorialHint).not.toBeNull();

    await act(async () => result.current.tutorialHint?.onDismiss());
    expect(mockTutorialHint.dismiss).toHaveBeenCalledTimes(1);

    await act(async () => result.current.onMapPress?.(42.01, 1.31));
    expect(mockTutorialHint.dismiss).toHaveBeenCalledTimes(2);
  });

  it('si ja s’ha vist, no surt i tocar el mapa no desa res', async () => {
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.tutorialHint).toBeNull();

    await act(async () => result.current.onMapPress?.(42.01, 1.31));
    expect(result.current.spot).not.toBeNull();
    expect(mockTutorialHint.dismiss).not.toHaveBeenCalled();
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
    expect(result.current.notice).toBeNull();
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
    expect(result.current.notice).toBeNull();
    Platform.OS = os;
    announce.mockRestore();
  });

  it('sense cap proposta enviada, el mapa no confirma res', async () => {
    const { result } = await renderHook(() => useMapViewModel());
    expect(result.current.notice).toBeNull();
  });
});

it('centra el mapa del mirador i ofereix tornar a la llista', async () => {
  mockParams = { latMirador: '41.5', lonMirador: '2.1', nomMirador: 'Bosc' };
  const { result } = await renderHook(() => useMapViewModel());
  expect(result.current.camera.center).toEqual([2.1, 41.5]);
  expect(result.current.origin).toMatchObject({ lat: 41.5, lon: 2.1, label: 'Bosc' });
  expect(result.current.back).toMatchObject({ fallback: '/miradors' });
  await act(async () => {
    await result.current.onMapPress?.(41.6, 2.2);
  });
  expect(result.current.origin).toMatchObject({ lat: 41.6, lon: 2.2 });
});
