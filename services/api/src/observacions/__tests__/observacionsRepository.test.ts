import { fakeDb } from '../../testing/fakeDb';
import {
  MAX_REGISTRES,
  createObservacionsRepository,
  primeraPosicioLliure,
  type RegistreACrear,
} from '../observacionsRepository';

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const REGISTRE = '00000000-0000-4000-8000-000000000001';
const ABANS_DE = new Date('2026-11-29T10:00:00.000Z');
const PUNT = '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const CREAT = new Date('2026-11-29T12:00:00.000Z');

/** Una fila de `registresDelPerfil` tal com la retorna `pg` (snake_case; `nit` com a text). */
const FILA = {
  id: REGISTRE,
  punt_id: PUNT,
  punt_nom: 'Observatori del Montsec',
  punt_municipi: 'Àger',
  punt_textos: { es: { nom: 'Observatorio del Montsec' } },
  punt_estat: 'PUBLICAT',
  esdeveniment_id: null,
  data_hora: new Date('2026-11-28T21:00:00.000Z'),
  nit: '2026-11-28',
  valoracio: 4,
  notes: 'Cel net',
  data_creacio: CREAT,
  data_actualitzacio: CREAT,
};

const FOTO = {
  id: 'foto-1',
  registre_id: REGISTRE,
  ordre: 0,
  path: `${PERFIL}/${REGISTRE}/foto-1.jpg`,
  data_creacio: CREAT,
  pujada: true,
};

const REGISTRE_DESAT = {
  id: REGISTRE,
  punt: {
    id: PUNT,
    nom: 'Observatori del Montsec',
    municipi: 'Àger',
    publicat: true,
    textos: { es: { nom: 'Observatorio del Montsec' } },
  },
  esdevenimentId: null,
  dataHora: '2026-11-28T21:00:00.000Z',
  nit: '2026-11-28',
  valoracio: 4,
  notes: 'Cel net',
  fotos: [
    {
      id: 'foto-1',
      ordre: 0,
      path: `${PERFIL}/${REGISTRE}/foto-1.jpg`,
      pujada: true,
      dataCreacio: CREAT.toISOString(),
    },
  ],
  dataCreacio: CREAT.toISOString(),
  dataActualitzacio: CREAT.toISOString(),
};

const NOU: RegistreACrear = {
  id: REGISTRE,
  puntId: PUNT,
  esdevenimentId: null,
  dataHora: new Date('2026-11-28T21:00:00.000Z'),
  nit: '2026-11-28',
  valoracio: 4,
  notes: 'Cel net',
  fotos: [{ id: 'foto-1', ordre: 0, path: `${PERFIL}/${REGISTRE}/foto-1.jpg` }],
};

describe('primeraPosicioLliure', () => {
  it.each([
    [[], 0],
    [[0, 1], 2],
    [[0, 1, 3, 4], 2],
    [[4, 3, 2, 1], 0],
    [[0, 1, 2, 3, 4], undefined],
  ])('ocupades %j → %s', (ocupades, esperada) => {
    expect(primeraPosicioLliure(ocupades)).toBe(esperada);
  });
});

describe('createObservacionsRepository', () => {
  it('list filtra pel perfil i ordena per dataHora descendent', async () => {
    const { db, queries } = fakeDb([]);
    await createObservacionsRepository(db).list(PERFIL);
    expect(queries[0]?.sql).toContain('where "r"."perfil_id" = $1');
    expect(queries[0]?.sql).toContain('order by "r"."data_hora" desc');
    expect(queries[0]?.parameters).toEqual([PERFIL]);
  });

  it('findById esborra les fotos sense fitxer d’abans del límit, només de registres propis', async () => {
    const { db, queries } = fakeDb([]);
    await createObservacionsRepository(db).findById(PERFIL, REGISTRE, ABANS_DE);

    const purga = queries[0]!;
    expect(purga.sql).toMatch(/^delete from "fotos_registre" as "f"/);
    expect(purga.sql).toContain('"f"."data_creacio" < $2');
    expect(purga.sql).toContain(
      'not exists (select 1 from storage.objects o where o.bucket_id = $3 and o.name = f.path)',
    );
    expect(purga.sql).toContain('select "id" from "registres_observacio" where "perfil_id" = $4');
    expect(purga.parameters).toEqual([REGISTRE, ABANS_DE, 'observacions', PERFIL]);
    // Després llegeix el registre, sempre amb el perfil.
    expect(queries[1]?.sql).toContain('"r"."perfil_id" = $1');
    expect(queries[1]?.parameters).toEqual([PERFIL, REGISTRE]);
  });

  it('addFoto fa servir la primera posició lliure després d’alliberar les pendents', async () => {
    const { db, queries } = fakeDb([
      [{ id: REGISTRE }], // el registre, bloquejat
      [], // purga
      [{ ordre: 0 }, { ordre: 1 }, { ordre: 3 }], // posicions ocupades
      [], // insert
    ]);
    const result = await createObservacionsRepository(db).addFoto(
      PERFIL,
      REGISTRE,
      { id: 'foto-1', path: `${PERFIL}/${REGISTRE}/foto-1.jpg` },
      ABANS_DE,
    );
    expect(result).toEqual({
      ok: true,
      foto: { id: 'foto-1', ordre: 2, path: `${PERFIL}/${REGISTRE}/foto-1.jpg` },
    });
    const insert = queries.find((q) => q.sql.startsWith('insert into "fotos_registre"'));
    expect(insert?.parameters).toEqual(['foto-1', REGISTRE, 2, `${PERFIL}/${REGISTRE}/foto-1.jpg`]);
  });

  it.each([
    [[{ id: REGISTRE }], true],
    [[], false],
  ])('exists: només llegeix, filtrat pel perfil (%j → %s)', async (files, esperat) => {
    const { db, queries } = fakeDb(files);
    await expect(createObservacionsRepository(db).exists(PERFIL, REGISTRE)).resolves.toBe(esperat);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toBe(
      'select "id" from "registres_observacio" where "id" = $1 and "perfil_id" = $2',
    );
    expect(queries[0]?.parameters).toEqual([REGISTRE, PERFIL]);
  });

  it('addFoto respon not_found si el registre no és del perfil, sense tocar res més', async () => {
    const { db, queries } = fakeDb([[]]);
    await expect(
      createObservacionsRepository(db).addFoto(PERFIL, REGISTRE, { id: 'f', path: 'p' }, ABANS_DE),
    ).resolves.toEqual({ ok: false, reason: 'not_found' });
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toContain('"perfil_id" = $2');
    expect(queries[0]?.sql).toContain('for update');
  });

  it('addFoto respon limit amb les 5 posicions ocupades', async () => {
    const { db } = fakeDb([[{ id: REGISTRE }], [], [0, 1, 2, 3, 4].map((ordre) => ({ ordre }))]);
    await expect(
      createObservacionsRepository(db).addFoto(PERFIL, REGISTRE, { id: 'f', path: 'p' }, ABANS_DE),
    ).resolves.toEqual({ ok: false, reason: 'limit' });
  });
});

describe('createObservacionsRepository.create', () => {
  /** Les respostes de cada consulta de `create`, en ordre, fins al `insert` del registre. */
  const fins = (...files: Record<string, unknown>[][]) => [
    [{ id: PERFIL }], // el perfil, bloquejat
    ...files,
  ];

  it('desa el registre i les fotos i el retorna amb el punt i les fotos', async () => {
    const { db, queries } = fakeDb(
      fins(
        [{ id: PUNT }], // el punt, publicat
        [{ total: '3' }], // registres del perfil
        [{ id: REGISTRE }], // insert del registre
        [], // insert de les fotos
        [], // bloqueig dels registres
        [], // progrés
        [], // nivells
        [], // observacions per a insígnies
        [FILA], // el registre desat
        [FOTO], // les seves fotos
      ),
    );

    await expect(createObservacionsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: true,
      registre: REGISTRE_DESAT,
      trofeusNous: [],
      insigniesNoves: [],
    });

    expect(queries[0]?.sql).toContain('for update');
    expect(queries[1]?.sql).toContain('"estat" = $2');
    expect(queries[1]?.parameters).toEqual([PUNT, 'PUBLICAT']);
    const insert = queries[3]!;
    expect(insert.sql).toMatch(/^insert into "registres_observacio"/);
    expect(insert.sql).toContain('on conflict ("perfil_id", "punt_id", "data_hora") do nothing');
    expect(queries[4]?.sql).toMatch(/^insert into "fotos_registre"/);
    expect(queries[4]?.parameters).toEqual([
      'foto-1',
      0,
      `${PERFIL}/${REGISTRE}/foto-1.jpg`,
      REGISTRE,
    ]);
    expect(queries[5]?.sql).toContain('for share');
    expect(queries[5]?.parameters).toEqual([PERFIL]);
    expect(queries[9]?.parameters).toEqual([PERFIL, REGISTRE]);
  });

  it('sense fotos no en desa cap', async () => {
    const { db, queries } = fakeDb(
      fins([{ id: PUNT }], [{ total: '0' }], [{ id: REGISTRE }], [], [], [], [], [FILA], []),
    );
    const result = await createObservacionsRepository(db).create(PERFIL, { ...NOU, fotos: [] });
    expect(result).toMatchObject({ ok: true, registre: { fotos: [] } });
    expect(queries.some((q) => q.sql.startsWith('insert into "fotos_registre"'))).toBe(false);
  });

  it('propaga l’error d’atorgament dins la transacció de creació', async () => {
    const { db } = fakeDb(
      fins(
        [{ id: PUNT }],
        [{ total: '0' }],
        [{ id: REGISTRE }],
        [],
        [],
        [{ familia_codi: 'observador', progres: '1' }],
        [{ familia_codi: 'observador', nivell: 1, objectiu: 1 }],
      ),
      { failOn: /^insert into "trofeus_assolits"/ },
    );
    await expect(createObservacionsRepository(db).create(PERFIL, NOU)).rejects.toThrow('fakeDb');
  });

  it('punt_not_found si el punt no és publicat', async () => {
    const { db, queries } = fakeDb(fins([]));
    await expect(createObservacionsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'punt_not_found',
    });
    expect(queries).toHaveLength(2);
  });

  it('comprova que l’esdeveniment sigui públic; event_not_found si no', async () => {
    const { db, queries } = fakeDb(fins([{ id: PUNT }], []));
    await expect(
      createObservacionsRepository(db).create(PERFIL, { ...NOU, esdevenimentId: 'no-hi-es-2026' }),
    ).resolves.toEqual({ ok: false, reason: 'event_not_found' });
    expect(queries[2]?.parameters).toContain('no-hi-es-2026');
    expect(queries).toHaveLength(3);
  });

  it('amb un esdeveniment públic, el desa', async () => {
    const { db } = fakeDb(
      fins(
        [{ id: PUNT }],
        [
          {
            codi: 'geminides-2026',
            inici: new Date('2026-11-28T00:00:00Z'),
            fi: new Date('2026-11-30T23:59:59Z'),
            precisio: { inici: 'dia', fi: 'dia' },
            dies_imo_utc: true,
          },
        ],
        [{ total: '0' }],
        [{ id: REGISTRE }],
        [],
        [],
        [],
        [],
        [],
        [{ ...FILA, esdeveniment_id: 'geminides-2026' }],
        [FOTO],
      ),
    );
    const result = await createObservacionsRepository(db).create(PERFIL, {
      ...NOU,
      esdevenimentId: 'geminides-2026',
    });
    expect(result).toMatchObject({ ok: true, registre: { esdevenimentId: 'geminides-2026' } });
  });

  it('rebutja una observació fora de la finestra sense inserir registre ni fotos', async () => {
    const { db, queries } = fakeDb(
      fins(
        [{ id: PUNT }],
        [
          {
            codi: 'geminids-2026',
            inici: new Date('2026-12-04T00:00:00Z'),
            fi: new Date('2026-12-20T23:59:59Z'),
            precisio: { inici: 'dia', fi: 'dia' },
            dies_imo_utc: true,
          },
        ],
      ),
    );
    await expect(
      createObservacionsRepository(db).create(PERFIL, { ...NOU, esdevenimentId: 'geminids-2026' }),
    ).resolves.toEqual({ ok: false, reason: 'event_outside_observation_window' });
    expect(queries.some((q) => q.sql.startsWith('insert'))).toBe(false);
  });

  it(`limit amb ${MAX_REGISTRES} registres, sense inserir res`, async () => {
    const { db, queries } = fakeDb(fins([{ id: PUNT }], [{ total: String(MAX_REGISTRES) }]));
    await expect(createObservacionsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'limit',
    });
    expect(queries.some((q) => q.sql.startsWith('insert'))).toBe(false);
  });

  it('duplicate si l’insert no retorna cap fila (conflicte amb la clau única)', async () => {
    const { db, queries } = fakeDb(fins([{ id: PUNT }], [{ total: '1' }], []));
    await expect(createObservacionsRepository(db).create(PERFIL, NOU)).resolves.toEqual({
      ok: false,
      reason: 'duplicate',
    });
    expect(queries.some((q) => q.sql.startsWith('insert into "fotos_registre"'))).toBe(false);
  });
});

describe('createObservacionsRepository: lectures', () => {
  it('list agrupa les fotos per registre i marca els punts retirats', async () => {
    const ALTRE = '00000000-0000-4000-8000-000000000002';
    const { db, queries } = fakeDb([
      [FILA, { ...FILA, id: ALTRE, punt_estat: 'DESACTIVAT', data_hora: '2026-11-20T21:00:00Z' }],
      [FOTO, { ...FOTO, id: 'foto-2', ordre: 1, pujada: false }],
    ]);

    const registres = await createObservacionsRepository(db).list(PERFIL);

    expect(registres).toHaveLength(2);
    expect(registres[0]?.fotos.map((f) => [f.id, f.pujada])).toEqual([
      ['foto-1', true],
      ['foto-2', false],
    ]);
    expect(registres[1]).toMatchObject({
      id: ALTRE,
      punt: { publicat: false },
      dataHora: '2026-11-20T21:00:00.000Z',
      fotos: [],
    });
    expect(queries[1]?.sql).toContain('"f"."registre_id" in ($2, $3)');
    expect(queries[1]?.parameters).toEqual(['observacions', REGISTRE, ALTRE]);
  });

  it('list sense registres no busca fotos', async () => {
    const { db, queries } = fakeDb([]);
    await expect(createObservacionsRepository(db).list(PERFIL)).resolves.toEqual([]);
    expect(queries).toHaveLength(1);
  });

  it('findById retorna el registre amb les fotos', async () => {
    const { db } = fakeDb([[], [FILA], [FOTO]]);
    await expect(
      createObservacionsRepository(db).findById(PERFIL, REGISTRE, ABANS_DE),
    ).resolves.toEqual(REGISTRE_DESAT);
  });

  it('findById sense fila (d’un altre perfil o inexistent), undefined', async () => {
    const { db, queries } = fakeDb([[], []]);
    await expect(
      createObservacionsRepository(db).findById(PERFIL, REGISTRE, ABANS_DE),
    ).resolves.toBeUndefined();
    expect(queries).toHaveLength(2);
  });
});
