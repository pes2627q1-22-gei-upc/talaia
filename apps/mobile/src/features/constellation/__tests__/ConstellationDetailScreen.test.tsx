import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { sizes } from '@/core/theme/tokens';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { orio, visibles } from '../__fixtures__/constellations';
import { ConstellationDetailScreen } from '../ConstellationDetailScreen';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: {
    canDismiss: jest.fn(() => false),
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
  },
}));
jest.mock('@/features/explore/locationRepository', () => ({
  askForLocation: (refetch: () => Promise<unknown>) => refetch(),
  useCurrentPlaceQuery: jest.fn(),
}));
/**
 * La mida de la lletra del sistema (`fontScale`). El mock de React Native la deixa al 200 % i
 * `jest.spyOn` sobre `import * as` de `react-native` no arriba als components: es canvia el mòdul.
 */
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }),
}));
const get = jest.mocked(apiGet);

function api({ fitxa = orio as unknown, visible = visibles as unknown } = {}) {
  get.mockImplementation(async (path: string) => {
    const result = path === '/constellacions/visibles' ? visible : fitxa;
    if (result instanceof Error) throw result;
    return result as never;
  });
}

function renderScreen(code = 'Ori') {
  const QueryWrapper = createQueryWrapper();
  return render(
    <QueryWrapper>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 393, height: 852 },
          insets: { top: 54, left: 0, right: 0, bottom: 34 },
        }}
      >
        <ConstellationDetailScreen code={code} />
      </SafeAreaProvider>
    </QueryWrapper>,
  );
}

beforeEach(async () => {
  get.mockReset();
  jest.mocked(useCurrentPlaceQuery).mockReturnValue({
    data: { status: 'ready', place: { name: 'Barcelona', lat: 41.39, lon: 2.17 } },
    isPending: false,
  } as unknown as ReturnType<typeof useCurrentPlaceQuery>);
  api();
  await i18n.changeLanguage('ca');
});

it('mostra el cel, el nom, quan la veuràs, com trobar-la i el mite', async () => {
  await renderScreen();
  expect(await screen.findByRole('header', { name: 'Orió' })).toBeOnTheScreen();
  expect(screen.getByText('Constel·lació')).toBeOnTheScreen();
  expect(await screen.findByText('Visible aquesta nit')).toBeOnTheScreen();
  expect(screen.getByText("Des d'on ets")).toBeOnTheScreen();
  expect(screen.getByText('Quan la veuràs')).toBeOnTheScreen();
  expect(screen.getByText('De les 20:02 a les 06:20.')).toBeOnTheScreen();
  expect(screen.getByText('Com trobar-la')).toBeOnTheScreen();
  expect(
    screen.getByText("A la 01:13, quan és més alta, mira al sud, a 54° sobre l'horitzó."),
  ).toBeOnTheScreen();
  // El cel és decoratiu: el lector de pantalla ja llegeix cap on mirar a «Com trobar-la».
  expect(screen.getByText('Sud · 54°', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('constellation-figure', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'El mite' })).toBeOnTheScreen();
  expect(screen.getByText(orio.descripcio!)).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Obre la font' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Llicència CC BY-SA 4.0' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Apunta al cel' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'On veure-la' })).toBeOnTheScreen();
});

it('els enllaços i l’enrere es poden tocar amb el dit', async () => {
  await renderScreen();
  const link = await screen.findByRole('link', { name: 'Obre la font' });
  expect(StyleSheet.flatten(link.props.style)).toMatchObject({ minHeight: sizes.touch });
  const back = screen.getByLabelText('Enrere, Constel·lacions');
  expect(StyleSheet.flatten(back.props.style)).toMatchObject({ height: sizes.touch });
  fireEvent.press(back);
  expect(router.replace).toHaveBeenCalledWith('/constellacions');
});

it('ensenya esquelets mentre carrega, no un spinner', async () => {
  get.mockImplementation(() => new Promise(() => undefined));
  await renderScreen();
  expect(screen.getByTestId('constellation-loading')).toBeOnTheScreen();
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('si aquesta nit no es veu, ho diu i continua ensenyant el mite', async () => {
  await renderScreen('And');
  expect(
    await screen.findByText("Aquesta nit no s'aixeca prou sobre l'horitzó per veure-la bé."),
  ).toBeOnTheScreen();
  expect(screen.getByText('No es veu aquesta nit')).toBeOnTheScreen();
  expect(screen.queryByText('Com trobar-la')).toBeNull();
  expect(screen.getByText(orio.descripcio!)).toBeOnTheScreen();
});

it('si falla el càlcul de la nit, el botó de reintent el torna a demanar', async () => {
  api({ visible: new ApiError(503, 'x', 'x') });
  await renderScreen();
  expect(
    await screen.findByText('No hem pogut calcular quan es veu aquesta nit.'),
  ).toBeOnTheScreen();
  api();
  fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByText('Visible aquesta nit')).toBeOnTheScreen();
});

it('una constel·lació inexistent no ofereix reintent', async () => {
  api({ fitxa: new ApiError(404, 'constellacio_not_found', 'x') });
  await renderScreen('Xyz');
  expect(await screen.findByText('No hem trobat aquesta constel·lació')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Torna-ho a provar' })).toBeNull();
});

it('en castellà, els textos i el contingut en castellà', async () => {
  await i18n.changeLanguage('es');
  await renderScreen();
  expect(await screen.findByText('Cuándo la verás')).toBeOnTheScreen();
  expect(
    await screen.findByText(
      'A la 01:13, cuando está más alta, mira hacia el sur, a 54° sobre el horizonte.',
    ),
  ).toBeOnTheScreen();
  expect(get).toHaveBeenCalledWith('/constellacions/Ori', undefined, {
    signal: expect.anything(),
    headers: { 'Accept-Language': 'es' },
  });
});

describe('«Apunta al cel» i «On veure-la» a sota (TG-247, TG-213)', () => {
  type Node = { type: unknown; parent: Node | null; props: Record<string, unknown> };
  const insideScroll = (node: Node | null): boolean =>
    !!node && (node.type === 'RCTScrollView' || insideScroll(node.parent));
  const rowOf = () => screen.getByTestId('action-bar-row');
  const textScale = (fontScale: number) => {
    mockFontScale = fontScale;
  };

  beforeEach(() => textScale(1));
  afterEach(() => jest.restoreAllMocks());

  it('són fixos fora del scroll, el secundari a l’esquerra i el principal a la dreta, a parts iguals', async () => {
    await renderScreen();
    const where = await screen.findByRole('button', { name: 'On veure-la' });
    const sky = screen.getByRole('button', { name: 'Apunta al cel' });
    for (const button of [sky, where]) {
      expect(insideScroll(button as unknown as Node)).toBe(false);
      // A parts iguals, sense que l'un empenyi l'altre fora de la pantalla.
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({
        flex: 1,
        minWidth: 0,
        minHeight: sizes.button,
      });
    }
    expect(StyleSheet.flatten(rowOf().props.style)).toMatchObject({ flexDirection: 'row' });
    // L'ordre del dibuix és el de la fila: «Apunta al cel» a l'esquerra.
    expect(
      screen
        .getAllByText(/^(Apunta al cel|On veure-la)$/)
        .map((text) => text.props.children as string),
    ).toEqual(['Apunta al cel', 'On veure-la']);
  });

  it('les etiquetes no es tallen: cap límit de línies', async () => {
    await renderScreen();
    await screen.findByRole('button', { name: 'On veure-la' });
    for (const label of ['Apunta al cel', 'On veure-la']) {
      expect(screen.getByText(label).props.numberOfLines).toBeUndefined();
    }
  });

  it('si aquesta nit no es veu, «Apunta al cel» sol ocupa tota l’amplada', async () => {
    await renderScreen('And');
    await screen.findByText('No es veu aquesta nit');
    expect(screen.queryByRole('button', { name: 'On veure-la' })).toBeNull();
    const sky = screen.getByRole('button', { name: 'Apunta al cel' });
    expect(StyleSheet.flatten(sky.props.style)).toMatchObject({ flex: 1 });
    expect(screen.getAllByText(/^(Apunta al cel|On veure-la)$/)).toHaveLength(1);
  });

  it('amb el text del sistema gran, un sota l’altre perquè no se superposin', async () => {
    textScale(2);
    await renderScreen();
    await screen.findByRole('button', { name: 'On veure-la' });
    expect(StyleSheet.flatten(rowOf().props.style)).toMatchObject({ flexDirection: 'column' });
    // Apilats, cada botó té l'amplada de la barra: cap `flex: 1` que el faci zero d'alt.
    for (const label of ['Apunta al cel', 'On veure-la']) {
      const button = screen.getByRole('button', { name: label });
      expect(StyleSheet.flatten(button.props.style).flex).toBeUndefined();
      expect(screen.getByText(label).props.numberOfLines).toBeUndefined();
    }
  });

  it.each([
    ['ca', 'Apunta al cel', 'On veure-la'],
    ['es', 'Apunta al cielo', 'Dónde verla'],
    ['en', 'Point at the sky', 'Where to see it'],
  ])('en %s, «%s» i «%s»', async (language, sky, where) => {
    await i18n.changeLanguage(language);
    await renderScreen();
    expect(await screen.findByRole('button', { name: where })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: sky })).toBeOnTheScreen();
  });

  it('«On veure-la» obre el mapa amb les constel·lacions de la nit', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByRole('button', { name: 'On veure-la' }));
    expect(router.push).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pathname: '/recomanacions',
        params: expect.objectContaining({ objectiu: 'constellacions', data: visibles.nit }),
      }),
    );
  });

  it('«Apunta al cel» obre la vista amb la constel·lació', async () => {
    await renderScreen();
    fireEvent.press(await screen.findByRole('button', { name: 'Apunta al cel' }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'Ori' },
    });
  });
});
