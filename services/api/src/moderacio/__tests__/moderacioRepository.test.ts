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

const FOTO_ID = '2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091';
/** La condició `pujada` de `fotosPuntRepository`, amb el bucket al paràmetre `$n`. */
const pujada = (n: number) =>
  `exists (select 1 from storage.objects o where o.bucket_id = $${n} and o.name = f.path)`;

describe('moderacioRepository.listFotosPendents', () => {
  it('llegeix les fotos PENDENT que ja s’han pujat, de la més antiga a la més nova', async () => {
    const fila = {
      id: FOTO_ID,
      punt_id: FILA.id,
      punt_nom: FILA.nom,
      path: `${FILA.id}/${FOTO_ID}.jpg`,
      creador_id: MARIA,
      creador_nom: 'Maria',
      data_creacio: new Date('2026-12-07T18:00:00.000Z'),
    };
    const { db, queries } = fakeDb([fila]);

    await expect(createModeracioRepository(db).listFotosPendents()).resolves.toEqual([
      {
        id: FOTO_ID,
        puntId: FILA.id,
        puntNom: FILA.nom,
        path: fila.path,
        creadorId: MARIA,
        creadorNom: 'Maria',
        dataCreacio: fila.data_creacio,
      },
    ]);
    expect(pla(queries[0]?.sql)).toBe(
      `select "f"."id", "f"."punt_id", "p"."nom" as "punt_nom", "f"."path", "f"."perfil_id" as "creador_id", "pf"."nom" as "creador_nom", "f"."data_creacio" from "fotos_punt" as "f" inner join "punts_observacio" as "p" on "p"."id" = "f"."punt_id" inner join "perfils" as "pf" on "pf"."id" = "f"."perfil_id" where "f"."estat" = $1 and ${pujada(2)} order by "f"."data_creacio", "f"."id"`,
    );
    expect(queries[0]?.parameters).toEqual(['PENDENT', 'fotos-punts']);
  });
});

describe('moderacioRepository.aprovaFoto', () => {
  it('l’aprova en un sol update, només si encara és PENDENT i ja s’ha pujat', async () => {
    const { db, queries } = fakeDb([
      { id: FOTO_ID, punt_id: FILA.id, data_creacio: new Date('2026-12-07T18:00:00.000Z') },
    ]);

    await expect(createModeracioRepository(db).aprovaFoto(FOTO_ID)).resolves.toEqual({
      id: FOTO_ID,
      puntId: FILA.id,
      estat: 'APROVADA',
      dataCreacio: '2026-12-07T18:00:00.000Z',
    });
    expect(queries).toHaveLength(1);
    expect(pla(queries[0]?.sql)).toBe(
      `update "fotos_punt" as "f" set "estat" = $1 where "f"."id" = $2 and "f"."estat" = $3 and ${pujada(4)} returning "f"."id", "f"."punt_id", "f"."data_creacio"`,
    );
    expect(queries[0]?.parameters).toEqual(['APROVADA', FOTO_ID, 'PENDENT', 'fotos-punts']);
  });

  it('sense fila (no existeix, no s’ha pujat o ja està moderada), undefined', async () => {
    const { db } = fakeDb([]);
    await expect(createModeracioRepository(db).aprovaFoto(FOTO_ID)).resolves.toBeUndefined();
  });
});

describe('moderacioRepository.rebutjaFoto', () => {
  const path = `${FILA.id}/${FOTO_ID}.jpg`;

  it('esborra la fila PENDENT ja pujada i, dins de la transacció, el fitxer del seu camí', async () => {
    const { db, queries } = fakeDb([{ path }]);
    const removeFile = jest.fn(async () => undefined);

    await expect(createModeracioRepository(db).rebutjaFoto(FOTO_ID, removeFile)).resolves.toBe(
      true,
    );

    expect(pla(queries[0]?.sql)).toBe(
      `delete from "fotos_punt" as "f" where "f"."id" = $1 and "f"."estat" = $2 and ${pujada(3)} returning "f"."path"`,
    );
    expect(queries[0]?.parameters).toEqual([FOTO_ID, 'PENDENT', 'fotos-punts']);
    expect(removeFile).toHaveBeenCalledWith(path);
  });

  it('sense fila, false i no toca Storage', async () => {
    const { db } = fakeDb([]);
    const removeFile = jest.fn(async () => undefined);

    await expect(createModeracioRepository(db).rebutjaFoto(FOTO_ID, removeFile)).resolves.toBe(
      false,
    );
    expect(removeFile).not.toHaveBeenCalled();
  });

  it('si removeFile llança, l’error surt de la transacció (rollback)', async () => {
    const { db } = fakeDb([{ path }]);
    const error = new Error('storage caigut');

    await expect(
      createModeracioRepository(db).rebutjaFoto(FOTO_ID, async () => Promise.reject(error)),
    ).rejects.toBe(error);
  });
});

describe('moderacioRepository.estatFoto', () => {
  it('llegeix l’estat de la foto', async () => {
    const { db, queries } = fakeDb([{ estat: 'APROVADA' }]);

    await expect(createModeracioRepository(db).estatFoto(FOTO_ID)).resolves.toBe('APROVADA');
    expect(pla(queries[0]?.sql)).toBe('select "estat" from "fotos_punt" where "id" = $1');
  });
});
