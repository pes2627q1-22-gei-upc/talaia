import { fakeDb as dummyDb } from '../../testing/fakeDb';
import { createPuntsRepository } from '../puntsRepository';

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
      { ...punt, id: 'b', valor: 82, franja: 'ras', factors: { sol: 1 } },
    ]);

    await expect(createPuntsRepository(db).listPublished(HORA)).resolves.toEqual([
      { ...punt, index: null, condicions: null },
      {
        ...punt,
        id: 'b',
        index: { valor: 82, franja: 'ras', deDia: false },
        condicions: expect.anything(),
      },
    ]);
  });

  it('amb el Sol amunt (factor sol 0) marca deDia', async () => {
    const punt = { id: 'a', nom: 'Montsec', municipi: 'Àger', lon: 0.71, lat: 42.03 };
    const { db } = dummyDb([
      { ...punt, valor: 0, franja: 'tap', factors: { sol: 0 } },
      { ...punt, id: 'b', valor: 20, franja: 'tap', factors: { sol: 0.5 } },
    ]);

    const [dia, crepuscle] = await createPuntsRepository(db).listPublished(HORA);
    expect(dia?.index?.deDia).toBe(true);
    expect(crepuscle?.index?.deDia).toBe(false);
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
      expect(queries[0]?.parameters).toEqual(['posta_sol', HORA, 'PUBLICAT']);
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
        index: { valor: 61, franja: 'jus', deDia: false },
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

    it('amb objectiu no porta condicions', async () => {
      const { db } = dummyDb([{ ...punt, valor: 40, franja: 'jus', factors: { sol: 1 } }]);

      const [p] = await createPuntsRepository(db).listPublished(HORA, 'via_lactia');

      expect(p).toEqual({ ...punt, index: { valor: 40, franja: 'jus', deDia: false } });
      expect(p).not.toHaveProperty('condicions');
    });

    it.each(['posta_sol', 'sortida_sol', 'eclipsi'] as const)(
      '%s: deDia sempre false, encara que el Sol sigui amunt (no es pinta en gris)',
      async (objectiu) => {
        const { db } = dummyDb([
          { ...punt, valor: 90, franja: 'ras', factors: { sol: 0, nuvols: 1, condicio: 1 } },
        ]);

        const [p] = await createPuntsRepository(db).listPublished(HORA, objectiu);

        expect(p?.index).toEqual({ valor: 90, franja: 'ras', deDia: false });
      },
    );

    it.each(['via_lactia', 'pluja_estels', 'constellacions', 'cel_estrellat'] as const)(
      '%s: deDia amb el factor sol 0',
      async (objectiu) => {
        const { db } = dummyDb([{ ...punt, valor: 0, franja: 'tap', factors: { sol: 0 } }]);

        const [p] = await createPuntsRepository(db).listPublished(HORA, objectiu);

        expect(p?.index?.deDia).toBe(true);
      },
    );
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
