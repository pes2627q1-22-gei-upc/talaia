import type { Alerta } from '@talaia/shared';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import { Linking } from 'react-native';

import i18n from '@/core/i18n';
import { placeName } from '@/features/explore/locationRepository';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';
import type { PushRegistrationState } from '@/features/notifications/usePushRegistration';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { alertsRepository } from '../alertsRepository';
import { useAlertsViewModel } from '../useAlertsViewModel';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/explore/locationRepository', () => ({ placeName: jest.fn() }));
jest.mock('@/features/notifications/PushRegistrationProvider', () => ({
  usePushPermission: jest.fn(),
}));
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

const push = jest.fn();
const back = jest.fn();
jest.mocked(useRouter).mockReturnValue({ push, back } as unknown as ReturnType<typeof useRouter>);
const mockedList = jest.mocked(alertsRepository.list);
const mockedSetActive = jest.mocked(alertsRepository.setActive);
const mockedRemove = jest.mocked(alertsRepository.remove);
const requestPermission = jest.fn();
const withPermission = (permission: PushRegistrationState['permission']) =>
  jest.mocked(usePushPermission).mockReturnValue({
    permission,
    registered: permission === 'granted',
    requestPermission,
  });

const alert = (overrides: Partial<Alerta> = {}): Alerta => ({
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

function renderViewModel() {
  return renderHook(() => useAlertsViewModel(), { wrapper: createQueryWrapper() });
}

describe('useAlertsViewModel', () => {
  beforeEach(async () => {
    push.mockReset();
    mockedList.mockReset();
    mockedSetActive.mockReset();
    mockedRemove.mockReset();
    requestPermission.mockReset();
    jest.mocked(placeName).mockReset().mockResolvedValue('');
    withPermission('granted');
    await i18n.changeLanguage('ca');
  });

  it('carrega cada alerta amb quan avisa, un resum amb el nom del lloc i si és activa (TG-318)', async () => {
    jest.mocked(placeName).mockImplementation(async (lat) => (lat === 41.39 ? 'Barcelona' : ''));
    // La llista arriba quan el test ho diu: així es veu l'estat de càrrega.
    let arrive: (alerts: Alerta[]) => void = () => undefined;
    mockedList.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    const { result } = await renderViewModel();
    expect(result.current.state).toBe('loading');
    await act(async () =>
      arrive([
        alert(),
        alert({
          id: 'a2',
          origen: { lat: 42.1, lon: 1.8 },
          objectiu: 'via_lactia',
          distanciaMaxKm: 35,
          indexMinim: 80,
          avisaEnArribar: true,
          horaAvis: null,
          activa: false,
        }),
      ]),
    );
    await waitFor(() => expect(result.current.state).toBe('list'));

    expect(result.current.title).toBe('Alertes');
    await waitFor(() =>
      expect(result.current.items).toMatchObject([
        {
          name: "Pluja d'estels",
          goal: 'pluja_estels',
          notify: { type: 'hour', text: 'Cada nit a les 18:00' },
          summary: 'Índex de 70 o més a menys de 2 h 30 min en cotxe de Barcelona',
          active: true,
          status: 'Activa',
          toggleLabel: "Alerta de Pluja d'estels",
        },
        // Sense nom del lloc (el geocodificador no en dona), «la zona triada».
        {
          name: 'Via Làctia',
          notify: { type: 'reach', text: "Quan l'índex arribi a 80" },
          summary: 'Índex de 80 o més a menys de 45 min en cotxe de la zona triada',
          active: false,
          status: 'Desactivada',
        },
      ]),
    );
  });

  it('si el nom del lloc surt buit (sense xarxa), el torna a buscar en tornar a la pantalla', async () => {
    jest.mocked(placeName).mockResolvedValueOnce('').mockResolvedValue('Barcelona');
    mockedList.mockResolvedValue([alert()]);
    const wrapper = createQueryWrapper();
    const first = await renderHook(() => useAlertsViewModel(), { wrapper });
    await waitFor(() => expect(first.result.current.items[0]?.summary).toMatch(/zona triada$/));
    await first.unmount();

    const again = await renderHook(() => useAlertsViewModel(), { wrapper });
    await waitFor(() => expect(again.result.current.items[0]?.summary).toMatch(/de Barcelona$/));
    expect(placeName).toHaveBeenCalledTimes(2);
  });

  it('un nom ja trobat no es torna a buscar', async () => {
    jest.mocked(placeName).mockResolvedValue('Barcelona');
    mockedList.mockResolvedValue([alert()]);
    const wrapper = createQueryWrapper();
    const first = await renderHook(() => useAlertsViewModel(), { wrapper });
    await waitFor(() => expect(first.result.current.items[0]?.summary).toMatch(/de Barcelona$/));
    await first.unmount();

    const again = await renderHook(() => useAlertsViewModel(), { wrapper });
    await waitFor(() => expect(again.result.current.items[0]?.summary).toMatch(/de Barcelona$/));
    expect(placeName).toHaveBeenCalledTimes(1);
  });

  it('sense alertes, l’estat buit; amb error, es pot tornar a provar', async () => {
    mockedList.mockResolvedValueOnce([]);
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.state).toBe('empty'));
    expect(result.current.empty.title).toBe('Encara no tens alertes');

    mockedList.mockRejectedValueOnce(new Error('network'));
    await act(() => result.current.error.retry.onPress());
    await waitFor(() => expect(result.current.state).toBe('error'));
    mockedList.mockResolvedValueOnce([alert()]);
    await act(() => result.current.error.retry.onPress());
    await waitFor(() => expect(result.current.state).toBe('list'));
  });

  it('l’interruptor canvia a l’instant i crida PATCH', async () => {
    mockedList.mockResolvedValue([alert()]);
    mockedSetActive.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.state).toBe('list'));

    await act(() => result.current.items[0]?.onToggle(false));
    await waitFor(() => expect(result.current.items[0]?.active).toBe(false));
    expect(mockedSetActive).toHaveBeenCalledWith('a1', false);
    expect(result.current.toggleError).toBeNull();
  });

  it('si el PATCH falla, l’interruptor torna on era i ho diu', async () => {
    mockedList.mockResolvedValue([alert()]);
    mockedSetActive.mockRejectedValue(new Error('network'));
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.state).toBe('list'));

    await act(() => result.current.items[0]?.onToggle(false));
    await waitFor(() =>
      expect(result.current.toggleError).toBe("No hem pogut canviar l'alerta. Torna-ho a provar."),
    );
    expect(result.current.items[0]?.active).toBe(true);
  });

  it('si un PATCH falla, només desfà aquella alerta, no les tocades mentrestant', async () => {
    mockedList
      .mockResolvedValueOnce([alert(), alert({ id: 'a2', objectiu: 'via_lactia' })])
      .mockReturnValue(new Promise(() => undefined));
    let failA1: (error: Error) => void = () => undefined;
    mockedSetActive.mockImplementation((id) =>
      id === 'a1'
        ? new Promise((_resolve, reject) => {
            failA1 = reject;
          })
        : new Promise(() => undefined),
    );
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.state).toBe('list'));

    await act(() => result.current.items[0]?.onToggle(false));
    await act(() => result.current.items[1]?.onToggle(false));
    await waitFor(() => expect(result.current.items[1]?.active).toBe(false));
    await act(async () => failA1(new Error('network')));

    await waitFor(() => expect(result.current.items[0]?.active).toBe(true));
    expect(result.current.items[1]?.active).toBe(false);
  });

  it('prémer una alerta l’obre per editar-la (HU18)', async () => {
    mockedList.mockResolvedValue([alert()]);
    const { result } = await renderViewModel();
    await waitFor(() => expect(result.current.state).toBe('list'));
    expect(result.current.items[0]?.editHint).toBe("Obre l'alerta per editar-la");
    result.current.items[0]?.onPress();
    expect(push).toHaveBeenCalledWith({ pathname: '/alerta/[id]', params: { id: 'a1' } });
  });

  it('s’obre des del Perfil i l’enrere diu que hi torna (TG-278, ADR-0043)', async () => {
    mockedList.mockResolvedValue([]);
    const { result } = await renderViewModel();
    expect(result.current.back).toEqual({ to: 'Perfil', fallback: '/perfil' });
  });

  it('«Nova alerta» obre la pantalla de crear-ne una', async () => {
    mockedList.mockResolvedValue([]);
    const { result } = await renderViewModel();
    result.current.create.onPress();
    expect(push).toHaveBeenCalledWith('/nova-alerta');
  });

  it('mentre es llegeix el permís, no diu res dels avisos', async () => {
    mockedList.mockResolvedValue([]);
    withPermission(null);
    const { result } = await renderViewModel();
    expect(result.current.pushNotice).toBeNull();
  });

  describe('permís de notificacions en activar una alerta (TG-152)', () => {
    async function toggleFirst(activa: boolean) {
      mockedList.mockResolvedValue([alert({ activa: !activa })]);
      mockedSetActive.mockReturnValue(new Promise(() => undefined));
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.state).toBe('list'));
      // Només el que fa l'interruptor (en obrir, una alerta activa ja l'hauria demanat).
      requestPermission.mockClear();
      await act(() => result.current.items[0]?.onToggle(activa));
      expect(mockedSetActive).toHaveBeenCalledWith('a1', activa);
    }

    it('en obrir la pantalla amb una alerta ja activa, el demana un sol cop', async () => {
      withPermission('undetermined');
      mockedList.mockResolvedValue([alert(), alert({ id: 'a2' })]);
      const { result, rerender } = await renderViewModel();
      await waitFor(() => expect(result.current.state).toBe('list'));
      await rerender({});
      expect(requestPermission).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['sense cap alerta activa', 'undetermined', false],
      ['amb el permís ja concedit', 'granted', true],
      ['amb el permís denegat', 'denied', true],
    ] as const)('en obrir la pantalla %s, no el demana', async (_case, permission, activa) => {
      withPermission(permission);
      mockedList.mockResolvedValue([alert({ activa })]);
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.state).toBe('list'));
      expect(requestPermission).not.toHaveBeenCalled();
    });

    it('si encara no s’ha demanat, el demana en activar-la', async () => {
      withPermission('undetermined');
      await toggleFirst(true);
      expect(requestPermission).toHaveBeenCalledTimes(1);
    });

    it('activar-la no el demana dues vegades quan la llista ja té una alerta activa', async () => {
      withPermission('undetermined');
      mockedList.mockResolvedValue([alert({ activa: false })]);
      mockedSetActive.mockReturnValue(new Promise(() => undefined));
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.state).toBe('list'));
      expect(requestPermission).not.toHaveBeenCalled();

      await act(() => result.current.items[0]?.onToggle(true));
      // L'actualització optimista deixa una alerta activa: l'efecte d'obrir no el torna a demanar.
      await waitFor(() => expect(result.current.items[0]?.active).toBe(true));
      expect(requestPermission).toHaveBeenCalledTimes(1);
    });

    it('en desactivar-la, no el demana', async () => {
      withPermission('undetermined');
      await toggleFirst(false);
      expect(requestPermission).not.toHaveBeenCalled();
    });

    it.each(['granted', 'denied', 'unavailable'] as const)(
      'amb el permís %s, no el torna a demanar',
      async (permission) => {
        withPermission(permission);
        await toggleFirst(true);
        expect(requestPermission).not.toHaveBeenCalled();
      },
    );
  });

  it('amb permís, diu que els avisos del mòbil estan activats, sense cap acció', async () => {
    mockedList.mockResolvedValue([]);
    const { result } = await renderViewModel();
    expect(result.current.pushNotice).toEqual({
      on: true,
      message: 'Els avisos del mòbil estan activats',
    });
  });

  it('si el sistema ja l’ha denegat, «Activa’ls» obre la configuració', async () => {
    mockedList.mockResolvedValue([]);
    withPermission('denied');
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    const { result } = await renderViewModel();
    expect(result.current.pushNotice).toMatchObject({
      on: false,
      message: 'Els avisos del mòbil estan desactivats',
      action: { label: "Activa'ls" },
    });
    result.current.pushNotice?.action?.onPress();
    expect(openSettings).toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
    openSettings.mockRestore();
  });

  it('si encara no s’ha demanat, «Activa’ls» demana el permís', async () => {
    mockedList.mockResolvedValue([]);
    withPermission('undetermined');
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    const { result } = await renderViewModel();
    expect(result.current.pushNotice?.message).toBe('Els avisos del mòbil estan desactivats');
    result.current.pushNotice?.action?.onPress();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(openSettings).not.toHaveBeenCalled();
    openSettings.mockRestore();
  });

  it('a un dispositiu sense push (Expo Go, simulador), ho diu sense cap acció', async () => {
    mockedList.mockResolvedValue([]);
    withPermission('unavailable');
    const { result } = await renderViewModel();
    expect(result.current.pushNotice).toEqual({
      on: false,
      message: expect.stringMatching(/no pot rebre notificacions/),
    });
  });

  describe('eliminar una alerta (HU20)', () => {
    it('demana confirmació al full i, si es confirma, l’elimina i surt de la llista', async () => {
      mockedList
        .mockResolvedValueOnce([alert(), alert({ id: 'a2' })])
        .mockResolvedValue([alert({ id: 'a2' })]);
      mockedRemove.mockResolvedValue(undefined);
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.items).toHaveLength(2));
      expect(result.current.deleteSheet.visible).toBe(false);

      expect(result.current.items[0]?.delete.label).toBe("Elimina l'alerta de Pluja d'estels");
      await act(() => result.current.items[0]?.delete.onPress());
      expect(result.current.deleteSheet).toMatchObject({
        visible: true,
        title: "Vols eliminar l'alerta?",
        message: "L'alerta de Pluja d'estels s'esborrarà i deixarem d'avisar-te. No es pot desfer.",
        cancelLabel: 'Cancel·la',
        confirmLabel: 'Elimina',
      });
      expect(mockedRemove).not.toHaveBeenCalled();

      await act(() => result.current.deleteSheet.onConfirm());
      await waitFor(() => expect(result.current.items.map((item) => item.id)).toEqual(['a2']));
      expect(mockedRemove).toHaveBeenCalledWith('a1');
      expect(result.current.deleteSheet.visible).toBe(false);
    });

    it('si es cancel·la, el full es tanca i no elimina res', async () => {
      mockedList.mockResolvedValue([alert()]);
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.items).toHaveLength(1));

      await act(() => result.current.items[0]?.delete.onPress());
      await act(() => result.current.deleteSheet.onCancel());
      expect(result.current.deleteSheet.visible).toBe(false);
      expect(mockedRemove).not.toHaveBeenCalled();
      expect(result.current.items).toHaveLength(1);
    });

    it('mentre s’elimina, «Cancel·la» no tanca el full (la petició ja ha sortit)', async () => {
      mockedList.mockResolvedValue([alert()]);
      let finish: () => void = () => undefined;
      mockedRemove.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.items).toHaveLength(1));

      await act(() => result.current.items[0]?.delete.onPress());
      await act(() => result.current.deleteSheet.onConfirm());
      await waitFor(() => expect(result.current.deleteSheet.disabled).toBe(true));

      await act(() => result.current.deleteSheet.onCancel());
      expect(result.current.deleteSheet.visible).toBe(true);

      await act(async () => finish());
      await waitFor(() => expect(result.current.deleteSheet.visible).toBe(false));
    });

    it('si falla, el full es queda obert amb l’error i l’alerta continua a la llista', async () => {
      mockedList.mockResolvedValue([alert()]);
      mockedRemove.mockRejectedValueOnce(new Error('xarxa')).mockResolvedValueOnce(undefined);
      const { result } = await renderViewModel();
      await waitFor(() => expect(result.current.items).toHaveLength(1));

      await act(() => result.current.items[0]?.delete.onPress());
      await act(() => result.current.deleteSheet.onConfirm());
      await waitFor(() =>
        expect(result.current.deleteSheet).toMatchObject({
          visible: true,
          title: "No hem pogut eliminar l'alerta",
          message: 'Comprova la connexió i torna-ho a provar.',
          disabled: false,
        }),
      );
      expect(result.current.items).toHaveLength(1);

      // Es pot tornar a provar des del mateix full.
      await act(() => result.current.deleteSheet.onConfirm());
      await waitFor(() => expect(result.current.deleteSheet.visible).toBe(false));
      expect(mockedRemove).toHaveBeenCalledTimes(2);
    });
  });
});
