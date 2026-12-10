import type { DatabaseConnection } from 'kysely';

import { fakeDb } from '../../testing/fakeDb';
import {
  createXatPlaRepository,
  INTENTS_CODI,
  MARGE_CURSOR_MS,
  MAX_MISSATGES,
  MAX_PARTICIPANTS,
} from '../xatPlaRepository';

/**
 * L'SQL del xat d'un pla (TG-302, ADR-0044) amb el fake de Kysely: la CI no té Postgres. S'hi
 * comprova el que en garanteix les regles: el codi només el desa el creador i no en trepitja cap,
 * la unió bloqueja el pla abans de comptar, i el cursor dels missatges porta el marge de 10 s.
 */
const JO = 'aaaaaaaa-0000-4000-8000-000000000001';
const CREADORA = 'aaaaaaaa-0000-4000-8000-000000000002';
const PLA = 'cccccccc-0000-4000-8000-000000000001';
const MISSATGE = 'dddddddd-0000-4000-8000-000000000001';

/** Un `fakeDb` on cada consulta la respon `executeQuery`, que pot fallar com `pg`. */
function dbAmb(executeQuery: jest.Mock) {
  const { db } = fakeDb([]);
  jest
    .spyOn(db.getExecutor(), 'provideConnection')
    .mockImplementation(async (consumer) =>
      consumer({ executeQuery, streamQuery: jest.fn() } as unknown as DatabaseConnection),
    );
  return db;
}

const uniqueViolation = (constraint: string) =>
  Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: '23505',
    constraint,
  });

describe('xatPlaRepository.codi', () => {
  const SELECT_CODI = 'select "codi_invitacio" from "plans" where "id" = $1 and "perfil_id" = $2';
  const UPDATE_CODI =
    'update "plans" set "codi_invitacio" = $1 where "id" = $2 and "perfil_id" = $3 and "codi_invitacio" is null returning "codi_invitacio"';

  it('si el pla ja té codi, el torna sense escriure res', async () => {
    const { db, queries } = fakeDb([[{ codi_invitacio: 'K7QM4XPA' }]]);
    const nou = jest.fn(() => 'ZZZZZZZZ');

    await expect(createXatPlaRepository(db).codi(JO, PLA, nou)).resolves.toBe('K7QM4XPA');
    expect(queries.map((q) => q.sql)).toEqual([SELECT_CODI]);
    expect(queries[0]?.parameters).toEqual([PLA, JO]);
    expect(nou).not.toHaveBeenCalled();
  });

  it('si no en té, desa el nou només si encara és null i del perfil', async () => {
    const { db, queries } = fakeDb([[{ codi_invitacio: null }], [{ codi_invitacio: 'K7QM4XPA' }]]);

    await expect(createXatPlaRepository(db).codi(JO, PLA, () => 'K7QM4XPA')).resolves.toBe(
      'K7QM4XPA',
    );
    expect(queries.map((q) => q.sql)).toEqual([SELECT_CODI, UPDATE_CODI]);
    expect(queries[1]?.parameters).toEqual(['K7QM4XPA', PLA, JO]);
  });

  it('si una altra petició l’ha desat mentrestant, torna el d’aquella', async () => {
    const { db, queries } = fakeDb([
      [{ codi_invitacio: null }],
      [],
      [{ codi_invitacio: 'ABCDEFGH' }],
    ]);

    await expect(createXatPlaRepository(db).codi(JO, PLA, () => 'K7QM4XPA')).resolves.toBe(
      'ABCDEFGH',
    );
    expect(queries.map((q) => q.sql)).toEqual([SELECT_CODI, UPDATE_CODI, SELECT_CODI]);
  });

  it('un pla que no existeix o no és del perfil: undefined', async () => {
    const { db } = fakeDb([[]]);
    await expect(createXatPlaRepository(db).codi(JO, PLA, () => 'K7QM4XPA')).resolves.toBe(
      undefined,
    );
  });

  it('si el codi ja és d’un altre pla, en prova un altre', async () => {
    const executeQuery = jest
      .fn()
      .mockResolvedValueOnce({ rows: [{ codi_invitacio: null }] })
      .mockRejectedValueOnce(uniqueViolation('plans_codi_invitacio_key'))
      .mockResolvedValueOnce({ rows: [{ codi_invitacio: null }] })
      .mockResolvedValueOnce({ rows: [{ codi_invitacio: 'SEGON234' }] });
    const db = dbAmb(executeQuery);
    const nou = jest.fn().mockReturnValueOnce('PRIMER23').mockReturnValueOnce('SEGON234');

    await expect(createXatPlaRepository(db).codi(JO, PLA, nou)).resolves.toBe('SEGON234');
    expect(nou).toHaveBeenCalledTimes(2);
  });

  it(`després de ${INTENTS_CODI} col·lisions, o amb qualsevol altre error, falla`, async () => {
    const executeQuery = jest.fn(async (query: { sql: string }) => {
      if (query.sql.startsWith('select')) return { rows: [{ codi_invitacio: null }] };
      throw uniqueViolation('plans_codi_invitacio_key');
    });
    const db = dbAmb(executeQuery);
    await expect(createXatPlaRepository(db).codi(JO, PLA, () => 'K7QM4XPA')).rejects.toThrow(
      'codi d',
    );
    expect(executeQuery).toHaveBeenCalledTimes(2 * INTENTS_CODI);

    executeQuery.mockImplementation(async (query: { sql: string }) => {
      if (query.sql.startsWith('select')) return { rows: [{ codi_invitacio: null }] };
      throw uniqueViolation('plans_perfil_punt_inici_key');
    });
    await expect(createXatPlaRepository(db).codi(JO, PLA, () => 'K7QM4XPA')).rejects.toThrow(
      'duplicate key',
    );
  });
});

describe('xatPlaRepository.unirSe', () => {
  const SELECT_PLA = 'select "id", "perfil_id" from "plans" where "codi_invitacio" = $1 for update';
  const COMPTA =
    'select count(*) as "total", count(*) filter(where "perfil_id" = $1) as "propi" from "plans_participants" where "pla_id" = $2';
  const INSERT = 'insert into "plans_participants" ("pla_id", "perfil_id") values ($1, $2)';

  it('bloqueja el pla del codi (for update), compta els participants i hi afegeix el perfil', async () => {
    const { db, queries } = fakeDb([
      [{ id: PLA, perfil_id: CREADORA }],
      [{ total: '3', propi: '0' }],
      [],
    ]);

    await expect(createXatPlaRepository(db).unirSe(JO, 'K7QM4XPA')).resolves.toEqual({
      ok: true,
      plaId: PLA,
      rol: 'participant',
      nou: true,
    });
    expect(queries.map((q) => q.sql)).toEqual([SELECT_PLA, COMPTA, INSERT]);
    expect(queries.map((q) => q.parameters)).toEqual([['K7QM4XPA'], [JO, PLA], [PLA, JO]]);
  });

  it('un codi que no és de cap pla: not_found', async () => {
    const { db, queries } = fakeDb([[]]);
    await expect(createXatPlaRepository(db).unirSe(JO, 'K7QM4XPA')).resolves.toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect(queries).toHaveLength(1);
  });

  it('el creador amb el seu codi: no s’hi afegeix com a participant', async () => {
    const { db, queries } = fakeDb([[{ id: PLA, perfil_id: JO }]]);
    await expect(createXatPlaRepository(db).unirSe(JO, 'K7QM4XPA')).resolves.toEqual({
      ok: true,
      plaId: PLA,
      rol: 'creador',
      nou: false,
    });
    expect(queries.map((q) => q.sql)).toEqual([SELECT_PLA]);
  });

  it('si ja hi és, no fa res, encara que el pla sigui ple', async () => {
    const { db, queries } = fakeDb([
      [{ id: PLA, perfil_id: CREADORA }],
      [{ total: String(MAX_PARTICIPANTS), propi: '1' }],
    ]);
    await expect(createXatPlaRepository(db).unirSe(JO, 'K7QM4XPA')).resolves.toEqual({
      ok: true,
      plaId: PLA,
      rol: 'participant',
      nou: false,
    });
    expect(queries.map((q) => q.sql)).toEqual([SELECT_PLA, COMPTA]);
  });

  it(`amb ${MAX_PARTICIPANTS} participants, full i no insereix`, async () => {
    const { db, queries } = fakeDb([
      [{ id: PLA, perfil_id: CREADORA }],
      [{ total: String(MAX_PARTICIPANTS), propi: '0' }],
    ]);
    await expect(createXatPlaRepository(db).unirSe(JO, 'K7QM4XPA')).resolves.toEqual({
      ok: false,
      reason: 'full',
    });
    expect(queries.map((q) => q.sql)).toEqual([SELECT_PLA, COMPTA]);
  });
});

describe('xatPlaRepository.participants', () => {
  it('el creador (amb la data del pla) i després els participants per ordre d’arribada', async () => {
    const { db, queries } = fakeDb([
      [
        {
          perfil_id: CREADORA,
          nom: 'Maria',
          avatar_url: 'https://example.com/maria.png',
          data_unio: new Date('2026-12-01T10:00:00Z'),
        },
      ],
      [{ perfil_id: JO, nom: null, avatar_url: null, data_unio: new Date('2026-12-02T18:30:00Z') }],
    ]);

    await expect(createXatPlaRepository(db).participants(PLA)).resolves.toEqual([
      {
        perfilId: CREADORA,
        nom: 'Maria',
        avatarUrl: 'https://example.com/maria.png',
        rol: 'creador',
        dataUnio: '2026-12-01T10:00:00.000Z',
      },
      {
        perfilId: JO,
        nom: null,
        avatarUrl: null,
        rol: 'participant',
        dataUnio: '2026-12-02T18:30:00.000Z',
      },
    ]);
    expect(queries.map((q) => q.sql)).toEqual([
      'select "p"."id" as "perfil_id", "p"."nom", "p"."avatar_url", "pl"."data_creacio" as "data_unio" ' +
        'from "plans" as "pl" inner join "perfils" as "p" on "p"."id" = "pl"."perfil_id" where "pl"."id" = $1',
      'select "p"."id" as "perfil_id", "p"."nom", "p"."avatar_url", "pp"."data_unio" ' +
        'from "plans_participants" as "pp" inner join "perfils" as "p" on "p"."id" = "pp"."perfil_id" ' +
        'where "pp"."pla_id" = $1 order by "pp"."data_unio", "pp"."perfil_id"',
    ]);
    expect(queries.map((q) => q.parameters)).toEqual([[PLA], [PLA]]);
  });

  it('un pla que no existeix: cap persona', async () => {
    const { db, queries } = fakeDb([[]]);
    await expect(createXatPlaRepository(db).participants(PLA)).resolves.toEqual([]);
    expect(queries).toHaveLength(1);
  });
});

describe('xatPlaRepository.missatges', () => {
  const SELECT =
    'select "m"."id", "m"."perfil_id", "p"."nom" as "autor_nom", "m"."text", "m"."data_creacio" ' +
    'from "plans_missatges" as "m" inner join "perfils" as "p" on "p"."id" = "m"."perfil_id" ' +
    'where "m"."pla_id" = $1';
  const fila = (n: number, data: string) => ({
    id: `dddddddd-0000-4000-8000-00000000000${n}`,
    perfil_id: JO,
    autor_nom: 'Joan',
    text: `Missatge ${n}`,
    data_creacio: new Date(data),
  });

  it(`amb des, tots els del marge de ${MARGE_CURSOR_MS / 1000} s i ${MAX_MISSATGES} dels posteriors`, async () => {
    const { db, queries } = fakeDb([
      [fila(1, '2026-12-13T20:15:00Z')],
      [fila(2, '2026-12-13T20:15:05Z')],
    ]);
    const des = new Date('2026-12-13T20:15:02.123Z');

    await expect(createXatPlaRepository(db).missatges(PLA, { des })).resolves.toEqual([
      {
        id: 'dddddddd-0000-4000-8000-000000000001',
        autor: { perfilId: JO, nom: 'Joan' },
        text: 'Missatge 1',
        dataCreacio: '2026-12-13T20:15:00.000Z',
      },
      {
        id: 'dddddddd-0000-4000-8000-000000000002',
        autor: { perfilId: JO, nom: 'Joan' },
        text: 'Missatge 2',
        dataCreacio: '2026-12-13T20:15:05.000Z',
      },
    ]);
    // El marge, sense límit: si n'ompl el límit, la consulta següent no avançaria.
    expect(queries[0]?.sql).toBe(
      `${SELECT} and "m"."data_creacio" > $2 and "m"."data_creacio" <= $3 order by "m"."data_creacio", "m"."id"`,
    );
    expect(queries[0]?.parameters).toEqual([PLA, new Date('2026-12-13T20:14:52.123Z'), des]);
    // Els posteriors, amb el límit: sempre avancen més enllà de `des`.
    expect(queries[1]?.sql).toBe(
      `${SELECT} and "m"."data_creacio" > $2 order by "m"."data_creacio", "m"."id" limit $3`,
    );
    expect(queries[1]?.parameters).toEqual([PLA, des, MAX_MISSATGES]);
  });

  it(`amb abans, els ${MAX_MISSATGES} anteriors a aquell missatge del mateix pla`, async () => {
    const { db, queries } = fakeDb([
      [fila(2, '2026-12-13T20:16:00Z'), fila(1, '2026-12-13T20:15:00Z')],
    ]);

    const missatges = await createXatPlaRepository(db).missatges(PLA, { abans: MISSATGE });
    expect(missatges.map((m) => m.text)).toEqual(['Missatge 1', 'Missatge 2']);
    expect(queries[0]?.sql).toBe(
      `${SELECT} and (m.data_creacio, m.id) < (select a.data_creacio, a.id from plans_missatges a where a.id = $2 and a.pla_id = $3) ` +
        'order by "m"."data_creacio" desc, "m"."id" desc limit $4',
    );
    expect(queries[0]?.parameters).toEqual([PLA, MISSATGE, PLA, MAX_MISSATGES]);
  });

  it(`sense des, els ${MAX_MISSATGES} darrers, del més antic al més nou`, async () => {
    // `pg` els torna del més nou al més antic.
    const { db, queries } = fakeDb([
      [fila(2, '2026-12-13T20:16:00Z'), fila(1, '2026-12-13T20:15:00Z')],
    ]);

    const missatges = await createXatPlaRepository(db).missatges(PLA);
    expect(missatges.map((m) => m.text)).toEqual(['Missatge 1', 'Missatge 2']);
    expect(queries[0]?.sql).toBe(
      `${SELECT} order by "m"."data_creacio" desc, "m"."id" desc limit $2`,
    );
    expect(queries[0]?.parameters).toEqual([PLA, MAX_MISSATGES]);
  });
});

describe('xatPlaRepository.creaMissatge', () => {
  const INSERT =
    'with "nou" as (insert into "plans_missatges" ("pla_id", "perfil_id", "text") values ($1, $2, $3) ' +
    'returning "id", "perfil_id", "text", "data_creacio") ' +
    'select "nou"."id", "nou"."perfil_id", "p"."nom" as "autor_nom", "nou"."text", "nou"."data_creacio" ' +
    'from "nou" inner join "perfils" as "p" on "p"."id" = "nou"."perfil_id"';

  it('insereix el missatge i el torna amb el nom de l’autor', async () => {
    const { db, queries } = fakeDb([
      [
        {
          id: MISSATGE,
          perfil_id: JO,
          autor_nom: 'Joan',
          text: 'Porto el trípode',
          data_creacio: new Date('2026-12-13T20:15:00Z'),
        },
      ],
    ]);

    await expect(
      createXatPlaRepository(db).creaMissatge(JO, PLA, 'Porto el trípode'),
    ).resolves.toEqual({
      id: MISSATGE,
      autor: { perfilId: JO, nom: 'Joan' },
      text: 'Porto el trípode',
      dataCreacio: '2026-12-13T20:15:00.000Z',
    });
    expect(queries[0]?.sql).toBe(INSERT);
    expect(queries[0]?.parameters).toEqual([PLA, JO, 'Porto el trípode']);
  });

  it('si el pla s’ha esborrat mentrestant (clau forana), undefined; la resta d’errors es propaguen', async () => {
    const executeQuery = jest
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('fk'), { code: '23503' }))
      .mockRejectedValueOnce(Object.assign(new Error('check'), { code: '23514' }));
    const db = dbAmb(executeQuery);
    const repo = createXatPlaRepository(db);
    await expect(repo.creaMissatge(JO, PLA, 'Hola')).resolves.toBeUndefined();
    await expect(repo.creaMissatge(JO, PLA, 'Hola')).rejects.toThrow('check');
  });
});

describe('xatPlaRepository.rol', () => {
  it('fa servir rolAlPla amb el perfil i el pla', async () => {
    const { db, queries } = fakeDb([[{ creador_id: CREADORA, participant_id: JO }]]);
    await expect(createXatPlaRepository(db).rol(JO, PLA)).resolves.toBe('participant');
    expect(queries[0]?.parameters).toEqual([JO, PLA]);
  });
});
