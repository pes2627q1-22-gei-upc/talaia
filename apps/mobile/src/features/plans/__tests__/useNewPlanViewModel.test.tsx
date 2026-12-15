import type { Esdeveniment, IndexHora, PuntsMapaGeoJson } from '@talaia/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';

import { ApiError, apiGet, apiPost, apiPut } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { CURRENT_PLACE_KEY } from '@/features/explore/locationKeys';
import { asBreakdown, asPointResponse, hour, point } from '@/features/point/__fixtures__/point';

import { type NewPlanParams, useNewPlanViewModel } from '../useNewPlanViewModel';
import { plan } from '../__fixtures__/plan';
import { planCalendarRepository } from '../planCalendarRepository';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
}));
jest.mock('../planCalendarRepository', () => ({
  ...jest.requireActual('../planCalendarRepository'),
  planCalendarRepository: {
    isSupported: jest.fn(() => false),
    requestCalendars: jest.fn(),
    createEvent: jest.fn(),
  },
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('expo-haptics');

const get = jest.mocked(apiGet);
const post = jest.mocked(apiPost);
const back = jest.fn();
const replace = jest.fn();
jest
  .mocked(useRouter)
  .mockReturnValue({ back, replace } as unknown as ReturnType<typeof useRouter>);

const event = (overrides: Partial<Esdeveniment>): Esdeveniment =>
  ({
    id: 'orionides-2026',
    tipus: 'pluja_estels',
    nom: 'Oriònides',
    inici: '2026-10-02T00:00:00Z',
    fi: '2026-11-07T00:00:00Z',
    maxim: '2026-10-21T20:00:00Z',
    descripcio: '',
    ubicacio: 'global',
    font: 'IMO',
    ...overrides,
  }) as Esdeveniment;
const orionides = event({});
const llunaPlena = event({
  id: 'lluna-plena-2026-10-26',
  tipus: 'fase_llunar',
  nom: 'Lluna plena',
  inici: '2026-10-26T04:12:00Z',
  fi: '2026-10-26T04:12:00Z',
  maxim: null,
});

const POINTS: PuntsMapaGeoJson = {
  type: 'FeatureCollection',
  features: [
    { id: 'prades', nom: 'Coll de Prades', municipi: 'Prades' },
    { id: 'montsec', nom: 'Serra del Montsec', municipi: 'Àger' },
  ].map((properties) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [1, 41] },
    properties: { ...properties, index: null },
  })),
};

/** Les hores de la nit del punt: la de les 20:00 no compta (encara és de dia). */
const NIGHT_HOURS: IndexHora[] = [
  { ...hour, hora: '2026-10-21T18:00:00Z', valor: 95, factors: { ...hour.factors, sol: 0 } },
  { ...hour, hora: '2026-10-21T21:00:00Z', valor: 87 },
  { ...hour, hora: '2026-10-21T22:00:00Z', valor: 41, franja: 'jus' },
];

/** Com l'API: els fenòmens de la finestra, els punts, el desglossament o la fitxa del punt. */
function respond(events: Esdeveniment[] = [orionides, llunaPlena]) {
  return async (path: string, query?: Record<string, unknown>) => {
    if (path === '/esdeveniments') {
      const from = String(query?.des_de);
      const to = String(query?.fins_a);
      return {
        data: events.filter((e) => e.inici.slice(0, 10) <= to && e.fi.slice(0, 10) >= from),
      };
    }
    if (path === '/punts') return POINTS;
    if (path.endsWith('/index')) return asBreakdown(point, NIGHT_HOURS);
    return asPointResponse();
  };
}

/** Dimecres 21 d'octubre de 2026 a les 18:07 (hora de Catalunya, `jest.timezone.js`). */
const NOW = new Date(2026, 9, 21, 18, 7);

/** Els punts i la fitxa es refresquen sols: sense buidar-los, Jest no surt. */
const clients: QueryClient[] = [];

async function renderVm(params: Partial<NewPlanParams> = {}, { place }: { place?: string } = {}) {
  const client = new QueryClient({
    // Sense `gcTime` a les mutacions, en queda un temporitzador de 5 minuts i Jest no surt.
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  clients.push(client);
  if (place !== undefined) {
    client.setQueryData(CURRENT_PLACE_KEY, {
      status: 'ready',
      place: { name: place, lat: 41.58, lon: 1.62 },
    });
  }
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = await renderHook(
    () => useNewPlanViewModel({ puntId: 'montsec', inici: '2026-10-21T21:15:00Z', ...params }),
    { wrapper },
  );
  // El punt, l'índex de la nit i els fenòmens arriben dins d'`act`.
  await waitFor(() => expect(client.isFetching()).toBe(0));
  return { ...hook, invalidate };
}

beforeEach(async () => {
  // Només es fixa el rellotge: TanStack Query continua amb els temporitzadors reals.
  jest.useFakeTimers({
    now: NOW,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'performance',
      'hrtime',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
    ],
  });
  get.mockReset();
  get.mockImplementation(respond() as typeof apiGet);
  post.mockReset();
  jest.mocked(apiPut).mockReset();
  jest.mocked(apiPut).mockResolvedValue(undefined);
  jest.mocked(planCalendarRepository.isSupported).mockReturnValue(false);
  jest.mocked(planCalendarRepository.requestCalendars).mockReset();
  jest.mocked(planCalendarRepository.requestCalendars).mockResolvedValue({
    status: 'ready',
    calendars: [
      { id: 'google', title: 'Personal', account: 'Google' },
      { id: 'local', title: 'Local', account: 'Mòbil' },
    ],
  });
  jest.mocked(planCalendarRepository.createEvent).mockReset();
  jest.mocked(planCalendarRepository.createEvent).mockResolvedValue('native-event-1');
  back.mockReset();
  await i18n.changeLanguage('ca');
});

afterEach(async () => {
  // Primer es desmunta: buidar la memòria cau amb el hook muntat el faria pintar fora d'`act`.
  await cleanup();
  clients.splice(0).forEach((client) => client.clear());
  jest.useRealTimers();
});

const values = (vm: ReturnType<typeof useNewPlanViewModel>) =>
  Object.fromEntries(Object.entries(vm.rows).map(([key, row]) => [key, row.value]));

it('arrenca omplert amb el que es mirava: el punt, la nit i les hores de la fitxa (12A)', async () => {
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.rows.point.value).toBe('Serra del Montsec'));
  await waitFor(() => expect(result.current.rows.night.value).toBe('dc. 21 · 87/100'));
  expect(result.current.title).toBe('El teu pla');
  expect(result.current.subtitle).toBe(
    "L'hem omplert amb el que miraves. Toca una fila per canviar-la.",
  );
  expect(Object.values(result.current.rows).map((row) => row.title)).toEqual([
    'Què veuràs',
    'On',
    'Quina nit',
    'Hores',
    'Sortida',
  ]);
  expect(values(result.current)).toEqual({
    event: 'Qualsevol cel ras',
    point: 'Serra del Montsec',
    night: 'dc. 21 · 87/100',
    // Sense el final de la franja, fins a les 06:00, com «Què vols veure?».
    hours: 'De 23:00 a 06:00',
    // Sense la ubicació, només l'hora: l'app no sap quant dura el trajecte.
    departure: '23:15',
  });
  expect(get).toHaveBeenCalledWith(
    '/punts/montsec/index',
    { nit: '2026-10-21' },
    expect.anything(),
  );
  expect(result.current.save).toMatchObject({ label: 'Desa el pla', disabled: false });
  expect(result.current.timeError).toBeUndefined();
});

it('amb el fenomen, la nit i la franja de la fitxa, el pla se’ls emporta', async () => {
  post.mockResolvedValue(plan);
  const { result } = await renderVm({
    esdevenimentId: 'orionides-2026',
    data: '2026-10-21',
    inici: '2026-10-21T21:00:00Z',
    fi: '2026-10-22T02:00:00Z',
  });
  await waitFor(() => expect(result.current.rows.event.value).toBe('Oriònides'));
  expect(result.current.rows.hours.value).toBe('De 23:00 a 04:00');
  expect(result.current.rows.departure.value).toBe('23:00');
  expect(result.current.eventSheet.options[1]?.selected).toBe(true);
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith('/plans', {
    puntId: 'montsec',
    esdevenimentId: 'orionides-2026',
    dataHoraInici: '2026-10-21T21:00:00.000Z',
    dataHoraFi: '2026-10-22T02:00:00.000Z',
    calendariEventId: null,
    notes: null,
  });
  await waitFor(() => {
    expect(result.current.done).not.toBeNull();
    expect(result.current.busy).toBe(false);
  });
});

it('sense franja, les hores de «Què vols veure?» i la sortida a les 22:00', async () => {
  post.mockResolvedValue(plan);
  const { result } = await renderVm({ inici: undefined });
  expect(result.current.rows.hours.value).toBe('De 22:00 a 06:00');
  expect(result.current.rows.departure.value).toBe('22:00');
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith('/plans', {
    puntId: 'montsec',
    esdevenimentId: null,
    dataHoraInici: '2026-10-21T20:00:00.000Z',
    dataHoraFi: '2026-10-22T04:00:00.000Z',
    calendariEventId: null,
    notes: null,
  });
  await waitFor(() => {
    expect(result.current.done).not.toBeNull();
    expect(result.current.busy).toBe(false);
  });
});

it.each([
  ['Barcelona', '23:15 de Barcelona'],
  ['Igualada', "23:15 d'Igualada"],
])('la sortida diu d’on surts si l’app ja ho sap: %s', async (place, expected) => {
  const { result } = await renderVm({}, { place });
  expect(result.current.rows.departure.value).toBe(expected);
});

it('canviar la sortida no mou les hores, i la matinada és de l’endemà', async () => {
  post.mockResolvedValue(plan);
  const { result } = await renderVm();
  await act(async () => result.current.departureSheet.onHourChange(21));
  expect(result.current.rows.departure.value).toBe('21:15');
  expect(result.current.rows.hours.value).toBe('De 23:00 a 06:00');
  await act(async () => result.current.departureSheet.onHourChange(1));
  expect(result.current.rows.departure.value).toBe('01:15');
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith(
    '/plans',
    expect.objectContaining({
      dataHoraInici: '2026-10-21T23:15:00.000Z',
      dataHoraFi: '2026-10-22T04:00:00.000Z',
    }),
  );
  await waitFor(() => {
    expect(result.current.done).not.toBeNull();
    expect(result.current.busy).toBe(false);
  });
});

it('moure el començament de les hores mou la sortida igual', async () => {
  const { result } = await renderVm();
  await act(async () => result.current.departureSheet.onHourChange(21));
  await act(async () => result.current.hoursSheet.wheels[0]!.onChange(1));
  expect(result.current.rows.hours.value).toBe('De 01:00 a 06:00');
  // Sortia dues hores abans de començar: continua sortint dues hores abans.
  expect(result.current.rows.departure.value).toBe('23:15');
  expect(result.current.hoursSheet.duration).toBe("5 hores d'observació");
  // Les hores duren almenys una hora: si es toquen, l'altra roda es mou.
  await act(async () => result.current.hoursSheet.wheels[1]!.onChange(1));
  expect(result.current.rows.hours.value).toBe('De 00:00 a 01:00');
});

it('si la sortida queda després de les hores, ho diu i no deixa desar', async () => {
  const { result } = await renderVm();
  await act(async () => result.current.departureSheet.onHourChange(7));
  expect(result.current.timeError).toBe("Has de sortir abans que s'acabin les hores del pla.");
  expect(result.current.save.disabled).toBe(true);
  await act(async () => result.current.save.onPress());
  expect(post).not.toHaveBeenCalled();
});

it("desactiva el botó si l'hora de sortida ja ha passat", async () => {
  const { result } = await renderVm();
  await act(async () => result.current.departureSheet.onHourChange(17));
  expect(result.current.save.disabled).toBe(true);
  expect(result.current.timeError).toBe("L'hora de sortida ja ha passat. Tria'n una de més tard.");
});

it("torna a mirar l'hora en enviar: amb la pantalla oberta, pot haver passat", async () => {
  const { result } = await renderVm();
  const save = result.current.save.onPress;
  jest.setSystemTime(new Date(2026, 9, 21, 23, 20));
  await act(async () => save());
  expect(post).not.toHaveBeenCalled();
  expect(result.current.timeError).toBeDefined();
  expect(result.current.save.disabled).toBe(true);
});

it('canviar la nit hi mou tot el pla i treu el fenomen que hi queda fora', async () => {
  post.mockResolvedValue(plan);
  const { result } = await renderVm({ esdevenimentId: 'orionides-2026' });
  await waitFor(() => expect(result.current.rows.event.value).toBe('Oriònides'));

  await act(async () => result.current.nightSheet.onChange('2026-10-24'));
  expect(result.current.nightSheet.visible).toBe(false);
  expect(result.current.rows.event.value).toBe('Oriònides');
  await waitFor(() => expect(result.current.rows.night.value).toMatch(/^ds\. 24/));
  expect(result.current.rows.departure.value).toBe('23:15');
  expect(get).toHaveBeenCalledWith(
    '/punts/montsec/index',
    { nit: '2026-10-24' },
    expect.anything(),
  );

  await act(async () => result.current.nightSheet.onChange('2026-11-20'));
  expect(result.current.rows.event.value).toBe('Qualsevol cel ras');
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith(
    '/plans',
    expect.objectContaining({
      esdevenimentId: null,
      // A l'hivern, les 23:15 són les 22:15 UTC.
      dataHoraInici: '2026-11-20T22:15:00.000Z',
      dataHoraFi: '2026-11-21T05:00:00.000Z',
    }),
  );
  await waitFor(() => {
    expect(result.current.done).not.toBeNull();
    expect(result.current.busy).toBe(false);
  });
});

it('«Qualsevol cel ras» treu el fenomen triat', async () => {
  const { result } = await renderVm({ esdevenimentId: 'orionides-2026' });
  await waitFor(() => expect(result.current.rows.event.value).toBe('Oriònides'));
  expect(result.current.eventSheet.options.map((option) => option.label)).toEqual([
    'Qualsevol cel ras',
    "Pluja d'estels: Oriònides",
  ]);
  await act(async () => result.current.eventSheet.options[0]!.onPress());
  expect(result.current.rows.event.value).toBe('Qualsevol cel ras');
  expect(result.current.eventSheet.options[0]?.selected).toBe(true);
});

it('un fenomen que no és a la llista ho diu i no s’envia', async () => {
  post.mockResolvedValue(plan);
  const { result } = await renderVm({ esdevenimentId: 'retirat' });
  await waitFor(() => expect(result.current.rows.event.value).toBe('Fenomen no disponible'));
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith('/plans', expect.objectContaining({ esdevenimentId: null }));
  await waitFor(() => {
    expect(result.current.done).not.toBeNull();
    expect(result.current.busy).toBe(false);
  });
});

it('«On» obre el full de punts i el pla porta el punt triat', async () => {
  post.mockResolvedValue(plan);
  const { result } = await renderVm();
  expect(get.mock.calls.some(([path]) => path === '/punts')).toBe(false);
  await act(async () => result.current.rows.point.onPress());
  expect(result.current.pointSheet.visible).toBe(true);
  await waitFor(() => expect(result.current.pointSheet.status).toBe('ok'));
  await act(async () => result.current.pointSheet.search.onChange('prades'));
  expect(result.current.pointSheet.options.map((option) => option.label)).toEqual([
    'Coll de Prades',
  ]);
  await act(async () => result.current.pointSheet.options[0]!.onPress());
  expect(result.current.pointSheet.visible).toBe(false);
  expect(result.current.rows.point.value).toBe('Coll de Prades');
  // L'índex de la nit és el del punt nou.
  expect(get).toHaveBeenCalledWith('/punts/prades/index', { nit: '2026-10-21' }, expect.anything());
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith('/plans', expect.objectContaining({ puntId: 'prades' }));
  await waitFor(() => {
    expect(result.current.done).not.toBeNull();
    expect(result.current.busy).toBe(false);
  });
});

it('cada fila obre el seu full i el tanca', async () => {
  const { result } = await renderVm();
  const sheets = () => [
    result.current.eventSheet,
    result.current.pointSheet,
    result.current.nightSheet,
    result.current.hoursSheet,
    result.current.departureSheet,
  ];
  const rows = () => Object.values(result.current.rows);
  expect(sheets().map((sheet) => sheet.visible)).toEqual([false, false, false, false, false]);
  for (const index of [0, 1, 2, 3, 4]) {
    await act(async () => rows()[index]!.onPress());
    expect(sheets().map((sheet) => sheet.visible)).toEqual(
      [0, 1, 2, 3, 4].map((other) => other === index),
    );
    // El títol del full és el de la fila que l'obre.
    expect(sheets()[index]!.title).toBe(rows()[index]!.title);
    await act(async () => sheets()[index]!.onClose());
    expect(sheets().every((sheet) => !sheet.visible)).toBe(true);
  }
});

it('el full de la nit comença aquesta nit i porta els noms del calendari', async () => {
  const { result } = await renderVm();
  expect(result.current.nightSheet).toMatchObject({
    today: '2026-10-21',
    min: '2026-10-21',
    max: '2027-10-21',
    value: '2026-10-21',
    firstDay: 1,
  });
  expect(result.current.nightSheet.formatTitle({ year: 2026, month: 9 })).toBe('octubre de 2026');
  expect(result.current.nightSheet.dayLabel('2026-10-05')).toBe("5 d'octubre");
});

it('no envia dues vegades amb un doble toc', async () => {
  post.mockReturnValue(new Promise(() => undefined));
  const { result } = await renderVm();
  await act(async () => {
    result.current.save.onPress();
    result.current.save.onPress();
  });
  await waitFor(() =>
    expect(result.current.save).toMatchObject({ label: 'Desant…', disabled: true }),
  );
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledTimes(1);
});

it.each([
  ['plan_already_exists', 409, 'Ja tens un pla en aquest punt a aquesta hora.'],
  ['plan_limit_reached', 409, 'Has arribat al màxim de 20 plans pendents.'],
  ['punt_not_found', 422, 'Aquest punt ja no està disponible.'],
  ['event_not_found', 422, "No hem pogut desar el pla. Torna-ho a provar d'aquí a un moment."],
  ['validation_error', 400, "No hem pogut desar el pla. Torna-ho a provar d'aquí a un moment."],
])('%s → «%s»', async (code, status, message) => {
  post.mockRejectedValue(new ApiError(status, code, ''));
  const { result } = await renderVm();
  await act(async () => result.current.save.onPress());
  await waitFor(() => expect(result.current.error).toBe(message));
  expect(back).not.toHaveBeenCalled();
  expect(result.current.save.disabled).toBe(false);
  // Canviar una fila esborra l'error.
  await act(async () => result.current.departureSheet.onMinuteChange(45));
  expect(result.current.error).toBeUndefined();
});

it('un compte bloquejat no mostra cap error: ho fa AccountBlockedScreen', async () => {
  post.mockRejectedValue(new ApiError(403, 'account_blocked', ''));
  const { result } = await renderVm();
  await act(async () => result.current.save.onPress());
  await waitFor(() => expect(result.current.save.disabled).toBe(false));
  expect(result.current.error).toBeUndefined();
  expect(back).not.toHaveBeenCalled();
});

it('si els fenòmens no arriben, el full ho diu i es pot tornar a provar', async () => {
  get.mockImplementation((async (path: string, query?: Record<string, unknown>) => {
    if (path === '/esdeveniments') throw new Error('xarxa');
    return respond()(path, query);
  }) as typeof apiGet);
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.eventSheet.status).toBe('error'));
  expect(result.current.eventSheet.errorMessage).toBeTruthy();

  get.mockImplementation(respond() as typeof apiGet);
  await act(async () => result.current.eventSheet.retry());
  await waitFor(() => expect(result.current.eventSheet.status).toBe('ok'));
  expect(result.current.eventSheet.options).toHaveLength(2);
});

it('mentre arriben els fenòmens no es pot desar, i si fallen, el pla conserva el de la fitxa', async () => {
  let fail: (error: Error) => void = () => undefined;
  get.mockImplementation((async (path: string, query?: Record<string, unknown>) => {
    if (path === '/esdeveniments') {
      return new Promise((_, reject) => {
        fail = reject;
      });
    }
    if (path === '/esdeveniments/orionides-2026') return orionides;
    return respond()(path, query);
  }) as typeof apiGet);
  post.mockResolvedValue({ ...plan, esdevenimentId: 'orionides-2026' });
  // Sense `renderVm`: espera que no quedi cap consulta en curs, i aquí n'ha de quedar una.
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  clients.push(client);
  const { result } = await renderHook(
    () => useNewPlanViewModel({ puntId: 'montsec', esdevenimentId: 'orionides-2026' }),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(result.current.eventSheet.status).toBe('loading'));
  expect(result.current.save.disabled).toBe(true);

  await act(async () => fail(new Error('xarxa')));
  await waitFor(() => expect(result.current.eventSheet.status).toBe('error'));
  expect(result.current.rows.event.value).toBe('No hem pogut carregar els fenòmens');
  await act(async () => result.current.save.onPress());
  expect(post).toHaveBeenCalledWith(
    '/plans',
    expect.objectContaining({ esdevenimentId: 'orionides-2026' }),
  );
  // «Pla desat» en diu el nom, que surt del detall del fenomen.
  await waitFor(() => expect(result.current.done?.message).toMatch(/^Oriònides a Àger/));
});

it('en desar, invalida els plans i passa a «Pla desat» (13) amb les dues sortides', async () => {
  post.mockResolvedValue(plan);
  back.mockClear();
  replace.mockClear();
  const { result, invalidate } = await renderVm();
  await act(async () => result.current.save.onPress());
  await waitFor(() => expect(result.current.done).not.toBeNull());
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['plans'] });
  expect(back).not.toHaveBeenCalled();
  const done = result.current.done!;
  expect(done.title).toBe('Pla desat');
  expect(done.message).toMatch(/^Cel estrellat a Àger, nit de \S+ 21\.$/);
  expect(done.view.label).toBe('Veure el pla');
  await act(async () => done.view.onPress());
  expect(replace).toHaveBeenCalledWith({
    pathname: '/pla/[id]',
    params: { id: 'plan-1', des: 'plans' },
  });
  expect(done.back.label).toBe('Torna a la fitxa');
  await act(async () => done.back.onPress());
  expect(back).toHaveBeenCalledTimes(1);
});

describe('calendari del mòbil (TG-158)', () => {
  async function enabled() {
    jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
    post.mockResolvedValue(plan);
    const vm = await renderVm();
    await act(() => vm.result.current.calendar.onChange(true));
    await waitFor(() => expect(vm.result.current.calendar.target).not.toBeNull());
    return vm;
  }

  it('fa d’avís per sortir: «Afegeix-lo al calendari del mòbil»', async () => {
    jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
    const { result } = await renderVm();
    expect(result.current.calendar).toMatchObject({
      label: 'Afegeix-lo al calendari del mòbil',
      hint: "Amb l'hora de sortida i el punt",
      value: false,
      disabled: false,
    });
  });

  it('sense calendari (Expo Go), ho diu i deixa desar igualment', async () => {
    const { result } = await renderVm();
    expect(result.current.calendar).toMatchObject({
      hint: i18n.t('plans.calendar.unavailable'),
      disabled: true,
    });
    expect(result.current.save.disabled).toBe(false);
  });

  it('desa el pla abans de crear l’esdeveniment al calendari triat, i retorna en acabar', async () => {
    const { result } = await enabled();
    await act(() => result.current.calendarSheet.options[1]!.onPress());
    await act(() => result.current.save.onPress());
    await waitFor(() => {
      expect(result.current.done).not.toBeNull();
      expect(result.current.busy).toBe(false);
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(planCalendarRepository.createEvent).toHaveBeenCalledWith(
      'local',
      expect.objectContaining({
        title: 'Talaia · Serra del Montsec',
        startDate: plan.dataHoraInici,
      }),
    );
    expect(post.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(planCalendarRepository.createEvent).mock.invocationCallOrder[0]!,
    );
    expect(apiPut).toHaveBeenCalledWith('/plans/plan-1/calendari', {
      calendariEventId: 'native-event-1',
    });
  });

  it('si el pla no es desa, no crea cap esdeveniment natiu', async () => {
    const { result } = await enabled();
    post.mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.save.onPress());
    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(planCalendarRepository.createEvent).not.toHaveBeenCalled();
    expect(result.current.saved).toBeNull();
  });

  it('un error de calendari conserva el pla i el reintent no repeteix el POST', async () => {
    const { result } = await enabled();
    jest
      .mocked(planCalendarRepository.createEvent)
      .mockRejectedValueOnce(new Error('calendar gone'));
    await act(() => result.current.save.onPress());
    await waitFor(() => expect(result.current.saved?.busy).toBe(false));
    expect(result.current.saved?.message).toBe(i18n.t('plans.calendar.syncErrors.create'));
    expect(back).not.toHaveBeenCalled();
    await act(() => result.current.saved?.retry.onPress());
    await waitFor(() => {
      expect(result.current.done).not.toBeNull();
      expect(result.current.busy).toBe(false);
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('un error del vincle reintenta el PUT, sense repetir ni pla ni esdeveniment', async () => {
    const { result } = await enabled();
    jest.mocked(apiPut).mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.save.onPress());
    await waitFor(() => expect(result.current.saved?.busy).toBe(false));
    expect(result.current.saved?.message).toBe(i18n.t('plans.calendar.syncErrors.link'));
    await act(() => result.current.saved?.retry.onPress());
    await waitFor(() => {
      expect(result.current.done).not.toBeNull();
      expect(result.current.busy).toBe(false);
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(planCalendarRepository.createEvent).toHaveBeenCalledTimes(1);
    expect(apiPut).toHaveBeenCalledTimes(2);
  });

  it('es pot desactivar l’opció després de denegar permisos i desar només el pla', async () => {
    jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
    jest
      .mocked(planCalendarRepository.requestCalendars)
      .mockResolvedValue({ status: 'denied', canAskAgain: false });
    post.mockResolvedValue(plan);
    const { result } = await renderVm();
    await act(() => result.current.calendar.onChange(true));
    await waitFor(() =>
      expect(result.current.calendar.error).toBe(i18n.t('plans.calendar.denied')),
    );
    expect(result.current.save.disabled).toBe(true);
    expect(result.current.calendar.action?.label).toBe(i18n.t('plans.calendar.settings'));
    await act(() => result.current.calendar.onChange(false));
    await act(() => result.current.save.onPress());
    await waitFor(() => {
      expect(result.current.done).not.toBeNull();
      expect(result.current.busy).toBe(false);
    });
    expect(planCalendarRepository.createEvent).not.toHaveBeenCalled();
  });
});
