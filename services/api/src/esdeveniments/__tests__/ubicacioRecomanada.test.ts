import { finestraUbicacio, millorUbicacio, type IndexUbicacio } from '../ubicacioRecomanada';

const pluja = {
  tipus: 'pluja_estels',
  inici: new Date('2026-12-04T00:00:00Z'),
  fi: new Date('2026-12-20T23:59:59Z'),
  maxim: new Date('2026-12-14T14:00:00Z'),
  precisio: { inici: 'dia', fi: 'dia', maxim: 'hora' },
};
const index = (puntId: string, hora: string, valor: number): IndexUbicacio => ({
  slug: puntId,
  hora: new Date(hora),
  valor,
  objectiu: 'pluja_estels',
  nom: puntId,
  latitud: 42,
  longitud: 1,
});

describe('finestraUbicacio', () => {
  it('una pluja activa utilitza la nit que toca, encara que el màxim sigui llunyà', () => {
    expect(finestraUbicacio(pluja, new Date('2026-12-07T10:00:00Z'))).toEqual({
      objectiu: 'pluja_estels',
      desDe: new Date('2026-12-07T11:00:00Z'),
      finsA: new Date('2026-12-08T11:00:00Z'),
    });
  });

  it('abans de les sis locals aprofita la nit en curs i després usa la següent', () => {
    const matinada = finestraUbicacio(pluja, new Date('2026-12-08T03:00:00Z'));
    const mati = finestraUbicacio(pluja, new Date('2026-12-08T05:00:00Z'));
    expect(matinada?.desDe.toISOString()).toBe('2026-12-08T03:00:00.000Z');
    expect(matinada?.finsA.toISOString()).toBe('2026-12-08T11:00:00.000Z');
    expect(mati?.desDe.toISOString()).toBe('2026-12-08T11:00:00.000Z');
  });

  it('respecta el canvi horari i la fi anticipada de l’esdeveniment', () => {
    const estiu = {
      ...pluja,
      inici: new Date('2026-03-20T00:00:00Z'),
      fi: new Date('2026-04-04T00:00:00Z'),
    };
    const f = finestraUbicacio(estiu, new Date('2026-03-28T15:00:00Z'));
    expect(f?.finsA.toISOString()).toBe('2026-03-29T10:00:00.000Z');
    expect(
      finestraUbicacio(
        { ...pluja, fi: new Date('2026-12-08T09:00:00Z') },
        new Date('2026-12-08T06:00:00Z'),
      ),
    ).toBeNull();
  });

  it.each(['eclipsi_solar', 'eclipsi_llunar'])(
    'usa la finestra real i l’índex d’eclipsi per a %s',
    (tipus) => {
      const e = {
        ...pluja,
        tipus,
        inici: new Date('2026-12-08T05:30:00Z'),
        fi: new Date('2026-12-08T06:30:00Z'),
        precisio: { inici: 'minut', fi: 'minut' },
      };
      expect(finestraUbicacio(e, new Date('2026-12-08T06:10:00Z'))).toEqual({
        objectiu: 'eclipsi',
        desDe: new Date('2026-12-08T06:10:00Z'),
        finsA: e.fi,
      });
      expect(finestraUbicacio(e, e.fi)).toBeNull();
    },
  );

  it.each(['fase_llunar', 'superlluna', 'conjuncio'])('usa el cel estrellat per a %s', (tipus) => {
    expect(finestraUbicacio({ ...pluja, tipus }, new Date('2026-12-07T10:00:00Z'))?.objectiu).toBe(
      'cel_estrellat',
    );
  });

  it('per una pluja futura no espera la nit del màxim llunyà', () => {
    expect(finestraUbicacio(pluja, new Date('2026-12-01T10:00:00Z'))?.desDe.toISOString()).toBe(
      '2026-12-04T11:00:00.000Z',
    );
  });
});

describe('millorUbicacio', () => {
  const f = {
    objectiu: 'pluja_estels' as const,
    desDe: new Date('2026-12-07T20:30:00Z'),
    finsA: new Date('2026-12-07T22:15:00Z'),
  };

  it('tria el màxim positiu dins la finestra, incloent hores parcialment solapades', () => {
    const files = [
      index('a', '2026-12-07T19:00:00Z', 100),
      index('a', '2026-12-07T20:00:00Z', 60),
      index('b', '2026-12-07T22:00:00Z', 80),
      index('c', '2026-12-07T23:00:00Z', 100),
    ];
    expect(millorUbicacio(f, files)?.nom).toBe('b');
  });

  it('desempata de manera estable i descarta altres objectius', () => {
    const files = [
      index('b', '2026-12-07T21:00:00Z', 80),
      index('a', '2026-12-07T21:00:00Z', 80),
      { ...index('c', '2026-12-07T21:00:00Z', 100), objectiu: 'eclipsi' as const },
    ];
    expect(millorUbicacio(f, files)?.nom).toBe('a');
    expect(millorUbicacio(f, [...files].reverse())?.nom).toBe('a');
  });

  it('accepta un índex baix positiu sense imposar un llindar', () => {
    expect(millorUbicacio(f, [index('a', '2026-12-07T21:00:00Z', 2)])?.nom).toBe('a');
  });

  it('no proposa un punt si no hi ha índexs positius', () => {
    expect(millorUbicacio(f, [])).toBeUndefined();
    expect(millorUbicacio(f, [index('a', '2026-12-07T21:00:00Z', 0)])).toBeUndefined();
  });

  it('pot utilitzar índexs disponibles més enllà de 72 hores', () => {
    const eventFutur = {
      ...pluja,
      tipus: 'conjuncio',
      inici: new Date('2026-12-11T21:15:00Z'),
      fi: new Date('2026-12-11T22:15:00Z'),
      precisio: { inici: 'minut', fi: 'minut' },
    };
    const finestra = finestraUbicacio(eventFutur, new Date('2026-12-07T10:00:00Z'));
    expect(finestra).not.toBeNull();
    const disponible = {
      ...index('a', '2026-12-11T21:00:00Z', 80),
      objectiu: 'cel_estrellat' as const,
    };
    expect(millorUbicacio(finestra!, [disponible])?.nom).toBe('a');
  });
});
