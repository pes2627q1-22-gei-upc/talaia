import {
  HorizonFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_EQJ_HOR,
  Vector,
} from 'astronomy-engine';

import { nitAstronomica } from '../astronomia';
import { CENTRES_CONSTELLACIONS } from '../centresConstellacions';
import {
  ALCADA_MINIMA_VISIBLE,
  ALCADA_PLENA_RECOMANACIO,
  centreConstellacio,
  factorAlcadaConstellacio,
  centresConstellacions,
  constellacionsVisibles,
  tramsPerSobre,
  type CentreConstellacio,
} from '../constellacions';

/** Observatori del Montsec (Àger): el mateix lloc de referència que els tests d'astronomia. */
const MONTSEC = { lat: 42.0244, lon: 0.7364, altitud: 1570 };

const perCodi = new Map(CENTRES_CONSTELLACIONS.map((c) => [c.codi, c]));
const centre = (codi: string): CentreConstellacio => {
  const c = perCodi.get(codi);
  if (!c) throw new Error(`No hi ha ${codi}`);
  return c;
};

/** Distància angular entre dos centres, en graus. */
function separacio(a: CentreConstellacio, b: CentreConstellacio): number {
  const rad = Math.PI / 180;
  const [ra1, ra2] = [a.ra * 15 * rad, b.ra * 15 * rad];
  const [d1, d2] = [a.dec * rad, b.dec * rad];
  const cos = Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(ra1 - ra2);
  return Math.acos(Math.min(1, cos)) / rad;
}

/** Alçada geomètrica del centre d'una constel·lació en un instant, calculada pel test. */
function alcadaDe({ ra, dec }: CentreConstellacio, iso: string): number {
  const rad = Math.PI / 180;
  const temps = MakeTime(new Date(iso));
  const vector = new Vector(
    Math.cos(dec * rad) * Math.cos(ra * 15 * rad),
    Math.cos(dec * rad) * Math.sin(ra * 15 * rad),
    Math.sin(dec * rad),
    temps,
  );
  const observer = new Observer(MONTSEC.lat, MONTSEC.lon, MONTSEC.altitud);
  return HorizonFromVector(RotateVector(Rotation_EQJ_HOR(temps, observer), vector), '').lat;
}

describe('centres de les constel·lacions', () => {
  it('hi ha les 88 de la IAU, cadascuna una sola vegada', () => {
    expect(CENTRES_CONSTELLACIONS).toHaveLength(88);
    expect(perCodi.size).toBe(88);
  });

  it('les àrees sumen tot el cel i coincideixen amb les oficials de la IAU (±0,5 %)', () => {
    const total = CENTRES_CONSTELLACIONS.reduce((suma, c) => suma + c.area, 0);
    expect(total).toBeGreaterThan(41_200);
    expect(total).toBeLessThan(41_300);
    // Àrees oficials (graus quadrats): la més gran, la més petita i dues de conegudes.
    for (const [codi, area] of [
      ['Hya', 1303],
      ['Cru', 68],
      ['UMa', 1280],
      ['Ori', 594],
    ] as const) {
      expect(Math.abs(centre(codi).area - area) / area).toBeLessThan(0.005);
    }
  });

  it('els centres coneguts són on toquen', () => {
    // Orió, entre el cinturó (5,6 h, −1°) i les espatlles; l'Óssa Petita, a prop del pol.
    expect(centre('Ori').ra).toBeCloseTo(5.6, 1);
    expect(centre('Ori').dec).toBeCloseTo(5, 0);
    expect(centre('UMi').dec).toBeGreaterThan(75);
    expect(centre('Oct').decMin).toBeLessThan(-89);
    expect(centre('Cru').decMax).toBeLessThan(-55);
  });

  it('fa servir els noms oficials de la IAU, també on Astronomy Engine s’equivoca', () => {
    expect(centre('Ant').nomLlati).toBe('Antlia');
    expect(centre('Cam').nomLlati).toBe('Camelopardalis');
    expect(centre('PsA').nomLlati).toBe('Piscis Austrinus');
    expect(centre('Boo').nomLlati).toBe('Boötes');
  });

  it('el fitxer generat coincideix amb un càlcul de menys resolució', () => {
    const recalculats = centresConstellacions(20_000);
    expect(recalculats.map((c) => c.codi)).toEqual(CENTRES_CONSTELLACIONS.map((c) => c.codi));
    for (const c of recalculats) {
      expect(separacio(c, centre(c.codi))).toBeLessThan(1);
    }
  });

  it('rebutja massa poques mostres', () => {
    expect(() => centresConstellacions(10)).toThrow(RangeError);
    expect(() => centresConstellacions(1500.5)).toThrow(RangeError);
  });
});

describe('constellacionsVisibles', () => {
  const hivern = constellacionsVisibles(MONTSEC, '2026-11-30');
  const codisHivern = hivern.constellacions.map((c) => c.codi);

  it('la foscor va del final del crepuscle nàutic al començament del de l’endemà', () => {
    const nit = nitAstronomica(MONTSEC, '2026-11-30');
    const minuts = (iso: string | null) => Math.round(Date.parse(iso ?? '') / 60_000);
    expect(minuts(hivern.foscor.inici)).toBe(minuts(nit.fiCrepuscleNautic));
    expect(minuts(hivern.foscor.fi)).toBe(minuts(nit.iniciCrepuscleNautic));
    expect(hivern.nit).toBe('2026-11-30');
    expect(hivern.alcadaMinima).toBe(ALCADA_MINIMA_VISIBLE);
  });

  it('a l’hivern es veuen Orió i Perseu, i mai la Creu del Sud ni l’Octant', () => {
    expect(codisHivern).toEqual(expect.arrayContaining(['Ori', 'Per', 'Cas', 'UMa', 'Tau']));
    expect(codisHivern).not.toContain('Cru');
    expect(codisHivern).not.toContain('Oct');
  });

  it('a l’hivern, l’Escorpió és de dia i no surt', () => {
    expect(codisHivern).not.toContain('Sco');
  });

  it('a l’estiu es veuen l’Escorpió i el Sagitari, baixos al sud', () => {
    const estiu = constellacionsVisibles(MONTSEC, '2026-07-15');
    const sco = estiu.constellacions.find((c) => c.codi === 'Sco');
    expect(sco).toBeDefined();
    // Alçada al meridià: 90° − latitud + declinació del centre.
    expect(sco?.alcadaMaxima).toBeCloseTo(90 - MONTSEC.lat + centre('Sco').dec, 0);
    expect(Math.abs((sco?.azimut ?? 0) - 180)).toBeLessThan(5);
    expect(estiu.constellacions.map((c) => c.codi)).toContain('Sgr');
  });

  it('l’alçada màxima d’Orió és la del meridià, a mitja nit cap al sud', () => {
    const ori = hivern.constellacions.find((c) => c.codi === 'Ori');
    expect(ori?.alcadaMaxima).toBeCloseTo(90 - MONTSEC.lat + centre('Ori').dec, 0);
    expect(Math.abs((ori?.azimut ?? 0) - 180)).toBeLessThan(5);
  });

  it('cada hora és dins de la foscor, en ordre, i al minut', () => {
    const inici = Date.parse(hivern.foscor.inici);
    const fi = Date.parse(hivern.foscor.fi);
    for (const c of hivern.constellacions) {
      const [des, maxima, fins] = [c.visibleDes, c.horaMaxima, c.visibleFins].map(Date.parse);
      expect(des).toBeGreaterThanOrEqual(inici);
      expect(fins).toBeLessThanOrEqual(fi);
      expect(des).toBeLessThanOrEqual(maxima ?? 0);
      expect(maxima).toBeLessThanOrEqual(fins ?? 0);
      expect((maxima ?? 0) % 60_000).toBe(0);
    }
  });

  it('la Lira es pon a mitja nit el desembre: dues franges, i la principal és contínua', () => {
    const desembre = constellacionsVisibles(MONTSEC, '2026-12-15');
    const lyr = desembre.constellacions.find((c) => c.codi === 'Lyr');
    expect(lyr?.franges).toHaveLength(2);
    const [vespre, matinada] = lyr?.franges ?? [];
    // Entre les dues franges el centre és sota l'horitzó (a la 01:13 UTC, a uns −11°).
    expect(alcadaDe(centre('Lyr'), '2026-12-16T01:13:00Z')).toBeLessThan(0);
    expect(Date.parse(vespre?.fins ?? '')).toBeLessThan(Date.parse('2026-12-16T01:13:00Z'));
    expect(Date.parse(matinada?.des ?? '')).toBeGreaterThan(Date.parse('2026-12-16T01:13:00Z'));
    // visibleDes/visibleFins és la franja que conté la màxima, no del primer instant a l'últim.
    expect(lyr?.franges).toContainEqual({ des: lyr?.visibleDes, fins: lyr?.visibleFins });
    expect(lyr?.visibleDes.localeCompare(lyr.horaMaxima)).toBeLessThanOrEqual(0);
    expect(lyr?.horaMaxima.localeCompare(lyr.visibleFins)).toBeLessThanOrEqual(0);
  });

  it('dins de cada franja el centre no baixa del llindar (mostrejat cada 5 minuts)', () => {
    for (const nit of ['2026-11-30', '2026-12-15', '2027-02-15']) {
      for (const c of constellacionsVisibles(MONTSEC, nit).constellacions) {
        for (const { des, fins } of c.franges) {
          for (let t = Date.parse(des); t <= Date.parse(fins); t += 5 * 60_000) {
            // Marge de 0,3°: les vores s'arrodoneixen al minut i la mostra és cada 10 minuts.
            expect(alcadaDe(centre(c.codi), new Date(t).toISOString())).toBeGreaterThan(
              ALCADA_MINIMA_VISIBLE - 0.3,
            );
          }
        }
      }
    }
  });

  it('les franges no se solapen i visibleDes/visibleFins n’és una', () => {
    for (const c of hivern.constellacions) {
      expect(c.franges.length).toBeGreaterThanOrEqual(1);
      c.franges.forEach((f, i) => {
        expect(Date.parse(f.des)).toBeLessThanOrEqual(Date.parse(f.fins));
        const seguent = c.franges[i + 1];
        if (seguent) expect(Date.parse(f.fins)).toBeLessThan(Date.parse(seguent.des));
      });
      expect(c.franges).toContainEqual({ des: c.visibleDes, fins: c.visibleFins });
    }
  });

  it('les ordena de la més alta a la més baixa i totes passen del llindar', () => {
    const alcades = hivern.constellacions.map((c) => c.alcadaMaxima);
    expect(alcades).toEqual([...alcades].sort((a, b) => b - a));
    expect(Math.min(...alcades)).toBeGreaterThanOrEqual(ALCADA_MINIMA_VISIBLE);
  });

  it('amb un llindar més alt en surten menys', () => {
    const altes = constellacionsVisibles(MONTSEC, '2026-11-30', { alcadaMinima: 60 });
    expect(altes.constellacions.length).toBeLessThan(hivern.constellacions.length);
    expect(altes.constellacions.every((c) => c.alcadaMaxima >= 60)).toBe(true);
  });

  it('accepta una llista pròpia de centres', () => {
    const nomesOrio = constellacionsVisibles(MONTSEC, '2026-11-30', { centres: [centre('Ori')] });
    expect(nomesOrio.constellacions.map((c) => c.codi)).toEqual(['Ori']);
  });

  it('valida la nit i el lloc com nitAstronomica', () => {
    expect(() => constellacionsVisibles(MONTSEC, '2026-02-30')).toThrow(RangeError);
    expect(() => constellacionsVisibles({ lat: 91, lon: 0 }, '2026-11-30')).toThrow(RangeError);
  });
});

describe('tramsPerSobre', () => {
  it('separa els trams continus per sobre del mínim', () => {
    expect(tramsPerSobre([5, 15, 20, 8, 3, 13, 14], 12)).toEqual([
      [1, 2],
      [5, 6],
    ]);
  });

  it('el llindar exacte hi compta, i sense cap valor per sobre no hi ha cap tram', () => {
    expect(tramsPerSobre([12, 12, 11], 12)).toEqual([[0, 1]]);
    expect(tramsPerSobre([1, 2, 3], 12)).toEqual([]);
    expect(tramsPerSobre([], 12)).toEqual([]);
  });
});

describe('recomanacions per a una constel·lació (TG-212)', () => {
  it('el factor d’alçada és 0 sota 12°, 1 a partir de 30° i en línia recta entremig', () => {
    expect(factorAlcadaConstellacio(-5)).toBe(0);
    expect(factorAlcadaConstellacio(ALCADA_MINIMA_VISIBLE)).toBe(0);
    expect(factorAlcadaConstellacio(21)).toBeCloseTo(0.5, 5);
    expect(factorAlcadaConstellacio(ALCADA_PLENA_RECOMANACIO)).toBe(1);
    expect(factorAlcadaConstellacio(80)).toBe(1);
  });

  it('troba el centre pel codi exacte de la IAU, que distingeix majúscules', () => {
    expect(centreConstellacio('UMa')?.nomLlati).toBe('Ursa Major');
    expect(centreConstellacio('uma')).toBeUndefined();
    expect(centreConstellacio('Xyz')).toBeUndefined();
  });
});
