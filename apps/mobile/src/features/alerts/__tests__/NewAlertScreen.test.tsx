import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError } from '@/core/api/httpClient';
import { colors } from '@/core/theme/tokens';
import i18n from '@/core/i18n';
import { getCurrentPlace, placeName } from '@/features/explore/locationRepository';
import { fetchRecommendations } from '@/features/recommendations/recommendationsRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { alertsRepository } from '../alertsRepository';
import { NewAlertScreen } from '../NewAlertScreen';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/notifications/PushRegistrationProvider', () => ({
  usePushPermission: jest.fn(() => ({
    permission: 'granted',
    registered: true,
    requestPermission: jest.fn(),
  })),
}));
jest.mock('@/features/explore/locationRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const { CURRENT_PLACE_KEY } = jest.requireActual('@/features/explore/locationKeys');
  const getCurrentPlace = jest.fn();
  return {
    getCurrentPlace,
    askForLocation: (refetch: () => Promise<unknown>) => refetch(),
    placeName: jest.fn(),
    useCurrentPlaceQuery: () =>
      useQuery({ queryKey: CURRENT_PLACE_KEY, queryFn: getCurrentPlace, retry: false }),
  };
});
jest.mock('../alertsRepository', () => ({
  ...jest.requireActual('../alertsRepository'),
  alertsRepository: { create: jest.fn(), list: jest.fn() },
}));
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
// El mapa és un WebView (DOM component): aquí n'hi ha prou amb les props que rep.
const mockZoneMap = jest.fn();
jest.mock('../ZonePickerMap', () => (props: unknown) => {
  mockZoneMap(props);
  return null;
});

const back = jest.fn();
jest.mocked(useRouter).mockReturnValue({ back } as unknown as ReturnType<typeof useRouter>);
const mockedCreate = jest.mocked(alertsRepository.create);

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

function renderScreen() {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={METRICS}>
          <QueryWrapper>{children}</QueryWrapper>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }
  return render(<NewAlertScreen />, { wrapper: Wrapper });
}

const increment = { nativeEvent: { actionName: 'increment' } };
const ready = () => screen.findByLabelText('Girona, Ubicació actual');

// Pantalla sencera: en paral·lel amb la resta, l'entorn de Skia endarrereix el primer render.
jest.setTimeout(15_000);

describe('NewAlertScreen', () => {
  beforeEach(async () => {
    back.mockReset();
    mockedCreate.mockReset();
    mockZoneMap.mockReset();
    jest
      .mocked(getCurrentPlace)
      .mockResolvedValue({ status: 'ready', place: { name: 'Girona', lat: 41.98, lon: 2.82 } });
    await i18n.changeLanguage('ca');
  });

  it('mostra totes les seccions del mockup 11 amb els valors per defecte', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Nova alerta' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tanca' })).toBeOnTheScreen();
    expect(screen.getByText('Què vols veure')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cel estrellat' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Posta de sol. Aviat' })).toBeDisabled();
    expect(screen.getByRole('tab', { name: 'La meva ubicació' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Una zona concreta' })).toBeOnTheScreen();
    expect(await ready()).toBeOnTheScreen();
    expect(screen.getByRole('adjustable', { name: 'Distància màxima' })).toBeOnTheScreen();
    expect(screen.getByText('2 h 30 min')).toBeOnTheScreen();
    expect(screen.getByRole('adjustable', { name: 'Índex mínim' })).toBeOnTheScreen();
    expect(screen.getByText("Quan t'avisem")).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'A una hora concreta. Cada nit a les 18:00' }),
    ).toBeSelected();
    expect(screen.getByLabelText("Avisa'm a les 18:00, Canvia")).toBeOnTheScreen();
    expect(screen.getByText(/aquella nit no t'avisem/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeEnabled();
  });

  it('a dalt, l’alerta en una frase; sota cada camp, què vol dir; al final, la mostra de l’avís (TG-318)', async () => {
    await renderScreen();
    expect(screen.getByTestId('alert-summary')).toHaveTextContent(
      "Cada nit a les 18:00, avisa'm si l'índex de cel estrellat és de 75 o més a menys de 2 h 30 min en cotxe de la meva ubicació.",
    );
    expect(screen.getByText(/^Tria què vols mirar/)).toBeOnTheScreen();
    expect(screen.getByText(/^D'on surts/)).toBeOnTheScreen();
    expect(screen.getByText("Comptat des d'on surts.")).toBeOnTheScreen();
    expect(screen.getByText(/^70 o més és cel ras/)).toBeOnTheScreen();
    expect(screen.getByText('Així et sortirà')).toBeOnTheScreen();
    expect(
      screen.getByText('Bona nit per observar a un punt a menys de 2 h 30 min en cotxe'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Via Làctia' }));
    expect(screen.getByTestId('alert-summary')).toHaveTextContent(/l'índex de Via Làctia/);
  });

  it('el paràmetre objectiu de la ruta tria el fenomen', async () => {
    const QueryWrapper = createQueryWrapper();
    await render(<NewAlertScreen goal="pluja_estels" />, {
      wrapper: ({ children }: PropsWithChildren) => (
        <GestureHandlerRootView>
          <SafeAreaProvider initialMetrics={METRICS}>
            <QueryWrapper>{children}</QueryWrapper>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      ),
    });
    expect(screen.getByRole('button', { name: "Pluja d'estels" })).toBeSelected();
  });

  it('el títol i la ✕ queden dins de l’àrea segura de dalt i fora del formulari desplaçable', async () => {
    await renderScreen();
    const safeArea = screen.getByTestId('new-alert-safe-area');
    expect(safeArea.props.edges).toMatchObject({ top: 'additive', bottom: 'off' });
    expect(within(safeArea).getByRole('header', { name: 'Nova alerta' })).toBeOnTheScreen();
    expect(within(safeArea).getByRole('button', { name: 'Tanca' })).toBeOnTheScreen();
    expect(
      within(screen.getByTestId('new-alert-scroll')).queryByRole('button', { name: 'Tanca' }),
    ).toBeNull();
  });

  it('a iOS, el final del formulari s’aparta de la barra de pestanyes (TG-267)', async () => {
    await renderScreen();
    const scroll = screen.getByTestId('new-alert-scroll');
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(within(scroll).getByRole('button', { name: "Crea l'alerta" })).toBeOnTheScreen();
    // Una alerta nova encara no es pot eliminar (HU20 és d'«Edita l'alerta»).
    expect(screen.queryByRole('button', { name: "Elimina l'alerta" })).toBeNull();
  });

  it('els rètols llargs es poden partir en lloc de tapar el valor o sortir de la pantalla', async () => {
    await i18n.changeLanguage('es');
    await renderScreen();
    for (const text of ['Nueva alerta', 'Distancia máxima', 'Índice mínimo']) {
      expect(StyleSheet.flatten(screen.getByText(text).props.style)).toMatchObject({
        flexShrink: 1,
      });
    }
  });

  it('la barra de l’índex té els tres colors de les franges i el valor, el de la seva', async () => {
    await renderScreen();
    const segments = screen.getAllByTestId('slider-segment');
    expect(segments.map((segment) => StyleSheet.flatten(segment.props.style))).toEqual([
      { flex: 40, backgroundColor: colors.tap },
      { flex: 30, backgroundColor: colors.jus },
      { flex: 30, backgroundColor: colors.ras },
    ]);
    expect(StyleSheet.flatten(screen.getByText('75, cel ras').props.style)).toMatchObject({
      color: colors.ras,
    });
    await fireEvent(
      screen.getByRole('adjustable', { name: 'Índex mínim' }),
      'accessibilityAction',
      { nativeEvent: { actionName: 'decrement' } },
    );
    expect(StyleSheet.flatten(screen.getByText('70, cel ras').props.style)).toMatchObject({
      color: colors.ras,
    });
  });

  it('el fenomen, la distància i els avisos reflecteixen la selecció', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Via Làctia' }));
    expect(screen.getByRole('button', { name: 'Via Làctia' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Cel estrellat' })).not.toBeSelected();

    await fireEvent(
      screen.getByRole('adjustable', { name: 'Distància màxima' }),
      'accessibilityAction',
      increment,
    );
    expect(screen.getByText('2 h 45 min')).toBeOnTheScreen();

    // Els dos tipus d'avís s'exclouen: triar-ne un desmarca l'altre i amaga l'hora.
    const reach = "En arribar a l'índex. Quan l'índex arribi a 75";
    await fireEvent.press(screen.getByRole('button', { name: reach }));
    expect(screen.getByRole('button', { name: reach })).toBeSelected();
    expect(
      screen.getByRole('button', { name: 'A una hora concreta. Cada nit a les 18:00' }),
    ).not.toBeSelected();
    expect(screen.queryByLabelText("Avisa'm a les 18:00, Canvia")).toBeNull();
    expect(screen.queryByText(/aquella nit no t'avisem/)).toBeNull();
  });

  it('l’hora de l’avís s’obre en un full amb una roda', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText("Avisa'm a les 18:00, Canvia"));
    expect(await screen.findByText("Hora de l'avís")).toBeOnTheScreen();
    expect(screen.getByTestId('wheel-notify-hour')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Fet' })).toBeOnTheScreen();
  });

  it('«Una zona concreta» obre el mapa i, en triar-la, la fila en diu el nom', async () => {
    jest.mocked(placeName).mockResolvedValue('Berga');
    await renderScreen();
    await ready();

    await fireEvent.press(screen.getByRole('tab', { name: 'Una zona concreta' }));
    expect(await screen.findByText('Tria la zona')).toBeOnTheScreen();
    expect(screen.getByText("Mou el mapa fins que l'agulla quedi on vols.")).toBeOnTheScreen();
    const mapProps = mockZoneMap.mock.lastCall?.[0] as {
      center: unknown;
      onCenterChange: (center: { lat: number; lon: number }) => Promise<void>;
    };
    expect(mapProps.center).toEqual({ lat: 41.98, lon: 2.82 });

    await mapProps.onCenterChange({ lat: 42.1, lon: 1.85 });
    await fireEvent.press(screen.getByRole('button', { name: 'Tria aquesta zona' }));
    expect(await screen.findByLabelText('Berga, Canvia')).toBeOnTheScreen();
  });

  it('«Crea l’alerta» desa, diu quants punts ja hi arriben i torna a la llista; la ✕ hi torna sense desar', async () => {
    mockedCreate.mockResolvedValue({} as never);
    jest.mocked(fetchRecommendations).mockResolvedValue({
      punts: [{ nom: 'Rocacorba', distanciaKm: 10, millorHora: { valor: 81 } }],
    } as never);
    await renderScreen();
    await ready();

    await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(mockedCreate).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: "Crea l'alerta" }));
    expect(mockedCreate.mock.calls[0]?.[0]).toMatchObject({
      objectiu: 'cel_estrellat',
      distanciaMaxKm: 115,
      indexMinim: 75,
      avisaEnArribar: false,
      horaAvis: 18,
    });
    expect(
      await screen.findByText('Ara mateix 1 punt ja hi arriba: Rocacorba, amb índex 81.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Alerta creada')).toBeOnTheScreen();
    expect(screen.getByText('Ho comprovem cada hora.')).toBeOnTheScreen();
    expect(back).toHaveBeenCalledTimes(1);
    const [done] = screen.getAllByRole('button', { name: "D'acord" }).slice(-1);
    await fireEvent.press(done!);
    expect(back).toHaveBeenCalledTimes(2);
  });

  it('sense ubicació, el botó està desactivat i la fila demana el permís', async () => {
    jest.mocked(getCurrentPlace).mockResolvedValue({ status: 'denied', canAskAgain: true });
    await renderScreen();
    expect(await screen.findByLabelText('Activa la ubicació, Permet-ho')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();
  });

  it('si l’API diu que ja té el màxim d’alertes, ho mostra com a avís', async () => {
    mockedCreate.mockRejectedValue(new ApiError(409, 'alert_limit_reached', 'Massa alertes'));
    await renderScreen();
    await ready();
    await fireEvent.press(screen.getByRole('button', { name: "Crea l'alerta" }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Ja tens el màxim d'alertes. Esborra'n alguna per crear-ne una de nova.",
    );
    expect(back).not.toHaveBeenCalled();
  });

  describe('estats de la ubicació', () => {
    it('mentre busca on ets, la fila és un esquelet i encara no es pot crear', async () => {
      jest.mocked(getCurrentPlace).mockReturnValue(new Promise(() => undefined));
      await renderScreen();
      expect(screen.getByLabelText('Buscant on ets…')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();
    });

    it('si no la troba, ho diu i en tornar-ho a provar la fila s’omple', async () => {
      jest
        .mocked(getCurrentPlace)
        .mockRejectedValueOnce(new Error('gps'))
        .mockResolvedValueOnce({ status: 'ready', place: { name: 'Vic', lat: 41.93, lon: 2.25 } });
      await renderScreen();
      const row = await screen.findByLabelText('No hem trobat on ets, Torna-ho a provar');
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();
      await fireEvent.press(row);
      expect(await screen.findByLabelText('Vic, Ubicació actual')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeEnabled();
    });
  });

  describe('selectors', () => {
    it('la roda de l’hora canvia l’hora i «Fet» torna al formulari amb la nova', async () => {
      await renderScreen();
      await fireEvent.press(screen.getByLabelText("Avisa'm a les 18:00, Canvia"));
      const wheel = await screen.findByRole('adjustable', { name: "Hora de l'avís" });
      await fireEvent(wheel, 'accessibilityAction', increment);
      await fireEvent(wheel, 'accessibilityAction', increment);
      expect(wheel).toHaveAccessibilityValue({ text: '20:00' });
      await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
      expect(await screen.findByLabelText("Avisa'm a les 20:00, Canvia")).toBeOnTheScreen();
    });

    it('si es tanca el mapa sense triar, no hi ha zona: no es pot crear i la fila el torna a obrir', async () => {
      await renderScreen();
      await ready();
      await fireEvent.press(screen.getByRole('tab', { name: 'Una zona concreta' }));
      // El full del mapa és l'últim «Tanca»: el primer és la ✕ de la tasca.
      await fireEvent.press(
        (await screen.findAllByRole('button', { name: 'Tanca', includeHiddenElements: true })).at(
          -1,
        )!,
      );
      const row = await screen.findByLabelText('Cap zona triada, Tria-la');
      expect(screen.getByRole('tab', { name: 'Una zona concreta' })).toBeSelected();
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();

      await fireEvent.press(row);
      expect(await screen.findByRole('button', { name: 'Tria aquesta zona' })).toBeOnTheScreen();
    });

    it('tornar a «La meva ubicació» recupera on ets i torna a deixar crear', async () => {
      await renderScreen();
      await ready();
      await fireEvent.press(screen.getByRole('tab', { name: 'Una zona concreta' }));
      // El full del mapa és l'últim «Tanca»: el primer és la ✕ de la tasca.
      await fireEvent.press(
        (await screen.findAllByRole('button', { name: 'Tanca', includeHiddenElements: true })).at(
          -1,
        )!,
      );
      await fireEvent.press(screen.getByRole('tab', { name: 'La meva ubicació' }));
      expect(await ready()).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeEnabled();
    });
  });

  it('qualsevol altre error de l’API demana tornar-ho a provar i deixa el botó actiu', async () => {
    mockedCreate.mockRejectedValue(new Error('network'));
    await renderScreen();
    await ready();
    await fireEvent.press(screen.getByRole('button', { name: "Crea l'alerta" }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "No hem pogut crear l'alerta. Torna-ho a provar.",
    );
    expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeEnabled();
  });
});
