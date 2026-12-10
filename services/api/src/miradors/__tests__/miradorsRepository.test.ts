import { MAX_MIRADORS_PERSONALS } from '@talaia/shared';

import { MATEIX_LLOC_M } from '../../punts/puntsAdminRepository';
import { fakeDb } from '../../testing/fakeDb';
import { createMiradorsRepository, INDEX_NOM_MIRADOR } from '../miradorsRepository';

/** L'SQL sense salts de línia ni espais repetits, per comparar-lo. */
const pla = (sql: string | undefined) => sql?.replace(/\s+/g, ' ').trim();

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const ID = '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d';
const NOU = { nom: 'Turó de casa', lat: 41.6422, lon: 2.0187 };

/** Una fila de `miradors_personals` tal com la retorna `pg`: snake_case, dates com a `Date`. */
const FILA = {
  id: ID,
  nom: NOU.nom,
  lat: NOU.lat,
  lon: NOU.lon,
  data_creacio: new Date('2026-12-06T19:00:00.000Z'),
  data_actualitzacio: new Date('2026-12-06T19:00:00.000Z'),
};
const MIRADOR = {
  id: ID,
  ...NOU,
  dataCreacio: '2026-12-06T19:00:00.000Z',
  dataActualitzacio: '2026-12-06T19:00:00.000Z',
};

const COLUMNES =
  '"id", "nom", st_y("ubicacio"::geometry) as "lat", st_x("ubicacio"::geometry) as "lon", "data_creacio", "data_actualitzacio"';

/** Les files de cada consulta del `create`: el perfil bloquejat, el recompte, el veí i l'insert. */
const respostes = (total: number, aProp: unknown[], ...inserts: unknown[][]) =>
  [[{ id: PERFIL }], [{ total: String(total) }], aProp, ...inserts] as Record<string, unknown>[][];

const violacio = (constraint: string) =>
  Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
    constraint,
  });

describe('miradorsRepository.list', () => {
  it('llegeix només els del perfil, els més nous primer, amb lat i lon de la ubicació', async () => {
    const { db, queries } = fakeDb([FILA]);

    await expect(createMiradorsRepository(db).list(PERFIL)).resolves.toEqual([MIRADOR]);

    expect(pla(queries[0]?.sql)).toBe(
      `select ${COLUMNES} from "miradors_personals" where "perfil_id" = $1 and "data_esborrat" is null order by "data_creacio" desc, "id"`,
    );
    expect(queries[0]?.parameters).toEqual([PERFIL]);
  });

  it('les coordenades que arriben com a text es tornen números', async () => {
    const { db } = fakeDb([{ ...FILA, lat: '41.6422', lon: '2.0187' }]);
    const [mirador] = await createMiradorsRepository(db).list(PERFIL);
    expect(mirador).toMatchObject({ lat: 41.6422, lon: 2.0187 });
  });
});

describe('miradorsRepository.create', () => {
  it('bloqueja el perfil, compta, mira el mateix lloc i insereix', async () => {
    const { db, queries } = fakeDb(respostes(3, [], [FILA]));

    await expect(createMiradorsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: true,
      mirador: MIRADOR,
    });

    expect(pla(queries[0]?.sql)).toBe('select "id" from "perfils" where "id" = $1 for update');
    expect(queries[0]?.parameters).toEqual([PERFIL]);
    expect(pla(queries[1]?.sql)).toBe(
      'select count(*) as "total" from "miradors_personals" where "perfil_id" = $1 and "data_esborrat" is null',
    );
    expect(pla(queries[2]?.sql)).toBe(
      'select "id" from "miradors_personals" where "perfil_id" = $1 and "data_esborrat" is null and st_dwithin("ubicacio", st_setsrid(st_makepoint($2, $3), 4326)::geography, $4) limit $5',
    );
    expect(queries[2]?.parameters).toEqual([PERFIL, NOU.lon, NOU.lat, MATEIX_LLOC_M, 1]);
    expect(pla(queries[3]?.sql)).toBe(
      `insert into "miradors_personals" ("perfil_id", "nom", "ubicacio") values ($1, $2, st_setsrid(st_makepoint($3, $4), 4326)::geography) returning ${COLUMNES}`,
    );
    expect(queries[3]?.parameters).toEqual([PERFIL, NOU.nom, NOU.lon, NOU.lat]);
  });

  it(`limit amb ${MAX_MIRADORS_PERSONALS} miradors, sense inserir`, async () => {
    const { db, queries } = fakeDb(respostes(MAX_MIRADORS_PERSONALS, []));
    await expect(createMiradorsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'limit',
    });
    expect(queries).toHaveLength(2);
  });

  it(`nearby amb un altre mirador seu a ${MATEIX_LLOC_M} m o menys, sense inserir`, async () => {
    const { db, queries } = fakeDb(respostes(1, [{ id: 'un-altre' }]));
    await expect(createMiradorsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'nearby',
    });
    expect(queries).toHaveLength(3);
  });

  it(`un 23505 de ${INDEX_NOM_MIRADOR} (el mateix nom) és name_taken`, async () => {
    const { db } = fakeDb();
    jest
      .spyOn(db, 'transaction')
      .mockReturnValue({ execute: () => Promise.reject(violacio(INDEX_NOM_MIRADOR)) } as never);
    await expect(createMiradorsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'name_taken',
    });
  });

  it('un altre error de la base de dades es llança tal qual', async () => {
    const { db } = fakeDb();
    const err = violacio('una_altra_key');
    jest.spyOn(db, 'transaction').mockReturnValue({ execute: () => Promise.reject(err) } as never);
    await expect(createMiradorsRepository(db).create(PERFIL, NOU)).rejects.toBe(err);
  });
});

describe('miradorsRepository.rename', () => {
  it('canvia el nom filtrant per id i perfil, i torna el mirador', async () => {
    const { db, queries } = fakeDb([{ ...FILA, nom: 'Nou nom' }]);

    await expect(createMiradorsRepository(db).rename(PERFIL, ID, 'Nou nom')).resolves.toEqual({
      ok: true,
      mirador: { ...MIRADOR, nom: 'Nou nom' },
    });
    expect(pla(queries[0]?.sql)).toBe(
      `update "miradors_personals" set "nom" = $1 where "id" = $2 and "perfil_id" = $3 and "data_esborrat" is null returning ${COLUMNES}`,
    );
    expect(queries[0]?.parameters).toEqual(['Nou nom', ID, PERFIL]);
  });

  it('not_found si cap fila del perfil té aquest id (també si és d’un altre usuari)', async () => {
    const { db } = fakeDb([]);
    await expect(createMiradorsRepository(db).rename(PERFIL, ID, 'Nou nom')).resolves.toEqual({
      ok: false,
      reason: 'not_found',
    });
  });

  it(`name_taken si salta ${INDEX_NOM_MIRADOR}; un altre error es llança`, async () => {
    const { db } = fakeDb();
    const repo = createMiradorsRepository(db);
    const execute = jest.fn();
    jest.spyOn(db, 'updateTable').mockReturnValue({
      set: () => ({
        where: () => ({
          where: () => ({ where: () => ({ returning: () => ({ executeTakeFirst: execute }) }) }),
        }),
      }),
    } as never);

    execute.mockRejectedValueOnce(violacio(INDEX_NOM_MIRADOR));
    await expect(repo.rename(PERFIL, ID, 'Repetit')).resolves.toEqual({
      ok: false,
      reason: 'name_taken',
    });

    const err = new Error('connection terminated');
    execute.mockRejectedValueOnce(err);
    await expect(repo.rename(PERFIL, ID, 'Repetit')).rejects.toBe(err);
  });
});

describe('miradorsRepository.remove', () => {
  const BLOQUEIG =
    'select "id" from "miradors_personals" where "id" = $1 and "perfil_id" = $2 and "data_esborrat" is null for update';

  it('sense observacions, bloqueja el mirador del perfil i l’esborra de debò', async () => {
    const { db, queries } = fakeDb([[{ id: ID }], [], []]);
    await expect(createMiradorsRepository(db).remove(PERFIL, ID)).resolves.toBe(true);
    expect(pla(queries[0]?.sql)).toBe(BLOQUEIG);
    expect(queries[0]?.parameters).toEqual([ID, PERFIL]);
    expect(pla(queries[1]?.sql)).toBe(
      'select "id" from "registres_observacio" where "mirador_id" = $1 limit $2',
    );
    expect(pla(queries[2]?.sql)).toBe('delete from "miradors_personals" where "id" = $1');
    expect(queries[2]?.parameters).toEqual([ID]);
  });

  it('amb observacions (TG-321), el marca com a esborrat i no l’esborra', async () => {
    const { db, queries } = fakeDb([[{ id: ID }], [{ id: 'una-observacio' }], []]);
    await expect(createMiradorsRepository(db).remove(PERFIL, ID)).resolves.toBe(true);
    expect(pla(queries[2]?.sql)).toBe(
      'update "miradors_personals" set "data_esborrat" = $1 where "id" = $2',
    );
    expect(queries[2]?.parameters[0]).toBeInstanceOf(Date);
    expect(queries[2]?.parameters[1]).toBe(ID);
    expect(queries.some((q) => /^delete/.test(q.sql))).toBe(false);
  });

  it('false, sense tocar res, si el perfil no en té cap amb aquest id (o ja és esborrat)', async () => {
    const { db, queries } = fakeDb([[]]);
    await expect(createMiradorsRepository(db).remove(PERFIL, ID)).resolves.toBe(false);
    expect(queries).toHaveLength(1);
  });
});
