import type { Alerta } from '@talaia/shared';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';

import i18n from '@/core/i18n';
import { useAuthState } from '@/features/auth/AuthProvider';
import { getCurrentPlace } from '@/features/explore/locationRepository';
import { PushRegistrationProvider } from '@/features/notifications/PushRegistrationProvider';
import { pushRepository } from '@/features/notifications/pushRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { alertsRepository } from '../alertsRepository';
import { useAlertsViewModel } from '../useAlertsViewModel';
import { useNewAlertViewModel } from '../useNewAlertViewModel';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuthState: jest.fn() }));
jest.mock('@/features/notifications/pushRepository', () => ({
  pushRepository: {
    getPermission: jest.fn(),
    requestPermission: jest.fn(),
    registerDevice: jest.fn(),
    onTokenChange: jest.fn(() => () => undefined),
  },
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
  return {
    useRecommendationsQuery: (query: unknown) =>
      useQuery({
        queryKey: ['recommendations', query],
        queryFn: query ? async () => ({ punts: [] }) : skipToken,
      }),
  };
});
jest.mock('../alertsRepository', () => {
  const { useQuery } = jest.requireActual('@tanstack/react-query');
  const actual = jest.requireActual('../alertsRepository');
  const alertsRepository = { create: jest.fn(), list: jest.fn(), setActive: jest.fn() };
  return {
    ...actual,
    alertsRepository,
    useAlertsQuery: () =>
      useQuery({ queryKey: actual.ALERTS_KEY, queryFn: () => alertsRepository.list() }),
  };
});

const back = jest.fn();
jest
  .mocked(useRouter)
  .mockReturnValue({ back, push: jest.fn() } as unknown as ReturnType<typeof useRouter>);
jest
  .mocked(useAuthState)
  .mockReturnValue({ user: { id: 'user-1' } } as unknown as ReturnType<typeof useAuthState>);

const created: Alerta = {
  id: 'a1',
  objectiu: 'cel_estrellat',
  origen: { lat: 41.387, lon: 2.169 },
  distanciaMaxKm: 115,
  indexMinim: 75,
  avisaEnArribar: false,
  horaAvis: 18,
  activa: true,
  dataCreacio: '2026-12-01T19:00:00Z',
  dataActualitzacio: '2026-12-01T19:00:00Z',
};

function renderBothScreens() {
  const QueryWrapper = createQueryWrapper();
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryWrapper>
      <PushRegistrationProvider>{children}</PushRegistrationProvider>
    </QueryWrapper>
  );
  // «Nova alerta» s'obre a sobre de la llista, que continua muntada (TG-152, revisió de la #212).
  return renderHook(() => ({ list: useAlertsViewModel(), form: useNewAlertViewModel() }), {
    wrapper,
  });
}

describe('permís de notificacions amb Alertes i «Nova alerta» muntades', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.mocked(pushRepository.getPermission).mockResolvedValue('undetermined');
    // El diàleg del sistema és obert: la resposta no arriba durant el test.
    jest.mocked(pushRepository.requestPermission).mockReturnValue(new Promise(() => undefined));
    jest.mocked(getCurrentPlace).mockResolvedValue({
      status: 'ready',
      place: { name: 'Barcelona', lat: 41.387412, lon: 2.168569 },
    });
    await i18n.changeLanguage('ca');
  });

  it('crear la primera alerta demana el permís un sol cop', async () => {
    jest.mocked(alertsRepository.list).mockResolvedValue([]);
    jest.mocked(alertsRepository.create).mockImplementation(async () => {
      // Després de crear-la, la llista invalidada ja porta l'alerta activa.
      jest.mocked(alertsRepository.list).mockResolvedValue([created]);
      return created;
    });
    const { result } = await renderBothScreens();
    await waitFor(() => expect(result.current.list.state).toBe('empty'));
    await waitFor(() => expect(result.current.form.cta.disabled).toBe(false));

    await act(() => result.current.form.cta.onPress());

    // Desada: surt el full de HU48 (TG-276).
    await waitFor(() => expect(result.current.form.reachSheet.visible).toBe(true));
    await waitFor(() => expect(result.current.list.state).toBe('list'));
    expect(result.current.list.items[0]?.active).toBe(true);
    expect(pushRepository.requestPermission).toHaveBeenCalledTimes(1);
  });
});
