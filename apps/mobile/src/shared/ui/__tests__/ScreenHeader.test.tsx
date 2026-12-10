import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { processColor, Text } from 'react-native';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { colorsVermell } from '@/core/theme/tokens';

import { ScreenHeader } from '../ScreenHeader';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn().mockResolvedValue(0.5),
  setBrightnessAsync: jest.fn().mockResolvedValue(undefined),
  isUsingSystemBrightnessAsync: jest.fn().mockResolvedValue(true),
  restoreSystemBrightnessAsync: jest.fn().mockResolvedValue(undefined),
}));

/** Ordre de pintat: on surt cada text a l'arbre (d'esquerra a dreta dins de la fila). */
const position = (text: string) => JSON.stringify(screen.toJSON()).indexOf(text);

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('ca');
});

describe('ScreenHeader', () => {
  it('a una pantalla de consulta, l’enrere a l’esquerra i el títol al costat', async () => {
    await render(
      <ScreenHeader title="Els meus plans" back={{ to: 'Perfil', fallback: '/perfil' }} />,
    );
    const back = screen.getByRole('button', { name: 'Enrere, Perfil' });
    expect(screen.getByRole('header', { name: 'Els meus plans' })).toBeOnTheScreen();
    expect(position('Enrere, Perfil')).toBeLessThan(position('Els meus plans'));
    expect(screen.queryByRole('button', { name: 'Tanca' })).toBeNull();
    await fireEvent.press(back);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('permet que el títol passi sota l’enrere si no hi cap', async () => {
    await render(
      <ScreenHeader
        title="Historial d’observacions"
        back={{ to: 'Observacions i trofeus' }}
        stacked
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Enrere, Observacions i trofeus' }),
    ).toBeOnTheScreen();
    const title = screen.getByRole('header', { name: 'Historial d’observacions' });
    expect(title.props.numberOfLines).toBeUndefined();
    expect(title.parent?.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ flexWrap: 'wrap' })]),
    );
  });

  it('a una tasca, el títol a l’esquerra i la ✕ a la dreta, que crida `onPress`', async () => {
    const onPress = jest.fn();
    await render(<ScreenHeader title="Nova alerta" close={{ onPress }} />);
    expect(screen.getByRole('header', { name: 'Nova alerta' })).toBeOnTheScreen();
    const close = screen.getByRole('button', { name: 'Tanca' });
    expect(position('Nova alerta')).toBeLessThan(position('"Tanca"'));
    expect(screen.queryByRole('button', { name: /^Enrere/ })).toBeNull();
    await fireEvent.press(close);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('la ✕ diu «Tanca» en cada idioma, o l’etiqueta que se li doni', async () => {
    await i18n.changeLanguage('es');
    await render(<ScreenHeader title="Nueva alerta" close={{ onPress: jest.fn() }} />);
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeOnTheScreen();
    await screen.rerender(
      <ScreenHeader title="Nueva alerta" close={{ onPress: jest.fn(), label: 'Descarta' }} />,
    );
    expect(screen.getByRole('button', { name: 'Descarta' })).toBeOnTheScreen();
  });

  it('una acció a la dreta va abans de la ✕', async () => {
    await render(
      <ScreenHeader
        title="El pla"
        close={{ onPress: jest.fn() }}
        right={<Text>Comparteix</Text>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Tanca' })).toBeOnTheScreen();
    expect(position('Comparteix')).toBeLessThan(position('"Tanca"'));
  });

  it('en mode nit, la ✕ va amb la paleta vermella, com l’enrere', async () => {
    await render(
      <ThemeProvider name="vermell">
        <ScreenHeader title="Nou pla" close={{ onPress: jest.fn() }} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('button', { name: 'Tanca' })).toHaveStyle({
      width: 44,
      height: 44,
      backgroundColor: colorsVermell.sheet,
      borderColor: colorsVermell.vora,
    });
    expect(JSON.stringify(screen.toJSON())).toContain(
      `"tintColor":${String(processColor(colorsVermell.lluna))}`,
    );
  });
});
