import type { IndexHora, VisibilitatUbicacio } from '@talaia/shared';
import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';

import { distanceKm, travelMinutes, useMapSpot } from '../useMapSpot';
import type { Spot } from '../visibilityRepository';

let mockQuery: {
  data?: VisibilitatUbicacio;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: jest.Mock;
};
const mockUseVisibilityQuery = jest.fn((_spot: Spot | null) => mockQuery);
jest.mock('../visibilityRepository', () => ({
  useVisibilityQuery: (spot: Spot | null) => mockUseVisibilityQuery(spot),
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const barcelona = { name: 'Barcelona', lat: 41.38712, lon: 2.16994 };
const result = (overrides: Partial<VisibilitatUbicacio> = {}): VisibilitatUbicacio => ({
  lat: 42.01,
  lon: 1.31,
  sqm: 21.4,
  deDia: false,
  index: {
    valor: 81,
    franja: 'ras',
    hora: '2026-11-16T20:00:00Z',
    foscorEstimada: false,
    factors: { nuvols: 1, foscor: 0.9, lluna: 0.95, sol: 1 },
  },
  ...overrides,
});

/** Prem «Calcula l'índex aquí». */
function press(card: ReturnType<typeof useMapSpot>['card']) {
  if (card?.state.kind !== 'idle') throw new Error('la targeta no ofereix calcular');
  card.state.action.onPress();
}

describe('useMapSpot (HU05, mockup 04)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    mockQuery = {
      data: undefined,
      isError: false,
      isFetching: false,
      error: null,
      refetch: jest.fn(),
    };
    mockUseVisibilityQuery.mockClear();
  });

  it('sense cap toc no hi ha targeta', async () => {
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    expect(hook.current.card).toBeNull();
    expect(mockUseVisibilityQuery).toHaveBeenLastCalledWith(null);
  });

  it('el toc ensenya on és i a quant d’on ets, i no demana l’índex fins que es prem', async () => {
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.0112, 1.3089));
    expect(hook.current.card).toMatchObject({
      title: 'Lloc triat',
      coords: 'Lat 42,01 · Lon 1,31',
      travel: expect.stringMatching(/^A \d+ h( \d+ min)? de Barcelona$/),
      state: { kind: 'idle', action: { label: "Calcula l'índex aquí" } },
    });
    expect(mockUseVisibilityQuery).toHaveBeenLastCalledWith(null);

    await act(async () => press(hook.current.card));
    expect(mockUseVisibilityQuery).toHaveBeenLastCalledWith({ lat: 42.0112, lon: 1.3089 });
    expect(hook.current.card?.state).toEqual({
      kind: 'loading',
      label: "S'està calculant l'índex…",
    });
  });

  it('amb el resultat, l’índex i l’hora; i un toc nou torna a demanar el botó', async () => {
    mockQuery = {
      ...mockQuery,
      data: result({ index: { ...result().index, foscorEstimada: true } }),
    };
    const { result: hook } = await renderHook(() => useMapSpot(null));
    await act(async () => hook.current.pick(42.01, 1.31));
    expect(hook.current.card?.travel).toBeNull();
    await act(async () => press(hook.current.card));
    expect(hook.current.card?.state).toMatchObject({
      kind: 'result',
      index: { valor: 81, franja: 'ras' },
      at: "Índex de visibilitat de l'hora en curs (21:00)",
      notes: ['La foscor del cel és estimada: no hi ha cap punt mesurat a prop.'],
    });
    // Cada consulta nova compta per al límit de l'API: un altre lloc torna a demanar el botó.
    await act(async () => hook.current.pick(41.9, 2.1));
    expect(hook.current.card?.state.kind).toBe('idle');
    expect(mockUseVisibilityQuery).toHaveBeenLastCalledWith(null);
  });

  it('de dia no ensenya cap índex, sinó que compta a partir del vespre', async () => {
    mockQuery = {
      ...mockQuery,
      data: result({ deDia: true, index: { ...result().index, valor: 0, franja: 'tap' } }),
    };
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => press(hook.current.card));
    expect(hook.current.card?.state).toMatchObject({
      kind: 'result',
      index: null,
      notes: ["És de dia: l'índex compta a partir del vespre."],
    });
  });

  it.each([
    [
      'fora de Catalunya',
      new ApiError(422, 'fora_de_catalunya', ''),
      'Aquest lloc és fora de Catalunya',
      false,
    ],
    [
      'massa consultes',
      new ApiError(429, 'too_many_requests', ''),
      'Has fet moltes consultes aquesta hora',
      false,
    ],
    [
      'un error de l’API',
      new ApiError(503, 'meteo_unavailable', ''),
      "No hem pogut calcular l'índex",
      true,
    ],
    ['sense xarxa', new TypeError('Network request failed'), "No hem pogut calcular l'índex", true],
  ])(
    '%s: ho diu i només deixa tornar-ho a provar si té sentit',
    async (_case, error, title, retry) => {
      mockQuery = { ...mockQuery, isError: true, error };
      const { result: hook } = await renderHook(() => useMapSpot(barcelona));
      await act(async () => hook.current.pick(42.01, 1.31));
      await act(async () => press(hook.current.card));
      const state = hook.current.card?.state;
      expect(state).toMatchObject({ kind: 'problem', title });
      if (state?.kind !== 'problem') throw new Error('estat inesperat');
      expect(state.action !== null).toBe(retry);
      state.action?.onPress();
      expect(mockQuery.refetch).toHaveBeenCalledTimes(retry ? 1 : 0);
    },
  );

  it('si no es pot renovar en canviar d’hora, no ensenya l’índex vell com el de l’hora en curs', async () => {
    mockQuery = {
      ...mockQuery,
      data: result(),
      isError: true,
      error: new ApiError(503, 'meteo_unavailable', ''),
    };
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => press(hook.current.card));
    expect(hook.current.card?.state).toMatchObject({
      kind: 'problem',
      title: "No hem pogut calcular l'índex",
      action: { label: expect.any(String) },
    });

    mockQuery = { ...mockQuery, isFetching: true };
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => press(hook.current.card));
    expect(hook.current.card?.state.kind).toBe('loading');
  });

  it('es tanca', async () => {
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => hook.current.card?.onClose());
    expect(hook.current.card).toBeNull();
  });

  it('en anglès, les coordenades porten punt i el temps va davant', async () => {
    await i18n.changeLanguage('en');
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.01, 1.31));
    expect(hook.current.card?.coords).toBe('Lat 42.01 · Lon 1.31');
    expect(hook.current.card?.travel).toMatch(/ from Barcelona$/);
  });
});

describe('la previsió de 48 h (HU52, full 10)', () => {
  const hour = (hora: string, valor: number, sol = 1): IndexHora => ({
    hora,
    valor,
    franja: valor < 40 ? 'tap' : valor < 70 ? 'jus' : 'ras',
    foscorEstimada: false,
    factors: { nuvols: valor / 100, foscor: 0.9, lluna: 0.95, sol },
  });
  /** Dimarts 8 de desembre a les 16:00: és de dia, i la previsió arriba fins a la nit de dimecres. */
  const forecast = (tonight: number, tomorrow: number) =>
    result({
      deDia: true,
      index: hour('2026-12-08T15:00:00Z', 0, 0),
      properesHores: [
        hour('2026-12-08T20:00:00Z', tonight - 5),
        hour('2026-12-08T21:00:00Z', tonight),
        hour('2026-12-09T10:00:00Z', 0, 0),
        hour('2026-12-09T20:00:00Z', tomorrow - 5),
        hour('2026-12-09T21:00:00Z', tomorrow),
      ],
    });

  beforeEach(async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-08T15:00:00Z'),
      doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    await i18n.changeLanguage('ca');
  });
  afterEach(() => jest.useRealTimers());

  async function open(data: VisibilitatUbicacio) {
    mockQuery = { data, isError: false, isFetching: false, error: null, refetch: jest.fn() };
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => press(hook.current.card));
    const state = hook.current.card?.state;
    if (state?.kind !== 'result') throw new Error('la targeta no té resultat');
    return state;
  }

  it('ensenya les hores de nit de les dues nits, amb el dia a la primera de cada nit', async () => {
    const state = await open(forecast(45, 90));
    const { hours, defaultHourId } = state.breakdown;
    expect(hours.map((h) => [h.label, h.dayLabel])).toEqual([
      ['21', 'dt. 8'],
      ['22', undefined],
      ['21', 'dc. 9'],
      ['22', undefined],
    ]);
    // De dia, l'hora triada és la millor, com a la fitxa.
    expect(defaultHourId).toBe('2026-12-09T21:00:00Z');
    expect(hours.find((h) => h.id === defaultHourId)?.factors.map((f) => f.key)).toEqual([
      'nuvols',
      'foscor',
      'lluna',
    ]);
    expect(state.breakdown).toMatchObject({
      hoursLabel: 'Previsió hora a hora',
      hoursTapHint: "Toca una hora per veure'n el desglossament.",
      hoursLoading: false,
      hoursError: undefined,
    });
  });

  it('les hores fosques després de les 06:00 són de la nit d’abans', async () => {
    const state = await open(
      result({
        deDia: true,
        index: hour('2026-12-08T15:00:00Z', 0, 0),
        properesHores: [
          hour('2026-12-08T20:00:00Z', 40),
          hour('2026-12-09T05:00:00Z', 50),
          // Les 07:00 de desembre: el Sol encara no ha sortit.
          hour('2026-12-09T06:00:00Z', 95),
          hour('2026-12-09T20:00:00Z', 30),
        ],
      }),
    );
    expect(state.breakdown.hours.map((h) => [h.label, h.dayLabel])).toEqual([
      ['21', 'dt. 8'],
      ['06', undefined],
      ['07', undefined],
      ['21', 'dc. 9'],
    ]);
    expect(state.best?.label).toBe('Millor: de 07:00 a 08:00 · 95/100');
  });

  it('la millor franja diu de quina nit és si no és la d’aquesta nit', async () => {
    expect((await open(forecast(45, 90))).best).toEqual({
      label: 'Millor: nit de dc. 9, de 21:00 a 23:00 · 90/100',
      level: 'ras',
    });
    expect((await open(forecast(45, 20))).best).toEqual({
      label: 'Millor: de 21:00 a 23:00 · 45/100',
      level: 'jus',
    });
  });

  it('sense hores de nit, ho diu i no inventa cap franja', async () => {
    const state = await open(
      result({ deDia: true, index: hour('2026-12-08T15:00:00Z', 0, 0), properesHores: [] }),
    );
    expect(state.best).toBeNull();
    expect(state.breakdown.hours).toEqual([]);
    expect(state.breakdown.noHours).toBe('Encara no hi ha previsió de nit per a aquest lloc.');
  });
});

describe('«Proposa aquest lloc» (TG-215)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    jest.mocked(router.push).mockClear();
  });

  it.each([
    ['sense índex', {}, false, 'idle'],
    ['carregant', {}, true, 'loading'],
    ['amb resultat', { data: result() }, true, 'result'],
    [
      'amb error',
      { isError: true, error: new ApiError(503, 'meteo_unavailable', '') },
      true,
      'problem',
    ],
  ])(
    '%s: surt i obre el formulari amb el lloc sense arrodonir',
    async (_case, query, calculate, kind) => {
      mockQuery = {
        data: undefined,
        isError: false,
        isFetching: false,
        error: null,
        refetch: jest.fn(),
        ...query,
      };
      const { result: hook } = await renderHook(() => useMapSpot(barcelona));
      await act(async () => hook.current.pick(42.0112345, 1.3089123));
      if (calculate) await act(async () => press(hook.current.card));
      expect(hook.current.card?.state.kind).toBe(kind);

      const actions = hook.current.card?.actions ?? [];
      expect(actions.map((action) => action.label)).toEqual(['Proposa aquest lloc']);
      actions[0]?.onPress();
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/proposa-punt',
        params: { lat: '42.0112345', lon: '1.3089123' },
      });
    },
  );

  it.each([
    ['Saragossa', 41.6488, -0.8891],
    ['Vinaròs', 40.4705, 0.4747],
    ['Palma', 39.5696, 2.6502],
    ['el mar, davant del cap de Creus', 42.3, 3.5],
  ])(
    'fora de la caixa de Catalunya (%s) no surt, abans i tot de calcular',
    async (_c, lat, lon) => {
      const { result: hook } = await renderHook(() => useMapSpot(barcelona));
      await act(async () => hook.current.pick(lat, lon));
      expect(hook.current.card?.state.kind).toBe('idle');
      expect(hook.current.card?.actions).toEqual([]);
    },
  );

  it('dins de Catalunya, a prop de la ratlla (Gimenells), sí que surt', async () => {
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(41.652, 0.389));
    expect(hook.current.card?.actions.map((action) => action.label)).toEqual([
      'Proposa aquest lloc',
    ]);
  });

  it('quan /visibilitat diu que el lloc és fora de Catalunya (Andorra), ja no surt', async () => {
    mockQuery = {
      data: undefined,
      isError: false,
      isFetching: false,
      error: null,
      refetch: jest.fn(),
    };
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    // Andorra la Vella és dins de la caixa: només el contorn de l'ICGC la deixa fora.
    await act(async () => hook.current.pick(42.5078, 1.5211));
    expect(hook.current.card?.actions).toHaveLength(1);
    mockQuery = { ...mockQuery, isError: true, error: new ApiError(422, 'fora_de_catalunya', '') };
    await act(async () => press(hook.current.card));
    expect(hook.current.card?.state).toMatchObject({
      kind: 'problem',
      title: 'Aquest lloc és fora de Catalunya',
    });
    expect(hook.current.card?.actions).toEqual([]);
  });
});

describe('distància i temps en cotxe', () => {
  it('fa la mateixa estimació que l’API: línia recta ×1,3 a 60 km/h', () => {
    const km = distanceKm({ lat: 41.38712, lon: 2.16994 }, { lat: 41.98123, lon: 2.82456 });
    expect(km).toBeGreaterThan(84);
    expect(km).toBeLessThan(86);
    expect(travelMinutes(100)).toBe(130);
    expect(travelMinutes(0)).toBe(0);
  });
});
