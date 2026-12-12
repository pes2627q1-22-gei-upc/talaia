import type { ComparacioPunts, PuntsMapaGeoJson } from '@talaia/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';

import { ComparisonScreen } from '../ComparisonScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canDismiss: jest.fn(() => true) },
  useLocalSearchParams: () => ({ des: 'llista' }),
}));
jest.mock('@/core/api/httpClient', () => ({ apiGet: jest.fn() }));
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const names = ['Àger', 'Banyoles', 'Collserola', 'Darnius', 'Espot'];
const catalog: PuntsMapaGeoJson = {
  type: 'FeatureCollection',
  features: names.map((nom) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [1, 42] },
    properties: { id: nom, nom, municipi: nom, index: null },
  })),
};
const hour = '2026-12-03T22:00:00Z';
const result: ComparacioPunts = {
  hores: [hour],
  punts: names.slice(0, 2).map((nom, position) => ({
    id: nom,
    nom,
    municipi: nom,
    lat: 42,
    lon: 1,
    sqm: null,
    index: [
      position === 0
        ? {
            hora: hour,
            valor: 0,
            franja: 'tap',
            factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1 },
            foscorEstimada: false,
          }
        : null,
    ],
  })),
};

let client: QueryClient;

function openScreen() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ComparisonScreen />
    </QueryClientProvider>,
  );
}

function option(name: string) {
  return screen.getByRole('checkbox', { name: name + ', ' + name });
}

afterEach(() => {
  cleanup();
  client.clear();
});

beforeEach(async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(apiGet).mockReset();
  jest.mocked(apiGet).mockResolvedValueOnce(catalog);
});

it('cerca amb accents, conserva la selecció i limita la tria a entre dos i quatre punts', async () => {
  await openScreen();
  await screen.findByRole('checkbox', { name: 'Àger, Àger' });
  expect(screen.getByRole('button', { name: 'Enrere, Llista' })).toBeOnTheScreen();
  const button = () => screen.getByRole('button', { name: 'Compara la selecció' });
  const search = screen.getByLabelText('Cerca per nom o municipi');
  expect(screen.getByPlaceholderText('Cerca per nom o municipi')).toBe(search);
  expect(screen.getByRole('header', { name: 'Punts disponibles' })).toBeVisible();
  expect(button()).toBeDisabled();

  await fireEvent.changeText(search, 'ager');
  expect(option('Àger')).toBeVisible();
  expect(screen.queryByRole('checkbox', { name: 'Banyoles, Banyoles' })).toBeNull();
  await fireEvent.press(option('Àger'));
  await fireEvent.changeText(search, 'banyoles');
  expect(option('Àger')).toBeChecked();
  expect(button()).toBeDisabled();

  await fireEvent.changeText(search, '');
  for (const name of names.slice(1, 4)) await fireEvent.press(option(name));
  expect(button()).toBeEnabled();
  expect(option('Espot')).toBeDisabled();
  await fireEvent.press(option('Darnius'));
  expect(option('Espot')).toBeEnabled();
});

it('mostra l’hora local i diferencia zero de l’absència de previsió, amb retorn a la tria', async () => {
  jest.mocked(apiGet).mockResolvedValueOnce(result);
  await openScreen();
  await screen.findByRole('checkbox', { name: 'Àger, Àger' });
  await fireEvent.press(option('Àger'));
  await fireEvent.press(option('Banyoles'));
  await fireEvent.press(screen.getByRole('button', { name: 'Compara la selecció' }));

  expect(await screen.findAllByText('0')).toHaveLength(2);
  expect(screen.getByText('—')).toBeVisible();
  expect(screen.getAllByText(/23:00 h$/)).toHaveLength(2);
  expect(screen.queryByText('Hora')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Veure la taula d’hores' }));
  expect(screen.getByText('Hora')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Amaga la taula d’hores' }));
  expect(screen.queryByText('Hora')).toBeNull();
  expect(apiGet).toHaveBeenLastCalledWith(
    '/punts/comparacio',
    { ids: 'Àger,Banyoles' },
    { signal: expect.anything() },
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Edita la selecció' }));
  expect(option('Àger')).toBeChecked();
  expect(option('Banyoles')).toBeChecked();
});

it('obre la millor hora, indica els empats i permet consultar altres hores', async () => {
  const later = '2026-12-03T23:00:00Z';
  jest.mocked(apiGet).mockResolvedValueOnce({
    hores: [hour, later],
    punts: result.punts.map((point) => ({
      ...point,
      index: [
        point.index[0],
        { ...result.punts[0]!.index[0]!, hora: later, valor: 75, franja: 'ras' },
      ],
    })),
  });
  await openScreen();
  await screen.findByRole('checkbox', { name: 'Àger, Àger' });
  await fireEvent.press(option('Àger'));
  await fireEvent.press(option('Banyoles'));
  await fireEvent.press(screen.getByRole('button', { name: 'Compara la selecció' }));

  expect(await screen.findByText('Empat entre aquests punts')).toBeVisible();
  expect(screen.getAllByText('75')).toHaveLength(3);
  expect(screen.getByRole('button', { name: 'Hora següent' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Hora anterior' }));
  expect(screen.getByText('0')).toBeVisible();
  expect(screen.getAllByText('75')).toHaveLength(1);
});

it('permet recuperar una comparació que ha fallat', async () => {
  jest.mocked(apiGet).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(result);
  await openScreen();
  await screen.findByRole('checkbox', { name: 'Àger, Àger' });
  await fireEvent.press(option('Àger'));
  await fireEvent.press(option('Banyoles'));
  await fireEvent.press(screen.getByRole('button', { name: 'Compara la selecció' }));

  expect(await screen.findByText('No hem pogut carregar la comparació')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findAllByText('0')).toHaveLength(2);
});

it('mostra l’estat buit del catàleg i manté la comparació desactivada', async () => {
  jest
    .mocked(apiGet)
    .mockReset()
    .mockResolvedValueOnce({ ...catalog, features: [] });
  await openScreen();

  expect(await screen.findByText('Encara no hi ha llocs disponibles')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Compara la selecció' })).toBeDisabled();
});
