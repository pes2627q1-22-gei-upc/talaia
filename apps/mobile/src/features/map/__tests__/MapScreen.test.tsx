import type { Recomanacio, RecomanacionsResposta, VisibilitatUbicacio } from '@talaia/shared';
import { router } from 'expo-router';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { Platform, processColor, StyleSheet, View } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { colors, colorsVermell } from '@/core/theme/tokens';

import { nightOf } from '../../explore/exploreModel';
import type { RecommendationParams } from '../../recommendations/recommendationsModel';

import { MapScreen } from '../MapScreen';
import type { MapPoints } from '../pointMarkers';
import { nightStyle } from '../style/nightStyle';
import { camera } from '../useMapViewModel';

let mockParams: RecommendationParams & {
  latMirador?: string;
  lonMirador?: string;
  nomMirador?: string;
} = {};
jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn().mockResolvedValue(0.5),
  setBrightnessAsync: jest.fn().mockResolvedValue(undefined),
  isUsingSystemBrightnessAsync: jest.fn().mockResolvedValue(true),
  restoreSystemBrightnessAsync: jest.fn().mockResolvedValue(undefined),
}));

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
  router: { push: jest.fn(), back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/mapa',
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));

const mockRefetchRecommendations = jest.fn();
let mockRecommendations = {
  error: null as Error | null,
  data: undefined as RecomanacionsResposta | undefined,
  isPending: true,
  isError: false,
  isFetching: true,
  refetch: mockRefetchRecommendations,
};
jest.mock('../../recommendations/recommendationsRepository', () => ({
  useRecommendationsQuery: () => mockRecommendations,
}));

jest.mock('../useDeviceHeading', () => ({
  useDeviceHeading: () => ({ heading: null, active: true }),
}));
jest.mock('../../point/FavoriteButton', () => ({ FavoriteButton: () => null }));
jest.mock('../../point/usePointDirections', () => ({
  usePointDirections: () => ({
    openDirections: jest.fn(),
    routeOptionsVisible: false,
    routeAlternatives: [],
    setRouteDeparture: jest.fn(),
    closeRouteOptions: jest.fn(),
    openMaps: jest.fn(),
  }),
}));

// Sense permís d'ubicació: «A prop meu» demana triar l'origen al mapa.
const mockDenied = { status: 'denied' as const, canAskAgain: false };
const mockRefetchLocation = jest.fn(async () => ({ data: mockDenied, isError: false }));
jest.mock('../../explore/locationRepository', () => ({
  askForLocation: (refetch: () => Promise<unknown>) => refetch(),
  useCurrentPlaceQuery: () => ({ data: mockDenied, isError: false, refetch: mockRefetchLocation }),
}));

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const mockRefetch = jest.fn();
let mockQuery = {
  data: undefined as MapPoints | undefined,
  isPending: true,
  isError: false,
  isFetching: true,
  refetch: mockRefetch,
};
jest.mock('../mapRepository', () => ({ useMapPointsQuery: () => mockQuery }));

let mockVisibility = {
  data: undefined as VisibilitatUbicacio | undefined,
  isError: false,
  error: null as unknown,
  refetch: jest.fn(),
};
jest.mock('../visibilityRepository', () => ({ useVisibilityQuery: () => mockVisibility }));

// La pista del tutorial (TG-300) depèn de l'emmagatzematge: aquí, només si surt o no.
const mockTutorialHint = { visible: false, dismiss: jest.fn() };
jest.mock('../../onboarding/useMapHint', () => ({ useMapHint: () => mockTutorialHint }));

// La DOM component corre en un WebView: aquí només es comprova què li passa la pantalla.
const mockNightMap = jest.fn((_props: unknown) => <View testID="night-map" />);
jest.mock('../NightMap', () => ({
  __esModule: true,
  default: (props: unknown) => mockNightMap(props),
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

describe('MapScreen', () => {
  beforeEach(async () => {
    mockViewpoints = [];
    await i18n.changeLanguage('ca');
    mockNightMap.mockClear();
    mockRefetch.mockClear();
    mockRefetchRecommendations.mockClear();
    jest.mocked(router.push).mockClear();
    jest.mocked(router.back).mockClear();
    mockParams = {};
    mockRecommendations = {
      error: null,
      data: undefined,
      isPending: true,
      isError: false,
      isFetching: true,
      refetch: mockRefetchRecommendations,
    };
    mockQuery = {
      data: undefined,
      isPending: true,
      isError: false,
      isFetching: true,
      refetch: mockRefetch,
    };
  });

  it('en obrir un mirador mostra el mapa i el retorn sense controls de cerca', async () => {
    mockParams = { latMirador: '41.5', lonMirador: '2.1', nomMirador: 'Bosc' };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByRole('button', { name: 'Enrere, Els meus miradors' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'A prop meu' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Condicions' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Llista' })).toBeNull();
    expect(screen.getByText('Bosc')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: i18n.t('map.spot.calculate') })).toBeOnTheScreen();
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        camera: expect.objectContaining({ center: [2.1, 41.5] }),
        origin: expect.objectContaining({ lat: 41.5, lon: 2.1, label: 'Bosc' }),
      }),
    );
  });

  it('obre la comparació des de la llista del mapa', async () => {
    mockParams = { catalog: '1' };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('comparison.title') }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/comparacio',
      params: { des: 'llista' },
    });
  });

  it.each(['ca', 'es', 'en'])(
    'una franja passada explica el problema sense reintent (%s)',
    async (language) => {
      await i18n.changeLanguage(language);
      mockParams = { esdevenimentId: 'leonids-2026', lat: '41.98', lon: '2.82' };
      mockRecommendations = {
        ...mockRecommendations,
        isPending: false,
        isError: true,
        isFetching: false,
        error: new ApiError(400, 'franja_passada', 'Franja passada'),
      };
      await render(<MapScreen />, { wrapper: GestureHandlerRootView });
      expect(screen.getByText(i18n.t('recommendations.pastWindow'))).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: i18n.t('map.retry') })).toBeNull();
      // Els resultats d'un fenomen tornen al Calendari (ADR-0043).
      await fireEvent.press(
        screen.getByRole('button', {
          name: i18n.t('nav.backTo', { to: i18n.t('nav.origins.event') }),
        }),
      );
      expect(router.back).toHaveBeenCalledTimes(1);
    },
  );

  it('manté els miradors però amaga els favorits fora del rànquing', async () => {
    mockUser = { id: 'u1' };
    mockViewpoints = [mirador];
    mockFavorites = [favorit];
    mockParams = { esdevenimentId: 'leonids-2026', lat: '41.98', lon: '2.82' };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cluster: false,
        personal: {
          viewpoints: [mirador],
          favorites: [],
        },
        personalPalette: expect.objectContaining({ favorite: colors.far, viewpoint: colors.far }),
      }),
    );
    mockUser = null;
  });

  it('en mode nit, els controls van amb el tema i les capes del canvas amb la paleta normal', async () => {
    // Amb una cerca, perquè hi surti el botó enrere.
    mockParams = { esdevenimentId: 'leonids-2026', lat: '41.98', lon: '2.82' };
    await render(
      <ThemeProvider name="vermell">
        <MapScreen />
      </ThemeProvider>,
      { wrapper: GestureHandlerRootView },
    );
    // Un fenomen no té nit ni hores per ajustar: sense «Filtres» (TG-316).
    expect(screen.queryByRole('button', { name: 'Ajusta la cerca' })).toBeNull();
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        night: true,
        chrome: {
          background: colorsVermell.nit,
          surface: colorsVermell.sheet,
          border: colorsVermell.vora,
          text: colorsVermell.boira,
          link: colorsVermell.lluna,
        },
        userLocationColor: colorsVermell.ubicacio,
        markerPalette: expect.objectContaining({
          background: colors.nit,
          text: colors.lluna,
          shapes: true,
        }),
      }),
    );
    expect(
      screen.getByRole('button', {
        name: i18n.t('nav.backTo', { to: i18n.t('nav.origins.event') }),
      }),
    ).toHaveStyle({
      backgroundColor: colorsVermell.sheet,
    });
    // expo-image rep el color ja processat (ARGB).
    expect(JSON.stringify(screen.toJSON())).toContain(
      `"tintColor":${String(processColor(colorsVermell.lluna))}`,
    );
  });

  it("passa l'estil nocturn, la càmera i l'etiqueta accessible al mapa", async () => {
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByTestId('night-map')).toBeOnTheScreen();
    expect(mockNightMap).toHaveBeenCalledWith(
      expect.objectContaining({
        mapStyle: nightStyle,
        camera,
        accessibilityLabel: 'Mapa nocturn de Catalunya amb el relleu',
        points: { type: 'FeatureCollection', features: [] },
      }),
    );
  });

  it('obre la targeta del marcador i des d’allà la fitxa', async () => {
    mockQuery = {
      ...mockQuery,
      isPending: false,
      isFetching: false,
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [1, 41] },
            properties: {
              id: 'punt-real',
              nom: 'Montsec',
              municipi: 'Àger',
              condicions: {
                nuvols: 0.95,
                foscor: 0.8,
                lluna: 1,
                humitat: null,
                deDia: true,
                foscorEstimada: false,
                humitatCorregida: false,
              },
            },
          },
        ],
      },
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    const props = mockNightMap.mock.calls.at(-1)![0] as {
      onPointPress: (id: string) => Promise<void>;
    };
    await act(async () => props.onPointPress('punt-real'));
    expect(screen.getByText('Montsec')).toBeOnTheScreen();
    expect(screen.getByText('Humitat no disponible')).toBeOnTheScreen();
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Obre la fitxa' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/punt/[id]',
      params: { id: 'punt-real', des: 'mapa' },
    });
  });

  it('obre la llista del catàleg i els seus punts sense un gest al mapa', async () => {
    mockQuery = {
      ...mockQuery,
      isPending: false,
      isFetching: false,
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [1, 41] },
            properties: {
              id: 'baix',
              nom: 'Baix',
              municipi: 'Àger',
              index: { valor: 45, franja: 'jus' },
            },
          },
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [2, 42] },
            properties: {
              id: 'alt',
              nom: 'Alt',
              municipi: 'Girona',
              index: { valor: 85, franja: 'ras' },
            },
          },
        ],
      },
    };
    const view = await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    const legend = screen.getByRole('button', { name: 'Llegenda' });
    // Sense fenomen, la llegenda és la dels núvols, sense xifres (TG-319).
    await fireEvent.press(legend);
    expect(screen.getByText('Alguns núvols')).toBeOnTheScreen();
    expect(screen.queryByText('70–100 · Cel ras')).toBeNull();
    await fireEvent.press(legend);
    expect(screen.queryByText('Alguns núvols')).toBeNull();
    // Amb un fenomen, les franges de l'índex (TG-274).
    await fireEvent.press(screen.getByRole('button', { name: 'Condicions' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Cel estrellat' }));
    await fireEvent.press(legend);
    expect(screen.getByText('70–100 · Cel ras')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Llista' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { catalog: '1', fenomen: 'cel_estrellat' },
    });
    mockParams = { catalog: '1', fenomen: 'cel_estrellat' };
    await view.rerender(<MapScreen />);
    expect(screen.getByRole('header', { name: 'Punts del mapa' })).toBeOnTheScreen();
    expect(screen.getByText('Ordenats per índex')).toBeOnTheScreen();
    expect(screen.getByText('2. Baix')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('1. Alt'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/punt/[id]',
      params: { id: 'alt', des: 'llista' },
    });
  });

  it('amb «Condicions», cada fila de la llista diu com està el cel (TG-319)', async () => {
    mockUser = { id: 'user' };
    mockFavorites = [{ ...favorit, id: 'Montsec' }];
    const conditions = (id: string, nuvols: number) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [1, 41] as [number, number] },
      properties: {
        id,
        nom: id,
        municipi: 'Àger',
        index: { valor: 0, franja: 'tap' as const },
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
    });
    mockQuery = {
      ...mockQuery,
      isPending: false,
      isFetching: false,
      data: {
        type: 'FeatureCollection',
        features: [
          conditions('Montsec', 0.95),
          conditions('Pedraforca', 0.5),
          conditions('Tagamanent', 0.2),
        ],
      },
    };
    mockParams = { catalog: '1' };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByRole('header', { name: 'Llocs del mapa' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Punts del mapa' })).toBeOnTheScreen();
    expect(screen.getByText('Ordenats alfabèticament')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Punt favorit')).toHaveLength(1);
    expect(screen.getByText('Toca un punt per veure’n la fitxa.')).toBeOnTheScreen();
    expect(screen.getByText('Cel ras')).toBeOnTheScreen();
    expect(screen.getByText('Alguns núvols')).toBeOnTheScreen();
    expect(screen.getByText('Tapat')).toBeOnTheScreen();
    const search = screen.getByPlaceholderText(i18n.t('comparison.search'));
    await fireEvent.changeText(search, 'PEDRA');
    expect(screen.getByText('1. Pedraforca')).toBeOnTheScreen();
    expect(screen.queryByText('1. Montsec')).toBeNull();
    await fireEvent.changeText(search, 'inexistent');
    expect(screen.getByText(i18n.t('map.listNoMatches'))).toBeOnTheScreen();
    await fireEvent.changeText(search, '');
    expect(screen.getByText('1. Montsec')).toBeOnTheScreen();
    expect(screen.queryByText(i18n.t('map.listNoMatches'))).toBeNull();
  });

  it('cerca els miradors personals i n’obre el full de lloc', async () => {
    mockParams = { catalog: '1' };
    mockUser = { id: 'user' };
    mockViewpoints = [
      { id: 'm1', nom: 'Turó de casa', lat: 41.5, lon: 2, dataCreacio: '', dataActualitzacio: '' },
    ];
    mockQuery = {
      ...mockQuery,
      data: { type: 'FeatureCollection', features: [] },
      isPending: false,
      isFetching: false,
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByText('Toca un mirador per obrir-lo al mapa.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText(i18n.t('comparison.search')), 'TURO');
    expect(screen.queryByText(i18n.t('map.listNoMatches'))).toBeNull();
    await fireEvent.press(screen.getByText('Turó de casa'));
    expect(router.push).toHaveBeenCalledWith('/mapa');
  });

  it('mostra que està carregant els punts', async () => {
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByText("S'estan carregant els llocs d'observació…")).toBeOnTheScreen();
  });

  it('mostra l’estat buit sense controls de prova', async () => {
    mockQuery = {
      ...mockQuery,
      data: { type: 'FeatureCollection', features: [] },
      isPending: false,
      isFetching: false,
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByText('Encara no hi ha llocs disponibles')).toBeOnTheScreen();
    expect(screen.getByText('Torna-ho a provar més endavant.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('retira l’avís quan arriben punts i els conserva si falla una actualització', async () => {
    const points: MapPoints = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [1, 41] },
          properties: { id: 'test', nom: 'Lloc de test', municipi: '', index: null },
        },
      ],
    };
    mockQuery = { ...mockQuery, data: points, isPending: false, isFetching: false };
    const { rerender } = await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.queryByText('Encara no hi ha llocs disponibles')).toBeNull();
    expect(screen.queryByText("S'estan carregant els llocs d'observació…")).toBeNull();
    mockQuery = { ...mockQuery, isError: true };
    await rerender(<MapScreen />);
    expect(screen.getByText('No hem pogut carregar els llocs')).toBeOnTheScreen();
    expect(mockNightMap).toHaveBeenLastCalledWith(expect.objectContaining({ points }));
    mockQuery = { ...mockQuery, isFetching: true };
    await rerender(<MapScreen />);
    expect(screen.getByText("S'estan carregant els llocs d'observació…")).toBeOnTheScreen();
    expect(
      screen.getByTestId('map-loading-indicator', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Torna-ho a provar' })).toBeNull();
  });

  it('permet tornar a provar sense amagar el mapa quan falla l’API', async () => {
    mockQuery = { ...mockQuery, isPending: false, isError: true, isFetching: false };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByTestId('night-map')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('sense cerca és la pestanya Mapa: no hi ha botó enrere (TG-278)', async () => {
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.queryByRole('button', { name: 'Enrere' })).toBeNull();
  });

  const montsec = (
    extra: Partial<MapPoints['features'][number]['properties']>,
  ): MapPoints['features'][number] => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [0.75, 42.05] },
    properties: { id: 'montsec', nom: 'Montsec', municipi: 'Àger', ...extra },
  });

  it('sense fenomen, de dia: marcadors per núvols i cap avís de dia (TG-319)', async () => {
    mockQuery = {
      ...mockQuery,
      isPending: false,
      isFetching: false,
      data: {
        type: 'FeatureCollection',
        features: [
          montsec({
            index: { valor: 0, franja: 'tap', deDia: true },
            condicions: {
              nuvols: 0.9,
              lluna: 1,
              foscor: 0.8,
              humitat: 1,
              deDia: true,
              foscorEstimada: false,
              humitatCorregida: false,
            },
          }),
        ],
      },
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByRole('button', { name: 'Condicions' })).toBeOnTheScreen();
    expect(screen.queryByText(/És de dia/)).toBeNull();
    expect(screen.getByText('Toca el mapa per consultar qualsevol lloc')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Torna-ho a provar' })).toBeNull();
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({ markers: 'conditions' }),
    );
  });

  it('el full del fenomen tria què mostra el mapa i es tanca (TG-274)', async () => {
    mockQuery = {
      ...mockQuery,
      isPending: false,
      isFetching: false,
      data: { type: 'FeatureCollection', features: [montsec({ index: null })] },
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    const chip = screen.getByRole('button', { name: 'Condicions' });
    expect(chip).toHaveProp(
      'accessibilityHint',
      "Tria si vols veure les condicions o l'índex d'un fenomen",
    );
    await fireEvent.press(chip);
    expect(screen.getByRole('header', { name: 'Què vols veure al mapa?' })).toBeOnTheScreen();
    // Les condicions i els set fenòmens, amb les condicions triades.
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    expect(screen.getByTestId('phenomenon-condicions')).toHaveProp('accessibilityState', {
      selected: true,
    });
    await fireEvent.press(screen.getByRole('radio', { name: 'Via Làctia' }));
    expect(screen.getByRole('button', { name: 'Via Làctia' })).toBeOnTheScreen();
    expect(mockNightMap).toHaveBeenLastCalledWith(expect.objectContaining({ markers: 'index' }));
    // Es pot tornar a les condicions.
    await fireEvent.press(screen.getByRole('button', { name: 'Via Làctia' }));
    await fireEvent.press(screen.getByRole('radio', { name: /^Condicions/ }));
    expect(screen.getByRole('button', { name: 'Condicions' })).toBeOnTheScreen();
  });

  it('un fenomen que ara no passa enlloc: «No hi ha res a veure ara»', async () => {
    mockQuery = {
      ...mockQuery,
      isPending: false,
      isFetching: false,
      data: {
        type: 'FeatureCollection',
        features: [montsec({ index: { valor: 0, franja: 'tap', deDia: false, actiu: false } })],
      },
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    await fireEvent.press(screen.getByRole('button', { name: 'Condicions' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Eclipsi' }));
    expect(screen.getByText('No hi ha res a veure ara.')).toBeOnTheScreen();
    // El suggeriment de tocar el mapa continua: l'avís no és un error.
    expect(screen.getByText('Toca el mapa per consultar qualsevol lloc')).toBeOnTheScreen();
  });

  it('«A prop meu» sense ubicació demana tocar el mapa, i el toc obre el rànquing', async () => {
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    const nearby = screen.getByRole('button', { name: 'A prop meu' });
    expect(nearby).toHaveProp('accessibilityHint', 'Mostra els millors punts a prop teu');
    expect(mockNightMap).toHaveBeenLastCalledWith(expect.objectContaining({ origin: null }));
    await fireEvent.press(nearby);
    expect(
      screen.getByRole('header', { name: "Toca el mapa per triar d'on surts" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'A prop meu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Obre la configuració' })).toBeOnTheScreen();
    const props = mockNightMap.mock.calls.at(-1)![0] as {
      onMapPress: (lat: number, lon: number) => Promise<void>;
    };
    await act(() => props.onMapPress(41.5, 1.9));
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Surt des d’aquí' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/mapa/recomanacions',
      params: { aprop: 'triat', lat: '41.5', lon: '1.9' },
    });
  });

  it('es pot tancar sense triar res', async () => {
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    await fireEvent.press(screen.getByRole('button', { name: 'A prop meu' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
    expect(screen.queryByText("Toca el mapa per triar d'on surts")).toBeNull();
    expect(screen.getByRole('button', { name: 'A prop meu' })).toBeOnTheScreen();
  });
});

describe('MapScreen amb un punt triat (HU05, mockup 04)', () => {
  /** Toca el mapa com ho faria la DOM component. */
  const tapMap = async (lat: number, lon: number) => {
    const props = mockNightMap.mock.calls.at(-1)![0] as {
      onMapPress: (lat: number, lon: number) => Promise<void>;
    };
    await act(async () => props.onMapPress(lat, lon));
  };

  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    mockNightMap.mockClear();
    mockParams = {};
    // Amb punts i de nit: cap avís a dalt que tingui el seu propi «Torna-ho a provar».
    mockQuery = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [0.75, 42.05] },
            properties: {
              id: 'montsec',
              nom: 'Serra del Montsec',
              municipi: 'Àger',
              index: { valor: 87, franja: 'ras', deDia: false },
            },
          },
        ],
      },
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: mockRefetch,
    };
    mockVisibility = { data: undefined, isError: false, error: null, refetch: jest.fn() };
  });

  it('la primera vegada, la pista del tutorial ocupa el lloc de la de sempre i «D’acord» o tocar el mapa la tanquen', async () => {
    mockTutorialHint.visible = true;
    mockTutorialHint.dismiss.mockClear();
    try {
      await render(<MapScreen />);
      expect(screen.getByText('Toca qualsevol lloc del mapa')).toBeOnTheScreen();
      expect(screen.queryByText('Toca el mapa per consultar qualsevol lloc')).toBeNull();

      await fireEvent.press(screen.getByRole('button', { name: "D'acord" }));
      expect(mockTutorialHint.dismiss).toHaveBeenCalledTimes(1);

      await tapMap(42.0112, 1.3089);
      expect(mockTutorialHint.dismiss).toHaveBeenCalledTimes(2);
    } finally {
      mockTutorialHint.visible = false;
    }
  });

  it('convida a tocar el mapa, i el toc ensenya el lloc, el marca i ofereix calcular-ne l’índex', async () => {
    await render(<MapScreen />);
    expect(screen.getByText('Toca el mapa per consultar qualsevol lloc')).toBeOnTheScreen();
    expect(screen.getByLabelText('A prop meu')).toBeOnTheScreen();

    await tapMap(42.0112, 1.3089);
    expect(screen.getByText('Lloc triat')).toBeOnTheScreen();
    expect(screen.queryByText('Toca el mapa per consultar qualsevol lloc')).toBeNull();
    expect(
      screen.getByText(/^A .+ km de Serra del Montsec · no és un punt del catàleg$/),
    ).toBeOnTheScreen();
    expect(screen.getByText('Lat 42,01 · Lon 1,31')).toBeOnTheScreen();
    expect(screen.getByText("Calcula l'índex aquí")).toBeOnTheScreen();
    // La targeta ocupa el lloc del botó: no s'hi superposen.
    expect(screen.queryByLabelText('A prop meu')).toBeNull();
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        origin: expect.objectContaining({ lat: 42.0112, lon: 1.3089, label: 'Lloc triat' }),
      }),
    );

    mockVisibility = {
      ...mockVisibility,
      data: {
        lat: 42.01,
        lon: 1.31,
        sqm: 21.4,
        deDia: false,
        index: {
          valor: 81,
          franja: 'ras',
          hora: '2026-11-16T20:00:00Z',
          foscorEstimada: false,
          factors: { nuvols: 1, foscor: 0.9, lluna: 0.95, sol: 1 },
        },
      },
    };
    await act(async () => fireEvent.press(screen.getByText("Calcula l'índex aquí")));
    expect(screen.getByLabelText('Índex de visibilitat: 81 de 100, Cel ras')).toBeOnTheScreen();
    // L'escala, perquè el número no sembli un percentatge (TG-298).
    expect(screen.getByText('/100')).toBeOnTheScreen();
    expect(screen.getByText("Índex de visibilitat de l'hora en curs (21:00)")).toBeOnTheScreen();
    expect(screen.queryByText("Calcula l'índex aquí")).toBeNull();
  });

  it('fora de Catalunya ho diu sense proposar cap reintent', async () => {
    mockVisibility = {
      ...mockVisibility,
      isError: true,
      error: new ApiError(422, 'fora_de_catalunya', ''),
    };
    await render(<MapScreen />);
    await tapMap(42.9, 3.6);
    await act(async () => fireEvent.press(screen.getByText("Calcula l'índex aquí")));
    expect(screen.getByText('Aquest lloc és fora de Catalunya')).toBeOnTheScreen();
    expect(screen.queryByText('Torna-ho a provar')).toBeNull();
  });

  it('si falla, deixa tornar-ho a provar', async () => {
    mockVisibility = {
      ...mockVisibility,
      isError: true,
      error: new ApiError(503, 'meteo_unavailable', ''),
    };
    await render(<MapScreen />);
    await tapMap(41.9, 2.1);
    await act(async () => fireEvent.press(screen.getByText("Calcula l'índex aquí")));
    expect(screen.getByText("No hem pogut calcular l'índex")).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Torna-ho a provar'));
    expect(mockVisibility.refetch).toHaveBeenCalled();
  });

  it('es tanca i torna «A prop meu»', async () => {
    await render(<MapScreen />);
    await tapMap(41.9, 2.1);
    await act(async () => fireEvent.press(screen.getByLabelText('Tanca')));
    expect(screen.queryByText('Lloc triat')).toBeNull();
    expect(screen.getByLabelText('A prop meu')).toBeOnTheScreen();
  });
});

describe('MapScreen amb «A prop meu» (HU02)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    mockNightMap.mockClear();
    mockRecommendations = {
      error: null,
      data: undefined,
      isPending: true,
      isError: false,
      isFetching: true,
      refetch: mockRefetchRecommendations,
    };
  });

  it('des d’un lloc triat: la capçalera ho diu i el mapa en marca el punt de sortida', async () => {
    mockParams = { aprop: 'triat', lat: '41.5', lon: '1.9' };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByRole('header', { name: /A prop meu/ })).toBeOnTheScreen();
    expect(screen.getByText('Des del punt triat')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'A prop meu' })).toBeNull();
    expect(screen.getByTestId('ranking-safe-area')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Plega la llista' }));
    expect(screen.getByRole('button', { name: 'Desplega la llista' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Desplega la llista' }));
    expect(screen.getByLabelText('Buscant els millors punts…')).toBeOnTheScreen();
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        origin: expect.objectContaining({ lat: 41.5, lon: 1.9, label: "D'on surts" }),
        cluster: false,
      }),
    );
  });
});

describe('MapScreen amb una cerca (TG-102, mockup 03)', () => {
  /** Hora local fixa, sigui quina sigui la zona del sistema on corren els tests. */
  // Hora de Catalunya (+02:00 a l'octubre), sigui quina sigui la zona del qui passa els tests.
  const at = (hour: number) =>
    new Date(`2026-10-22T${String(hour).padStart(2, '0')}:00:00+02:00`).toISOString();
  const punt = (
    id: string,
    nom: string,
    valor: number | null,
    tempsEstimat: number,
  ): Recomanacio => ({
    id,
    nom,
    municipi: '',
    lat: 42,
    lon: 1,
    distanciaKm: 80,
    tempsEstimat,
    millorHora:
      valor === null
        ? null
        : {
            hora: at(2),
            valor,
            franja: valor >= 70 ? 'ras' : 'jus',
            factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1 },
            foscorEstimada: false,
          },
    mitjana: valor,
    horesAmbIndex: valor === null ? 0 : 8,
  });
  const resposta = (punts: Recomanacio[]): RecomanacionsResposta => ({
    data: '2026-10-21',
    tempsMaxim: 150,
    radiKm: 150,
    franja: { desDe: at(22), finsA: at(6) },
    total: punts.length,
    punts,
  });

  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    jest.mocked(router.push).mockClear();
    mockRefetchRecommendations.mockClear();
    mockRecommendations = {
      error: null,
      data: undefined,
      isPending: true,
      isError: false,
      isFetching: true,
      refetch: mockRefetchRecommendations,
    };
    mockParams = {
      objectiu: 'pluja_estels',
      lat: '41.98',
      lon: '2.82',
      data: nightOf(new Date()),
      desDe: '22',
      finsA: '6',
      tempsMaxim: '150',
      lloc: 'Girona',
    };
  });

  it('ensenya la cerca, la llegenda, els tres millors punts i els seus marcadors', async () => {
    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      data: resposta([
        punt('montsec', 'Serra del Montsec', 87, 135),
        punt('prades', 'Muntanyes de Prades', 81, 100),
        punt('montsant', 'Serra de Montsant', 78, 115),
        punt('cadi', 'Serra del Cadí', null, 150),
      ]),
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });

    expect(screen.getByRole('header', { name: /Pluja d'estels, aquesta nit/ })).toBeOnTheScreen();
    expect(screen.getByText('Des de Girona, fins a 2 h 30 min')).toBeOnTheScreen();
    expect(screen.getByText('Justet')).toBeOnTheScreen();
    // TG-316: la llegenda de l'escala i «Filtres», que obre «Ajusta la cerca» (07B).
    expect(screen.getByText('Índex sobre 100: com més alt, millor es veu')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ajusta la cerca' })).toBeOnTheScreen();
    expect(
      screen.getByRole('header', { name: 'Millors punts per a aquesta nit' }),
    ).toBeOnTheScreen();
    // Sense cerca no hi ha l'avís del catàleg, encara que `/punts` no hagi carregat.
    expect(screen.queryByText("S'estan carregant els llocs d'observació…")).toBeNull();

    const montsec = screen.getByRole('button', { name: /^1r: Serra del Montsec/ });
    expect(montsec).toHaveAccessibleName(
      '1r: Serra del Montsec. Índex de visibilitat: 87 de 100, Cel ras. Millor hora: 02:00. 2 h 15 min en cotxe',
    );
    expect(screen.queryByText('Serra del Cadí')).toBeNull();

    // Amb un rànquing, sense grups i amb la càmera als punts i a l'origen (Girona).
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cluster: false,
        fit: expect.objectContaining({
          bounds: [
            [1, 41.98],
            [2.82, 42],
          ],
        }),
      }),
    );

    // El número del marcador és el de la fila: la millor hora.
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        points: expect.objectContaining({
          features: expect.arrayContaining([
            expect.objectContaining({
              properties: expect.objectContaining({
                id: 'montsec',
                index: { valor: 87, franja: 'ras' },
              }),
            }),
            expect.objectContaining({
              properties: expect.objectContaining({ id: 'cadi', index: null }),
            }),
          ]),
        }),
      }),
    );

    await fireEvent.press(screen.getByRole('button', { name: "Mostra'ls tots" }));
    expect(
      screen.getByRole('button', { name: /^4t: Serra del Cadí. Encara sense previsió/ }),
    ).toBeOnTheScreen();

    await fireEvent.press(montsec);
    expect(screen.queryByTestId('ranking-safe-area')).toBeNull();
    expect(screen.getByText('02:00', { exact: false })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
    expect(screen.getByTestId('ranking-safe-area')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^1r: Serra del Montsec/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Obre la fitxa' }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/punt/[id]',
      params: { id: 'montsec', des: 'resultats', data: nightOf(new Date()) },
    });
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('recommendations.showLess') }));
    expect(screen.queryByRole('button', { name: /^4t: Serra del Cadí/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^1r: Serra del Montsec/ })).toBeOnTheScreen();
  });

  it('el full es plega per veure el mapa, i la càmera aprofita l’espai', async () => {
    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      data: resposta([
        punt('montsec', 'Serra del Montsec', 87, 135),
        punt('prades', 'Muntanyes de Prades', 81, 100),
      ]),
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    const lastFit = () =>
      (mockNightMap.mock.calls.at(-1)![0] as { fit: { padding: { bottom: number } } }).fit;
    const open = lastFit().padding.bottom;

    await fireEvent.press(screen.getByRole('button', { name: 'Plega la llista' }));
    expect(screen.queryByText('Serra del Montsec')).toBeNull();
    expect(lastFit().padding.bottom).toBeLessThan(open);

    await fireEvent.press(screen.getByRole('button', { name: 'Desplega la llista' }));
    expect(screen.getByText('Serra del Montsec')).toBeOnTheScreen();
    expect(lastFit().padding.bottom).toBe(open);
  });

  it('mentre carrega ho diu, i si falla es pot tornar a provar', async () => {
    const { rerender } = await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByLabelText('Buscant els millors punts…')).toBeOnTheScreen();

    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      isError: true,
    };
    await rerender(<MapScreen />);
    expect(screen.getByText('No hem pogut carregar les recomanacions')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(mockRefetchRecommendations).toHaveBeenCalledTimes(1);
  });

  it('sense cap punt dins del radi, proposa ampliar la distància', async () => {
    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      data: resposta([]),
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByText('No hi ha cap punt a menys de 2 h 30 min')).toBeOnTheScreen();
    expect(screen.getByText('Amplia la distància o tria una altra nit.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: "Mostra'ls tots" })).toBeNull();
  });

  it('mostra el fenomen, la nit resolta per l’API i els punts sense previsió per distància', async () => {
    const name = 'Eclipsi lunar penombral, visible sencer des de tot Catalunya i les Illes';
    mockParams = {
      esdevenimentId: 'eclipsi-2027',
      eventName: name,
      eventWhen: 'Nit del 20 al 21 de febrer',
      lat: '41.98',
      lon: '2.82',
      lloc: 'Girona',
    };
    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      data: {
        ...resposta([punt('montsec', 'Serra del Montsec', null, 45)]),
        data: '2027-02-20',
        tempsMaxim: null,
        radiKm: null,
        avis: 'sense_previsio',
        esdeveniment: { id: 'eclipsi-2027', inici: at(22), maxim: null, fi: at(6) },
      },
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByRole('header', { name: /Eclipsi lunar penombral/ })).toBeOnTheScreen();
    expect(screen.getByText(name).props.numberOfLines).toBeUndefined();
    expect(screen.getByText('ds. 20 febr.')).toBeOnTheScreen();
    expect(screen.getByText('Rànquing de millors punts')).toBeOnTheScreen();
    expect(screen.getByText('Des de Girona · sense límit de distància')).toBeOnTheScreen();
    expect(screen.getByText('80 km en línia recta')).toBeOnTheScreen();
    const notice = screen.getByText(i18n.t('recommendations.noEventForecast'));
    expect(notice.props.numberOfLines).toBeUndefined();
    const row = screen.getByRole('button', {
      name: /^1r: Serra del Montsec. Encara sense previsió/,
    });
    // Sense previsió cap punt es destaca com si fos el millor per observar.
    expect(StyleSheet.flatten(row.props.style).backgroundColor).toBeUndefined();
    expect(mockNightMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cluster: false,
        points: expect.objectContaining({
          features: [
            expect.objectContaining({
              properties: expect.objectContaining({ id: 'montsec', index: null }),
            }),
          ],
        }),
      }),
    );
    await fireEvent.press(row);
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/punt/[id]',
      params: {
        id: 'montsec',
        des: 'resultats',
        data: '2027-02-20',
        esdevenimentId: 'eclipsi-2027',
      },
    });
    expect(screen.queryByText('Amaga el rànquing')).toBeNull();
    await fireEvent(screen.getByTestId('ranking-sheet'), 'layout', {
      nativeEvent: { layout: { height: 360 } },
    });
    await act(() =>
      fireGestureHandler(getByGestureTestId('ranking-sheet-pan'), [
        { state: State.BEGAN, translationY: 0 },
        { state: State.ACTIVE, translationY: 0 },
        { state: State.ACTIVE, translationY: 250 },
        { state: State.END, translationY: 250, velocityY: 0 },
      ]),
    );
    expect(screen.queryByText(i18n.t('recommendations.noEventForecast'))).toBeNull();
    expect(screen.queryByText('Rànquing de millors punts')).toBeNull();
    expect(screen.getByRole('button', { name: 'Mostra el rànquing' })).toBeOnTheScreen();
    expect(screen.getByTestId('night-map')).toBeOnTheScreen();
    expect(screen.queryByText('Mostra el rànquing')).toBeNull();
    await act(() =>
      fireGestureHandler(getByGestureTestId('ranking-sheet-pan'), [
        { state: State.BEGAN, translationY: 0 },
        { state: State.ACTIVE, translationY: 0 },
        { state: State.ACTIVE, translationY: -250 },
        { state: State.END, translationY: -250, velocityY: 0 },
      ]),
    );
    expect(screen.getByText('Rànquing de millors punts')).toBeOnTheScreen();
    expect(screen.getByText(i18n.t('recommendations.noEventForecast'))).toBeOnTheScreen();
  });

  it('manté la data preomplerta durant la càrrega i permet reintentar un error', async () => {
    mockParams = {
      esdevenimentId: 'leonids-2026',
      eventName: 'Leònids',
      eventWhen: '18 de novembre',
      lat: '41.98',
      lon: '2.82',
    };
    const { rerender } = await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByText('Leònids')).toBeOnTheScreen();
    expect(screen.getByText('18 de novembre')).toBeOnTheScreen();
    expect(screen.getByLabelText('Buscant els millors punts…')).toBeOnTheScreen();
    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      isError: true,
    };
    await rerender(<MapScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(mockRefetchRecommendations).toHaveBeenCalledTimes(1);
  });

  it.each(['ca', 'es', 'en'])(
    'explica qualitat i proximitat i mostra la distància en %s',
    async (language) => {
      await i18n.changeLanguage(language);
      mockParams = {
        esdevenimentId: 'leonids-2026',
        eventName: 'Leònids',
        lat: '41.98',
        lon: '2.82',
      };
      mockRecommendations = {
        ...mockRecommendations,
        isPending: false,
        isFetching: false,
        data: {
          ...resposta([{ ...punt('prop', 'Punt proper', 85, 20), distanciaKm: 1.2 }]),
          tempsMaxim: null,
          radiKm: null,
        },
      };
      await render(<MapScreen />, { wrapper: GestureHandlerRootView });
      expect(screen.getByText(i18n.t('recommendations.eventRanking'))).toBeOnTheScreen();
      const hint = screen.getByText(i18n.t('recommendations.qualityDistanceHint'));
      expect(hint.props.numberOfLines).toBeUndefined();
      expect(screen.getByText(i18n.t('recommendations.fromHereUnlimited'))).toBeOnTheScreen();
      const distance = i18n.t('recommendations.distance', {
        km: language === 'en' ? '1.2' : '1,2',
      });
      expect(screen.getByText(distance)).toBeOnTheScreen();
      expect(screen.getByText(distance).props.numberOfLines).toBeUndefined();
      expect(
        screen.getByRole('button', { name: new RegExp(distance.replace('.', '\\.')) }),
      ).toBeOnTheScreen();
    },
  );

  it('sense cap punt publicat no anuncia un radi ni proposa ampliar un límit inexistent', async () => {
    mockParams = {
      esdevenimentId: 'leonids-2026',
      eventName: 'Leònids',
      lat: '41.98',
      lon: '2.82',
    };
    mockRecommendations = {
      ...mockRecommendations,
      isPending: false,
      isFetching: false,
      data: { ...resposta([]), tempsMaxim: null, radiKm: null },
    };
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    expect(screen.getByText('Encara no hi ha punts disponibles')).toBeOnTheScreen();
    expect(screen.getByText('Torna-ho a provar més endavant.')).toBeOnTheScreen();
  });

  it.each(['ios', 'android'] as const)(
    'a %s, el full no deixa marge per a la barra de pestanyes, que ja queda a sota',
    async (platform) => {
      const original = Platform.OS;
      Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
      try {
        await render(<MapScreen />, { wrapper: GestureHandlerRootView });
        const safeArea = screen.getByTestId('ranking-safe-area');
        expect(safeArea.props.edges).toBeUndefined();
        expect(
          StyleSheet.flatten(screen.getByTestId('ranking-sheet').props.style).paddingBottom,
        ).toBe(8);
        await fireEvent.press(screen.getByRole('button', { name: 'Plega la llista' }));
        expect(screen.getByRole('button', { name: 'Desplega la llista' })).toBeOnTheScreen();
        await fireEvent.press(screen.getByRole('button', { name: 'Desplega la llista' }));
        expect(screen.getByRole('button', { name: 'Plega la llista' })).toBeOnTheScreen();
      } finally {
        Object.defineProperty(Platform, 'OS', { configurable: true, value: original });
      }
    },
  );

  it('el lector de pantalla pot plegar i recuperar el full sense arrossegar-lo', async () => {
    await render(<MapScreen />, { wrapper: GestureHandlerRootView });
    await fireEvent(
      screen.getByRole('button', { name: 'Plega la llista' }),
      'accessibilityAction',
      {
        nativeEvent: { actionName: 'activate' },
      },
    );
    expect(screen.queryByLabelText('Buscant els millors punts…')).toBeNull();
    await fireEvent(
      screen.getByRole('button', { name: 'Desplega la llista' }),
      'accessibilityAction',
      {
        nativeEvent: { actionName: 'activate' },
      },
    );
    expect(screen.getByLabelText('Buscant els millors punts…')).toBeOnTheScreen();
    await fireEvent(screen.getByRole('button', { name: 'Plega la llista' }), 'accessibilityEscape');
    expect(screen.getByRole('button', { name: 'Desplega la llista' })).toBeOnTheScreen();
    expect(screen.getByTestId('night-map')).toBeOnTheScreen();
  });
});
