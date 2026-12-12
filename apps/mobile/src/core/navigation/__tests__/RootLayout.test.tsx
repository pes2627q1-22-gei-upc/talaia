import { render } from '@testing-library/react-native';
import { Children, isValidElement, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import RootLayout from '@/app/_layout';
import '@/core/i18n';

let mockExpoGo = false;
const mockStack = jest.fn();
const mockStatusBar = jest.fn();

// Només es canvia isRunningInExpoGo: la resta d'expo la necessiten els mòduls natius (expo-localization).
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  isRunningInExpoGo: () => mockExpoGo,
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo-google-fonts/atkinson-hyperlegible-next', () => ({}));
jest.mock('@expo-google-fonts/big-shoulders-display', () => ({}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(undefined),
  hideAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('expo-status-bar', () => ({
  StatusBar: (props: unknown) => {
    mockStatusBar(props);
    return null;
  },
}));
jest.mock('expo-router', () => ({
  DarkTheme: { dark: true, colors: {} },
  ThemeProvider: ({ children }: PropsWithChildren) => children,
  Stack: Object.assign(
    (props: unknown) => {
      mockStack(props);
      return null;
    },
    { Screen: () => null },
  ),
}));
jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn().mockResolvedValue(0.5),
  setBrightnessAsync: jest.fn().mockResolvedValue(undefined),
  isUsingSystemBrightnessAsync: jest.fn().mockResolvedValue(true),
  restoreSystemBrightnessAsync: jest.fn().mockResolvedValue(undefined),
}));
// El mode nit, com quan l'activi la TG-240.
jest.mock('@/core/providers/AppProviders', () => {
  const { ThemeProvider } = jest.requireActual('@/core/theme/theme');
  return {
    AppProviders: ({ children }: PropsWithChildren) => (
      <ThemeProvider name="vermell">{children}</ThemeProvider>
    ),
  };
});
jest.mock('@/features/auth/EmailLoginCloseButton', () => ({ EmailLoginCloseButton: () => null }));

describe('RootLayout en mode nit', () => {
  const os = Platform.OS;
  beforeEach(() => {
    mockStack.mockClear();
    mockStatusBar.mockClear();
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
  });

  it('a una build d’iOS, la barra la porta el Stack i no es pinta <StatusBar>', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    mockExpoGo = false;
    await render(<RootLayout />);
    expect(mockStack).toHaveBeenLastCalledWith(
      expect.objectContaining({
        screenOptions: expect.objectContaining({ statusBarStyle: 'light', statusBarHidden: true }),
      }),
    );
    expect(mockStatusBar).not.toHaveBeenCalled();
  });

  it('a Expo Go, el Stack no en diu res i <StatusBar> l’amaga', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    mockExpoGo = true;
    await render(<RootLayout />);
    expect(mockStack.mock.lastCall?.[0].screenOptions).not.toHaveProperty('statusBarHidden');
    expect(mockStatusBar).toHaveBeenLastCalledWith(
      expect.objectContaining({ style: 'light', hidden: true }),
    );
  });

  it('els plans, les alertes i el registre són tasques que pugen des de baix (TG-314)', async () => {
    await render(<RootLayout />);
    // Les `Stack.Screen` que declara el layout, amb les seves opcions.
    const screens = Children.toArray(mockStack.mock.lastCall?.[0].children).filter(
      isValidElement<{ name: string; options?: object }>,
    );
    const options = (name: string) =>
      screens.find(({ props }) => props.name === name)?.props.options;
    for (const task of [
      'pla/nou',
      'pla/[id]/edita',
      'nova-alerta',
      'alerta/[id]',
      'observacio',
      'apunta-al-cel',
    ]) {
      expect(options(task)).toEqual({ presentation: 'modal', animation: 'slide_from_bottom' });
    }
    // Les pantalles de consulta continuen amb el lliscament de la pila (`screenOptions`).
    for (const consult of [
      'punt/[id]',
      'pla/[id]/index',
      'plans',
      'alertes',
      'favorits',
      'el-meu-perfil',
    ]) {
      expect(options(consult)).toBeUndefined();
    }
  });
});
