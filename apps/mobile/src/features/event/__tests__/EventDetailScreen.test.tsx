import type { EsdevenimentDetall } from '@talaia/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { apiGet, ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { sizes } from '@/core/theme/tokens';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { useCurrentPlaceQuery } from '../../explore/locationRepository';

import { EventDetailScreen } from '../EventDetailScreen';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { canDismiss: jest.fn(() => true), back: jest.fn(), replace: jest.fn(), push: jest.fn() },
}));
jest.mock('../../explore/locationRepository', () => ({
  askForLocation: (refetch: () => Promise<unknown>) => refetch(),
  useCurrentPlaceQuery: jest.fn(() => ({ isFetching: false, isError: false, refetch: jest.fn() })),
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

const instants = {
  inici: '2027-02-20T21:12:00Z',
  fi: '2027-02-21T01:13:00Z',
  maxim: '2027-02-20T23:13:00Z',
};
const eclipsi: EsdevenimentDetall = {
  id: 'eclipsi-lunar-penumbral-2027-02-20',
  tipus: 'eclipsi_llunar',
  nom: 'Eclipsi lunar penombral, visible sencer des de tot Catalunya i les Illes',
  ...instants,
  descripcio: 'La Lluna travessa la penombra de la Terra i s’enfosqueix lleugerament.',
  ubicacio: { nom: "Centre d'Observació de l'Univers", latitud: 41.95, longitud: 1.3 },
  font: 'NASA',
  horari: { ...instants, precisio: { inici: 'minut', maxim: 'minut', fi: 'minut' } },
  explicacio: {
    fenomen: 'La Lluna travessa la penombra de la Terra i s’enfosqueix lleugerament.',
    particularitat:
      'Aquesta vegada és visible sencer des de tot Catalunya, amb la Lluna ben alta cap a mitjanit.',
    observacioEsdeveniment: 'Mireu la vora sud de la Lluna al voltant de les 00:13.',
    observacioGeneral: 'Observable a ull nu des de qualsevol lloc amb l’horitzó est obert.',
  },
  objectiuCel: { tipus: 'lluna' },
};
const howToWatch = `${eclipsi.explicacio.observacioEsdeveniment} ${eclipsi.explicacio.observacioGeneral}`;

function renderScreen() {
  const QueryWrapper = createQueryWrapper();
  return render(
    <QueryWrapper>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 393, height: 852 },
          insets: { top: 54, left: 0, right: 0, bottom: 34 },
        }}
      >
        <EventDetailScreen eventId={eclipsi.id} />
      </SafeAreaProvider>
    </QueryWrapper>,
  );
}

beforeEach(async () => {
  get.mockReset();
  get.mockResolvedValue(eclipsi);
  await i18n.changeLanguage('ca');
});

it('mostra el fenomen, el millor moment i com observar-lo', async () => {
  await renderScreen();
  expect(await screen.findByRole('header', { name: eclipsi.nom })).toBeOnTheScreen();
  expect(screen.getByText('Eclipsi lunar')).toBeOnTheScreen();
  expect(screen.getByText('Quan')).toBeOnTheScreen();
  expect(
    screen.getByText('Nit del 20 al 21 de febrer · de les 22:12 a les 02:13'),
  ).toBeOnTheScreen();
  expect(screen.getByText('Diumenge, 21 de febrer · a les 00:13')).toBeOnTheScreen();
  expect(screen.getByText('Millor moment')).toBeOnTheScreen();
  expect(screen.getByText('Què veuràs')).toBeOnTheScreen();
  expect(screen.getByText(eclipsi.explicacio.fenomen)).toBeOnTheScreen();
  expect(screen.getByText(eclipsi.explicacio.particularitat)).toBeOnTheScreen();
  expect(screen.getByText('Font: NASA')).toBeOnTheScreen();
  expect(screen.getByText('Com observar-ho')).toBeOnTheScreen();
  expect(screen.getByText(howToWatch)).toBeOnTheScreen();
  expect(screen.getByRole('image', { name: 'Font: NASA' })).toBeOnTheScreen();
});

it('torna al calendari amb el botó comú', async () => {
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Enrere, Calendari' }));
  expect(router.back).toHaveBeenCalled();
});

it('avisa si l’esdeveniment no existeix i deixa tornar-ho a provar si falla la xarxa', async () => {
  get.mockReset();
  get.mockRejectedValueOnce(new ApiError(404, 'not_found', 'No existeix'));
  const first = await renderScreen();
  expect(await screen.findByText('No hem trobat aquest fenomen')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Torna-ho a provar' })).toBeNull();
  await first.unmount();

  get.mockRejectedValueOnce(new ApiError(503, 'service_unavailable', 'Caigut'));
  get.mockResolvedValueOnce(eclipsi);
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByRole('header', { name: eclipsi.nom })).toBeOnTheScreen();
});

it('«On veure-ho» és accessible i obre el rànquing del fenomen sense perdre la fitxa', async () => {
  const refetch = jest.fn().mockResolvedValue({
    data: { status: 'ready', place: { name: 'Girona', lat: 41.98, lon: 2.82 } },
    isError: false,
  });
  jest.mocked(useCurrentPlaceQuery).mockReturnValue({
    isFetching: false,
    isError: false,
    refetch,
  } as unknown as ReturnType<typeof useCurrentPlaceQuery>);
  await renderScreen();
  const button = await screen.findByRole('button', { name: 'On veure-ho' });
  expect(refetch).not.toHaveBeenCalled();
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: sizes.button });
  expect(screen.getByText('On veure-ho').props.numberOfLines).toBeUndefined();
  await fireEvent.press(button);
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/calendari/recomanacions',
    params: {
      esdevenimentId: eclipsi.id,
      eventName: eclipsi.nom,
      eventWhen: 'Nit del 20 al 21 de febrer',
      lat: '41.98',
      lon: '2.82',
      lloc: 'Girona',
    },
  });
});

it('amaga «On veure-ho» per a un esdeveniment passat i ho indica', async () => {
  get.mockResolvedValue({ ...eclipsi, fi: '2020-02-21T01:13:00Z' });
  await renderScreen();
  expect(await screen.findByText('Ja ha passat')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'On veure-ho' })).toBeNull();
});

it('no inventa una hora del màxim si només se sap el dia', async () => {
  get.mockResolvedValue({
    ...eclipsi,
    horari: { ...eclipsi.horari, precisio: { inici: 'dia', fi: 'dia', maxim: 'dia' } },
  });
  await renderScreen();
  expect(await screen.findByText('Quan')).toBeOnTheScreen();
  expect(screen.getByText('Millor moment')).toBeOnTheScreen();
  expect(screen.getAllByText('Diumenge, 21 de febrer')).toHaveLength(2);
  expect(screen.queryByText(/a les 00:13/)).toBeNull();
});

it('separa el dia i l’hora del màxim si el fenomen passa en un sol dia', async () => {
  const instants = {
    inici: '2027-02-20T18:00:00Z',
    maxim: '2027-02-20T19:00:00Z',
    fi: '2027-02-20T20:00:00Z',
  };
  get.mockResolvedValue({
    ...eclipsi,
    ...instants,
    horari: { ...instants, precisio: { inici: 'minut', maxim: 'minut', fi: 'minut' } },
  });
  await renderScreen();
  expect(
    await screen.findByText('Dissabte, 20 de febrer · de les 19:00 a les 21:00'),
  ).toBeOnTheScreen();
  expect(screen.getByText('a les 20:00')).toBeOnTheScreen();
});

it.each(['ca', 'es', 'en'])(
  'manté els textos llargs complets i l’enrere accessible en %s',
  async (language) => {
    await i18n.changeLanguage(language);
    await renderScreen();
    const title = await screen.findByRole('header', { name: eclipsi.nom });
    expect(title.props.numberOfLines).toBeUndefined();
    for (const text of [
      eclipsi.explicacio.fenomen,
      eclipsi.explicacio.particularitat,
      howToWatch,
      i18n.t('event.source', { source: 'NASA' }),
    ]) {
      expect(screen.getByText(text).props.numberOfLines).toBeUndefined();
    }
    const back = screen.getByRole('button', {
      name: i18n.t('nav.backTo', { to: i18n.t('tabs.calendar') }),
    });
    expect(StyleSheet.flatten(back.props.style)).toMatchObject({
      minWidth: sizes.touch,
      height: sizes.touch,
    });
  },
);

it('mostra també la finestra completa d’un eclipsi diürn del mateix dia', async () => {
  const instants = {
    inici: '2027-08-02T07:30:00Z',
    maxim: '2027-08-02T10:07:00Z',
    fi: '2027-08-02T12:43:00Z',
  };
  get.mockResolvedValue({
    ...eclipsi,
    tipus: 'eclipsi_solar',
    ...instants,
    horari: { ...instants, precisio: { inici: 'minut', maxim: 'minut', fi: 'minut' } },
  });
  await renderScreen();
  expect(
    await screen.findByText("Dilluns, 2 d'agost · de les 09:30 a les 14:43"),
  ).toBeOnTheScreen();
  expect(screen.getByText('a les 12:07')).toBeOnTheScreen();
});

it('un eclipsi no porta la campana; una pluja d’estels sí, a dalt, i obre la nova alerta (TG-318)', async () => {
  await renderScreen();
  expect(await screen.findByRole('header', { name: eclipsi.nom })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: "Avisa'm si serà bona nit" })).toBeNull();
  await screen.unmount();

  get.mockResolvedValue({ ...eclipsi, tipus: 'pluja_estels' });
  await renderScreen();
  const bell = await screen.findByRole('button', { name: "Avisa'm si serà bona nit" });
  expect(screen.getByTestId('event-alert-icon')).toBeOnTheScreen();
  expect(StyleSheet.flatten(bell.props.style)).toMatchObject({
    position: 'absolute',
    width: sizes.touch,
    height: sizes.touch,
  });
  await fireEvent.press(bell);
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/nova-alerta',
    params: { objectiu: 'pluja_estels' },
  });
});

describe('«Apunta al cel» al costat d’«On veure-ho» (TG-247)', () => {
  type Node = { type: unknown; parent: Node | null };
  const insideScroll = (node: Node | null): boolean =>
    !!node && (node.type === 'RCTScrollView' || insideScroll(node.parent));
  const actionLabels = /^(Apunta al cel|On veure-ho)$/;
  const textScale = (fontScale: number) => {
    mockFontScale = fontScale;
  };

  beforeEach(() => {
    textScale(1);
    jest.mocked(router.push).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  it('són fixos fora del scroll, «Apunta al cel» a l’esquerra i a parts iguals', async () => {
    await renderScreen();
    const sky = await screen.findByRole('button', { name: 'Apunta al cel' });
    const where = screen.getByRole('button', { name: 'On veure-ho' });
    for (const button of [sky, where]) {
      expect(insideScroll(button as unknown as Node)).toBe(false);
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({
        flex: 1,
        minWidth: 0,
        minHeight: sizes.button,
      });
    }
    expect(StyleSheet.flatten(screen.getByTestId('action-bar-row').props.style)).toMatchObject({
      flexDirection: 'row',
    });
    expect(screen.getAllByText(actionLabels).map((text) => text.props.children as string)).toEqual([
      'Apunta al cel',
      'On veure-ho',
    ]);
    for (const label of ['Apunta al cel', 'On veure-ho']) {
      expect(screen.getByText(label).props.numberOfLines).toBeUndefined();
    }
  });

  it('amb el text del sistema gran, un sota l’altre perquè no se superposin', async () => {
    textScale(2);
    await renderScreen();
    await screen.findByRole('button', { name: 'Apunta al cel' });
    expect(StyleSheet.flatten(screen.getByTestId('action-bar-row').props.style)).toMatchObject({
      flexDirection: 'column',
    });
    for (const label of ['Apunta al cel', 'On veure-ho']) {
      const button = screen.getByRole('button', { name: label });
      expect(StyleSheet.flatten(button.props.style).flex).toBeUndefined();
    }
  });

  it.each([
    ['ca', 'Apunta al cel', 'On veure-ho'],
    ['es', 'Apunta al cielo', 'Dónde verlo'],
    ['en', 'Point at the sky', 'Where to watch'],
  ])('en %s, «%s» i «%s»', async (language, sky, where) => {
    await i18n.changeLanguage(language);
    await renderScreen();
    expect(await screen.findByRole('button', { name: sky })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: where })).toBeOnTheScreen();
  });

  it('una fase, una superlluna o un eclipsi de Lluna busquen la Lluna', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Apunta al cel' }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'moon' },
    });
  });

  it('una conjunció busca el planeta, amb la clau de la vista', async () => {
    get.mockResolvedValue({
      ...eclipsi,
      tipus: 'conjuncio',
      objectiuCel: { tipus: 'planeta', planeta: 'mart' },
    });
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Apunta al cel' }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'mars' },
    });
  });

  it('una pluja d’estels busca el radiant: l’id, les coordenades i el nom', async () => {
    get.mockResolvedValue({
      ...eclipsi,
      id: 'orionids-2026',
      nom: 'Oriònids',
      tipus: 'pluja_estels',
      objectiuCel: { tipus: 'radiant', ascensioRecta: 95, declinacio: 16 },
    });
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Apunta al cel' }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'orionids-2026', ra: '95', dec: '16', nom: 'Oriònids' },
    });
  });

  it('sense res a buscar al cel (un eclipsi de Sol), «On veure-ho» sol ocupa tota l’amplada', async () => {
    get.mockResolvedValue({ ...eclipsi, tipus: 'eclipsi_solar', objectiuCel: null });
    await renderScreen();
    const where = await screen.findByRole('button', { name: 'On veure-ho' });
    expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
    expect(StyleSheet.flatten(where.props.style)).toMatchObject({ flex: 1 });
  });

  it('un esdeveniment passat només porta l’avís', async () => {
    get.mockResolvedValue({ ...eclipsi, fi: '2020-02-21T01:13:00Z' });
    await renderScreen();
    expect(await screen.findByText('Ja ha passat')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
    expect(screen.queryByTestId('action-bar-row')).toBeNull();
  });
});
