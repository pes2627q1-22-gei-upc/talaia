import { fireEvent, render, screen } from '@testing-library/react-native';
import { useRouter } from 'expo-router';

import i18n from '@/core/i18n';
import { plan } from '@/features/plans/__fixtures__/plans';
import { usePlansQuery } from '@/features/plans/plansRepository';
import { usePointDetailViewModel } from '@/features/point/usePointDetailViewModel';
import { fetchPointRoutes } from '@/features/point/pointRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { TonightPlanCard } from '../TonightPlanCard';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/features/plans/plansRepository', () => ({ usePlansQuery: jest.fn() }));
jest.mock('@/features/point/pointRepository', () => ({
  usePointDetailQuery: () => ({ data: { lat: 42, lon: 1 } }),
  fetchPointRoutes: jest.fn(),
  pointKeys: { routes: () => ['routes'] },
}));
jest.mock('@/features/point/usePointDetailViewModel', () => ({
  usePointDetailViewModel: jest.fn(),
}));
jest.mock('@/features/point/RouteOptionsModal', () => ({ RouteOptionsModal: () => null }));
jest.mock('../locationRepository', () => ({
  useCurrentPlaceQuery: () => ({ data: { status: 'ready', place: { lat: 41, lon: 1 } } }),
}));
jest.mock('../PlanIndex', () => ({ PlanIndex: () => null }));

const push = jest.fn();
const openDirections = jest.fn();
const query = jest.mocked(usePlansQuery);

beforeEach(async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-09T20:00:00Z'));
  push.mockReset();
  openDirections.mockReset();
  jest.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);
  jest.mocked(usePointDetailViewModel).mockReturnValue({
    status: 'ok',
    directionsLabel: 'Com arribar',
    openDirections,
    openingDirections: false,
    routeOptionsVisible: false,
    routeAlternatives: [],
    routesLoading: false,
    routesError: false,
    setRouteDeparture: jest.fn(),
    closeRouteOptions: jest.fn(),
    openMaps: jest.fn(),
  } as unknown as ReturnType<typeof usePointDetailViewModel>);
  await i18n.changeLanguage('ca');
});
afterEach(() => jest.useRealTimers());

it('no mostra la targeta sense un pla aquesta nit', async () => {
  query.mockReturnValue({
    data: [plan({ dataHoraInici: '2026-12-10T21:00:00Z' })],
  } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<TonightPlanCard />, { wrapper: createQueryWrapper() });
  expect(screen.queryByText('Aquesta nit surts')).toBeNull();
});

it('mostra el pla, obre les rutes i navega al pla', async () => {
  query.mockReturnValue({
    data: [plan({ dataHoraInici: '2026-12-09T21:00:00Z' })],
  } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<TonightPlanCard />, { wrapper: createQueryWrapper() });
  expect(screen.getByText('Aquesta nit surts')).toBeOnTheScreen();
  expect(fetchPointRoutes).not.toHaveBeenCalled();
  expect(usePointDetailViewModel).toHaveBeenCalledWith('montsec', { breakdownEnabled: false });
  expect(screen.getByText('Surts d’aquí a 1 h')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Com arribar' }));
  expect(openDirections).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Obre el pla' }));
  expect(push).toHaveBeenCalledWith({
    pathname: '/pla/[id]',
    params: { id: 'p1', des: 'explora' },
  });
});

it('indica la càrrega i impedeix tornar a prémer mentre es busquen rutes', async () => {
  query.mockReturnValue({
    data: [plan({ dataHoraInici: '2026-12-09T21:00:00Z' })],
  } as unknown as ReturnType<typeof usePlansQuery>);
  const current = jest.mocked(usePointDetailViewModel)('montsec');
  jest.mocked(usePointDetailViewModel).mockReturnValue({ ...current, openingDirections: true });
  await render(<TonightPlanCard />, { wrapper: createQueryWrapper() });
  expect(screen.getByRole('button', { name: 'Carregant…' })).toBeDisabled();
});

it('mostra només minuts quan falta menys d’una hora', async () => {
  query.mockReturnValue({
    data: [plan({ dataHoraInici: '2026-12-09T20:12:00Z' })],
  } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<TonightPlanCard />, { wrapper: createQueryWrapper() });
  expect(screen.getByText('Surts d’aquí a 12 min')).toBeOnTheScreen();
});

it('fa servir el títol compartit per a un fenomen retirat i un municipi sense article', async () => {
  query.mockReturnValue({
    data: [
      plan({
        esdevenimentId: 'event',
        esdeveniment: { nom: 'Oriònides', publicat: false },
        punt: { id: 'montsec', nom: 'Mirador', municipi: 'Collada de Toses', publicat: true },
        dataHoraInici: '2026-12-09T21:00:00Z',
      }),
    ],
  } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<TonightPlanCard />, { wrapper: createQueryWrapper() });
  expect(screen.getByText('Oriònides (retirat) a Collada de Toses')).toBeOnTheScreen();
});
