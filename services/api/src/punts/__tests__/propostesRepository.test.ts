import { fakeDb } from '../../testing/fakeDb';
import {
  createPropostesRepository,
  INDEX_NOM_PENDENT,
  MAX_PROPOSTES_PENDENTS,
  slugBase,
  slugProposta,
} from '../propostesRepository';
import { MATEIX_LLOC_M } from '../puntsAdminRepository';

/** L'SQL sense salts de línia ni espais repetits, per comparar-lo. */
const pla = (sql: string | undefined) => sql?.replace(/\s+/g, ' ').trim();

/** El `SlugSchema` de l'administració. */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const NOU = {
  nom: 'Mirador de la Mola',
  municipi: 'Matadepera',
  descripcio: "Esplanada amb l'horitzó obert al sud.",
  lat: 41.6422,
  lon: 2.0187,
};
const FILA = {
  id: '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d',
  nom: NOU.nom,
  municipi: NOU.municipi,
  descripcio: NOU.descripcio,
  data_creacio: new Date('2026-11-29T10:00:00.000Z'),
  lon: NOU.lon,
  lat: NOU.lat,
};

/** Les files de cada consulta: el perfil bloquejat, el recompte, el veí a 10 m i l'insert. */
const respostes = (total: number, aProp: unknown[], ...inserts: unknown[][]) =>
  [[{ id: PERFIL }], [{ total: String(total) }], aProp, ...inserts] as Record<string, unknown>[][];

describe('slugProposta', () => {
  it.each([
    ['Mirador de la Mola', 'mirador-de-la-mola'],
    ["Coll d'Àres", 'coll-d-ares'],
    ['  Pla   de   Beret!! ', 'pla-de-beret'],
    ['¡¿…?!', 'punt'],
  ])('%s → %s', (nom, base) => {
    expect(slugBase(nom)).toBe(base);
    expect(slugProposta(nom, '3f9a1c')).toBe(`${base}-3f9a1c`);
  });

  it('compleix el SlugSchema i els 100 caràcters, amb un sufix aleatori de 6 xifres hex', () => {
    const slug = slugProposta(`${'Molt llarg '.repeat(20)}`);
    expect(slug).toMatch(SLUG);
    expect(slug.length).toBeLessThanOrEqual(100);
    expect(slug).toMatch(/-[0-9a-f]{6}$/);
    expect(slugProposta('Mola')).not.toBe(slugProposta('Mola'));
  });
});

describe('propostesRepository.create', () => {
  it('insereix un punt COMUNITAT/PENDENT del perfil, amb l’estació XEMA més propera', async () => {
    const { db, queries } = fakeDb(respostes(0, [], [FILA]));

    const result = await createPropostesRepository(db, { sufix: () => '3f9a1c' }).create(
      PERFIL,
      NOU,
    );

    expect(result).toEqual({
      ok: true,
      punt: {
        id: FILA.id,
        ...NOU,
        estat: 'PENDENT',
        dataCreacio: '2026-11-29T10:00:00.000Z',
      },
    });
    expect(pla(queries[0]?.sql)).toBe('select "id" from "perfils" where "id" = $1 for update');
    expect(pla(queries[1]?.sql)).toBe(
      'select count(*) as "total" from "punts_observacio" where "creador_id" = $1 and "estat" = $2',
    );
    expect(queries[1]?.parameters).toEqual([PERFIL, 'PENDENT']);
    expect(pla(queries[2]?.sql)).toContain(
      'where "creador_id" = $1 and "estat" = $2 and st_dwithin("ubicacio", st_setsrid(st_makepoint($3, $4), 4326)::geography, $5) limit $6',
    );
    expect(queries[2]?.parameters).toEqual([PERFIL, 'PENDENT', NOU.lon, NOU.lat, MATEIX_LLOC_M, 1]);

    const insert = pla(queries[3]?.sql);
    expect(insert).toMatch(
      /^insert into "punts_observacio" \("slug", "nom", "municipi", "descripcio", "origen", "estat", "creador_id", "ubicacio", "estacio_xema"\) values /,
    );
    expect(insert).toContain('on conflict ("slug") do nothing returning');
    expect(queries[3]?.parameters.slice(0, 9)).toEqual([
      'mirador-de-la-mola-3f9a1c',
      NOU.nom,
      NOU.municipi,
      NOU.descripcio,
      'COMUNITAT',
      'PENDENT',
      PERFIL,
      NOU.lon,
      NOU.lat,
    ]);
    expect(queries[3]?.parameters[0]).toMatch(SLUG);
  });

  it(`limit amb ${MAX_PROPOSTES_PENDENTS} propostes pendents, sense inserir`, async () => {
    const { db, queries } = fakeDb(respostes(MAX_PROPOSTES_PENDENTS, []));
    await expect(createPropostesRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'limit',
    });
    expect(queries).toHaveLength(2);
  });

  it(`duplicate amb una proposta pendent a ${MATEIX_LLOC_M} m o menys, sense inserir`, async () => {
    const { db, queries } = fakeDb(respostes(1, [{ id: 'un-altre' }]));
    await expect(createPropostesRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'duplicate',
    });
    expect(queries).toHaveLength(3);
  });

  it('si el slug ja existeix (cap fila), ho torna a provar una vegada amb un altre sufix', async () => {
    const sufixos = ['aaaaaa', 'bbbbbb'];
    const { db, queries } = fakeDb(respostes(0, [], [], [FILA]));

    const result = await createPropostesRepository(db, { sufix: () => sufixos.shift()! }).create(
      PERFIL,
      NOU,
    );

    expect(result.ok).toBe(true);
    expect(queries[3]?.parameters[0]).toBe('mirador-de-la-mola-aaaaaa');
    expect(queries[4]?.parameters[0]).toBe('mirador-de-la-mola-bbbbbb');
  });

  it('si el reintent també topa amb un slug, llança (500), no és un duplicate', async () => {
    const { db } = fakeDb(respostes(0, [], [], []));
    await expect(createPropostesRepository(db).create(PERFIL, NOU)).rejects.toThrow(
      /slugs repetits/,
    );
  });

  const violacio = (constraint: string) =>
    Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
      constraint,
    });

  it(`un 23505 de ${INDEX_NOM_PENDENT} (el mateix nom) és un duplicate`, async () => {
    const { db } = fakeDb();
    jest
      .spyOn(db, 'transaction')
      .mockReturnValue({ execute: () => Promise.reject(violacio(INDEX_NOM_PENDENT)) } as never);
    await expect(createPropostesRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'duplicate',
    });
  });

  it.each(['punts_observacio_slug_key', 'una_altra_key'])(
    'un 23505 de %s no és un duplicate: es llança',
    async (constraint) => {
      const { db } = fakeDb();
      const err = violacio(constraint);
      jest
        .spyOn(db, 'transaction')
        .mockReturnValue({ execute: () => Promise.reject(err) } as never);
      await expect(createPropostesRepository(db).create(PERFIL, NOU)).rejects.toBe(err);
    },
  );
});
