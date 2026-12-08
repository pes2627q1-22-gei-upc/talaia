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
const PLACE_CHIP = "Des d'on: la meva ubicació";
const ready = () => screen.findByRole('button', { name: PLACE_CHIP });
/** La «Fet» del full obert: l'última, perquè els fulls tancats no es pinten. */
const done = async () => (await screen.findAllByRole('button', { name: 'Fet' })).at(-1)!;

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

  it('mostra la frase amb buits del 21A, l’ajuda, quan avisar i la mostra de l’avís', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Nova alerta' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tanca' })).toBeOnTheScreen();
    expect(screen.getByText('Completa la frase. Toca cada part per canviar-la.')).toBeOnTheScreen();
    // Cada buit és un botó que diu què és i quin valor té; el de l'índex, triat de primer.
    expect(screen.getByRole('button', { name: 'Què vols veure: cel estrellat' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Índex mínim: 75 o més' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Distància màxima: 60 km' })).not.toBeSelected();
    expect(await ready()).toBeOnTheScreen();
    for (const word of ["Avisa'm", 'quan', "l'índex", 'sigui', ',', 'menys']) {
      expect(screen.getAllByText(word).length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('alert-help')).toHaveTextContent(
      '70 o més és cel ras: les estrelles es veuen bé. De 40 a 69 és justet, i per sota de 40, tapat.',
    );
    expect(screen.getByText("Quan t'avisem")).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'A una hora concreta. Cada nit a les 18:00' }),
    ).toBeSelected();
    expect(screen.getByLabelText("Avisa'm a les 18:00, Canvia")).toBeOnTheScreen();
    expect(screen.getByText('Així et sortirà')).toBeOnTheScreen();
    expect(screen.getByText('Bona nit per observar a un punt a menys de 60 km')).toBeOnTheScreen();
    expect(
      screen.getByText('Índex de visibilitat 75 a les 23:00. Toca per veure el punt.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeEnabled();
  });

  it('el buit triat es pinta en far i el text en nit; els altres, en crep', async () => {
    await renderScreen();
    expect(StyleSheet.flatten(screen.getByTestId('alert-chip-goal').props.style)).toMatchObject({
      backgroundColor: colors.crep,
    });
    expect(StyleSheet.flatten(screen.getByText('75 o més').props.style)).toMatchObject({
      color: colors.nit,
    });
    expect(StyleSheet.flatten(screen.getByText('cel estrellat').props.style)).toMatchObject({
      color: colors.lluna,
    });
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

  it('el buit de l’índex obre un full amb la barra de les franges i l’explicació', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Índex mínim: 75 o més' }));
    const slider = await screen.findByRole('adjustable', { name: 'Índex mínim' });
    const segments = screen.getAllByTestId('slider-segment');
    expect(segments.map((segment) => StyleSheet.flatten(segment.props.style))).toEqual([
      { flex: 40, backgroundColor: colors.tap },
      { flex: 30, backgroundColor: colors.jus },
      { flex: 30, backgroundColor: colors.ras },
    ]);
    expect(StyleSheet.flatten(screen.getByText('75, cel ras').props.style)).toMatchObject({
      color: colors.ras,
    });
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(StyleSheet.flatten(screen.getByText('65, justet').props.style)).toMatchObject({
      color: colors.jus,
    });
    await fireEvent.press(await done());
    expect(await screen.findByRole('button', { name: 'Índex mínim: 65 o més' })).toBeOnTheScreen();
    expect(
      screen.getByText('Índex de visibilitat 65 a les 23:00. Toca per veure el punt.'),
    ).toBeOnTheScreen();
  });

  it('el fenomen i la distància s’omplen des dels seus fulls, i l’ajuda canvia', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Què vols veure: cel estrellat' }));
    expect(await screen.findByRole('button', { name: 'Posta de sol. Aviat' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cel estrellat' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Via Làctia' }));
    expect(
      await screen.findByRole('button', { name: 'Què vols veure: Via Làctia' }),
    ).toBeSelected();
    expect(screen.getByTestId('alert-help')).toHaveTextContent(/^Tria què vols mirar/);

    await fireEvent.press(screen.getByRole('button', { name: 'Distància màxima: 60 km' }));
    const slider = await screen.findByRole('adjustable', { name: 'Distància màxima' });
    await fireEvent(slider, 'accessibilityAction', increment);
    expect(screen.getAllByText("Comptat des d'on surts.").length).toBeGreaterThan(0);
    await fireEvent.press(await done());
    expect(await screen.findByRole('button', { name: 'Distància màxima: 65 km' })).toBeSelected();
    expect(screen.getByTestId('alert-help')).toHaveTextContent("Comptat des d'on surts.");

    // Els dos tipus d'avís s'exclouen: triar-ne un desmarca l'altre i amaga l'hora.
    const reach = "En arribar a l'índex. Quan l'índex arribi a 75";
    await fireEvent.press(screen.getByRole('button', { name: reach }));
    expect(screen.getByRole('button', { name: reach })).toBeSelected();
    expect(
      screen.getByRole('button', { name: 'A una hora concreta. Cada nit a les 18:00' }),
    ).not.toBeSelected();
    expect(screen.queryByLabelText("Avisa'm a les 18:00, Canvia")).toBeNull();
  });

  it('el paràmetre objectiu de la ruta omple el primer buit', async () => {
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
    expect(
      screen.getByRole('button', { name: "Què vols veure: pluja d'estels" }),
    ).toBeOnTheScreen();
  });

  it('l’hora de l’avís s’obre en un full amb una roda', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText("Avisa'm a les 18:00, Canvia"));
    expect(await screen.findByText("Hora de l'avís")).toBeOnTheScreen();
    expect(screen.getByTestId('wheel-notify-hour')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Fet' })).toBeOnTheScreen();
  });

  it('el buit del lloc obre un full: «Una zona concreta» hi mostra el mapa i en triar-la, el buit en diu el nom', async () => {
    jest.mocked(placeName).mockResolvedValue('Berga');
    await renderScreen();
    await fireEvent.press(await ready());
    expect(await screen.findByLabelText('Girona, Ubicació actual')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: 'Una zona concreta' }));
    expect(
      await screen.findByText("Mou el mapa fins que l'agulla quedi on vols."),
    ).toBeOnTheScreen();
    const mapProps = mockZoneMap.mock.lastCall?.[0] as {
      center: unknown;
      onCenterChange: (center: { lat: number; lon: number }) => Promise<void>;
    };
    expect(mapProps.center).toEqual({ lat: 41.98, lon: 2.82 });

    await mapProps.onCenterChange({ lat: 42.1, lon: 1.85 });
    await fireEvent.press(screen.getByRole('button', { name: 'Tria aquesta zona' }));
    expect(await screen.findByRole('button', { name: "Des d'on: Berga" })).toBeOnTheScreen();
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
      distanciaMaxKm: 60,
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

  it('sense ubicació, el botó està desactivat i el buit del lloc ho diu', async () => {
    jest.mocked(getCurrentPlace).mockResolvedValue({ status: 'denied', canAskAgain: true });
    await renderScreen();
    expect(
      await screen.findByRole('button', { name: "Des d'on: Activa la ubicació" }),
    ).toBeOnTheScreen();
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
    it('mentre busca on ets, el buit ho diu i encara no es pot crear', async () => {
      jest.mocked(getCurrentPlace).mockReturnValue(new Promise(() => undefined));
      await renderScreen();
      expect(screen.getByRole('button', { name: "Des d'on: Buscant on ets…" })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();
    });

    it('si no la troba, ho diu i en tornar-ho a provar la fila s’omple', async () => {
      jest
        .mocked(getCurrentPlace)
        .mockRejectedValueOnce(new Error('gps'))
        .mockResolvedValueOnce({ status: 'ready', place: { name: 'Vic', lat: 41.93, lon: 2.25 } });
      await renderScreen();
      await fireEvent.press(
        await screen.findByRole('button', { name: "Des d'on: No hem trobat on ets" }),
      );
      const row = await screen.findByLabelText('No hem trobat on ets, Torna-ho a provar');
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();
      await fireEvent.press(row);
      expect(await screen.findByLabelText('Vic, Ubicació actual')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: PLACE_CHIP })).toBeOnTheScreen();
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
      await fireEvent.press(await done());
      expect(await screen.findByLabelText("Avisa'm a les 20:00, Canvia")).toBeOnTheScreen();
    });

    it('si es tanca el mapa sense triar, no hi ha zona: no es pot crear i el buit el torna a obrir', async () => {
      await renderScreen();
      await fireEvent.press(await ready());
      await fireEvent.press(await screen.findByRole('tab', { name: 'Una zona concreta' }));
      // El fons del full és l'últim «Tanca»: el primer és la ✕ de la tasca.
      await fireEvent.press(
        (await screen.findAllByRole('button', { name: 'Tanca', includeHiddenElements: true })).at(
          -1,
        )!,
      );
      const place = await screen.findByRole('button', { name: "Des d'on: tria un lloc" });
      expect(screen.getByRole('button', { name: "Crea l'alerta" })).toBeDisabled();

      await fireEvent.press(place);
      expect(await screen.findByRole('button', { name: 'Tria aquesta zona' })).toBeOnTheScreen();
      // Tornar a «La meva ubicació» recupera on ets i torna a deixar crear.
      await fireEvent.press(screen.getByRole('tab', { name: 'La meva ubicació' }));
      await fireEvent.press(await done());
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
