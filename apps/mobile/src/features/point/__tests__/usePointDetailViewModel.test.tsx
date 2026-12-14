import { act, renderHook, waitFor } from '@testing-library/react-native';

import { ApiError, apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import {
  fetchPointBreakdown,
  fetchPointDetail,
  millisecondsUntilNextPointRefresh,
} from '../pointRepository';
import { directionsUrl, twoDigitHours } from '../pointModel';
import { skyDarknessBand } from '../skyDarkness';
import { usePointDetailViewModel } from '../usePointDetailViewModel';
import { asPointResponse, hour, point, respond } from '../__fixtures__/point';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
}));
const get = jest.mocked(apiGet);
const renderVm = (id = 'montsec') =>
  renderHook(() => usePointDetailViewModel(id), { wrapper: createQueryWrapper() });

beforeEach(async () => {
  get.mockReset();
  // Per defecte, com l'API: la fitxa o el desglossament segons la ruta.
  get.mockImplementation(respond());
  await i18n.changeLanguage('ca');
});

it('una nit sense previsió no ensenya l’índex actual ni les hores d’avui', async () => {
  get.mockImplementation(respond(point, []));
  const { result } = await renderHook(
    () => usePointDetailViewModel('montsec', { night: '2027-08-12' }),
    { wrapper: createQueryWrapper() },
  );
  await waitFor(() => expect(result.current.unavailable).toBe(true));
  expect(result.current.currentIndex).toBeNull();
  expect(result.current.currentLevel).toBeUndefined();
  expect(result.current.currentLabel).toBe('Consulta-ho més endavant.');
  expect(result.current.hours).toEqual([]);
  expect(result.current.bestWindow).toBeUndefined();
  expect(get).toHaveBeenCalledWith(
    '/punts/montsec/index',
    { nit: '2027-08-12' },
    expect.anything(),
  );
});

describe('el context de la ruta (TG-315)', () => {
  const geminides = {
    id: 'geminides-2026',
    tipus: 'pluja_estels',
    nom: 'Gemínides',
    inici: '2026-12-04T00:00:00Z',
    fi: '2026-12-17T00:00:00Z',
    maxim: '2026-12-14T07:00:00Z',
    descripcio: '',
    ubicacio: 'global',
    font: 'IMO',
  };
  // Les hores de la nit del 13 de desembre: la millor és la de les 03:00 (02:00Z).
  const nightHours = [
    { ...hour, hora: '2026-12-14T00:00:00Z', valor: 60, franja: 'jus' as const },
    { ...hour, hora: '2026-12-14T02:00:00Z', valor: 91 },
  ];

  beforeEach(() => {
    // Dissabte 5 de desembre de 2026 al matí: aquesta nit és la del 5.
    jest.useFakeTimers({
      now: new Date('2026-12-05T10:00:00Z'),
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
    get.mockImplementation(async (path: string) =>
      path === '/esdeveniments/geminides-2026'
        ? geminides
        : respond(
            { ...point, indexActual: { ...hour, valor: 12, franja: 'tap' } },
            nightHours,
          )(path),
    );
  });

  afterEach(() => jest.useRealTimers());

  it('sense data, és aquesta nit i la càpsula ho diu', async () => {
    jest.setSystemTime(new Date('2026-12-13T19:00:00Z'));
    const { result } = await renderVm();
    await waitFor(() => expect(result.current.status).toBe('ok'));
    expect(get).toHaveBeenCalledWith(
      '/punts/montsec/index',
      { nit: '2026-12-13' },
      expect.anything(),
    );
    expect(result.current.context.label).toBe('Per a la nit de dg. 13');
    expect(result.current.context.icon).toBeNull();
    expect(result.current.hoursLabel).toBe('Aquesta nit');
    expect(result.current.bestWindowKey).toBe('point.bestHour');
    // Aquesta nit, la targeta continua sent l'índex d'ara.
    expect(result.current.currentIndex?.valor).toBe(12);
  });

  it('una altra nit calcula amb aquella nit i no ensenya mai l’índex d’ara', async () => {
    const { result } = await renderHook(
      () => usePointDetailViewModel('montsec', { night: '2026-12-13', origin: 'resultats' }),
      { wrapper: createQueryWrapper() },
    );
    await waitFor(() => expect(result.current.hours).toHaveLength(2));
    expect(get).toHaveBeenCalledWith(
      '/punts/montsec/index',
      { nit: '2026-12-13' },
      expect.anything(),
    );
    expect(result.current.currentIndex?.valor).toBe(91);
    expect(result.current.currentLevel).toBe('Cel ras');
    expect(result.current.currentLabel).toBe('Índex de visibilitat del 14 de des., 03:00');
    expect(result.current.daytime).toBe(false);
    expect(result.current.unavailable).toBe(false);
    expect(result.current.hoursLabel).toBe('Nit de dg. 13');
    expect(result.current.bestWindowKey).toBe('point.bestHourNight');
    expect(result.current.context.label).toBe('Per a la nit de dg. 13');
  });

  it('amb fenomen, la càpsula en diu el nom amb la seva icona', async () => {
    const { result } = await renderHook(
      () => usePointDetailViewModel('montsec', { night: '2026-12-13', eventId: 'geminides-2026' }),
      { wrapper: createQueryWrapper() },
    );
    await waitFor(() => expect(result.current.context.label).toBe('Gemínides · nit de dg. 13'));
    expect(result.current.context.icon).not.toBeNull();
    expect(result.current.context.changeLabel).toBe('Canvia');
    expect(result.current.context.accessibilityLabel).toBe(
      'Gemínides · nit de dg. 13. Canvia la nit',
    );
  });

  it('«Canvia» tria una altra nit, i un fenomen que no hi toca es treu', async () => {
    const { result } = await renderHook(
      () => usePointDetailViewModel('montsec', { night: '2026-12-13', eventId: 'geminides-2026' }),
      { wrapper: createQueryWrapper() },
    );
    await waitFor(() => expect(result.current.context.label).toBe('Gemínides · nit de dg. 13'));
    await act(async () => result.current.context.onPress());
    expect(result.current.nightSheet.visible).toBe(true);
    expect(result.current.nightSheet.value).toBe('2026-12-13');
    // Dins de les Gemínides, el fenomen es queda.
    await act(async () => result.current.nightSheet.onChange('2026-12-15'));
    expect(result.current.nightSheet.visible).toBe(false);
    expect(result.current.context.label).toBe('Gemínides · nit de dt. 15');
    expect(get).toHaveBeenCalledWith(
      '/punts/montsec/index',
      { nit: '2026-12-15' },
      expect.anything(),
    );
    // Al gener, ja no.
    await act(async () => result.current.nightSheet.onChange('2027-01-10'));
    expect(result.current.context.label).toBe('Per a la nit de dg. 10');
  });

  it('una data mal formada és com no tenir-ne', async () => {
    const { result } = await renderHook(
      () => usePointDetailViewModel('montsec', { night: 'demà' }),
      { wrapper: createQueryWrapper() },
    );
    await waitFor(() => expect(result.current.status).toBe('ok'));
    expect(result.current.hoursLabel).toBe('Aquesta nit');
  });

  it.each(['2026-12-04', '2026-02-30'])(
    'una nit passada o que no existeix (%s) és aquesta nit',
    async (night) => {
      const { result } = await renderHook(() => usePointDetailViewModel('montsec', { night }), {
        wrapper: createQueryWrapper(),
      });
      await waitFor(() => expect(result.current.status).toBe('ok'));
      expect(get).toHaveBeenCalledWith(
        '/punts/montsec/index',
        { nit: '2026-12-05' },
        expect.anything(),
      );
      expect(result.current.hoursLabel).toBe('Aquesta nit');
    },
  );
});

it('codifica l’identificador, transmet el senyal de cancel·lació i revalida la memòria cau', async () => {
  get.mockResolvedValue(asPointResponse());
  const controller = new AbortController();
  expect(await fetchPointDetail('id/amb espais', controller.signal)).toEqual(point);
  // Sense revalidar, iOS dona la fitxa d'abans durant 60 s i la puntuació del lloc no canvia.
  expect(get).toHaveBeenCalledWith('/punts/id%2Famb%20espais', undefined, {
    signal: controller.signal,
    headers: { 'Cache-Control': 'no-cache' },
  });
});

it('demana el desglossament d’una nit del punt (TG-104)', async () => {
  get.mockImplementation(respond());
  const controller = new AbortController();
  await fetchPointBreakdown('id/amb espais', '2026-10-18', controller.signal);
  expect(get).toHaveBeenCalledWith(
    '/punts/id%2Famb%20espais/index',
    { nit: '2026-10-18' },
    { signal: controller.signal },
  );
});

it('mostra càrrega mentre espera la resposta', async () => {
  get.mockReturnValue(new Promise(() => undefined));
  const { result } = await renderVm();
  expect(result.current.status).toBe('loading');
});

it('ordena hores, respecta les franges del backend i converteix a l’hora de Catalunya', async () => {
  get.mockImplementation(respond());
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.title).toBe('Serra del Montsec');
  expect(result.current.hours.map((h) => h.label)).toEqual(['23', '00', '01']);
  expect(result.current.hours.map((h) => h.level)).toEqual(['ras', 'tap', 'ras']);
  expect(result.current.hours.map((h) => h.isBest)).toEqual([false, false, true]);
  expect(result.current.hours[2]?.accessibilityLabel).toContain('Dins del millor moment');
  // El número destacat i la franja de la millor hora (troballa 9 de TG-264).
  expect(result.current.bestWindow).toEqual({
    value: 94,
    from: '01:00',
    to: '02:00',
  });
  // «a la 01:00», però «a les 23:00».
  expect(result.current.hours[2]?.factorsTitle).toBe("Per què a la 01:00 l'índex és 94");
  expect(result.current.hours[0]?.factorsTitle).toBe("Per què a les 23:00 l'índex és 87");
  // L'índex de dalt (20:00 UTC) no és de nit: per defecte, la millor hora, que diu que ho és
  // (TG-298), amb els factors de l'API ×100 (el Sol, ple, no surt).
  expect(result.current.defaultHourId).toBe('2026-10-18T23:00:00Z');
  expect(result.current.hours.map((h) => h.tag)).toEqual([
    undefined,
    undefined,
    'Millor de la nit · 01:00 h',
  ]);
  expect(
    result.current.hours[2]?.factors.map((factor) => [factor.key, factor.value, factor.hint]),
  ).toEqual([
    ['nuvols', 95, 'Cel ras'],
    ['foscor', 94, 'Lluny de la contaminació lumínica'],
    ['lluna', 68, 'La Lluna aclareix el cel'],
  ]);
  expect(result.current.accessibility).toBe(point.accessibilitat);
  expect(result.current.skyDarkness).toBe('21,4 mag/arcsec²');
  expect(result.current.skyDarknessQuality).toBe('Cel molt fosc · qualitat excel·lent');
  expect(result.current.horizon).toBe('Cap al sud i al sud-oest');
});

it('per defecte tria l’hora de l’índex de dalt i en diu «Ara» (TG-298)', async () => {
  jest.useFakeTimers();
  try {
    // 23:30 a Catalunya; l'índex de dalt és el de les 23:00, que també surt a la gràfica.
    jest.setSystemTime(new Date('2026-10-18T21:30:00Z'));
    get.mockImplementation(respond({ ...point, indexActual: { ...hour, valor: 87 } }));
    const { result, unmount } = await renderVm();
    await waitFor(() => expect(result.current.hours).toHaveLength(3));
    expect(result.current.defaultHourId).toBe(hour.hora);
    expect(result.current.hours.map((h) => h.tag)).toEqual([
      'Ara · 23:00 h',
      undefined,
      'Millor de la nit · 01:00 h',
    ]);
    unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('no inventa índex ni altitud quan falten dades', async () => {
  get.mockResolvedValue({
    ...asPointResponse({
      ...point,
      altitud: null,
      accessibilitat: null,
      horitzoObert: null,
      indexActual: null,
      properesHores: [],
    }),
    sqm: null,
  });
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.currentIndex).toBeNull();
  expect(result.current.altitude).toBe('Sense dades');
  expect(result.current.horizon).toBeUndefined();
  expect(result.current.accessibility).toBeUndefined();
  expect(result.current.skyDarkness).toBeUndefined();
  expect(result.current.skyDarknessQuality).toBeUndefined();
  expect(result.current.hours).toEqual([]);
  expect(result.current.bestWindow).toBeUndefined();
});

it.each([
  [17.49, 'veryPoor'],
  [17.5, 'poor'],
  [18, 'low'],
  [19, 'moderate'],
  [20, 'good'],
  [21, 'veryGood'],
  [21.4, 'excellent'],
])('classifica %s mag/arcsec² com %s', (sqm, band) => {
  expect(skyDarknessBand(sqm)).toBe(band);
});

it('no proposa un millor moment si totes les hores tenen la franja tap', async () => {
  get.mockImplementation(
    respond(point, [
      { ...hour, hora: '2026-10-18T21:00:00Z', valor: 0, franja: 'tap' },
      { ...hour, hora: '2026-10-18T22:00:00Z', valor: 18, franja: 'tap' },
    ]),
  );
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hours).toHaveLength(2));
  expect(result.current.bestWindow).toBeUndefined();
  expect(result.current.hours.every((hour) => !hour.isBest)).toBe(true);
});

it('distingeix una altitud zero i una foscor estimada', async () => {
  get.mockImplementation(respond({ ...point, altitud: 0 }, [{ ...hour, foscorEstimada: true }]));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hours).toHaveLength(1));
  expect(result.current.altitude).toBe('0 m');
  expect(
    result.current.hours[0]?.factors.find((factor) => factor.key === 'foscor')?.hint,
  ).toContain('estimat');
});

it('de dia, la targeta diu que és de dia i no «0 Tapat»', async () => {
  get.mockImplementation(
    respond({
      ...point,
      indexActual: {
        ...hour,
        valor: 0,
        franja: 'tap',
        factors: { ...hour.factors, sol: 0 },
      },
    }),
  );
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.daytime).toBe(true);
  expect(result.current.currentIndex).toBeNull();
  expect(result.current.currentLevel).toBe('És de dia');
  expect(result.current.currentLabel).toBe("L'índex compta a partir del vespre.");
});

it('les hores sempre surten amb dues xifres (Hermes treu el zero)', () => {
  expect(twoDigitHours('4:00')).toBe('04:00');
  expect(twoDigitHours('0')).toBe('00');
  expect(twoDigitHours('23')).toBe('23');
  expect(twoDigitHours('1 de nov., 9:05')).toBe('1 de nov., 09:05');
  expect(twoDigitHours('22 oct., 16:00')).toBe('22 oct., 16:00');
});

it('obre la navegació al mapa propi del mòbil amb el destí', () => {
  expect(directionsUrl(42.05, 0.73, 'ios')).toBe('http://maps.apple.com/?daddr=42.05,0.73');
  expect(directionsUrl(42.05, 0.73, 'android')).toBe(
    'https://www.google.com/maps/dir/?api=1&destination=42.05,0.73',
  );
});

it('només ensenya les hores de nit, i el Sol només quan resta (crepuscle)', async () => {
  get.mockImplementation(
    respond(point, [
      // De dia el Sol anul·la l'índex: no és una hora de la nit.
      {
        ...hour,
        hora: '2026-10-18T16:00:00Z',
        valor: 0,
        franja: 'tap',
        factors: { ...hour.factors, sol: 0 },
      },
      {
        ...hour,
        hora: '2026-10-18T18:00:00Z',
        valor: 20,
        franja: 'tap',
        factors: { nuvols: 0.3, sol: 0.5, foscor: 0.5, lluna: 1 },
      },
      hour,
    ]),
  );
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hours).toHaveLength(2));
  expect(result.current.hours.map((h) => h.label)).toEqual(['20', '23']);
  expect(
    result.current.hours[0]?.factors.map((factor) => [factor.key, factor.value, factor.hint]),
  ).toEqual([
    ['nuvols', 30, 'Molt ennuvolat'],
    ['foscor', 50, 'Una mica de contaminació lumínica'],
    ['lluna', 100, 'La Lluna no molesta'],
    ['sol', 50, 'Encara queda llum del crepuscle'],
  ]);
});

const humidity = (factors: { factors: { key: string }[] } | undefined) =>
  factors?.factors.find((factor) => factor.key === 'humitat');

it('una hora de la v2 pinta la fila d’humitat, després de la Lluna i abans del Sol (TG-184)', async () => {
  get.mockImplementation(
    respond(point, [
      {
        ...hour,
        versio: 2,
        humitatCorregida: false,
        factors: { ...hour.factors, sol: 0.5, humitat: 1 },
      },
    ]),
  );
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hours).toHaveLength(1));
  expect(result.current.hours[0]?.factors.map((factor) => factor.key)).toEqual([
    'nuvols',
    'foscor',
    'lluna',
    'humitat',
    'sol',
  ]);
  expect(humidity(result.current.hours[0])).toEqual({
    key: 'humitat',
    icon: 'drop',
    label: 'Humitat',
    hint: 'La humitat no molesta',
    note: undefined,
    value: 100,
    level: 'ras',
  });
});

it('amb la humitat corregida cita el Servei Meteorològic de Catalunya sense amagar la pista', async () => {
  get.mockImplementation(
    respond(point, [
      {
        ...hour,
        versio: 2,
        humitatCorregida: true,
        factors: { ...hour.factors, humitat: 0.86 },
      },
    ]),
  );
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hours).toHaveLength(1));
  // La cita de l'SMC és una condició d'ús de la XEMA (ADR-0025).
  expect(humidity(result.current.hours[0])).toMatchObject({
    hint: 'La humitat enterboleix el cel',
    note: 'Corregida amb les observacions de la XEMA (Servei Meteorològic de Catalunya)',
    value: 86,
  });
});

it('una hora de la v1, sense el factor, no pinta la fila d’humitat', async () => {
  get.mockImplementation(respond(point, [hour]));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hours).toHaveLength(1));
  expect(humidity(result.current.hours[0])).toBeUndefined();
  expect(result.current.hours[0]?.factors.map((factor) => factor.key)).toEqual([
    'nuvols',
    'foscor',
    'lluna',
  ]);
});

it.each([
  [1, 100, 'ras', 'La humitat no molesta'],
  [0.85, 85, 'jus', 'La humitat enterboleix el cel'],
  [0.84, 84, 'tap', 'La humitat enterboleix el cel'],
  [0.7, 70, 'tap', 'La humitat enterboleix el cel'],
])(
  'el color de la humitat diu quant resta: un factor de %s es pinta %s (%s)',
  async (factor, value, level, hint) => {
    get.mockImplementation(
      respond(point, [{ ...hour, versio: 2, factors: { ...hour.factors, humitat: factor } }]),
    );
    const { result } = await renderVm();
    await waitFor(() => expect(result.current.hours).toHaveLength(1));
    expect(humidity(result.current.hours[0])).toMatchObject({ value, level, hint });
  },
);

it('si el desglossament falla, ho diu i el reintent el torna a demanar', async () => {
  get.mockImplementation(async (path: string) => {
    if (path.endsWith('/index')) throw new Error('offline');
    return asPointResponse();
  });
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.hoursError).toBeDefined());
  expect(result.current.status).toBe('ok');
  get.mockImplementation(respond());
  await act(() => result.current.retry());
  await waitFor(() => expect(result.current.hours).toHaveLength(3));
  expect(result.current.hoursError).toBeUndefined();
});

it.each([400, 404])('tracta el %i com un punt inexistent', async (status) => {
  get.mockRejectedValue(new ApiError(status, 'punt_not_found', 'Not found'));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('notFound'));
  expect(result.current.errorTitle).toBe('No hem trobat aquest punt');
});

it.each([
  ['404', new ApiError(404, 'punt_not_found', 'Not found')],
  ['error de xarxa', new Error('offline')],
] as const)(
  'no torna a consultar cada minut una fitxa sense dades després de %s',
  async (_, error) => {
    jest.useFakeTimers();
    try {
      get.mockRejectedValue(error);
      const { result, unmount } = await renderVm();
      await waitFor(() => expect(['notFound', 'error']).toContain(result.current.status));
      // La fitxa i el desglossament, una vegada cadascun.
      expect(get).toHaveBeenCalledTimes(2);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(60_000);
      });
      expect(get).toHaveBeenCalledTimes(2);
      await unmount();
    } finally {
      jest.useRealTimers();
    }
  },
);

it('no consulta l’endpoint amb un identificador buit', async () => {
  const { result } = await renderVm(' ');
  expect(result.current.status).toBe('notFound');
  expect(get).not.toHaveBeenCalled();
});

it('permet recuperar-se d’un error de xarxa', async () => {
  get.mockRejectedValueOnce(new Error('offline'));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('error'));
  get.mockResolvedValue(asPointResponse());
  await act(() => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('ok'));
});

it('conserva les dades si falla el refresc i ho indica', async () => {
  get.mockResolvedValueOnce(asPointResponse());
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  get.mockRejectedValue(new Error('offline'));
  await act(() => result.current.retry());
  await waitFor(() => expect(result.current.staleMessage).toBeDefined());
  expect(result.current.status).toBe('ok');
  expect(result.current.title).toBe(point.nom);
});

it('no arrossega les dades del punt anterior quan canvia l’id', async () => {
  get.mockResolvedValueOnce(asPointResponse()).mockReturnValue(new Promise(() => undefined));
  const { result, rerender } = await renderHook(
    ({ id }: { id: string }) => usePointDetailViewModel(id),
    {
      initialProps: { id: point.id },
      wrapper: createQueryWrapper(),
    },
  );
  await waitFor(() => expect(result.current.status).toBe('ok'));
  await rerender({ id: 'altre-punt' });
  expect(result.current.status).toBe('loading');
  expect(result.current.title).not.toBe(point.nom);
});

it('tradueix els estats buits en anglès', async () => {
  await i18n.changeLanguage('en');
  get.mockResolvedValue(asPointResponse({ ...point, altitud: null }));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.altitude).toBe('No data');
  expect(result.current.hoursLabel).toBe('Tonight');
  expect(result.current.hoursTapHint).toBe('Tap an hour to see its breakdown.');
  expect(result.current.hourA11yHint).toBe('Shows the index breakdown for this hour');
  expect(result.current.indexExplanation).toMatch(/^The index goes from 0 to 100/);
});

it('refresca l’índex quan la fitxa queda oberta i diu «d’ara» només si és de l’hora en curs', async () => {
  jest.useFakeTimers();
  try {
    // 22:30 a Catalunya; l'índex actual de la fitxa és de les 22:00.
    jest.setSystemTime(new Date('2026-10-18T20:30:00Z'));
    get.mockResolvedValue(asPointResponse());
    const { result, unmount } = await renderVm();
    await waitFor(() => expect(result.current.status).toBe('ok'));
    expect(result.current.currentLabel).toBe('Índex de visibilitat ara · 22:00');
    get.mockResolvedValue(
      asPointResponse({
        ...point,
        indexActual: { ...hour, valor: 92, hora: '2026-10-18T21:00:00Z' },
      }),
    );
    // Refresc de les 23:05:30.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(35 * 60_000 + 30_000);
    });
    await waitFor(() => expect(result.current.currentIndex?.valor).toBe(92));
    expect(result.current.currentLabel).toBe('Índex de visibilitat ara · 23:00');
    // El refresc de les 00:05:30 falla: es conserva l'índex de les 23:00, que ja no és «d'ara».
    get.mockRejectedValue(new Error('offline'));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60 * 60_000);
    });
    await waitFor(() => expect(result.current.staleMessage).toBeDefined());
    expect(result.current.currentIndex?.valor).toBe(92);
    expect(result.current.currentLabel).toMatch(/^Índex de visibilitat del 18 .*23:00$/);
    await unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('en canviar d’hora, l’índex de l’hora anterior deixa de ser «d’ara» abans del refresc', async () => {
  jest.useFakeTimers();
  try {
    // 23:58 a Catalunya, amb l'índex de les 23:00.
    jest.setSystemTime(new Date('2026-10-18T21:58:00Z'));
    get.mockResolvedValue(
      asPointResponse({ ...point, indexActual: { ...hour, hora: '2026-10-18T21:00:00Z' } }),
    );
    const { result, unmount } = await renderVm();
    await waitFor(() => expect(result.current.status).toBe('ok'));
    expect(result.current.currentLabel).toBe('Índex de visibilitat ara · 23:00');
    const calls = get.mock.calls.length;
    // 00:01: el refresc no toca fins a les 00:05:30.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3 * 60_000);
    });
    expect(get).toHaveBeenCalledTimes(calls);
    expect(result.current.currentLabel).toMatch(/^Índex de visibilitat del 18 .*23:00$/);
    await unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('sense hora a l’índex, en diu només que és l’actual', async () => {
  get.mockImplementation(respond({ ...point, indexActual: { ...hour, hora: 'no és una hora' } }));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.currentLabel).toBe('Índex actual de visibilitat');
});

it('calcula el següent refresc després del minut 5 UTC', () => {
  expect(millisecondsUntilNextPointRefresh(Date.parse('2026-10-20T08:05:29Z'))).toBe(1_000);
  expect(millisecondsUntilNextPointRefresh(Date.parse('2026-10-20T08:05:30Z'))).toBe(3_600_000);
});

it('la puntuació del lloc diu la mitjana amb un decimal i quantes valoracions té (HU53)', async () => {
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.rating).toEqual({
    label: '★ 4,3 · 12 valoracions',
    accessibilityLabel: '4,3 de 5 estrelles, 12 valoracions',
  });
});

it('un lloc sense valoracions ho diu', async () => {
  get.mockImplementation(respond({ ...point, valoracio: null }));
  const { result } = await renderVm();
  await waitFor(() => expect(result.current.status).toBe('ok'));
  expect(result.current.rating.label).toBe('Encara sense valoracions');
});
