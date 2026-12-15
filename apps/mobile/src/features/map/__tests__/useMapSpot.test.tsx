import type { IndexHora, MiradorPersonal, VisibilitatUbicacio } from '@talaia/shared';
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
/** El fenomen de l'última consulta (TG-341). */
let mockGoal: string | undefined;
jest.mock('../visibilityRepository', () => ({
  useVisibilityQuery: (spot: Spot | null, goal?: string) => {
    mockGoal = goal;
    return mockUseVisibilityQuery(spot);
  },
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

// El full de «Desa com a mirador» es prova al seu ViewModel: aquí, només que s'obre i què passa
// quan s'ha desat.
const mockOpenSave = jest.fn();
let mockOnSaved: ((mirador: MiradorPersonal) => void) | undefined;
jest.mock('../../viewpoints/useSaveViewpointViewModel', () => ({
  useSaveViewpointViewModel: (onSaved: (mirador: MiradorPersonal) => void) => {
    mockOnSaved = onSaved;
    return { open: mockOpenSave, sheet: { visible: false } };
  },
}));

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

  it('amb un fenomen, en demana l’índex i, si ara no passa, ho diu encara que sigui de dia (TG-341)', async () => {
    // Una hora de la posta: de dia, i la condició (el `sol` de l'API) és més gran que 0.
    const posta = (sol: number): IndexHora => ({
      ...result().index,
      valor: sol ? 90 : 0,
      franja: sol ? 'ras' : 'tap',
      factors: { nuvols: 1, sol, humitat: 1 } as IndexHora['factors'],
    });
    mockQuery = { ...mockQuery, data: result({ deDia: true, index: posta(1) }) };
    const { result: hook } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: false, goal: 'posta_sol' }),
    );
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => press(hook.current.card));
    expect(mockGoal).toBe('posta_sol');
    expect(hook.current.card?.state).toMatchObject({
      kind: 'result',
      index: { valor: 90, franja: 'ras' },
      notes: [],
    });
    const state = hook.current.card?.state;
    if (state?.kind !== 'result') throw new Error('sense resultat');
    // Sense la fila del Sol: a la posta és la condició.
    expect(state.breakdown.hours[0]!.factors.map((row) => row.key)).toEqual(['nuvols', 'humitat']);

    mockQuery = { ...mockQuery, data: result({ deDia: false, index: posta(0) }) };
    const { result: night } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: false, goal: 'posta_sol' }),
    );
    await act(async () => night.current.pick(42.01, 1.31));
    await act(async () => press(night.current.card));
    expect(night.current.card?.state).toMatchObject({
      kind: 'result',
      index: null,
      notes: ['Ara no es pot veure: les hores de sota diuen quan.'],
    });
  });

  it('el cel estrellat demana l’índex de sempre', async () => {
    const { result: hook } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: false, goal: 'cel_estrellat' }),
    );
    await act(async () => hook.current.pick(42.01, 1.31));
    await act(async () => press(hook.current.card));
    expect(mockGoal).toBeUndefined();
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

describe("«Proposa'l com a punt» (TG-215)", () => {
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
      expect(actions.map((action) => action.label)).toEqual(["Proposa'l com a punt"]);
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
      "Proposa'l com a punt",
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

describe('«Desa com a mirador» (TG-311)', () => {
  const mirador: MiradorPersonal = {
    id: 'm1',
    nom: 'La Collada',
    lat: 42.0112,
    lon: 1.3089,
    dataCreacio: '2026-12-09T18:00:00Z',
    dataActualitzacio: '2026-12-09T18:00:00Z',
  };

  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    mockOpenSave.mockClear();
    mockQuery = {
      data: undefined,
      isError: false,
      isFetching: false,
      error: null,
      refetch: jest.fn(),
    };
  });

  it.each([
    ['abans de calcular, secundari', {}, false, 'idle', false],
    ['carregant, secundari', {}, true, 'loading', false],
    ['amb el resultat, l’únic principal', { data: result() }, true, 'result', true],
    [
      'amb un error que es pot reintentar, secundari',
      { isError: true, error: new ApiError(503, 'meteo_unavailable', '') },
      true,
      'problem',
      false,
    ],
    [
      'amb massa consultes (sense reintent), principal',
      { isError: true, error: new ApiError(429, 'too_many_requests', '') },
      true,
      'problem',
      true,
    ],
  ])('%s', async (_case, query, calculate, kind, primary) => {
    mockQuery = { ...mockQuery, ...query };
    const { result: hook } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: true }),
    );
    await act(async () => hook.current.pick(42.0112345, 1.3089123));
    if (calculate) await act(async () => press(hook.current.card));
    expect(hook.current.card?.state.kind).toBe(kind);
    expect(hook.current.card?.save).toEqual({
      label: 'Desa com a mirador',
      onPress: expect.any(Function),
      primary,
      disabled: false,
      hint: null,
    });
    hook.current.card?.save?.onPress();
    expect(mockOpenSave).toHaveBeenCalledWith({ lat: 42.0112345, lon: 1.3089123 });
  });

  it('fora de Catalunya no surt, ni abans de calcular ni quan /visibilitat ho diu', async () => {
    const { result: hook } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: true }),
    );
    await act(async () => hook.current.pick(41.6488, -0.8891));
    expect(hook.current.card?.save).toBeNull();

    mockQuery = { ...mockQuery, isError: true, error: new ApiError(422, 'fora_de_catalunya', '') };
    await act(async () => hook.current.pick(42.5078, 1.5211));
    await act(async () => press(hook.current.card));
    expect(hook.current.card?.save).toBeNull();
  });

  it('sense sessió surt desactivat, amb la pista d’iniciar la sessió', async () => {
    const { result: hook } = await renderHook(() => useMapSpot(barcelona));
    await act(async () => hook.current.pick(42.0112, 1.3089));
    expect(hook.current.card?.save).toMatchObject({
      disabled: true,
      hint: 'Inicia la sessió per desar miradors.',
    });
  });

  it('un mirador tocat al mapa porta el seu nom i no ofereix desar-lo', async () => {
    const { result: hook } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: true, viewpoints: [mirador] }),
    );
    await act(async () => hook.current.pickViewpoint('m1'));
    expect(hook.current.spot).toMatchObject({ lat: 42.0112, lon: 1.3089 });
    expect(hook.current.card).toMatchObject({ title: 'La Collada', notCatalog: 'El teu mirador' });
    expect(hook.current.card?.save).toBeNull();
    // Es pot proposar igualment a la comunitat (HU28).
    expect(hook.current.card?.actions.map((action) => action.label)).toEqual([
      "Proposa'l com a punt",
    ]);
    // Calcula l'índex com qualsevol lloc.
    expect(hook.current.card?.state.kind).toBe('idle');
  });

  it('un mirador que ja no és a la llista no obre res', async () => {
    const { result: hook } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: true, viewpoints: [] }),
    );
    await act(async () => hook.current.pickViewpoint('m1'));
    expect(hook.current.card).toBeNull();
  });

  it('en desar-lo, el full passa a ser el del mirador i ho diu', async () => {
    let viewpoints: MiradorPersonal[] = [];
    const { result: hook, rerender } = await renderHook(() =>
      useMapSpot(barcelona, undefined, { signedIn: true, viewpoints }),
    );
    await act(async () => hook.current.pick(42.0112, 1.3089));
    viewpoints = [mirador];
    await act(async () => mockOnSaved?.(mirador));
    await rerender({});
    expect(hook.current.card).toMatchObject({
      title: 'La Collada',
      notCatalog: 'Desat als teus miradors',
      save: null,
    });
    // Un toc nou és un lloc qualsevol.
    await act(async () => hook.current.pick(41.9, 2.1));
    expect(hook.current.card?.title).toBe('Lloc triat');
  });
});
