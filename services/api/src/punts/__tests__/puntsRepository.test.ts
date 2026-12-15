import { calculaIndex, calculaIndexObjectiu, efemeridesHora } from '@talaia/index';
import type { ObjectiuIndex, PrevisioMeteoHora } from '@talaia/shared';

import { fakeDb as dummyDb } from '../../testing/fakeDb';
import { createPuntsRepository } from '../puntsRepository';

/** Observatori del Montsec, com als tests de `@talaia/index`. */
const MONTSEC = { lat: 42.0244, lon: 0.7364, altitud: 1570 };

const celRas = (hora: string): PrevisioMeteoHora => ({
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
});

/**
 * Les columnes d'`index_visibilitat` tal com les desa el worker al Montsec amb el cel ras: la fila
 * `cel_estrellat` amb la v2 (`calculaIndex`, com `desaIndexs`) i la resta amb
 * `calculaIndexObjectiu` (com `desaIndexsObjectius`).
 */
function filaWorker(objectiu: ObjectiuIndex, hora: string) {
  const entrada = {
    lloc: MONTSEC,
    meteo: celRas(hora),
    efemerides: efemeridesHora(MONTSEC, hora),
    sqm: 21.6,
  };
  const { valor, franja, factors } =
    objectiu === 'cel_estrellat' ? calculaIndex(entrada) : calculaIndexObjectiu(objectiu, entrada);
  return { valor, franja, factors: factors as unknown };
}

/** 08/12/2026 al Montsec (UTC): la posta és a les 16 h; a les 17 h, crepuscle nàutic. */
const POSTA = '2026-12-08T16:00:00.000Z';
const NAUTIC = '2026-12-08T17:00:00.000Z';
const NIT = '2026-12-08T22:00:00.000Z';
const MIGDIA = '2026-12-08T12:00:00.000Z';

/** Una fila de `punts_observacio` tal com la retorna `pg`: `numeric` arriba com a text. */
const FILA_PUNT = {
  id: 'id-1',
  nom: 'Observatori del Montsec',
  municipi: 'Àger',
  descripcio: 'Parc Astronòmic del Montsec.',
  altitud: 800,
  horitzo_obert: ['S', 'SW'],
  accessibilitat: null,
  sqm: '21.40',
  lon: 0.7364,
  lat: 42.0244,
};

describe('puntsRepository.listPublished', () => {
  const HORA = new Date('2026-10-19T11:00:00.000Z');

  it("només llegeix els punts publicats, amb l'índex de l'hora que se li passa", async () => {
    const { db, queries } = dummyDb();

    await createPuntsRepository(db).listPublished(HORA);

    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toBe(
      'select "p"."id", "p"."nom", "p"."textos", "p"."municipi", st_x("p"."ubicacio"::geometry) as "lon", st_y("p"."ubicacio"::geometry) as "lat", "iv"."valor", "iv"."franja", "iv"."factors", "iv"."foscor_estimada", "iv"."humitat_corregida" from "punts_observacio" as "p" left join "index_visibilitat" as "iv" on "iv"."punt_id" = "p"."id" and "iv"."objectiu" = $1 and "iv"."hora" = $2 where "p"."estat" = $3 order by "p"."slug"',
    );
    expect(queries[0]?.parameters).toEqual(['cel_estrellat', HORA, 'PUBLICAT']);
  });

  it("un punt sense fila d'índex (valor i franja nuls) surt amb index: null", async () => {
    const punt = { id: 'a', nom: 'Montsec', municipi: 'Àger', lon: 0.71, lat: 42.03 };
    const { db } = dummyDb([
      { ...punt, valor: null, franja: null, factors: null },
      {
        ...punt,
        id: 'b',
        valor: 82,
        franja: 'ras',
        factors: { nuvols: 1, sol: 1, foscor: 0.9, lluna: 0.8, humitat: 1 },
      },
    ]);

    await expect(createPuntsRepository(db).listPublished(HORA)).resolves.toEqual([
      { ...punt, index: null, condicions: null },
      {
        ...punt,
        id: 'b',
        index: { valor: 82, franja: 'ras', deDia: false, actiu: true },
        condicions: expect.anything(),
      },
    ]);
  });

  it('cel_estrellat de dia → deDia: true i actiu: false (factors del worker)', async () => {
    const punt = { id: 'a', nom: 'Montsec', municipi: 'Àger', lon: 0.71, lat: 42.03 };
    const { db } = dummyDb([{ ...punt, ...filaWorker('cel_estrellat', MIGDIA) }]);

    const [p] = await createPuntsRepository(db).listPublished(new Date(MIGDIA));

    expect(p?.index).toMatchObject({ deDia: true, actiu: false });
    expect(p?.condicions?.deDia).toBe(true);
  });

  it('cel_estrellat en el crepuscle nàutic (sol 0,5) → deDia: false i actiu: true', async () => {
    const punt = { id: 'a', nom: 'Montsec', municipi: 'Àger', lon: 0.71, lat: 42.03 };
    const fila = filaWorker('cel_estrellat', NAUTIC);
    expect(fila.factors).toMatchObject({ sol: 0.5 });
    const { db } = dummyDb([{ ...punt, ...fila }]);

    const [p] = await createPuntsRepository(db).listPublished(new Date(NAUTIC));

    expect(p?.index).toMatchObject({ deDia: false, actiu: true });
  });

  describe('per objectiu (TG-273)', () => {
    const punt = { id: 'a', nom: 'Montsec', municipi: 'Àger', lon: 0.71, lat: 42.03 };
    const V2 = { nuvols: 0.8, sol: 1, foscor: 0.9, lluna: 0.4, humitat: 0.95 };

    it("el join amb index_visibilitat filtra per l'objectiu que arriba", async () => {
      const { db, queries } = dummyDb();

      await createPuntsRepository(db).listPublished(HORA, 'posta_sol');

      expect(queries[0]?.sql).toContain(
        'left join "index_visibilitat" as "iv" on "iv"."punt_id" = "p"."id" and "iv"."objectiu" = $1 and "iv"."hora" = $2',
      );
      expect(queries[0]?.parameters).toEqual([
        'posta_sol',
        HORA,
        'cel_estrellat',
        HORA,
        'PUBLICAT',
      ]);
    });

    it('sense objectiu llegeix cel_estrellat i en treu les condicions dels factors v2', async () => {
      const { db, queries } = dummyDb([
        {
          ...punt,
          valor: 61,
          franja: 'jus',
          factors: V2,
          foscorEstimada: false,
          humitatCorregida: false,
        },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(HORA);

      expect(queries[0]?.parameters).toEqual(['cel_estrellat', HORA, 'PUBLICAT']);
      expect(p).toEqual({
        ...punt,
        index: { valor: 61, franja: 'jus', deDia: false, actiu: true },
        condicions: {
          nuvols: 0.8,
          lluna: 0.4,
          foscor: 0.9,
          humitat: 0.95,
          deDia: false,
          foscorEstimada: false,
          humitatCorregida: false,
        },
      });
    });

    it('condicions: foscor_estimada i humitat_corregida de la fila surten a true', async () => {
      const { db } = dummyDb([
        {
          ...punt,
          valor: 61,
          franja: 'jus',
          factors: V2,
          foscorEstimada: true,
          humitatCorregida: true,
        },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(HORA);

      expect(p?.condicions).toMatchObject({ foscorEstimada: true, humitatCorregida: true });
    });

    it('condicions: humitat null a les files de la v1 i deDia amb el Sol amunt', async () => {
      const { db } = dummyDb([
        { ...punt, valor: 0, franja: 'tap', factors: { nuvols: 1, sol: 0, foscor: 1, lluna: 1 } },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(HORA);

      expect(p?.condicions).toEqual({
        nuvols: 1,
        lluna: 1,
        foscor: 1,
        humitat: null,
        deDia: true,
        foscorEstimada: false,
        humitatCorregida: false,
      });
    });

    it.each([
      ['li falta nuvols', { sol: 1, foscor: 0.9, lluna: 0.4, humitat: 1 }],
      ['lluna no és un número', { nuvols: 1, sol: 1, foscor: 0.9, lluna: '0.4' }],
      ['foscor fora de [0, 1]', { nuvols: 1, sol: 1, foscor: 1.4, lluna: 0.4 }],
      ['no és un objecte', 'cel ras'],
    ])('factors incomplets (%s) → condicions: null i un avís al log', async (_cas, factors) => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { db } = dummyDb([
        {
          ...punt,
          valor: 61,
          franja: 'jus',
          factors,
          foscorEstimada: false,
          humitatCorregida: false,
        },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(HORA);

      expect(p?.condicions).toBeNull();
      expect(p?.index).not.toBeNull();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('al punt a'), expect.any(Array));
      warn.mockRestore();
    });

    it('amb objectiu no porta condicions', async () => {
      const { db } = dummyDb([{ ...punt, ...filaWorker('via_lactia', NIT) }]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(NIT), 'via_lactia');

      expect(p).toEqual({ ...punt, index: expect.any(Object) });
      expect(p).not.toHaveProperty('condicions');
    });

    it('amb un altre objectiu, un segon join llegeix la fila cel_estrellat de la mateixa hora', async () => {
      const { db, queries } = dummyDb();

      await createPuntsRepository(db).listPublished(HORA, 'via_lactia');

      expect(queries[0]?.sql).toContain(
        'left join "index_visibilitat" as "ce" on "ce"."punt_id" = "p"."id" and "ce"."objectiu" = $3 and "ce"."hora" = $4',
      );
      expect(queries[0]?.sql).toContain('"ce"."factors" as "factors_cel_estrellat"');
      expect(queries[0]?.parameters).toEqual([
        'via_lactia',
        HORA,
        'cel_estrellat',
        HORA,
        'PUBLICAT',
      ]);
    });

    it.each([undefined, 'cel_estrellat'] as const)(
      'objectiu %s: un sol join, sense la fila cel_estrellat repetida',
      async (objectiu) => {
        const { db, queries } = dummyDb();

        await createPuntsRepository(db).listPublished(HORA, objectiu);

        expect(queries[0]?.sql).not.toContain('"ce"');
      },
    );

    it('via_lactia en el crepuscle nàutic → deDia: false (el Sol del cel estrellat ja és sota) i actiu: false', async () => {
      const via = filaWorker('via_lactia', NAUTIC);
      const cel = filaWorker('cel_estrellat', NAUTIC);
      // El que fa enganyós el `sol` de la fila de la Via Làctia: 0 en el nàutic.
      expect(via.factors).toMatchObject({ sol: 0, condicio: 0 });
      expect(cel.factors).toMatchObject({ sol: 0.5 });
      const { db } = dummyDb([{ ...punt, ...via, factorsCelEstrellat: cel.factors }]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(NAUTIC), 'via_lactia');

      expect(p?.index).toEqual({ valor: 0, franja: 'tap', deDia: false, actiu: false });
    });

    it('via_lactia de nit → actiu: true', async () => {
      const { db } = dummyDb([
        {
          ...punt,
          ...filaWorker('via_lactia', NIT),
          factorsCelEstrellat: filaWorker('cel_estrellat', NIT).factors,
        },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(NIT), 'via_lactia');

      expect(p?.index).toMatchObject({ deDia: false, actiu: true });
    });

    it('posta_sol de nit → actiu: false', async () => {
      const { db } = dummyDb([
        {
          ...punt,
          ...filaWorker('posta_sol', NIT),
          factorsCelEstrellat: filaWorker('cel_estrellat', NIT).factors,
        },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(NIT), 'posta_sol');

      expect(p?.index).toEqual({ valor: 0, franja: 'tap', deDia: false, actiu: false });
    });

    it("posta_sol a l'hora de la posta → actiu: true i deDia: true (el mapa decideix per actiu)", async () => {
      const posta = filaWorker('posta_sol', POSTA);
      expect(posta.valor).toBe(100);
      const { db } = dummyDb([
        { ...punt, ...posta, factorsCelEstrellat: filaWorker('cel_estrellat', POSTA).factors },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(POSTA), 'posta_sol');

      expect(p?.index).toEqual({ valor: 100, franja: 'ras', deDia: true, actiu: true });
    });

    it('pluja_estels sense cap pluja activa → actiu: false', async () => {
      const { db } = dummyDb([
        {
          ...punt,
          ...filaWorker('pluja_estels', NIT),
          factorsCelEstrellat: filaWorker('cel_estrellat', NIT).factors,
        },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(NIT), 'pluja_estels');

      expect(p?.index).toMatchObject({ valor: 0, actiu: false });
    });

    it('sense la fila cel_estrellat de la mateixa hora, deDia: false', async () => {
      const { db } = dummyDb([
        { ...punt, ...filaWorker('posta_sol', POSTA), factorsCelEstrellat: null },
      ]);

      const [p] = await createPuntsRepository(db).listPublished(new Date(POSTA), 'posta_sol');

      expect(p?.index).toMatchObject({ deDia: false, actiu: true });
    });
  });
});

describe('puntsRepository.indexVersion', () => {
  it("llegeix l'última execució del worker que ha desat algun punt", async () => {
    const { db, queries } = dummyDb();

    await expect(createPuntsRepository(db).indexVersion()).resolves.toBeNull();

    expect(queries[0]?.sql).toBe(
      'select max("acabada_el") as "acabada_el" from "execucions_worker" where "punts" > $1',
    );
    expect(queries[0]?.parameters).toEqual([0]);
  });
});

describe('puntsRepository.findPublished', () => {
  it('llegeix el punt per id, només si és PUBLICAT, amb la foscor (sqm)', async () => {
    const { db, queries } = dummyDb();

    const punt = await createPuntsRepository(db).findPublished('id-1');

    expect(punt).toBeUndefined();
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toBe(
      'select "id", "nom", "textos", "municipi", "descripcio", "altitud", "horitzo_obert", "accessibilitat", "sqm", st_x("ubicacio"::geometry) as "lon", st_y("ubicacio"::geometry) as "lat" from "punts_observacio" where "id" = $1 and "estat" = $2',
    );
    expect(queries[0]?.parameters).toEqual(['id-1', 'PUBLICAT']);
  });

  it("converteix sqm (numeric, que pg retorna com a text) a number: '21.40' → 21.4", async () => {
    const { db } = dummyDb([FILA_PUNT]);

    const punt = await createPuntsRepository(db).findPublished('id-1');

    expect(punt?.sqm).toBe(21.4);
    expect(punt).toMatchObject({ horitzoObert: ['S', 'SW'], altitud: 800 });
  });

  it('manté sqm null si la foscor encara no està calculada', async () => {
    const { db } = dummyDb([{ ...FILA_PUNT, sqm: null }]);

    expect((await createPuntsRepository(db).findPublished('id-1'))?.sqm).toBeNull();
  });
});

describe('puntsRepository.valoracioLloc', () => {
  it('llegeix la mitjana amb un decimal i el nombre de valoracions del lloc del punt', async () => {
    const { db, queries } = dummyDb([{ mitjana: '4.3', total: '12' }]);

    expect(await createPuntsRepository(db).valoracioLloc('id-1')).toEqual({
      mitjana: 4.3,
      total: 12,
    });

    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toBe(
      'select round(avg("valoracio_lloc"), 1) as "mitjana", count("valoracio_lloc") as "total" from "registres_observacio" where "punt_id" = $1',
    );
    expect(queries[0]?.parameters).toEqual(['id-1']);
  });

  it('null si cap observació valora el lloc', async () => {
    const { db } = dummyDb([{ mitjana: null, total: '0' }]);

    expect(await createPuntsRepository(db).valoracioLloc('id-1')).toBeNull();
  });
});

describe('puntsRepository.indexHores', () => {
  it("llegeix l'índex del punt en el rang [desDe, finsA), per hora", async () => {
    const { db, queries } = dummyDb();
    const desDe = new Date('2026-10-18T21:00:00Z');
    const finsA = new Date('2026-10-19T22:00:00Z');

    expect(await createPuntsRepository(db).indexHores('id-1', desDe, finsA)).toEqual([]);

    expect(queries[0]?.sql).toBe(
      'select "hora", "valor", "franja", "factors", "foscor_estimada", "versio", "humitat_corregida" from "index_visibilitat" where "punt_id" = $1 and "objectiu" = $2 and "hora" >= $3 and "hora" < $4 order by "hora"',
    );
    expect(queries[0]?.parameters).toEqual(['id-1', 'cel_estrellat', desDe, finsA]);
  });

  it('amb un objectiu, en llegeix les files i en dona els factors comuns (TG-341)', async () => {
    const { db, queries } = dummyDb([
      {
        hora: new Date('2026-12-15T16:00:00Z'),
        valor: 100,
        franja: 'ras',
        factors: { nuvols: 1, condicio: 1, qualitat: 1, humitat: 1, horitzo: 1 },
        foscorEstimada: false,
        versio: 2,
        humitatCorregida: false,
      },
    ]);
    const desDe = new Date('2026-12-15T11:00:00Z');
    const finsA = new Date('2026-12-16T11:00:00Z');

    const [hora] = await createPuntsRepository(db).indexHores('id-1', desDe, finsA, 'posta_sol');

    expect(queries[0]?.parameters).toEqual(['id-1', 'posta_sol', desDe, finsA]);
    expect(hora?.factors).toEqual({
      nuvols: 1,
      sol: 1,
      foscor: undefined,
      lluna: undefined,
      humitat: 1,
    });
  });
});

describe('puntsRepository.findPublishedMany', () => {
  it('llegeix tots els punts demanats en una sola consulta, només els PUBLICAT', async () => {
    const { db, queries } = dummyDb();

    expect(await createPuntsRepository(db).findPublishedMany(['id-1', 'id-2'])).toEqual([]);

    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toBe(
      'select "id", "nom", "textos", "municipi", "sqm", st_x("ubicacio"::geometry) as "lon", st_y("ubicacio"::geometry) as "lat" from "punts_observacio" where "id" in ($1, $2) and "estat" = $3',
    );
    expect(queries[0]?.parameters).toEqual(['id-1', 'id-2', 'PUBLICAT']);
  });

  it("converteix sqm a number i en manté el null: '21.40' → 21.4", async () => {
    const fila = { id: 'id-1', nom: 'Montsec', textos: null, municipi: 'Àger', lon: 0.7, lat: 42 };
    const { db } = dummyDb([
      { ...fila, sqm: '21.40' },
      { ...fila, id: 'id-2', sqm: null },
    ]);

    const punts = await createPuntsRepository(db).findPublishedMany(['id-1', 'id-2']);

    expect(punts.map((p) => p.sqm)).toEqual([21.4, null]);
    expect(punts[0]).toMatchObject({ id: 'id-1', nom: 'Montsec', lat: 42, lon: 0.7 });
  });
});

describe('puntsRepository.indexHoresMany', () => {
  const desDe = new Date('2026-12-01T21:00:00Z');
  const finsA = new Date('2026-12-02T22:00:00Z');

  it("llegeix l'índex de tots els punts en el rang [desDe, finsA) en una sola consulta", async () => {
    const { db, queries } = dummyDb();

    expect(await createPuntsRepository(db).indexHoresMany(['id-1', 'id-2'], desDe, finsA)).toEqual(
      [],
    );

    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toBe(
      'select "punt_id", "hora", "valor", "franja", "factors", "foscor_estimada", "versio", "humitat_corregida" from "index_visibilitat" where "punt_id" in ($1, $2) and "objectiu" = $3 and "hora" >= $4 and "hora" < $5 order by "punt_id", "hora"',
    );
    expect(queries[0]?.parameters).toEqual(['id-1', 'id-2', 'cel_estrellat', desDe, finsA]);
  });

  it('retorna cada fila amb el seu punt i un IndexHora com el de la fitxa', async () => {
    const factors = { nuvols: 1, sol: 1, foscor: 0.9, lluna: 0.7, humitat: 1 };
    const { db } = dummyDb([
      {
        punt_id: 'id-2',
        hora: desDe,
        valor: 84,
        franja: 'ras',
        factors,
        foscor_estimada: false,
        versio: 2,
        humitat_corregida: true,
      },
    ]);

    await expect(
      createPuntsRepository(db).indexHoresMany(['id-1', 'id-2'], desDe, finsA),
    ).resolves.toEqual([
      {
        puntId: 'id-2',
        index: {
          hora: '2026-12-01T21:00:00.000Z',
          valor: 84,
          franja: 'ras',
          factors,
          foscorEstimada: false,
          versio: 2,
          humitatCorregida: true,
        },
      },
    ]);
  });
});
