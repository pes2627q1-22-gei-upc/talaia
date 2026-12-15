import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import TabsLayout from '@/app/(tabs)/_layout';
import i18n from '@/core/i18n';
import { useSessionGate } from '@/features/auth/useSessionGate';
import { useOpenNotifiedPoint } from '@/features/notifications/useOpenNotifiedPoint';

jest.mock('@/features/auth/useSessionGate', () => ({ useSessionGate: jest.fn() }));
jest.mock('@/features/notifications/useOpenNotifiedPoint', () => ({
  useOpenNotifiedPoint: jest.fn(),
}));
// Les pantalles d’error tenen tests propis; aquí es prova quina munta el layout.
jest.mock('@/features/auth/RestoreErrorScreen', () => ({
  RestoreErrorScreen: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Error de restauració</Text>;
  },
}));
jest.mock('@/features/auth/AccountBlockedScreen', () => ({
  AccountBlockedScreen: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Compte bloquejat</Text>;
  },
}));
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{`Redirecció: ${href}`}</Text>;
  },
  useRouter: () => ({ navigate: mockNavigate }),
}));
let mockTabPress: (() => void) | undefined;
jest.mock('expo-router/js-tabs', () => {
  const { View, Text } = jest.requireActual('react-native');
  const Tabs = Object.assign(
    ({
      children,
      screenLayout,
      screenListeners,
    }: {
      children: ReactNode;
      screenLayout: (props: { children: ReactNode }) => ReactNode;
      screenListeners: { tabPress: () => void };
    }) => {
      mockTabPress = screenListeners.tabPress;
      // `children` fa de barra de pestanyes; la pantalla de la pestanya passa per `screenLayout`.
      return (
        <View>
          {screenLayout({ children: <Text>Pantalla</Text> })}
          {children}
        </View>
      );
    },
    { Screen: ({ options }: { options: { title: string } }) => <Text>{options.title}</Text> },
  );
  return { Tabs };
});
// Què del tutorial s'ha vist (TG-300): per defecte, tot.
let mockOnboarding: { data?: { firstRun: boolean; tour: boolean; mapHint: boolean } } = {};
const mockDismissTour = jest.fn();
jest.mock('@/features/onboarding/onboardingRepository', () => ({
  useOnboardingQuery: () => mockOnboarding,
  useOnboardingActions: () => ({ dismissTour: mockDismissTour }),
}));

beforeEach(async () => {
  await i18n.changeLanguage('ca');
  jest.clearAllMocks();
  mockOnboarding = { data: { firstRun: true, tour: true, mapHint: true } };
});

it.each([
  ['restoreFailed', 'Error de restauració'],
  ['blocked', 'Compte bloquejat'],
  ['signedOut', 'Redirecció: /benvinguda'],
] as const)(
  'en estat %s mostra la sortida corresponent sense les pestanyes',
  async (gate, label) => {
    jest.mocked(useSessionGate).mockReturnValue(gate);
    await render(<TabsLayout />);
    expect(screen.getByText(label)).toBeOnTheScreen();
    expect(screen.queryByText(i18n.t('tabs.explore'))).toBeNull();
  },
);

it('no mostra contingut privat mentre restaura la sessió', async () => {
  jest.mocked(useSessionGate).mockReturnValue('restoring');
  await render(<TabsLayout />);
  expect(screen.queryByText(i18n.t('tabs.explore'))).toBeNull();
  expect(screen.queryByText('Compte bloquejat')).toBeNull();
  expect(screen.queryByText('Redirecció: /benvinguda')).toBeNull();
});

it('amb sessió vàlida mostra les quatre pestanyes traduïdes, amb el mapa i sense alertes', async () => {
  jest.mocked(useSessionGate).mockReturnValue('signedIn');
  await render(<TabsLayout />);
  for (const key of ['tabs.explore', 'tabs.map', 'tabs.calendar', 'tabs.profile'] as const) {
    expect(screen.getByText(i18n.t(key))).toBeOnTheScreen();
  }
  expect(screen.queryByText('Alertes')).toBeNull();
});

it.each([
  ['signedIn', true],
  ['restoring', false],
  ['blocked', false],
  ['signedOut', false],
] as const)('en estat %s, obrir la fitxa en tocar una notificació: %s', async (gate, enabled) => {
  jest.mocked(useSessionGate).mockReturnValue(gate);
  await render(<TabsLayout />);
  expect(useOpenNotifiedPoint).toHaveBeenLastCalledWith(enabled, true);
});

describe('el tutorial (HU49, TG-300)', () => {
  beforeEach(() => jest.mocked(useSessionGate).mockReturnValue('signedIn'));

  it('el primer cop, abans de les pestanyes, porta a les preguntes', async () => {
    mockOnboarding = { data: { firstRun: false, tour: false, mapHint: false } };
    await render(<TabsLayout />);
    expect(screen.getByText('Redirecció: /primer-cop')).toBeOnTheScreen();
    expect(screen.queryByText(i18n.t('tabs.explore'))).toBeNull();
  });

  it('una notificació tocada abans de les preguntes espera que s’acabin per obrir la fitxa', async () => {
    mockOnboarding = {};
    await render(<TabsLayout />);
    expect(useOpenNotifiedPoint).toHaveBeenLastCalledWith(true, false);

    mockOnboarding = { data: { firstRun: false, tour: false, mapHint: false } };
    await render(<TabsLayout />);
    expect(useOpenNotifiedPoint).toHaveBeenLastCalledWith(true, false);

    mockOnboarding = { data: { firstRun: true, tour: false, mapHint: false } };
    await render(<TabsLayout />);
    expect(useOpenNotifiedPoint).toHaveBeenLastCalledWith(true, true);
  });

  it('mentre llegeix què s’ha vist, no ensenya res', async () => {
    mockOnboarding = {};
    await render(<TabsLayout />);
    expect(screen.queryByText(i18n.t('tabs.explore'))).toBeNull();
    expect(screen.queryByText('Redirecció: /primer-cop')).toBeNull();
  });

  it('després de les preguntes, la capa de les quatre pestanyes; «Comença per Explora» la tanca i hi va', async () => {
    mockOnboarding = { data: { firstRun: true, tour: false, mapHint: false } };
    await render(<TabsLayout />);
    expect(screen.getByRole('header', { name: 'Talaia té quatre llocs' })).toBeOnTheScreen();
    for (const hint of [
      'On i quan anar. Comença aquí.',
      'Tots els punts i qualsevol lloc.',
      'Què passa al cel aquest mes.',
      'Els teus plans, alertes i trofeus.',
    ]) {
      expect(screen.getByText(hint)).toBeOnTheScreen();
    }
    expect(screen.getByText(/l'índex de visibilitat/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Comença per Explora' }));
    expect(mockDismissTour).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('amb la capa, el lector no arriba a la pantalla de sota però sí a les pestanyes', async () => {
    mockOnboarding = { data: { firstRun: true, tour: false, mapHint: false } };
    await render(<TabsLayout />);
    const hidden = screen.getByTestId('tab-scene', { includeHiddenElements: true });
    expect(hidden).toHaveProp('importantForAccessibility', 'no-hide-descendants');
    expect(hidden).toHaveProp('accessibilityElementsHidden', true);
    expect(screen.queryByText('Pantalla')).not.toBeOnTheScreen();
    expect(screen.getAllByText(i18n.t('tabs.profile')).length).toBeGreaterThan(0);

    mockOnboarding = { data: { firstRun: true, tour: true, mapHint: false } };
    await render(<TabsLayout />);
    expect(screen.getByTestId('tab-scene')).toHaveProp('importantForAccessibility', 'auto');
    expect(screen.getByText('Pantalla')).toBeOnTheScreen();
  });

  it('tocar una pestanya tanca la capa; sense capa, no desa res', async () => {
    mockOnboarding = { data: { firstRun: true, tour: false, mapHint: false } };
    await render(<TabsLayout />);
    await act(async () => mockTabPress?.());
    expect(mockDismissTour).toHaveBeenCalledTimes(1);

    mockOnboarding = { data: { firstRun: true, tour: true, mapHint: false } };
    mockDismissTour.mockClear();
    await render(<TabsLayout />);
    expect(screen.queryByText('Talaia té quatre llocs')).toBeNull();
    await act(async () => mockTabPress?.());
    expect(mockDismissTour).not.toHaveBeenCalled();
  });
});
