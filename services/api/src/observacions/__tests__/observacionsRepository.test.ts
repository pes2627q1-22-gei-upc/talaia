import { fakeDb } from '../../testing/fakeDb';
import { createObservacionsRepository, primeraPosicioLliure } from '../observacionsRepository';

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const REGISTRE = '00000000-0000-4000-8000-000000000001';
const ABANS_DE = new Date('2026-11-29T10:00:00.000Z');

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

  it('addFoto respon limit amb les 5 posicions ocupades', async () => {
    const { db } = fakeDb([[{ id: REGISTRE }], [], [0, 1, 2, 3, 4].map((ordre) => ({ ordre }))]);
    await expect(
      createObservacionsRepository(db).addFoto(PERFIL, REGISTRE, { id: 'f', path: 'p' }, ABANS_DE),
    ).resolves.toEqual({ ok: false, reason: 'limit' });
  });
});
