import { fireEvent, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as ReactNative from 'react-native';

import { type ThemeName, ThemeProvider } from '@/core/theme/theme';
import { colors, colorsVermell, sizes } from '@/core/theme/tokens';

import { TabBar } from '../TabBar';

jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn().mockResolvedValue(0.5),
  setBrightnessAsync: jest.fn().mockResolvedValue(undefined),
  isUsingSystemBrightnessAsync: jest.fn().mockResolvedValue(true),
  restoreSystemBrightnessAsync: jest.fn().mockResolvedValue(undefined),
}));

// La icona de debò, però apuntant quina rep cada pestanya.
const mockSymbol = jest.fn();
jest.mock('expo-symbols', () => {
  const { SymbolView } = jest.requireActual('expo-symbols');
  return {
    SymbolView: (props: { name: unknown }) => {
      mockSymbol(props.name);
      return <SymbolView {...props} />;
    },
  };
});

const routes = [
  { key: 'explora-1', name: '(explora)', title: 'Explora' },
  { key: 'mapa-1', name: 'mapa', title: 'Mapa' },
  { key: 'calendari-1', name: 'calendari', title: 'Calendari' },
  { key: 'perfil-1', name: 'perfil', title: 'Perfil' },
];

async function renderBar(
  theme: ThemeName = 'normal',
  defaultPrevented = false,
  highlighted = false,
) {
  const emit = jest.fn().mockReturnValue({ defaultPrevented });
  const navigateToTab = jest.fn();
  const props = {
    state: { index: 2, routes: routes.map(({ key, name }) => ({ key, name })) },
    descriptors: Object.fromEntries(routes.map((r) => [r.key, { options: { title: r.title } }])),
    emitter: { emit },
    navigateToTab,
    insets: { top: 0, right: 0, bottom: 34, left: 0 },
  } as unknown as BottomTabBarProps;
  await render(
    <ThemeProvider name={theme}>
      <TabBar {...props} highlighted={highlighted} />
    </ThemeProvider>,
  );
  return { emit, navigateToTab };
}

describe('TabBar', () => {
  it('les quatre pestanyes són pestanyes accessibles, i només la del calendari està triada', async () => {
    await renderBar();
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    expect(screen.getByRole('tab', { name: 'Calendari' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Explora' })).not.toBeSelected();
  });

  it('mentre el tutorial l’explica (04B), la barra va ressaltada amb una vora `far`', async () => {
    await renderBar('normal', false, true);
    // La càpsula (`tablist`) no és un element accessible: es busca per la pestanya.
    expect(screen.getByRole('tab', { name: 'Explora' }).parent).toHaveStyle({
      borderColor: colors.far,
      borderWidth: sizes.emphasisBorder,
    });
  });

  it('cada pestanya té la seva icona, també la del mapa (TG-278)', async () => {
    mockSymbol.mockClear();
    await renderBar();
    expect(mockSymbol.mock.calls.map(([name]) => name)).toEqual([
      { ios: 'safari', android: 'explore' },
      { ios: 'map', android: 'map' },
      { ios: 'calendar', android: 'calendar_month' },
      { ios: 'person.crop.circle', android: 'account_circle' },
    ]);
  });

  it('amb la lletra del sistema molt gran, les etiquetes creixen com a molt 1,2 vegades', async () => {
    jest.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({
      width: 402,
      height: 874,
      scale: 3,
      fontScale: 2.5,
    });
    await renderBar();
    expect(screen.getByText('Calendari')).toHaveStyle({ fontSize: 12 * 1.2 });
    expect(screen.getByText('Calendari').props.allowFontScaling).toBe(false);
  });

  it('tocar una altra pestanya hi va, i tornar a tocar la triada només avisa la pila', async () => {
    const { emit, navigateToTab } = await renderBar();
    await fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));
    expect(navigateToTab).toHaveBeenCalledWith('mapa-1');

    await fireEvent.press(screen.getByRole('tab', { name: 'Calendari' }));
    expect(emit).toHaveBeenLastCalledWith(expect.objectContaining({ target: 'calendari-1' }));
    expect(navigateToTab).toHaveBeenCalledTimes(1);
  });

  it('si la pantalla atura el tabPress, no hi va', async () => {
    const { navigateToTab } = await renderBar('normal', true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));
    expect(navigateToTab).not.toHaveBeenCalled();
  });

  it.each([
    ['normal', colors],
    ['vermell', colorsVermell],
  ] as const)(
    'en el tema %s, textos i icones van amb la paleta del tema',
    async (theme, palette) => {
      await renderBar(theme);
      // En mode nit, la triada s'inverteix (negre sobre vermell): si no, no es distingiria.
      const selected = theme === 'vermell' ? palette.nit : palette.far;
      expect(screen.getByText('Calendari')).toHaveStyle({ color: selected });
      expect(screen.getByRole('tab', { name: 'Calendari' })).toHaveStyle({
        backgroundColor: theme === 'vermell' ? palette.far : palette.crep,
      });
      expect(screen.getByText('Perfil')).toHaveStyle({ color: palette.boira });
      const tree = JSON.stringify(screen.toJSON());
      // Cap color que no sigui del tema: en mode nit, res que no sigui vermell.
      const hex = [...tree.matchAll(/"#[0-9A-Fa-f]{6}"/g)].map((m) =>
        m[0].slice(1, -1).toUpperCase(),
      );
      const allowed = new Set(Object.values(palette).map((c) => c.toUpperCase()));
      expect(hex.filter((c) => !allowed.has(c))).toEqual([]);
    },
  );
});
