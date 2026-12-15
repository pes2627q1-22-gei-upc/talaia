import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { processColor } from 'react-native';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { colorsVermell } from '@/core/theme/tokens';

import { BackButton } from '../BackButton';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn().mockResolvedValue(0.5),
  setBrightnessAsync: jest.fn().mockResolvedValue(undefined),
  isUsingSystemBrightnessAsync: jest.fn().mockResolvedValue(true),
  restoreSystemBrightnessAsync: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('ca');
});

describe('BackButton', () => {
  it('sense res més, és la fletxa sola, diu «Enrere» i torna enrere', async () => {
    await render(<BackButton />);
    await fireEvent.press(screen.getByRole('button', { name: 'Enrere' }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('amb `to`, diu on torna, i el lector de pantalla també (ADR-0043)', async () => {
    await render(<BackButton to="Perfil" />);
    expect(screen.getByText('Perfil')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Enrere, Perfil' })).toBeOnTheScreen();
  });

  it('sense historial (una notificació, un enllaç), va al `fallback`', async () => {
    jest.mocked(router.canDismiss).mockReturnValueOnce(false);
    await render(<BackButton to="Calendari" fallback="/calendari" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Enrere, Calendari' }));
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/calendari');
  });

  it('una acció pròpia passa per davant de l’historial', async () => {
    const onPress = jest.fn();
    await render(<BackButton label="Torna a les rutes" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Torna a les rutes' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('en mode nit, el botó, la fletxa i el text van amb la paleta vermella', async () => {
    await render(
      <ThemeProvider name="vermell">
        <BackButton to="Mapa" />
      </ThemeProvider>,
    );
    expect(screen.getByRole('button', { name: 'Enrere, Mapa' })).toHaveStyle({
      backgroundColor: colorsVermell.sheet,
      borderColor: colorsVermell.vora,
    });
    expect(screen.getByText('Mapa')).toHaveStyle({ color: colorsVermell.lluna });
    expect(JSON.stringify(screen.toJSON())).toContain(
      `"tintColor":${String(processColor(colorsVermell.lluna))}`,
    );
  });
});
