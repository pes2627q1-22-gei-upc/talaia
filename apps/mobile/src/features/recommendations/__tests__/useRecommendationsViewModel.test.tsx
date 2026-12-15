import type { RecomanacionsResposta } from '@talaia/shared';
import { renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';

import i18n from '@/core/i18n';

import { addDays, nightOf } from '../../explore/exploreModel';
import type { RecommendationParams } from '../recommendationsModel';
import { useRecommendationsViewModel } from '../useRecommendationsViewModel';

let mockParams: RecommendationParams = {};
let mockPathname = '/recomanacions';
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  usePathname: () => mockPathname,
}));
let mockResult: {
  data?: RecomanacionsResposta;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
} = { isPending: true, isError: false, isFetching: true };
jest.mock('../recommendationsRepository', () => ({
  useRecommendationsQuery: () => mockResult,
}));

const search = (overrides: RecommendationParams = {}): RecommendationParams => ({
  objectiu: 'cel_estrellat',
  lat: '41.98',
  lon: '2.82',
  data: nightOf(new Date()),
  desDe: '22',
  finsA: '6',
  tempsMaxim: '45',
  ...overrides,
});

describe('useRecommendationsViewModel', () => {
  beforeEach(async () => {
    mockPathname = '/recomanacions';
    mockResult = { isPending: true, isError: false, isFetching: true };
    await i18n.changeLanguage('ca');
  });

  it('sense cerca a la ruta no hi ha rànquing', async () => {
    mockParams = {};
    const { result } = await renderHook(() => useRecommendationsViewModel());
    expect(result.current).toBeNull();
  });

  it('obre el punt amb la nit i el fenomen de la cerca, des de la fila i el mapa (TG-315)', async () => {
    mockParams = { esdevenimentId: 'leonids-2026', lat: '41.98', lon: '2.82' };
    mockResult = {
      data: {
        objectiu: 'cel_estrellat',
        data: '2027-08-12',
        tempsMaxim: null,
        radiKm: null,
        franja: { desDe: '2027-08-12T20:00:00Z', finsA: '2027-08-13T04:00:00Z' },
        total: 1,
        punts: [
          {
            id: 'montsec',
            nom: 'Montsec',
            municipi: 'Àger',
            lat: 42,
            lon: 1,
            distanciaKm: 10,
            tempsEstimat: 15,
            millorHora: null,
            mitjana: null,
            horesAmbIndex: 0,
          },
        ],
      },
      isPending: false,
      isError: false,
      isFetching: false,
    };
    const { result } = await renderHook(() => useRecommendationsViewModel());
    result.current?.sheet.rows[0]?.onPress();
    result.current?.openPoint('montsec');
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/punt/[id]',
      params: {
        id: 'montsec',
        des: 'resultats',
        data: '2027-08-12',
        esdevenimentId: 'leonids-2026',
      },
    });
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it('la fitxa rep el fenomen de l’índex del rànquing: la posta o l’eclipsi d’un esdeveniment (TG-341)', async () => {
    mockParams = search({ objectiu: 'posta_sol' });
    const { result } = await renderHook(() => useRecommendationsViewModel());
    result.current?.openPoint('montsec');
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/punt/[id]',
      params: { id: 'montsec', des: 'resultats', data: nightOf(new Date()), objectiu: 'posta_sol' },
    });

    mockParams = { esdevenimentId: 'eclipsi-2027', lat: '41.98', lon: '2.82' };
    mockResult = {
      data: {
        objectiu: 'eclipsi',
        data: '2027-08-01',
        tempsMaxim: null,
        radiKm: null,
        franja: { desDe: '2027-08-02T07:00:00Z', finsA: '2027-08-02T11:00:00Z' },
        total: 0,
        punts: [],
      },
      isPending: false,
      isError: false,
      isFetching: false,
    };
    const { result: event } = await renderHook(() => useRecommendationsViewModel());
    event.current?.openPoint('montsec');
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/punt/[id]',
      params: {
        id: 'montsec',
        des: 'resultats',
        data: '2027-08-01',
        esdevenimentId: 'eclipsi-2027',
        objectiu: 'eclipsi',
      },
    });
  });

  it('en obrir un punt des del rànquing del mapa conserva l’origen', async () => {
    mockPathname = '/mapa/recomanacions';
    mockParams = search();
    const { result } = await renderHook(() => useRecommendationsViewModel());
    result.current?.openPoint('montsec');
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/punt/[id]',
      params: { id: 'montsec', des: 'resultats', data: nightOf(new Date()) },
    });
  });

  it('demà, i sense nom de lloc', async () => {
    mockParams = search({ data: addDays(nightOf(new Date()), 1) });
    const { result } = await renderHook(() => useRecommendationsViewModel());
    expect(result.current?.header).toMatchObject({
      title: 'Cel estrellat, demà a la nit',
      subtitle: "Des d'on ets, fins a 45 min",
    });
    expect(result.current?.sheet).toMatchObject({
      title: 'Millors punts per a demà a la nit',
      state: 'loading',
    });
  });

  describe('«On veure-la» d’una constel·lació (TG-213)', () => {
    const orio = (overrides: RecommendationParams = {}) =>
      search({ objectiu: 'constellacions', constellacio: 'Ori', ...overrides });
    const resposta = (avis?: RecomanacionsResposta['avis']): RecomanacionsResposta => ({
      objectiu: 'constellacions',
      data: nightOf(new Date()),
      tempsMaxim: 45,
      radiKm: 45,
      franja: { desDe: '2026-12-12T21:00:00Z', finsA: '2026-12-13T05:00:00Z' },
      total: 2,
      constellacio: { codi: 'Ori', nomLlati: 'Orion' },
      ...(avis ? { avis } : {}),
      punts: ['montsec', 'prades'].map((id) => ({
        id,
        nom: id,
        municipi: 'Àger',
        lat: 42,
        lon: 1,
        distanciaKm: 10,
        tempsEstimat: 15,
        millorHora: {
          hora: '2026-12-12T23:00:00Z',
          valor: avis ? 0 : 80,
          franja: avis ? ('tap' as const) : ('ras' as const),
          factors: { nuvols: 1, sol: avis ? 0 : 1, foscor: 1, lluna: 1, alcada: avis ? 0 : 1 },
          foscorEstimada: false,
        },
        mitjana: null,
        horesAmbIndex: 1,
      })),
    });

    it('la fitxa no rep l’objectiu: l’índex de la fila depèn de l’alçada de la constel·lació (TG-341)', async () => {
      mockParams = orio();
      mockResult = { data: resposta(), isPending: false, isError: false, isFetching: false };
      const { result } = await renderHook(() => useRecommendationsViewModel());
      result.current?.openPoint('montsec');
      expect(router.push).toHaveBeenLastCalledWith({
        pathname: '/punt/[id]',
        params: { id: 'montsec', des: 'resultats', data: nightOf(new Date()) },
      });
    });

    it('la capçalera diu el nom de la constel·lació que porta la fitxa', async () => {
      mockParams = orio({ constellationName: 'Orió' });
      const { result } = await renderHook(() => useRecommendationsViewModel());
      expect(result.current?.header.title).toBe('Orió, aquesta nit');
    });

    it('sense el nom a la ruta, el llatí de l’API', async () => {
      mockParams = orio();
      mockResult = { data: resposta(), isPending: false, isError: false, isFetching: false };
      const { result } = await renderHook(() => useRecommendationsViewModel());
      expect(result.current?.header.title).toBe('Orion, aquesta nit');
      expect(result.current?.sheet.notice).toBeNull();
      expect(result.current?.sheet.rows[0]?.highlighted).toBe(true);
    });

    it.each([
      ['ca', "Orió no s'aixeca"],
      ['es', 'Orió no sube'],
      ['en', "Orió doesn't rise"],
    ])('si no s’aixeca prou de nit, ho avisa i no en destaca cap (%s)', async (language, start) => {
      await i18n.changeLanguage(language);
      mockParams = orio({ constellationName: 'Orió' });
      mockResult = {
        data: resposta('constellacio_no_visible'),
        isPending: false,
        isError: false,
        isFetching: false,
      };
      const { result } = await renderHook(() => useRecommendationsViewModel());
      expect(result.current?.sheet.notice?.startsWith(start)).toBe(true);
      expect(result.current?.sheet.rows.map((row) => row.highlighted)).toEqual([false, false]);
    });
  });

  it('una altra nit, amb el dia de la setmana i el mes', async () => {
    jest.useFakeTimers({
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    jest.setSystemTime(new Date('2026-12-10T12:00:00Z'));
    try {
      mockParams = search({ data: '2026-12-13', tempsMaxim: '120', lloc: 'Vic' });
      const { result } = await renderHook(() => useRecommendationsViewModel());
      expect(result.current?.header).toMatchObject({
        title: 'Cel estrellat, dg. 13 des.',
        subtitle: 'Des de Vic, fins a 2 h',
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ['ca', 'Igualada', "Des d'Igualada · sense límit de distància"],
    ['ca', 'Àger', "Des d'Àger · sense límit de distància"],
    ['ca', 'Vic', 'Des de Vic · sense límit de distància'],
    ['es', 'Igualada', 'Desde Igualada · sin límite de distancia'],
    ['en', 'Igualada', 'From Igualada · no distance limit'],
  ])('origen sense límit en %s: %s', async (language, lloc, subtitle) => {
    await i18n.changeLanguage(language);
    mockParams = { esdevenimentId: 'leonids-2026', lat: '41.98', lon: '2.82', lloc };
    const { result } = await renderHook(() => useRecommendationsViewModel());
    expect(result.current?.header.subtitle).toBe(subtitle);
  });

  describe('«A prop meu» (HU02)', () => {
    const resolta = (overrides: Partial<RecomanacionsResposta> = {}): RecomanacionsResposta => ({
      objectiu: 'cel_estrellat',
      data: nightOf(new Date()),
      tempsMaxim: 60,
      radiKm: 46.2,
      franja: { desDe: '2026-11-12T20:00:00Z', finsA: '2026-11-13T11:00:00Z' },
      total: 0,
      punts: [],
      ...overrides,
    });

    it('mentre l’API tria la nit i la distància, diu d’on surt i que busca', async () => {
      mockParams = { aprop: 'aqui', lat: '41.98', lon: '2.82' };
      const { result } = await renderHook(() => useRecommendationsViewModel());
      expect(result.current?.header).toMatchObject({
        title: 'A prop meu',
        subtitle: "Des d'on ets",
      });
      expect(result.current?.sheet).toMatchObject({
        title: 'Millors punts a prop',
        state: 'loading',
      });
      mockParams = { aprop: 'aqui', lat: '41.98', lon: '2.82', lloc: 'Girona' };
      const { result: named } = await renderHook(() => useRecommendationsViewModel());
      expect(named.current?.header.subtitle).toBe('Des de Girona');
      mockParams = { aprop: 'aqui', lat: '41.58', lon: '1.62', lloc: 'Igualada' };
      const { result: vowel } = await renderHook(() => useRecommendationsViewModel());
      expect(vowel.current?.header.subtitle).toBe("Des d'Igualada");
      mockParams = { aprop: 'triat', lat: '41.98', lon: '2.82' };
      const { result: picked } = await renderHook(() => useRecommendationsViewModel());
      expect(picked.current?.header.subtitle).toBe('Des del punt triat');
    });

    it('amb la resposta, ensenya la nit i la distància que ha fet servir l’API', async () => {
      mockResult = { data: resolta(), isPending: false, isError: false, isFetching: false };
      mockParams = { aprop: 'aqui', lat: '41.98', lon: '2.82' };
      const { result } = await renderHook(() => useRecommendationsViewModel());
      expect(result.current?.header).toMatchObject({
        title: 'A prop meu, aquesta nit',
        subtitle: "Des d'on ets, fins a 1 h",
      });
      expect(result.current?.sheet).toMatchObject({
        title: 'Millors punts per a aquesta nit',
        state: 'empty',
        emptyTitle: "No hi ha cap punt a menys d'1 h",
        emptyHint: 'Per anar més lluny, tria la distància a «Què vols veure?».',
      });
      mockResult = {
        data: resolta({ data: addDays(nightOf(new Date()), 1), tempsMaxim: 90 }),
        isPending: false,
        isError: false,
        isFetching: false,
      };
      mockParams = { aprop: 'triat', lat: '41.98', lon: '2.82' };
      const { result: picked } = await renderHook(() => useRecommendationsViewModel());
      expect(picked.current?.header).toMatchObject({
        title: 'A prop meu, demà a la nit',
        subtitle: 'Des del punt triat, fins a 1 h 30 min',
      });
    });

    it('en castellà i en anglès', async () => {
      mockResult = { data: resolta(), isPending: false, isError: false, isFetching: false };
      mockParams = { aprop: 'triat', lat: '41.98', lon: '2.82' };
      await i18n.changeLanguage('es');
      const { result: es } = await renderHook(() => useRecommendationsViewModel());
      expect(es.current?.header).toMatchObject({
        title: 'Cerca de mí, esta noche',
        subtitle: 'Desde el punto elegido, hasta 1 h',
      });
      await i18n.changeLanguage('en');
      const { result: en } = await renderHook(() => useRecommendationsViewModel());
      expect(en.current?.header).toMatchObject({
        title: 'Near me, tonight',
        subtitle: 'From the chosen spot, up to 1 h',
      });
    });
  });
});
