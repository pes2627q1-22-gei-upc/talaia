import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { typography } from '@/core/theme/tokens';

import { Screen } from '../Screen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

describe('Screen', () => {
  it('pinta el títol com a capçalera, el subtítol i el contingut', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen title="Calendari" subtitle="Fenòmens del mes">
          <Text>Oriònides</Text>
        </Screen>
      </SafeAreaProvider>,
    );
    expect(screen.getByRole('header', { name: 'Calendari' })).toBeOnTheScreen();
    expect(screen.getByText('Fenòmens del mes')).toBeOnTheScreen();
    expect(screen.getByText('Oriònides')).toBeOnTheScreen();
  });

  it('sense subtítol no en pinta cap', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen title="Perfil" />
      </SafeAreaProvider>,
    );
    expect(screen.getByRole('header', { name: 'Perfil' })).toBeOnTheScreen();
    expect(screen.queryByText('Fenòmens del mes')).toBeNull();
  });

  it('a la pila, la capçalera única: l’enrere i el títol petit al costat (TG-314)', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen title="Alertes" subtitle="T'avisem" back={{ to: 'Perfil' }} />
      </SafeAreaProvider>,
    );
    const title = screen.getByRole('header', { name: 'Alertes' });
    expect(StyleSheet.flatten(title.props.style)).toMatchObject(typography.heading);
    expect(screen.getByRole('button', { name: 'Enrere, Perfil' })).toBeOnTheScreen();
    expect(screen.getByText("T'avisem")).toBeOnTheScreen();
  });

  it('a una tasca, la ✕ en lloc de l’enrere', async () => {
    const onPress = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Screen title="Edita el pla" close={{ onPress }} />
      </SafeAreaProvider>,
    );
    expect(screen.queryByRole('button', { name: /^Enrere/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
