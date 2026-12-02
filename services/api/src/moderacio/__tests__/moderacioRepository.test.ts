import { fakeDb } from '../../testing/fakeDb';
import { createModeracioRepository } from '../moderacioRepository';

/** L'SQL sense salts de línia ni espais repetits, per comparar-lo. */
const pla = (sql: string | undefined) => sql?.replace(/\s+/g, ' ').trim();

const COLUMNES =
  '"id", "slug", "nom", "municipi", "descripcio", "altitud", "horitzo_obert", "accessibilitat", "sqm", "estat", "origen", "data_creacio", "data_actualitzacio", st_x("ubicacio"::geometry) as "lon", st_y("ubicacio"::geometry) as "lat"';

/** Una fila de `punts_observacio` tal com la retorna `pg`: `numeric` com a text i dates com a `Date`. */
const FILA = {
  id: '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d',
  slug: 'mirador-de-la-mola-3f9a1c',
  nom: 'Mirador de la Mola',
  municipi: 'Matadepera',
  descripcio: "Esplanada amb l'horitzó obert al sud.",
  altitud: null,
  horitzo_obert: null,
  accessibilitat: null,
  sqm: null,
  estat: 'PENDENT',
  origen: 'COMUNITAT',
  data_creacio: new Date('2026-11-29T10:00:00.000Z'),
  data_actualitzacio: new Date('2026-11-29T10:00:00.000Z'),
  lon: 2.0187,
  lat: 41.6422,
};

const PUNT = {
  id: FILA.id,
  slug: FILA.slug,
  nom: FILA.nom,
  municipi: FILA.municipi,
  descripcio: FILA.descripcio,
  altitud: null,
  horitzoObert: null,
  accessibilitat: null,
  sqm: null,
  estat: 'PENDENT',
  origen: 'COMUNITAT',
  dataCreacio: '2026-11-29T10:00:00.000Z',
  dataActualitzacio: '2026-11-29T10:00:00.000Z',
  lon: 2.0187,
  lat: 41.6422,
};

const MARIA = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';

describe('moderacioRepository.listPuntsPendents', () => {
  it('llegeix els punts COMUNITAT i PENDENT, del més antic al més nou, amb el creador', async () => {
    const { db, queries } = fakeDb([
      { ...FILA, creador_id: MARIA, creador_nom: 'Maria' },
      { ...FILA, id: 'b', creador_id: null, creador_nom: null },
    ]);

    await expect(createModeracioRepository(db).listPuntsPendents()).resolves.toEqual([
      { ...PUNT, creador: { id: MARIA, nom: 'Maria' } },
      { ...PUNT, id: 'b', creador: null },
    ]);

    expect(pla(queries[0]?.sql)).toBe(
      `select ${COLUMNES}, "creador_id", (select "perfils"."nom" from "perfils" where "perfils"."id" = "punts_observacio"."creador_id") as "creador_nom" from "punts_observacio" where "origen" = $1 and "estat" = $2 order by "data_creacio", "id"`,
    );
    expect(queries[0]?.parameters).toEqual(['COMUNITAT', 'PENDENT']);
  });
});

describe('moderacioRepository.moderaPunt', () => {
  it('canvia l’estat en un sol update, només si és una proposta pendent', async () => {
    const { db, queries } = fakeDb([{ ...FILA, estat: 'PUBLICAT' }]);

    await expect(createModeracioRepository(db).moderaPunt(FILA.id, 'PUBLICAT')).resolves.toEqual({
      ...PUNT,
      estat: 'PUBLICAT',
    });

    expect(queries).toHaveLength(1);
    expect(pla(queries[0]?.sql)).toBe(
      `update "punts_observacio" set "estat" = $1 where "id" = $2 and "estat" = $3 and "origen" = $4 returning ${COLUMNES}`,
    );
    expect(queries[0]?.parameters).toEqual(['PUBLICAT', FILA.id, 'PENDENT', 'COMUNITAT']);
  });

  it('sense fila (no existeix o ja està moderat), undefined', async () => {
    const { db } = fakeDb([]);
    await expect(
      createModeracioRepository(db).moderaPunt(FILA.id, 'REBUTJAT'),
    ).resolves.toBeUndefined();
  });
});

describe('moderacioRepository.estatPunt', () => {
  it('llegeix l’estat i l’origen del punt', async () => {
    const { db, queries } = fakeDb([{ estat: 'REBUTJAT', origen: 'COMUNITAT' }]);

    await expect(createModeracioRepository(db).estatPunt(FILA.id)).resolves.toEqual({
      estat: 'REBUTJAT',
      origen: 'COMUNITAT',
    });
    expect(pla(queries[0]?.sql)).toBe(
      'select "estat", "origen" from "punts_observacio" where "id" = $1',
    );
    expect(queries[0]?.parameters).toEqual([FILA.id]);
  });
});
