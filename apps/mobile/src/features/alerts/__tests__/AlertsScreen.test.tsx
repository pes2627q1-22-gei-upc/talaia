import type { Alerta } from '@talaia/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router, useRouter } from 'expo-router';
import type { PropsWithChildren, ReactNode } from 'react';
import { Linking, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { radii, sizes } from '@/core/theme/tokens';
import { placeName } from '@/features/explore/locationRepository';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';
import type { PushRegistrationState } from '@/features/notifications/usePushRegistration';
import { fetchRecommendations } from '@/features/recommendations/recommendationsRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { alertsRepository } from '../alertsRepository';
import { AlertsScreen } from '../AlertsScreen';
import { NOTIFY_ICONS } from '../goalIcons';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('@/features/explore/locationRepository', () => ({ placeName: jest.fn() }));
jest.mock('@/features/notifications/PushRegistrationProvider', () => ({
  usePushPermission: jest.fn(),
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
jest.mock('../alertsRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const actual = jest.requireActual('../alertsRepository');
  const alertsRepository = {
    create: jest.fn(),
    list: jest.fn(),
    setActive: jest.fn(),
    remove: jest.fn(),
  };
  return {
    ...actual,
    alertsRepository,
    useAlertsQuery: () =>
      useQuery({ queryKey: actual.ALERTS_KEY, queryFn: () => alertsRepository.list() }),
  };
});

// La fila de debò amaga la paperera fins que es llisca (`pointerEvents: 'none'`), i aquí no es pot
// lliscar: el doble pinta les accions sempre, com si la fila fos oberta.
const mockClose = jest.fn();
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      children,
      renderRightActions,
      testID,
    }: {
      children: ReactNode;
      renderRightActions: (progress: unknown, translation: unknown, methods: object) => ReactNode;
      testID: string;
    }) => (
      <View testID={testID}>
        {children}
        {renderRightActions(undefined, undefined, { close: mockClose })}
      </View>
    ),
  };
});

const push = jest.fn();
const back = jest.fn();
jest.mocked(useRouter).mockReturnValue({ push, back } as unknown as ReturnType<typeof useRouter>);
const mockedList = jest.mocked(alertsRepository.list);
const mockedSetActive = jest.mocked(alertsRepository.setActive);

const withPermission = (permission: PushRegistrationState['permission']) =>
  jest.mocked(usePushPermission).mockReturnValue({
    permission,
    registered: permission === 'granted',
    requestPermission: jest.fn(),
  });

const alert = (overrides: Partial<Alerta>): Alerta => ({
  id: 'a1',
  objectiu: 'pluja_estels',
  origen: { lat: 41.39, lon: 2.17 },
  distanciaMaxKm: 115,
  indexMinim: 70,
  avisaEnArribar: false,
  horaAvis: 18,
  activa: true,
  dataCreacio: '2026-11-12T19:00:00Z',
  dataActualitzacio: '2026-11-12T19:00:00Z',
  ...overrides,
});

function renderScreen() {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <GestureHandlerRootView>
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 393, height: 852 },
            insets: { top: 59, left: 0, right: 0, bottom: 34 },
          }}
        >
          <QueryWrapper>{children}</QueryWrapper>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }
  return render(<AlertsScreen />, { wrapper: Wrapper });
}

jest.setTimeout(15_000);

describe('AlertsScreen', () => {
  beforeEach(async () => {
    push.mockReset();
    mockedList.mockReset();
    mockedSetActive.mockReset();
    withPermission('granted');
    await i18n.changeLanguage('ca');
  });

  it('té un botó enrere que torna al Perfil (TG-278)', async () => {
    mockedList.mockResolvedValue([]);
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Enrere, Perfil' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('mentre carrega, esquelets en lloc de la llista', async () => {
    mockedList.mockReturnValue(new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Alertes' })).toBeOnTheScreen();
    expect(screen.getByTestId('alerts-loading')).toBeOnTheScreen();
  });

  it('cada alerta diu quan avisa, un resum curt i si és activa, amb l’interruptor (TG-318)', async () => {
    jest.mocked(placeName).mockResolvedValue('Barcelona');
    mockedList.mockResolvedValue([
      alert({}),
      alert({
        id: 'a2',
        objectiu: 'via_lactia',
        distanciaMaxKm: 35,
        avisaEnArribar: true,
        horaAvis: null,
        activa: false,
      }),
    ]);
    await renderScreen();
    expect(await screen.findByText("Pluja d'estels")).toBeOnTheScreen();
    expect(
      await screen.findByText('Índex de 70 o més a menys de 2 h 30 min en cotxe de Barcelona'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Índex de 70 o més a menys de 45 min en cotxe de Barcelona'),
    ).toBeOnTheScreen();
    // Cada tipus d'avís amb la seva icona i el seu text (TG-268).
    const hour = screen.getByTestId('alert-notify-a1');
    expect(within(hour).getByText('Cada nit a les 18:00')).toBeOnTheScreen();
    expect(screen.getByTestId('alert-notify-icon-a1').props.source).toEqual([NOTIFY_ICONS.hour]);
    const reach = screen.getByTestId('alert-notify-a2');
    expect(within(reach).getByText("Quan l'índex arribi a 70")).toBeOnTheScreen();
    expect(screen.getByTestId('alert-notify-icon-a2').props.source).toEqual([NOTIFY_ICONS.reach]);
    expect(within(screen.getByTestId('alert-edit-a1')).getByText('Activa')).toBeOnTheScreen();
    expect(within(screen.getByTestId('alert-edit-a2')).getByText('Desactivada')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: "Alerta de Pluja d'estels" })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Alerta de Via Làctia' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Nova alerta' })).toBeOnTheScreen();
  });

  it('a dalt, els avisos del mòbil estan activats, amb el ✓', async () => {
    mockedList.mockResolvedValue([]);
    await renderScreen();
    expect(await screen.findByText('Els avisos del mòbil estan activats')).toBeOnTheScreen();
    expect(screen.getByTestId('alerts-push-on')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: "Activa'ls" })).toBeNull();
  });

  it('el text de cada alerta ocupa el que queda i baixa de línia sense tapar l’interruptor', async () => {
    mockedList.mockResolvedValue([alert({})]);
    await renderScreen();
    await screen.findByText("Pluja d'estels");
    expect(StyleSheet.flatten(screen.getByTestId('alert-edit-a1').props.style)).toMatchObject({
      flex: 1,
    });
  });

  it('una alerta desactivada s’apaga, però l’interruptor es veu sencer', async () => {
    mockedList.mockResolvedValue([alert({ activa: false })]);
    await renderScreen();
    await screen.findByText("Pluja d'estels");
    expect(StyleSheet.flatten(screen.getByText("Pluja d'estels").props.style)).toMatchObject({
      opacity: 0.5,
    });
    // «Desactivada» no s'apaga: es llegeix d'un cop d'ull (TG-318).
    expect(StyleSheet.flatten(screen.getByText('Desactivada').props.style).opacity).toBeUndefined();
    const toggle = screen.getByRole('switch', { name: "Alerta de Pluja d'estels" });
    expect(StyleSheet.flatten(toggle.props.style).opacity).toBeUndefined();
  });

  it('tocar l’interruptor el canvia i desa; «Nova alerta» obre el formulari', async () => {
    mockedList.mockResolvedValue([alert({})]);
    mockedSetActive.mockReturnValue(new Promise(() => undefined));
    await renderScreen();
    const toggle = await screen.findByRole('switch', { name: "Alerta de Pluja d'estels" });
    await fireEvent.press(toggle);
    expect(mockedSetActive).toHaveBeenCalledWith('a1', false);
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: "Alerta de Pluja d'estels" })).not.toBeChecked(),
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Nova alerta' }));
    expect(push).toHaveBeenCalledWith('/nova-alerta');
  });

  it('tornar a activar una alerta diu quants punts ja hi arriben (HU48)', async () => {
    back.mockClear();
    mockedList.mockResolvedValue([alert({ activa: false })]);
    mockedSetActive.mockResolvedValue(alert({ activa: true }));
    jest.mocked(fetchRecommendations).mockResolvedValue({
      punts: [
        { nom: 'Montsec', distanciaKm: 10, millorHora: { valor: 90 } },
        { nom: 'Cadí', distanciaKm: 10, millorHora: { valor: 80 } },
      ],
    } as never);
    await renderScreen();
    await fireEvent.press(await screen.findByRole('switch', { name: "Alerta de Pluja d'estels" }));

    expect(
      await screen.findByText(
        'Ara mateix 2 punts ja hi arriben. El millor: Montsec, amb índex 90.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Alerta activada')).toBeOnTheScreen();
    const [done] = screen.getAllByRole('button', { name: "D'acord" }).slice(-1);
    await fireEvent.press(done!);
    await waitFor(() => expect(screen.queryByText('Alerta activada')).toBeNull());
    // Es queda a la llista.
    expect(back).not.toHaveBeenCalled();
  });

  it('prémer l’alerta l’obre per editar-la; l’interruptor és a part i no hi entra', async () => {
    mockedList.mockResolvedValue([alert({})]);
    mockedSetActive.mockReturnValue(new Promise(() => undefined));
    await renderScreen();
    const row = await screen.findByTestId('alert-edit-a1');
    expect(row).toHaveProp('accessibilityRole', 'button');
    expect(row).toHaveProp('accessibilityHint', "Obre l'alerta per editar-la");
    // La part que es prem ocupa el que queda i no conté l'interruptor.
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flex: 1 });
    expect(within(row).queryByRole('switch')).toBeNull();

    await fireEvent.press(screen.getByRole('switch', { name: "Alerta de Pluja d'estels" }));
    expect(push).not.toHaveBeenCalled();

    await fireEvent.press(row);
    expect(push).toHaveBeenCalledWith({ pathname: '/alerta/[id]', params: { id: 'a1' } });
  });

  it('lliscant la fila apareix una paperera, que demana confirmació (HU20)', async () => {
    mockClose.mockClear();
    mockedList.mockResolvedValue([alert({})]);
    await renderScreen();
    expect(await screen.findByTestId('alert-swipe-a1')).toBeOnTheScreen();

    const remove = screen.getByTestId('alert-delete-a1');
    expect(remove).toHaveProp('accessibilityRole', 'button');
    expect(remove).toHaveProp('accessibilityLabel', "Elimina l'alerta de Pluja d'estels");
    // Una paperera en lloc de text; el lector de pantalla en diu l'etiqueta.
    expect(within(remove).getByTestId('alert-delete-icon-a1')).toBeOnTheScreen();
    expect(within(remove).queryByText('Elimina')).toBeNull();
    // Un botó rodó, de la mida d'un botó.
    expect(StyleSheet.flatten(remove.props.style)).toMatchObject({
      width: sizes.button,
      height: sizes.button,
      borderRadius: radii.pill,
    });
    await fireEvent.press(remove);
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Vols eliminar l'alerta?")).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Elimina' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel·la' })).toBeOnTheScreen();
  });

  it('amb el lector de pantalla, eliminar és una acció de la fila', async () => {
    mockedList.mockResolvedValue([alert({})]);
    await renderScreen();
    const row = await screen.findByTestId('alert-edit-a1');
    expect(row.props.accessibilityActions).toEqual([
      { name: 'delete', label: "Elimina l'alerta de Pluja d'estels" },
    ]);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(await screen.findByText("Vols eliminar l'alerta?")).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Elimina' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel·la' })).toBeOnTheScreen();
  });

  it('sense alertes, ho diu i deixa crear-ne una', async () => {
    mockedList.mockResolvedValue([]);
    await renderScreen();
    expect(await screen.findByText('Encara no tens alertes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Nova alerta' }));
    expect(push).toHaveBeenCalledWith('/nova-alerta');
  });

  it('si no es pot carregar, ho diu amb un botó per tornar-ho a provar', async () => {
    mockedList.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce([alert({})]);
    await renderScreen();
    expect(await screen.findByText('No hem pogut carregar les alertes')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(await screen.findByText("Pluja d'estels")).toBeOnTheScreen();
  });

  it('si no es pot canviar una alerta, l’avís surt a la llista', async () => {
    mockedList.mockResolvedValue([alert({})]);
    mockedSetActive.mockRejectedValue(new Error('network'));
    await renderScreen();
    await fireEvent.press(await screen.findByRole('switch', { name: "Alerta de Pluja d'estels" }));
    const warning = await screen.findByRole('alert');
    expect(within(warning.parent ?? warning).getByText(/No hem pogut canviar/)).toBeOnTheScreen();
  });

  it('sense permís de notificacions, ho indica sobre la llista i «Activa’ls» obre la configuració (HU17)', async () => {
    mockedList.mockResolvedValue([alert({})]);
    withPermission('denied');
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderScreen();
    expect(await screen.findByText("Pluja d'estels")).toBeOnTheScreen();
    expect(screen.getByText('Els avisos del mòbil estan desactivats')).toBeOnTheScreen();
    expect(screen.queryByTestId('alerts-push-on')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: "Activa'ls" }));
    expect(openSettings).toHaveBeenCalledTimes(1);
    openSettings.mockRestore();
  });

  it('a Expo Go diu que no hi ha notificacions, sense botó', async () => {
    mockedList.mockResolvedValue([]);
    withPermission('unavailable');
    await renderScreen();
    expect(await screen.findByText(/no pot rebre notificacions/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: "Activa'ls" })).toBeNull();
  });
});
