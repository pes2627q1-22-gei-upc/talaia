import type { ObjectiuObservacio, PrevisioMeteoHora } from '@talaia/shared';

import { efemeridesHora, nitAstronomica, posicioSol } from '../astronomia';
import { calculaIndex } from '../formula';
import { GRAUS_PERFIL } from '../horitzo';
import {
  FORMULA_OBJECTIUS,
  OBJECTIUS,
  calculaIndexObjectiu,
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

/** Geminides: radiant (RA 112°, Dec +33°), activa del 4 al 17 de desembre, màxim el 14. */
const GEMINIDES = {
  inici: '2026-12-04T00:00:00Z',
  fi: '2026-12-17T23:59:59Z',
  radiant: { ra: 112, dec: 33 },
};

describe('calculaIndexObjectiu', () => {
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

    it('les Geminides a la nit del màxim, amb el radiant alt: gairebé tot', () => {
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

    it('fora de les dates de la pluja, 0', () => {
      const e = entrada('2026-12-20T01:00:00.000Z', { pluges: [GEMINIDES] });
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

    it('la humitat no hi resta', () => {
      const i = index('posta_sol', entrada(horaPosta, { meteo: { humitat: 100 } }));
      expect(i.factors.humitat).toBe(1);
      expect(i.valor).toBe(100);
    });
  });
});
