import type { Recomanacio } from '@talaia/shared';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { processColor } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { type ThemeName, ThemeProvider } from '@/core/theme/theme';
import { colorsVermell } from '@/core/theme/tokens';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { addDays, nightOf } from '../exploreModel';
import { ExploreScreen } from '../ExploreScreen';
import { getCurrentPlace } from '../locationRepository';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('../locationRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const { CURRENT_PLACE_KEY } = jest.requireActual('../locationKeys');
  const getCurrentPlace = jest.fn();
  return {
    getCurrentPlace,
    useCurrentPlaceQuery: () =>
      useQuery({ queryKey: CURRENT_PLACE_KEY, queryFn: getCurrentPlace, retry: false }),
  };
});

const MONTSEC = {
  id: 'montsec',
  nom: 'Serra del Montsec',
  municipi: 'Àger',
  tempsEstimat: 135,
  millorHora: { hora: '2026-12-08T00:00:00Z', valor: 87, franja: 'ras' },
} as unknown as Recomanacio;
let mockRecommendations: Record<string, unknown> = { isPending: true, isFetching: true };
jest.mock('../../recommendations/recommendationsRepository', () => ({
  useRecommendationsQuery: () => mockRecommendations,
}));
jest.mock('../../calendar/calendarRepository', () => ({
  useUpcomingEventsQuery: () => ({ isPending: false, data: { data: [] } }),
}));
jest.mock('../interestsRepository', () => ({ useInterestsQuery: () => ({ data: [] }) }));
jest.mock('../../point/favoritesRepository', () => ({
  useFavoritesQuery: () => ({ data: [] }),
}));
jest.mock('../../auth/useAuthViewModel', () => ({
  useAuthViewModel: () => ({ user: { id: 'u1' } }),
}));

const push = jest.fn();
jest.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

function renderScreen(theme: ThemeName = 'normal') {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <ThemeProvider name={theme}>
        <GestureHandlerRootView>
          <SafeAreaProvider initialMetrics={METRICS}>
            <QueryWrapper>{children}</QueryWrapper>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </ThemeProvider>
    );
  }
  return render(<ExploreScreen />, { wrapper: Wrapper });
}

// Pantalla sencera: en paral·lel amb la resta, l'entorn de Skia endarrereix el primer render.
jest.setTimeout(15_000);

describe('ExploreScreen (TG-316, pantalla 05A)', () => {
  beforeEach(async () => {
    push.mockReset();
    mockRecommendations = { isPending: true, isFetching: true };
    jest
      .mocked(getCurrentPlace)
      .mockResolvedValue({ status: 'ready', place: { name: 'Girona', lat: 41.98, lon: 2.82 } });
    await i18n.changeLanguage('ca');
  });

  it('«Explora» i el subtítol, dins de l’àrea segura de dalt; la pregunta és el primer botó', async () => {
    await renderScreen();
    const safeArea = screen.getByTestId('explore-safe-area');
    expect(safeArea.props.edges).toMatchObject({ top: 'additive', bottom: 'off' });
    expect(within(safeArea).getByRole('header', { name: 'Explora' })).toBeOnTheScreen();
    expect(screen.getByText('On i quan mirar el cel')).toBeOnTheScreen();
    // Abans hi ha només la campana de la capçalera.
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toHaveAccessibleName('Alertes');
    expect(buttons[1]).toHaveAccessibleName('Què vols veure?');
    // Es llegeix com un cercador: amb exemples, i la nit a part, a sota (proposta A, 08/12).
    expect(screen.getByText("Cel estrellat, Pluja d'estels, Via Làctia")).toBeOnTheScreen();
    expect(screen.getByText('Ajusta')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Ajusta la cerca: Aquesta nit · 2 h 30 min en cotxe' }),
    ).toBeOnTheScreen();
  });

  it('ja no hi ha el formulari, «Aviat» ni «Troba el millor lloc»', async () => {
    await renderScreen();
    expect(screen.queryByText('Troba el millor lloc')).toBeNull();
    expect(screen.queryByText('Aviat')).toBeNull();
    expect(screen.queryByText('Crea una alerta')).toBeNull();
  });

  it('la campana obre les alertes', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Alertes' }));
    expect(push).toHaveBeenCalledWith('/alertes');
  });

  it('en mode nit, la campana es tenyeix com el text', async () => {
    await renderScreen('vermell');
    // expo-image rep el color ja processat (ARGB), com a ThemeProvider.test.tsx.
    expect(screen.getByTestId('explore-alert-icon').props.tintColor).toBe(
      processColor(colorsVermell.lluna),
    );
  });

  it.each([
    ['es', 'Alertas', '¿Qué quieres ver?'],
    ['en', 'Alerts', 'What do you want to see?'],
  ])('està traduït (%s)', async (language, alerts, ask) => {
    await i18n.changeLanguage(language);
    await renderScreen();
    expect(screen.getByRole('button', { name: alerts })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: ask })).toBeOnTheScreen();
  });

  it('mentre carrega, la targeta d’aquesta nit és un esquelet', async () => {
    await renderScreen();
    expect(screen.getByText('Aquesta nit, a prop teu')).toBeOnTheScreen();
    expect(await screen.findByTestId('tonight-skeleton')).toBeOnTheScreen();
  });

  it('amb el resultat, ensenya el punt, l’índex amb escala i «Obre la fitxa»', async () => {
    mockRecommendations = {
      isPending: false,
      isError: false,
      isFetching: false,
      data: { data: '2026-12-07', punts: [MONTSEC] },
    };
    await renderScreen();
    expect(await screen.findByText('Serra del Montsec')).toBeOnTheScreen();
    expect(screen.getByText('Àger · 2 h 15 min en cotxe')).toBeOnTheScreen();
    expect(screen.getByText('Millor moment: 01:00')).toBeOnTheScreen();
    expect(screen.getByLabelText('Índex de visibilitat: 87 de 100, Cel ras')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Obre la fitxa' }));
    expect(push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/punt/[id]' }));
  });

  it('si falla, «Torna-ho a provar»', async () => {
    const refetch = jest.fn();
    mockRecommendations = { isPending: false, isError: true, isFetching: false, refetch };
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Torna-ho a provar' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('«Què vols veure?» obre el full amb els objectius, i un toc mostra els resultats', async () => {
    await renderScreen();
    await screen.findByTestId('tonight-skeleton');
    await fireEvent.press(screen.getByRole('button', { name: 'Què vols veure?' }));
    // El títol del full i, a sota, els apartats: «Fenòmens», no una altra vegada «Què vols veure».
    expect(screen.getByRole('header', { name: 'Fenòmens' })).toBeOnTheScreen();
    expect(screen.getByText(/^Toca'n un i hi vas directament/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel·la' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Via Làctia' }));
    expect(push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: expect.objectContaining({ objectiu: 'via_lactia', lloc: 'Girona' }),
    });
  });

  it('la casella «Constel·lacions» del full obre la llista de constel·lacions', async () => {
    await renderScreen();
    await screen.findByTestId('tonight-skeleton');
    await fireEvent.press(screen.getByRole('button', { name: 'Què vols veure?' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Constel·lacions' }));
    expect(push).toHaveBeenCalledWith('/constellacions');
  });

  it('el xip de la nit obre «Ajusta la cerca», amb el calendari i les hores', async () => {
    await renderScreen();
    await screen.findByTestId('tonight-skeleton');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ajusta la cerca: Aquesta nit · 2 h 30 min en cotxe' }),
    );
    expect(screen.getByRole('header', { name: 'Ajusta la cerca' })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Aquesta nit' })).toBeSelected();
    expect(screen.getByText('2 h 30 min en cotxe')).toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Hores: Tota la nit, De 22:00 a 06:00' }),
    );
    expect(screen.getByRole('header', { name: 'Franja horària' })).toBeOnTheScreen();
    await fireEvent(screen.getByRole('adjustable', { name: 'Des de' }), 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
    expect(screen.getByRole('button', { name: 'Hores: De 21:00 a 06:00' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Un altre dia' }));
    expect(screen.getByRole('header', { name: 'Tria el dia' })).toBeOnTheScreen();
  });

  it('en triar un altre dia, el tercer botó en mostra la data: sempre n’hi ha tres', async () => {
    await renderScreen();
    await screen.findByTestId('tonight-skeleton');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ajusta la cerca: Aquesta nit · 2 h 30 min en cotxe' }),
    );
    await fireEvent.press(screen.getByRole('tab', { name: 'Un altre dia' }));

    // D'aquí a tres nits (si és el mes que ve, primer s'hi passa).
    const tonight = nightOf(new Date());
    const target = addDays(tonight, 3);
    const monthsOf = i18n.t('explore.calendar.monthsOf', { returnObjects: true }) as string[];
    const label = i18n.t('explore.calendar.day', {
      day: Number(target.slice(8, 10)),
      month: monthsOf[Number(target.slice(5, 7)) - 1],
    });
    if (target.slice(0, 7) !== tonight.slice(0, 7)) {
      await fireEvent.press(screen.getByRole('button', { name: 'Mes següent' }));
    }
    await fireEvent.press(screen.getByRole('button', { name: label }));

    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.queryByRole('tab', { name: 'Un altre dia' })).toBeNull();
    expect(
      screen.getByRole('tab', { name: /^(dg|dl|dt|dc|dj|dv|ds)\. \d{1,2} \S+$/ }),
    ).toBeSelected();
  });

  it('«Mostra els resultats» busca amb els valors ajustats', async () => {
    await renderScreen();
    await screen.findByTestId('tonight-skeleton');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ajusta la cerca: Aquesta nit · 2 h 30 min en cotxe' }),
    );
    await fireEvent.press(screen.getByRole('tab', { name: 'Demà' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mostra els resultats' }));
    expect(push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: expect.objectContaining({ objectiu: 'cel_estrellat', tempsMaxim: '150' }),
    });
    expect(
      screen.getByRole('button', { name: 'Ajusta la cerca: Demà · 2 h 30 min en cotxe' }),
    ).toBeOnTheScreen();
  });
});
