import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/core/i18n';

import { PointCard } from '../PointCard';
import type { useMapViewModel } from '../useMapViewModel';

jest.mock('../../point/FavoriteButton', () => ({ FavoriteButton: () => null }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const mockDirections = jest.fn();
jest.mock('../../point/usePointDirections', () => ({
  usePointDirections: () => ({
    openDirections: mockDirections,
    routeOptionsVisible: false,
    routeAlternatives: [],
    setRouteDeparture: jest.fn(),
    closeRouteOptions: jest.fn(),
    openMaps: jest.fn(),
  }),
}));

type Card = NonNullable<ReturnType<typeof useMapViewModel>['selectedPoint']>;
const point: Card['point'] = {
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [0.75, 42.05] },
  properties: { id: 'montsec', nom: 'Montsec', municipi: 'Àger' },
};
const close = jest.fn();
const open = jest.fn();
const card: Card = {
  point,
  data: point.properties,
  phenomenon: 'cel_estrellat',
  loading: false,
  error: false,
  hour: Math.floor(Date.parse('2026-12-10T13:00:00Z') / 3600000),
  time: '14:00',
  conditions: null,
  retry: jest.fn(),
  close,
  open,
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});
beforeEach(() => {
  jest.clearAllMocks();
});

it('presenta l’índex actiu amb escala i connecta les accions', async () => {
  await render(
    <PointCard
      card={{
        ...card,
        data: {
          ...point.properties,
          index: { valor: 82, franja: 'ras', actiu: true, deDia: false },
        },
      }}
    />,
  );
  expect(screen.getByLabelText(/82.*100/)).toBeOnTheScreen();
  expect(screen.getByText('A les 14:00')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Com arribar' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Obre la fitxa' }));
  expect(mockDirections).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledTimes(1);
});

it('permet reintentar quan no hi ha dades de la consulta', async () => {
  const retry = jest.fn();
  await render(<PointCard card={{ ...card, data: null, error: true, retry }} />);
  expect(screen.getByText('Condicions no disponibles')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: i18n.t('map.retry') }));
  expect(retry).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('A les 14:00')).toBeNull();
});

it('mostra els quatre anells de condicions amb el valor accessible', async () => {
  const rows = [
    { key: 'nuvols', label: 'Núvols', value: 100 },
    { key: 'foscor', label: 'Foscor del cel', value: 80 },
    { key: 'lluna', label: 'Lluna', value: 60 },
    { key: 'humitat', label: 'Humitat', value: 90 },
  ] as const;
  await render(
    <PointCard
      card={{
        ...card,
        phenomenon: null,
        conditions: {
          humidityUnavailable: false,
          rows: rows.map((row) => ({
            ...row,
            icon: 'cloud' as const,
            level: 'ras' as const,
            hint: 'Condició',
            note: undefined,
            ring: { uri: 'data:image/svg+xml,test' },
          })),
        },
      }}
    />,
  );
  for (const row of rows) {
    expect(screen.getByLabelText(`${row.label}: ${row.value}/100. Condició`)).toBeOnTheScreen();
  }
});

it('distingeix un fenomen inactiu de l’absència de dades', async () => {
  const { rerender } = await render(
    <PointCard
      card={{
        ...card,
        data: {
          ...point.properties,
          index: { valor: 0, franja: 'tap', actiu: false, deDia: true },
        },
      }}
    />,
  );
  expect(screen.getByText('És de dia')).toBeOnTheScreen();
  expect(screen.getByText('Aquest fenomen no es pot observar ara')).toBeOnTheScreen();
  expect(screen.queryByText('0')).toBeNull();
  await rerender(<PointCard card={{ ...card, data: { ...point.properties, index: null } }} />);
  expect(screen.getByText(i18n.t('index.unavailable'))).toBeOnTheScreen();
});

it('manté l’índex dels fenòmens actius de dia, com la posta de sol', async () => {
  await render(
    <PointCard
      card={{
        ...card,
        phenomenon: 'posta_sol',
        data: {
          ...point.properties,
          index: { valor: 82, franja: 'ras', actiu: true, deDia: true },
        },
      }}
    />,
  );
  expect(screen.getByLabelText(/82.*100/)).toBeOnTheScreen();
});
