import { OBJECTIUS_INDEX, type ObjectiuObservacio, type PrevisioMeteoHora } from '@talaia/shared';

import { efemeridesHora, nitAstronomica, posicioSol } from '../astronomia';
import { calculaIndex } from '../formula';
import { GRAUS_PERFIL } from '../horitzo';
import {
  FORMULA_OBJECTIUS,
  OBJECTIUS,
  activitatPluja,
  calculaIndexObjectiu,
  eclipsiAlLloc,
  posicioJ2000,
  type EntradaIndexObjectiu,
} from '../objectius';

/** Observatori del Montsec (Àger), SQM 21,6: el lloc de referència dels tests d'astronomia. */
const MONTSEC = { lat: 42.0244, lon: 0.7364, altitud: 1570 };
const SQM_FOSC = 21.6;

const pla = (alcada: number): number[] => Array.from({ length: GRAUS_PERFIL }, () => alcada);
const horaEnPunt = (iso: string): string =>
  new Date(Math.floor(Date.parse(iso) / 3_600_000) * 3_600_000).toISOString();

const ras = (hora: string, canvis: Partial<PrevisioMeteoHora> = {}): PrevisioMeteoHora => ({
  hora,
  nuvolsTotal: 0,
  nuvolsBaixos: 0,
  nuvolsMitjans: 0,
  nuvolsAlts: 0,
  humitat: 60,
  visibilitat: 30_000,
  temperatura: 8,
  puntRosada: 2,
  precipitacio: 0,
  probabilitatPrecipitacio: 0,
  ventVelocitat: 5,
  ventRafegues: 10,
  ventDireccio: 0,
  ...canvis,
});

/** L'entrada d'una hora real al Montsec, amb el cel ras si no es diu el contrari. */
const entrada = (
  hora: string,
  canvis: Partial<Omit<EntradaIndexObjectiu, 'meteo'>> & {
    meteo?: Partial<PrevisioMeteoHora>;
  } = {},
): EntradaIndexObjectiu => {
  const { meteo, ...resta } = canvis;
  const lloc = resta.lloc ?? MONTSEC;
  return {
    lloc,
    meteo: ras(hora, meteo),
    efemerides: efemeridesHora(lloc, hora),
    sqm: SQM_FOSC,
    ...resta,
  };
};

const index = (objectiu: ObjectiuObservacio, e: EntradaIndexObjectiu) =>
  calculaIndexObjectiu(objectiu, e);

/** Gemínides 2026, com al calendari (`geminids-2026`): màxim el 14/12 a les 14:00 UTC, ZHR 150. */
const GEMINIDES = {
  inici: '2026-12-04T00:00:00Z',
  fi: '2026-12-20T23:59:59Z',
  maxim: '2026-12-14T14:00:00Z',
  zhr: 150,
  radiant: { ra: 112, dec: 33 },
};
const DIA_MS = 86_400_000;

describe('calculaIndexObjectiu', () => {
  it('OBJECTIUS té els mateixos objectius que OBJECTIUS_INDEX de @talaia/shared, en el mateix ordre (TG-273)', () => {
    // La validació de `/punts?objectiu=`, `/recomanacions` i `/alertes` fa servir la de shared, i
    // el worker calcula aquesta: si en falta un, el mapa demanaria un objectiu sense files.
    expect([...OBJECTIUS]).toEqual([...OBJECTIUS_INDEX]);
  });

  it('té un càlcul per a cada objectiu i el retorna amb el seu nom', () => {
    const hora = '2026-12-09T22:00:00.000Z';
    for (const objectiu of OBJECTIUS) {
      expect(index(objectiu, entrada(hora)).objectiu).toBe(objectiu);
    }
  });

  it('rebutja la previsió i les efemèrides de dues hores diferents', () => {
    const e = entrada('2026-12-09T22:00:00.000Z');
    expect(() => index('cel_estrellat', { ...e, meteo: ras('2026-12-09T23:00:00.000Z') })).toThrow(
      RangeError,
    );
  });

  describe('cel estrellat', () => {
    it('és exactament la v2, hora a hora, amb Lluna, núvols i humitat', () => {
      for (let h = 17; h < 30; h++) {
        const hora = new Date(Date.UTC(2026, 10, 30, h)).toISOString();
        const e = entrada(hora, {
          meteo: { nuvolsMitjans: (h * 7) % 60, humitat: 80 + (h % 20) },
          horitzo: pla(5),
          biaixHumitat: 3,
        });
        const v2 = calculaIndex(e);
        const objectiu = index('cel_estrellat', e);
        expect(objectiu.valor).toBe(v2.valor);
        expect(objectiu.franja).toBe(v2.franja);
        expect(objectiu.factors.humitat).toBe(v2.factors.humitat);
      }
    });
  });

  describe('constel·lacions', () => {
    it('des de ciutat i sense Lluna, millor que el cel estrellat (les brillants es veuen)', () => {
      // 09/12/2026: Lluna nova; SQM 17,5 = cel de ciutat (F = 0).
      const e = entrada('2026-12-09T22:00:00.000Z', { sqm: 17.5 });
      expect(index('cel_estrellat', e).valor).toBe(40);
      expect(index('constellacions', e).valor).toBe(70);
    });

    it('de dia, 0', () => {
      expect(index('constellacions', entrada('2026-12-09T12:00:00.000Z')).valor).toBe(0);
    });
  });

  describe('Via Làctia', () => {
    it("a l'estiu, Lluna nova i cel fosc amb el centre galàctic amunt: 100", () => {
      // 12/08/2026, Lluna nova; a les 21:00 UTC el centre galàctic és al sud, a uns 18°.
      const i = index('via_lactia', entrada('2026-08-12T21:00:00.000Z'));
      expect(i.factors.centreGalactic).toBe(1);
      expect(i.valor).toBe(100);
    });

    it("a l'hivern, sense el centre galàctic, la meitat", () => {
      const i = index('via_lactia', entrada('2026-12-09T22:00:00.000Z'));
      expect(i.factors.centreGalactic).toBe(FORMULA_OBJECTIUS.viaLactia.senseCentre);
      expect(i.valor).toBe(50);
    });

    it('una carena al sud que tapa el centre galàctic també el treu', () => {
      const e = entrada('2026-08-12T21:00:00.000Z', { horitzo: pla(25) });
      expect(index('via_lactia', e).factors.centreGalactic).toBe(0.5);
    });

    it('la Lluna gairebé plena alta l’esborra, encara que el cel estrellat sigui «jus»', () => {
      // 24/11/2026, Lluna plena, alta a mitja nit.
      const e = entrada('2026-11-24T23:00:00.000Z');
      expect(e.efemerides.lluna.alcada).toBeGreaterThan(10);
      expect(index('via_lactia', e).valor).toBeLessThan(5);
      expect(index('cel_estrellat', e).valor).toBeGreaterThanOrEqual(60);
    });

    it('un cel de ciutat o la foscor estimada li resten molt més que al cel estrellat', () => {
      const hora = '2026-08-12T21:00:00.000Z';
      expect(index('via_lactia', entrada(hora, { sqm: 19.5 })).valor).toBe(0);
      const estimada = index('via_lactia', entrada(hora, { sqm: null }));
      expect(estimada.valor).toBe(20);
      expect(estimada.foscorEstimada).toBe(true);
    });

    it('en el crepuscle astronòmic, la meitat; en el nàutic, 0', () => {
      const nit = nitAstronomica(MONTSEC, '2026-08-12');
      const enMig = (a: string | null, b: string | null) =>
        new Date((Date.parse(a ?? '') + Date.parse(b ?? '')) / 2).toISOString();
      const astronomic = enMig(nit.fiCrepuscleNautic, nit.fiCrepuscleAstronomic);
      const nautic = enMig(nit.fiCrepuscleCivil, nit.fiCrepuscleNautic);
      expect(index('via_lactia', entrada(astronomic)).factors.sol).toBe(0.5);
      expect(index('via_lactia', entrada(nautic)).valor).toBe(0);
    });
  });

  describe("pluja d'estels", () => {
    it('sense cap pluja activa, 0', () => {
      expect(index('pluja_estels', entrada('2026-12-14T01:00:00.000Z')).valor).toBe(0);
    });

    it('les Gemínides a la nit del màxim, amb el radiant alt: gairebé tot', () => {
      const e = entrada('2026-12-14T01:00:00.000Z', { pluges: [GEMINIDES] });
      const alcada = posicioJ2000(MONTSEC, e.efemerides.hora, GEMINIDES.radiant).alcada;
      expect(alcada).toBeGreaterThan(70);
      const i = index('pluja_estels', e);
      expect(i.factors.radiant).toBeCloseTo(Math.sin((alcada * Math.PI) / 180), 2);
      expect(i.valor).toBeGreaterThan(90);
    });

    it('amb el radiant baix, la taxa (i l’índex) baixa amb el sinus de l’alçada', () => {
      const alt = index(
        'pluja_estels',
        entrada('2026-12-14T01:00:00.000Z', { pluges: [GEMINIDES] }),
      );
      const baix = index(
        'pluja_estels',
        entrada('2026-12-13T19:00:00.000Z', { pluges: [GEMINIDES] }),
      );
      expect(baix.factors.radiant ?? 1).toBeLessThan(0.5);
      expect(baix.valor).toBeLessThan(alt.valor);
    });

    it('lluny del màxim, gairebé res encara que la pluja sigui activa i el radiant alt', () => {
      // Abans, el 05/12 i el 08/12 donaven el mateix que la nit del màxim (98).
      const maxim = index(
        'pluja_estels',
        entrada('2026-12-14T01:00:00.000Z', { pluges: [GEMINIDES] }),
      );
      const dia5 = index(
        'pluja_estels',
        entrada('2026-12-05T01:00:00.000Z', { pluges: [GEMINIDES] }),
      );
      const dia8 = index(
        'pluja_estels',
        entrada('2026-12-08T01:00:00.000Z', { pluges: [GEMINIDES] }),
      );
      expect(dia5.factors.radiant).toBeGreaterThan(0.9);
      expect(dia5.valor).toBeLessThan(5);
      expect(dia8.valor).toBeLessThan(20);
      expect(maxim.valor).toBeGreaterThan(90);
      expect(maxim.factors.activitat).toBeGreaterThan(0.95);
    });

    it('creix nit a nit fins al màxim i baixa després', () => {
      // El màxim és el 14/12 a les 14:00 UTC, entre dues nits: la del 13 al 14 i la del 14 al 15
      // són totes dues «la nit del màxim», com diu el consell del calendari.
      const valor = (dia: string) =>
        index('pluja_estels', entrada(`2026-12-${dia}T01:00:00.000Z`, { pluges: [GEMINIDES] }))
          .valor;
      const [d11, d12, d14, d15, d16, d17] = ['11', '12', '14', '15', '16', '17'].map(valor);
      expect(d11).toBeLessThan(d12 ?? 0);
      expect(d12).toBeLessThan(d14 ?? 0);
      expect(d15).toBeGreaterThan(90);
      expect(d16).toBeLessThan(d15 ?? 0);
      expect(d17).toBeLessThan(d16 ?? 0);
    });

    it('una pluja menor (ZHR 5) al seu màxim, amb el radiant alt, no passa de 5', () => {
      const menor = { ...GEMINIDES, zhr: 5, maxim: '2026-12-14T01:00:00Z' };
      const i = index('pluja_estels', entrada('2026-12-14T01:00:00.000Z', { pluges: [menor] }));
      expect(i.factors.zhr).toBe(0.05);
      expect(i.valor).toBeLessThanOrEqual(5);
    });

    it('amb dues pluges actives, compta la de la taxa més alta', () => {
      const menor = { ...GEMINIDES, zhr: 10, maxim: '2026-12-14T01:00:00Z' };
      const e = entrada('2026-12-14T01:00:00.000Z', { pluges: [menor, GEMINIDES] });
      const nomesGemínides = entrada('2026-12-14T01:00:00.000Z', { pluges: [GEMINIDES] });
      expect(index('pluja_estels', e)).toEqual(index('pluja_estels', nomesGemínides));
    });

    it("l'activitat és 1 la nit del màxim i es divideix per 2 cada dia més", () => {
      const maxim = Date.parse(GEMINIDES.maxim);
      expect(activitatPluja(GEMINIDES, maxim)).toBe(1);
      expect(activitatPluja(GEMINIDES, maxim - 0.5 * DIA_MS)).toBe(1);
      expect(activitatPluja(GEMINIDES, maxim + 1.5 * DIA_MS)).toBeCloseTo(0.5, 2);
      expect(activitatPluja(GEMINIDES, maxim - 2.5 * DIA_MS)).toBeCloseTo(0.25, 2);
    });

    it('fora de les dates de la pluja, 0', () => {
      const e = entrada('2026-12-21T01:00:00.000Z', { pluges: [GEMINIDES] });
      expect(index('pluja_estels', e).valor).toBe(0);
    });

    it('un radiant que no surt mai a Catalunya, 0', () => {
      const austral = { ...GEMINIDES, radiant: { ra: 112, dec: -80 } };
      const e = entrada('2026-12-14T01:00:00.000Z', { pluges: [austral] });
      expect(index('pluja_estels', e).valor).toBe(0);
    });
  });

  describe('eclipsi', () => {
    // Eclipsi solar del 12/08/2026: a Catalunya, gairebé total i amb el Sol baix a ponent.
    const SOLAR = {
      tipus: 'solar' as const,
      inici: '2026-08-12T17:30:00Z',
      fi: '2026-08-12T19:30:00Z',
      obscuracio: 0.92,
    };

    it("sense cap eclipsi a l'hora, 0", () => {
      expect(index('eclipsi', entrada('2026-08-12T18:00:00.000Z')).valor).toBe(0);
    });

    it("solar: l'obscuració, si el Sol és sobre l'horitzó", () => {
      const e = entrada('2026-08-12T18:00:00.000Z', { eclipsis: [SOLAR] });
      expect(posicioSol(MONTSEC, e.efemerides.hora).alcada).toBeGreaterThan(0);
      expect(index('eclipsi', e).valor).toBe(92);
    });

    it('solar: una carena que tapa el Sol tota l’hora el deixa a 0', () => {
      const e = entrada('2026-08-12T18:00:00.000Z', { eclipsis: [SOLAR], horitzo: pla(40) });
      expect(index('eclipsi', e).valor).toBe(0);
    });

    it('lunar: 100 amb la Lluna amunt i el cel ras; 0 si no ha sortit', () => {
      const lunar = {
        tipus: 'lunar' as const,
        inici: '2026-11-24T22:00:00Z',
        fi: '2026-11-25T01:00:00Z',
      };
      expect(
        index('eclipsi', entrada('2026-11-24T23:00:00.000Z', { eclipsis: [lunar] })).valor,
      ).toBe(100);
      const deDia = { ...lunar, inici: '2026-11-24T10:00:00Z', fi: '2026-11-24T11:00:00Z' };
      expect(
        index('eclipsi', entrada('2026-11-24T10:00:00.000Z', { eclipsis: [deDia] })).valor,
      ).toBe(0);
    });

    it('els núvols el tapen', () => {
      const e = entrada('2026-08-12T18:00:00.000Z', {
        eclipsis: [SOLAR],
        meteo: { nuvolsBaixos: 100, nuvolsTotal: 100 },
      });
      expect(index('eclipsi', e).valor).toBe(0);
    });
  });

  describe('posta i sortida de sol', () => {
    const nit = nitAstronomica(MONTSEC, '2026-11-30');
    const horaPosta = horaEnPunt(nit.postaSol);
    const horaSortida = horaEnPunt(nit.sortidaSol);

    it("la posta només puntua l'hora que conté la posta, i la sortida, la de la sortida", () => {
      expect(index('posta_sol', entrada(horaPosta)).valor).toBe(100);
      const despres = new Date(Date.parse(horaPosta) + 3_600_000).toISOString();
      const abans = new Date(Date.parse(horaPosta) - 3_600_000).toISOString();
      expect(index('posta_sol', entrada(despres)).valor).toBe(0);
      expect(index('posta_sol', entrada(abans)).valor).toBe(0);
      expect(index('sortida_sol', entrada(horaPosta)).valor).toBe(0);
      expect(index('sortida_sol', entrada(horaSortida)).valor).toBe(100);
      expect(index('posta_sol', entrada(horaSortida)).valor).toBe(0);
    });

    it('amb una carena de 10° el Sol es pon abans i la posta val la meitat', () => {
      const perfil = pla(10);
      const hores = Array.from({ length: 4 }, (_, i) =>
        new Date(Date.parse(horaPosta) - i * 3_600_000).toISOString(),
      );
      const puntuades = hores
        .map((h) => index('posta_sol', entrada(h, { horitzo: perfil })))
        .filter((i) => i.valor > 0);
      expect(puntuades).toHaveLength(1);
      expect(puntuades[0]?.valor).toBe(50);
      expect(puntuades[0]?.hora).not.toBe(horaPosta);
    });

    it('només resten els núvols baixos; els alts no, i la pluja ho anul·la', () => {
      expect(index('posta_sol', entrada(horaPosta, { meteo: { nuvolsAlts: 100 } })).valor).toBe(
        100,
      );
      expect(index('posta_sol', entrada(horaPosta, { meteo: { nuvolsBaixos: 60 } })).valor).toBe(
        40,
      );
      expect(index('posta_sol', entrada(horaPosta, { meteo: { precipitacio: 2 } })).valor).toBe(0);
    });

    it('una carena alta al sud que tapa el Sol al migdia no és cap posta ni cap sortida', () => {
      // Rasos de Peguera: el 20/12 el Sol no passa dels 25° i una carena de 31° entre el SE i el
      // SO l'amaga i el destapa cap a les 12 UTC. Sense el límit de 15°, la posta donava 50.
      const rasos = { lat: 42.1303, lon: 1.7486, altitud: 2000 };
      const perfil = pla(0).map((v, az) => (az >= 150 && az <= 210 ? 31 : v));
      for (let h = 9; h <= 15; h++) {
        const hora = `2026-12-20T${String(h).padStart(2, '0')}:00:00.000Z`;
        const e = entrada(hora, { lloc: rasos, horitzo: perfil });
        expect(index('posta_sol', e).valor).toBe(0);
        expect(index('sortida_sol', e).valor).toBe(0);
      }
      // I la posta de veritat, a ponent amb l'horitzó pla, hi continua.
      const posta = horaEnPunt(nitAstronomica(rasos, '2026-12-20').postaSol);
      expect(index('posta_sol', entrada(posta, { lloc: rasos, horitzo: perfil })).valor).toBe(100);
    });

    it('la humitat no hi resta', () => {
      const i = index('posta_sol', entrada(horaPosta, { meteo: { humitat: 100 } }));
      expect(i.factors.humitat).toBe(1);
      expect(i.valor).toBe(100);
    });
  });

  describe('casos de la revisió (#204)', () => {
    it('el Sol que puja i s’amaga darrere una carena no és una posta', () => {
      // Montsec, 01/12/2026 a les 08:00 UTC: el Sol surt i, en girar cap al sud, passa darrere un
      // pic de 14° entre els azimuts 133° i 160°.
      const perfil = Array.from({ length: GRAUS_PERFIL }, (_, az) =>
        az >= 133 && az <= 160 ? 14 : 0,
      );
      const e = entrada('2026-12-01T08:00:00.000Z', { horitzo: perfil });
      expect(index('posta_sol', e).valor).toBe(0);
    });

    it('una pluja amb un màxim invàlid no compta, sense NaN', () => {
      expect(activitatPluja({ maxim: 'no és una data' }, Date.parse('2026-12-14T01:00:00Z'))).toBe(
        0,
      );
      const e = entrada('2026-12-14T01:00:00.000Z', {
        pluges: [{ ...GEMINIDES, maxim: 'no és una data' }],
      });
      const i = index('pluja_estels', e);
      expect(i.valor).toBe(0);
      expect(Number.isNaN(i.factors.qualitat)).toBe(false);
    });

    it("l'obscuració d'un eclipsi es retalla a 1", () => {
      const e = entrada('2026-08-12T18:00:00.000Z', {
        eclipsis: [
          {
            tipus: 'solar',
            inici: '2026-08-12T17:30:00Z',
            fi: '2026-08-12T19:30:00Z',
            obscuracio: 1.4,
          },
        ],
      });
      const i = index('eclipsi', e);
      expect(i.factors.qualitat).toBe(1);
      expect(i.factors.obscuracio).toBe(1);
    });
  });

  describe('eclipsi solar vist des del lloc (#222)', () => {
    // Eclipsi solar total del 02/08/2027: contactes globals de les 07:30 a les 12:43 UTC.
    const GLOBAL = {
      tipus: 'solar' as const,
      inici: '2027-08-02T07:30:00Z',
      fi: '2027-08-02T12:43:00Z',
    };

    it('passa als contactes i a l’obscuració del lloc: al Montsec, parcial al 79 %', () => {
      const local = eclipsiAlLloc(MONTSEC, GLOBAL);
      expect(local?.tipus).toBe('solar');
      expect(local?.obscuracio).toBeGreaterThan(0.75);
      expect(local?.obscuracio).toBeLessThan(0.83);
      // La fase parcial al Montsec va de les 07:50 a les 10:08 UTC, molt més curta que la global.
      expect(local?.inici.slice(0, 16)).toBe('2027-08-02T07:50');
      expect(local?.fi.slice(0, 16)).toBe('2027-08-02T10:08');
    });

    it("l'índex de l'eclipsi fa servir l'obscuració local i només les hores de la fase parcial", () => {
      const local = eclipsiAlLloc(MONTSEC, GLOBAL);
      if (!local) throw new Error('falta l’eclipsi local');
      const durant = index('eclipsi', entrada('2027-08-02T09:00:00.000Z', { eclipsis: [local] }));
      expect(durant.valor).toBe(Math.round((local.obscuracio ?? 0) * 100));
      // Amb els contactes globals, les 11:00 UTC també comptarien; al Montsec ja s'ha acabat.
      const despres = index('eclipsi', entrada('2027-08-02T11:00:00.000Z', { eclipsis: [local] }));
      expect(despres.valor).toBe(0);
    });

    it('si el màxim local no cau dins dels contactes globals, des d’aquí no es veu', () => {
      expect(
        eclipsiAlLloc(MONTSEC, {
          ...GLOBAL,
          inici: '2026-03-01T00:00:00Z',
          fi: '2026-03-01T06:00:00Z',
        }),
      ).toBeNull();
    });

    it('un eclipsi lunar es torna tal qual', () => {
      const lunar = {
        tipus: 'lunar' as const,
        inici: '2026-08-28T02:00:00Z',
        fi: '2026-08-28T06:00:00Z',
      };
      expect(eclipsiAlLloc(MONTSEC, lunar)).toBe(lunar);
    });
  });
});
