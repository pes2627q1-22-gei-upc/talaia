import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { colors } from '@/core/theme/tokens';
import {
  askForLocationPermission,
  deferLocationPrompt,
  useCurrentPlaceQuery,
} from '@/features/explore/locationRepository';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { FirstRunScreen } from '../FirstRunScreen';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/explore/locationRepository', () => ({
  useCurrentPlaceQuery: jest.fn(),
  askForLocationPermission: jest.fn(() => Promise.resolve()),
  deferLocationPrompt: jest.fn(),
}));
jest.mock('@/features/notifications/PushRegistrationProvider', () => ({
  usePushPermission: jest.fn(),
}));

const replace = jest.fn();
const refetchPlace = jest.fn(() => Promise.resolve());
const requestPermission = jest.fn(() => Promise.resolve('granted' as const));
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function show() {
  const Query = createQueryWrapper();
  await render(<FirstRunScreen />, {
    wrapper: ({ children }: PropsWithChildren) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Query>{children}</Query>
      </SafeAreaProvider>
    ),
  });
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await i18n.changeLanguage('ca');
  jest.mocked(useRouter).mockReturnValue({ replace } as never);
  jest.mocked(useCurrentPlaceQuery).mockReturnValue({ refetch: refetchPlace } as never);
  jest
    .mocked(usePushPermission)
    .mockReturnValue({ permission: 'undetermined', registered: false, requestPermission });
});

it('pas 1: els sis interessos es marquen, i «Continua» els desa en l’ordre triat', async () => {
  await show();
  expect(screen.getByRole('progressbar', { name: '1 de 3' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: "Què t'agrada mirar?" })).toBeOnTheScreen();
  expect(screen.getAllByRole('checkbox')).toHaveLength(6);

  await fireEvent.press(screen.getByRole('checkbox', { name: 'La Lluna' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: "Pluges d'estels" }));
  expect(screen.getByRole('checkbox', { name: 'La Lluna' })).toBeChecked();
  await press('Continua');

  expect(AsyncStorage.setItem).toHaveBeenCalledWith(
    'talaia:interessos',
    JSON.stringify(['lluna', 'pluges']),
  );
  expect(screen.getByRole('progressbar', { name: '2 de 3' })).toBeOnTheScreen();
});

it('pas 2: «Fes servir la meva ubicació» demana el permís com Explora i continua', async () => {
  await show();
  await press('Continua');
  await press('Fes servir la meva ubicació');

  expect(askForLocationPermission).toHaveBeenCalledTimes(1);
  expect(refetchPlace).toHaveBeenCalledTimes(1);
  expect(
    await screen.findByRole('header', { name: 'Et podem avisar quan valgui la pena?' }),
  ).toBeOnTheScreen();
});

it('pas 2: amb el permís respost, continua encara que la posició no arribi mai', async () => {
  refetchPlace.mockReturnValueOnce(new Promise(() => {}));
  await show();
  await press('Continua');
  await press('Fes servir la meva ubicació');

  expect(
    await screen.findByRole('header', { name: 'Et podem avisar quan valgui la pena?' }),
  ).toBeOnTheScreen();
});

it('pas 2: si el permís falla, també continua', async () => {
  jest.mocked(askForLocationPermission).mockRejectedValueOnce(new Error('error'));
  await show();
  await press('Continua');
  await press('Fes servir la meva ubicació');

  expect(
    await screen.findByRole('header', { name: 'Et podem avisar quan valgui la pena?' }),
  ).toBeOnTheScreen();
});

it('pas 2: «Ara no» continua sense demanar la ubicació', async () => {
  await show();
  await press('Continua');
  await press('Ara no');

  expect(refetchPlace).not.toHaveBeenCalled();
  // Explora, en muntar-se, tampoc no la demanarà fins que l'usuari toqui un botó.
  expect(deferLocationPrompt).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('progressbar', { name: '3 de 3' })).toBeOnTheScreen();
});

it("pas 3: dos avisos d’exemple reals; «Sí, avisa'm» demana el permís un cop i acaba", async () => {
  await show();
  await press('Continua');
  await press('Ara no');

  expect(screen.getByText('Bona nit per observar a Siurana')).toBeOnTheScreen();
  expect(screen.getByText('Bona nit per observar a Collformic')).toBeOnTheScreen();
  await press("Sí, avisa'm");

  expect(requestPermission).toHaveBeenCalledTimes(1);
  expect(AsyncStorage.multiSet).toHaveBeenCalledWith([['talaia:primer-cop', '1']]);
  expect(replace).toHaveBeenCalledWith('/');
});

it('«Ara no» és el mateix botó de text als passos 03 i 04', async () => {
  await show();
  await press('Continua');
  // Un enllaç `far`, com el «text» del design system, sense la vora del secundari.
  expect(screen.getByText('Ara no')).toHaveStyle({ color: colors.far });
  expect(screen.getByRole('button', { name: 'Ara no' })).not.toHaveStyle({ borderWidth: 1 });
  await press('Ara no');

  expect(screen.getByText('Ara no')).toHaveStyle({ color: colors.far });
  expect(screen.getByRole('button', { name: 'Ara no' })).not.toHaveStyle({ borderWidth: 1 });
});

it('pas 3: «Ara no» acaba sense demanar el permís de notificacions', async () => {
  await show();
  await press('Continua');
  await press('Ara no');
  await press('Ara no');

  expect(requestPermission).not.toHaveBeenCalled();
  expect(AsyncStorage.multiSet).toHaveBeenCalledWith([['talaia:primer-cop', '1']]);
  expect(replace).toHaveBeenCalledWith('/');
});

it('«Salta» desa les tres claus, perquè no surtin ni la capa ni la pista, i porta a l’app', async () => {
  await show();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'La Lluna' }));
  await press('Salta');

  expect(AsyncStorage.multiSet).toHaveBeenCalledWith([
    ['talaia:primer-cop', '1'],
    ['talaia:tour-pestanyes', '1'],
    ['talaia:pista-mapa', '1'],
  ]);
  expect(AsyncStorage.setItem).not.toHaveBeenCalledWith('talaia:interessos', expect.anything());
  expect(replace).toHaveBeenCalledWith('/');
});
