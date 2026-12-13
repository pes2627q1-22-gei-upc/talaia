import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { ApiError, apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { orio, visibles } from '../__fixtures__/constellations';
import { CATALONIA_CENTRE } from '../constellationModel';
import { useConstellationDetailViewModel } from '../useConstellationDetailViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
}));
jest.mock('@/features/explore/locationRepository', () => ({
  askForLocation: (refetch: () => Promise<unknown>) => refetch(),
  useCurrentPlaceQuery: jest.fn(),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const get = jest.mocked(apiGet);
const location = jest.mocked(useCurrentPlaceQuery);

const here = { name: 'Barcelona', lat: 41.3874, lon: 2.1686 };
function locateAt(data: unknown, isPending = false) {
  location.mockReturnValue({ data, isPending } as unknown as ReturnType<
    typeof useCurrentPlaceQuery
  >);
}

/** Respon com l'API: la fitxa i, a `/visibles`, les de la nit. */
function api({ fitxa = orio as unknown, visible = visibles as unknown } = {}) {
  get.mockImplementation(async (path: string) => {
    const result = path === '/constellacions/visibles' ? visible : fitxa;
    if (result instanceof Error) throw result;
    return result as never;
  });
}

function renderVm(code = 'Ori') {
  return renderHook(() => useConstellationDetailViewModel(code), {
    wrapper: createQueryWrapper(),
  });
}

beforeEach(async () => {
  get.mockReset();
  locateAt({ status: 'ready', place: here });
  api();
  await i18n.changeLanguage('ca');
});

it('carrega la fitxa amb l’idioma de l’app i les visibles des d’on és l’usuari', async () => {
  const { result } = await renderVm();
  expect(result.current.status).toBe('loading');
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(get).toHaveBeenCalledWith('/constellacions/Ori', undefined, {
    signal: expect.anything(),
    headers: { 'Accept-Language': 'ca' },
  });
  expect(get).toHaveBeenCalledWith(
    '/constellacions/visibles',
    { lat: 41.39, lon: 2.17, nit: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
    { signal: expect.anything() },
  );
  expect(result.current).toMatchObject({
    title: 'Constel·lació',
    name: 'Orió',
    back: { to: 'Constel·lacions' },
    myth: orio.descripcio,
  });
});

it('diu quan es veu, quan és més alta i cap on mirar, en hora de Catalunya', async () => {
  const { result } = await renderVm();
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
  if (result.current.status !== 'ok') throw new Error('sense fitxa');
  expect(result.current.tonight).toEqual({
    status: 'visible',
    from: "Des d'on ets",
    visibility: 'Visible aquesta nit',
    compass: 'Sud · 54°',
    when: 'De les 20:02 a les 06:20.',
    find: "A la 01:13, quan és més alta, mira al sud, a 54° sobre l'horitzó.",
  });
});

it('ajunta les franges quan la constel·lació es pon i torna a sortir', async () => {
  const { result } = await renderVm('Lyr');
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
  expect(result.current).toHaveProperty(
    'tonight.when',
    'De les 18:00 a les 20:23 i de les 06:03 a les 07:30.',
  );
  expect(result.current).toHaveProperty('tonight.compass', 'Oest · 31°');
});

it('avisa si aquesta nit no es veu', async () => {
  const { result } = await renderVm('Cru');
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'hidden'));
  expect(result.current).toHaveProperty(
    'tonight.message',
    "Aquesta nit no s'aixeca prou sobre l'horitzó per veure-la bé.",
  );
});

it('sense ubicació, calcula la nit des del centre de Catalunya i ho diu', async () => {
  locateAt({ status: 'denied', canAskAgain: false });
  const { result } = await renderVm();
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
  expect(get).toHaveBeenCalledWith(
    '/constellacions/visibles',
    expect.objectContaining(CATALONIA_CENTRE),
    expect.anything(),
  );
  expect(result.current).toHaveProperty(
    'tonight.from',
    'Des del centre de Catalunya (no tenim la teva ubicació)',
  );
});

it('espera la ubicació abans de demanar les visibles', async () => {
  locateAt(undefined, true);
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current).toHaveProperty('tonight.status', 'loading');
  expect(get).not.toHaveBeenCalledWith(
    '/constellacions/visibles',
    expect.anything(),
    expect.anything(),
  );
});

it('si falla el càlcul de la nit, la fitxa es veu igual i es pot tornar a provar', async () => {
  api({ visible: new ApiError(503, 'x', 'x') });
  const { result } = await renderVm();
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'error'));
  expect(result.current.status).toBe('ok');
  api();
  await act(async () => {
    if (result.current.status === 'ok' && result.current.tonight.status === 'error') {
      result.current.tonight.retry();
    }
  });
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
});

it('sense mite, ho diu i no ensenya cap font', async () => {
  api({ fitxa: { codi: 'Ant', nom: 'Màquina Pneumàtica', descripcio: null, font: null } });
  const { result } = await renderVm('Ant');
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current).toMatchObject({
    myth: "Encara no tenim el mite d'aquesta constel·lació.",
    source: null,
  });
});

it('cita la font i obre la font i la llicència', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  if (result.current.status !== 'ok' || !result.current.source) throw new Error('sense font');
  expect(result.current.source.text).toBe(
    'Text adaptat de «Anexo:Catasterismos», de Col·laboradors de Viquipèdia. Adaptació i traducció del text original.',
  );
  expect(result.current.source.openLicence.label).toBe('Llicència CC BY-SA 4.0');
  result.current.source.openSource.onPress();
  result.current.source.openLicence.onPress();
  expect(open).toHaveBeenNthCalledWith(1, orio.font!.url);
  expect(open).toHaveBeenNthCalledWith(2, orio.font!.urlLlicencia);
});

it('una constel·lació que no existeix és un 404, sense reintent', async () => {
  api({ fitxa: new ApiError(404, 'constellacio_not_found', 'x') });
  const { result } = await renderVm('Xyz');
  await waitFor(() => expect(result.current.status).toBe('notFound'));
  expect(result.current).toMatchObject({ errorTitle: 'No hem trobat aquesta constel·lació' });
});

it('un error de xarxa es pot tornar a provar', async () => {
  api({ fitxa: new ApiError(503, 'database_unavailable', 'x') });
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('error'));
  api();
  await act(async () => {
    if (result.current.status === 'error') result.current.retry();
  });
  await waitFor(() => expect(result.current.status).toBe('ok'));
});

it('demana el contingut en l’idioma de l’app', async () => {
  await i18n.changeLanguage('en');
  const { result } = await renderVm();
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
  expect(get).toHaveBeenCalledWith('/constellacions/Ori', undefined, {
    signal: expect.anything(),
    headers: { 'Accept-Language': 'en' },
  });
  expect(result.current).toHaveProperty(
    'tonight.find',
    "At 01:13, when it's highest, look towards the south, 54° above the horizon.",
  );
});

describe('la nit que toca, com la llista (#239)', () => {
  // Només l'hora d'ara (`Date.now`): les promeses i els temporitzadors de React Query són reals.
  const atTime = (iso: string) => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse(iso));
  };
  afterEach(() => jest.restoreAllMocks());

  /** La nit del 15 té Orió; la del 16, cap. */
  const byNight = () =>
    get.mockImplementation(async (path: string, params?: unknown) => {
      if (path !== '/constellacions/visibles') return orio as never;
      const { nit } = params as { nit: string };
      return (nit === '2026-12-15' ? visibles : { ...visibles, nit, constellacions: [] }) as never;
    });

  it('a les 07:10, abans que s’acabi la foscor, continua amb la nit en curs', async () => {
    atTime('2026-12-16T06:10:00Z');
    byNight();
    const { result } = await renderVm();
    await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
    expect(get).toHaveBeenCalledWith(
      '/constellacions/visibles',
      expect.objectContaining({ nit: '2026-12-15' }),
      expect.anything(),
    );
  });

  it('quan s’acaba la foscor, passa a la nit que ve', async () => {
    atTime('2026-12-16T06:40:00Z');
    byNight();
    const { result } = await renderVm();
    await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'hidden'));
    expect(get).toHaveBeenCalledWith(
      '/constellacions/visibles',
      expect.objectContaining({ nit: '2026-12-16' }),
      expect.anything(),
    );
  });
});

it('fora de Catalunya, calcula la nit des del centre i ho diu, sense reintent', async () => {
  locateAt({ status: 'ready', place: { name: 'Fraga', lat: 41.52, lon: 0.35 } });
  get.mockImplementation(async (path: string, params?: unknown) => {
    if (path !== '/constellacions/visibles') return orio as never;
    if ((params as { lat: number }).lat !== CATALONIA_CENTRE.lat) {
      throw new ApiError(422, 'fora_de_catalunya', 'x');
    }
    return visibles as never;
  });
  const { result } = await renderVm();
  await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
  expect(result.current).toHaveProperty(
    'tonight.from',
    'Des del centre de Catalunya (ets fora de Catalunya)',
  );
});

describe('«Apunta al cel» i «On veure-la» (TG-247, TG-213)', () => {
  const labels = (actions: readonly { label: string; variant?: string }[]) =>
    actions.map(({ label, variant }) => [label, variant]);

  beforeEach(() => jest.mocked(router.push).mockClear());

  it('amb la ubicació i visible, el secundari a l’esquerra i el principal a la dreta', async () => {
    const { result } = await renderVm();
    await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
    if (result.current.status !== 'ok') throw new Error('sense fitxa');
    expect(labels(result.current.actions)).toEqual([
      ['Apunta al cel', 'secondary'],
      ['On veure-la', 'primary'],
    ]);
  });

  it('«Apunta al cel» obre la vista amb el codi IAU', async () => {
    const { result } = await renderVm();
    await waitFor(() => expect(result.current.status).toBe('ok'));
    if (result.current.status !== 'ok') throw new Error('sense fitxa');
    result.current.actions[0]!.onPress();
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'Ori' },
    });
  });

  it('«On veure-la» obre el mapa amb aquesta constel·lació, la nit de la fitxa i l’origen', async () => {
    const { result } = await renderVm();
    await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
    if (result.current.status !== 'ok') throw new Error('sense fitxa');
    result.current.actions[1]!.onPress();
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/recomanacions',
      params: {
        objectiu: 'constellacions',
        // La nit de `/constellacions/visibles`: la mateixa que diu la fitxa.
        data: visibles.nit,
        lat: '41.387',
        lon: '2.169',
        desDe: '22',
        finsA: '6',
        tempsMaxim: '150',
        lloc: 'Barcelona',
        // El codi va a `/recomanacions` (TG-212) i el nom, a la capçalera i a l'enrere.
        constellacio: 'Ori',
        constellationName: 'Orió',
      },
    });
  });

  it('si aquesta nit no es veu, només «Apunta al cel»', async () => {
    const { result } = await renderVm('Cru');
    await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'hidden'));
    if (result.current.status !== 'ok') throw new Error('sense fitxa');
    expect(labels(result.current.actions)).toEqual([['Apunta al cel', 'secondary']]);
  });

  it('sense la ubicació de l’usuari (des del centre), només «Apunta al cel»', async () => {
    locateAt({ status: 'denied', canAskAgain: false });
    const { result } = await renderVm();
    await waitFor(() => expect(result.current).toHaveProperty('tonight.status', 'visible'));
    if (result.current.status !== 'ok') throw new Error('sense fitxa');
    expect(labels(result.current.actions)).toEqual([['Apunta al cel', 'secondary']]);
  });

  it('mentre es calcula la nit, només «Apunta al cel»', async () => {
    locateAt(undefined, true);
    const { result } = await renderVm();
    await waitFor(() => expect(result.current.status).toBe('ok'));
    if (result.current.status !== 'ok') throw new Error('sense fitxa');
    expect(labels(result.current.actions)).toEqual([['Apunta al cel', 'secondary']]);
  });
});
